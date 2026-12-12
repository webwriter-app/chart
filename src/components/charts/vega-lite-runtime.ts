// Draws Vega-Lite specs. The chart element imports this module only when it shows a Vega-Lite tab, so documents
// without one never load Vega.
import { parse, read, View, logger, Warn } from "vega";
import { compile } from "vega-lite";
import { expressionInterpreter } from "vega-interpreter";

/** An expression that the guard refuses before it runs. */
export class ExpressionRefused extends Error {}

type AstNode = { type: string; [key: string]: any };
type Expr = { code?: string; ast: AstNode };
type Ctx = { functions: object };

/** Member names an expression may not read: the routes to constructors, prototypes and Object's methods. */
const DENIED_MEMBERS = new Set([
  "constructor", "__proto__", "prototype",
  ...Object.getOwnPropertyNames(Object.prototype).filter((name) => typeof (Object.prototype as any)[name] === "function"),
]);

/** Values that expressions never receive: functions, which the expression language cannot call except as gadgets, and objects of the page (window, nodes, events). */
function isUnsafe(value: unknown): boolean {
  if (typeof value === "function") return true;
  if (value === null || typeof value !== "object") return false;
  const object = value as { nodeType?: unknown; nodeName?: unknown; window?: unknown };
  return (typeof Node === "function" && value instanceof Node) || (typeof Event === "function" && value instanceof Event)
    || value === globalThis || object.window === value || (typeof object.nodeType === "number" && typeof object.nodeName === "string");
}

/** Member access of guarded expressions. */
function guardedGet(object: any, property: unknown) {
  if (object === null || object === undefined) return undefined;
  const key = String(property);
  if (DENIED_MEMBERS.has(key)) return undefined;
  const value = object[key];
  return isUnsafe(value) ? undefined : value;
}

const guardedValue = (value: unknown) => (isUnsafe(value) ? undefined : value);
/** CSS that a fill or stroke color may not hold: url() would load a file, a backslash could escape the check. */
const paint = (value: unknown) => (typeof value === "string" && /url\s*\(|\\/i.test(value) ? undefined : value);
const cursor = (value: unknown) => (typeof value === "string" && !/^[a-z-]+$/i.test(value) ? "default" : value);

const GUARD_FUNCTIONS = { wwChartGet: guardedGet, wwChartValue: guardedValue, wwChartPaint: paint, wwChartCursor: cursor };

const call = (name: keyof typeof GUARD_FUNCTIONS, args: AstNode[]): AstNode => ({ type: "CallExpression", callee: { type: "Identifier", name }, arguments: args });
const memberName = (node: AstNode): string | null =>
  !node.computed ? node.property.name : node.property.type === "Literal" ? String(node.property.value) : null;

/**
 * Rewrites an expression so that every member access goes through guardedGet and every call result and every use of
 * `event` as a value through guardedValue. Refuses member names in DENIED_MEMBERS that the expression spells out.
 */
function rewrite(node: AstNode): AstNode {
  switch (node.type) {
    case "Literal":
      return node;
    case "Identifier":
      return node.name === "event" ? call("wwChartValue", [node]) : node;
    case "MemberExpression": {
      const name = memberName(node);
      if (name !== null && DENIED_MEMBERS.has(name)) throw new ExpressionRefused(`expressions may not read "${name}"`);
      const object = node.object.type === "Identifier" ? node.object : rewrite(node.object);
      const property = node.computed ? rewrite(node.property) : { type: "Literal", value: name, raw: JSON.stringify(name) };
      return call("wwChartGet", [object, property]);
    }
    case "CallExpression":
      return call("wwChartValue", [{ ...node, arguments: node.arguments.map(rewrite) }]);
    case "ArrayExpression":
      return { ...node, elements: node.elements.map(rewrite) };
    case "BinaryExpression":
    case "LogicalExpression":
      return { ...node, left: rewrite(node.left), right: rewrite(node.right) };
    case "UnaryExpression":
      return { ...node, argument: rewrite(node.argument) };
    case "ConditionalExpression":
      return { ...node, test: rewrite(node.test), consequent: rewrite(node.consequent), alternate: rewrite(node.alternate) };
    case "ObjectExpression":
      return { ...node, properties: node.properties.map((p: AstNode) => ({ ...p, value: rewrite(p.value) })) };
    default:
      throw new ExpressionRefused(`expressions may not contain ${node.type}`);
  }
}

const rewritten = new WeakMap<object, Expr>();
function guard(expr: Expr, channel?: string): Expr {
  const key = expr as object;
  let result = rewritten.get(key);
  if (!result) {
    let ast = rewrite(expr.ast);
    if (channel === "href" || channel === "url") ast = { type: "Literal", value: null, raw: "null" };
    else if (channel === "fill" || channel === "stroke") ast = call("wwChartPaint", [ast]);
    else if (channel === "cursor") ast = call("wwChartCursor", [ast]);
    result = { ...expr, ast };
    rewritten.set(key, result);
  }
  return result;
}

const contexts = new WeakMap<object, Ctx>();
function guardedContext(ctx: Ctx): Ctx {
  let result = contexts.get(ctx.functions);
  if (!result) {
    result = { functions: Object.assign(Object.create(ctx.functions), GUARD_FUNCTIONS) };
    contexts.set(ctx.functions, result);
  }
  return result;
}

/**
 * Vega's CSP-safe expression interpreter (no Function, no eval) behind a guard: expressions cannot obtain functions or
 * page objects, cannot read constructors or prototypes, and cannot set CSS that loads files.
 */
export const guardedInterpreter = {
  operator: (ctx: Ctx, expr: Expr) => expressionInterpreter.operator(guardedContext(ctx), guard(expr)),
  parameter: (ctx: Ctx, expr: Expr) => expressionInterpreter.parameter(guardedContext(ctx), guard(expr)),
  event: (ctx: Ctx, expr: Expr) => expressionInterpreter.event(guardedContext(ctx), guard(expr)),
  handler: (ctx: Ctx, expr: Expr) => expressionInterpreter.handler(guardedContext(ctx), guard(expr)),
  encode: (ctx: Ctx, encode: { channels: Record<string, Expr> }) =>
    expressionInterpreter.encode(guardedContext(ctx), {
      ...encode,
      channels: Object.fromEntries(Object.entries(encode.channels).map(([name, expr]) => [name, guard(expr, name)])),
    }),
};

const refuse = () => Promise.reject(new Error("A chart cannot load files."));

/** A loader that loads nothing: data URLs, images and links all fail. */
export const refusingLoader = { load: refuse, sanitize: refuse, http: refuse, file: refuse, fileAccess: false };

type Config = Record<string, unknown>;

/** The spec's own config over the theme defaults, key by key. */
function withConfig(spec: Record<string, unknown>, theme: Config) {
  const own = (spec.config ?? {}) as Config;
  const config: Config = { ...theme };
  for (const [key, value] of Object.entries(own)) {
    const base = theme[key];
    config[key] = base && typeof base === "object" && value && typeof value === "object" && !Array.isArray(value) ? { ...base, ...value } : value;
  }
  return { ...spec, config };
}

export type VegaLiteView = {
  view: View;
  /** The names of the widget's datasets that the spec reads. */
  datasets: Set<string>;
  /** Whether the spec takes its width or height from its container. */
  containerWidth: boolean;
  containerHeight: boolean;
};

/**
 * Compiles a checked Vega-Lite spec and draws it as SVG into the container. Errors that the dataflow reports later go to
 * onError. Throws when the spec does not compile or an expression is refused.
 */
export function createView(
  spec: Record<string, unknown>,
  container: HTMLElement,
  options: { theme: Config; description: string; onError: (message: string) => void },
): VegaLiteView {
  const vegaSpec = compile(withConfig(spec, options.theme) as any, { logger: logger(Warn) }).spec as Record<string, any>;
  // The accessible name of the chart: the spec's description, its title, or the widget's title.
  if (typeof vegaSpec.description !== "string" || !vegaSpec.description) vegaSpec.description = options.description;
  const datasets = new Set<string>((vegaSpec.data ?? []).map((data: { name: string }) => data.name));
  const runtime = parse(vegaSpec as any, undefined, { ast: true } as any);
  const errors = logger(Warn, undefined, (method: string, level: string, input: unknown[]) => {
    if (method === "error") options.onError(input.map((part) => (part instanceof Error ? part.message : String(part))).join(" "));
    else console[method as "warn"](level, ...input);
  });
  const view = new View(runtime, {
    renderer: "svg",
    container,
    hover: true,
    loader: refusingLoader as any,
    expr: guardedInterpreter as any,
    logger: errors as any,
  } as any);
  return { view, datasets, containerWidth: spec.width === "container", containerHeight: spec.height === "container" };
}

/** The features of an object of a TopoJSON topology as GeoJSON, each with the id of its geometry. */
export function topologyFeatures(topology: unknown, object: string): { type: "Feature"; id?: unknown; geometry: unknown }[] {
  return read(topology as any, { type: "topojson", feature: object } as any) as any;
}
