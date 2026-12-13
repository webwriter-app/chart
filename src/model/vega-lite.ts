import type { ChartDataSets } from "./models";

/** The largest Vega-Lite spec the widget draws, in bytes of its JSON text (UTF-8). */
export const MAX_SPEC_BYTES = 64 * 1024;

/** The most values that a `sequence` data generator of a spec may produce. */
export const MAX_SEQUENCE_VALUES = 10000;

/** The named datasets that the widget supplies to a spec: one record per cell, and one record per row. */
export const TABLE_DATA = "table";
export const ROWS_DATA = "rows";

/** A record of the `table` dataset: one cell of the widget's table. */
export type TableRecord = { row: string; rowIndex: number; column: string; columnIndex: number; value: number | null; text: string };

/** A record of the `rows` dataset: one row with a field per column label. */
export type RowRecord = { [label: string]: string | number | null };

/** A spec as the widget draws it, or the reason it does not. */
export type SpecCheck =
  | { ok: true; spec: Record<string, unknown> }
  | { ok: false; tooLarge: boolean; reason: string };

/** A cell as a number by the rule of the other chart tabs: a finite JSON number, or text that `Number` reads, such as "14.3" (not "14,3"). Anything else is null. */
export function cellNumber(cell: unknown): number | null {
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : null;
  if (typeof cell !== "string" || cell.trim() === "") return null;
  const value = Number(cell);
  return Number.isFinite(value) ? value : null;
}

const cellText = (cell: unknown) => (cell === null || cell === undefined ? "" : String(cell));

/** The `table` dataset: one record per cell, row by row. */
export function tableRecords(datasets: ChartDataSets): TableRecord[] {
  const labels = datasets?.labels ?? [];
  return (datasets?.sets ?? []).flatMap((set, rowIndex) =>
    labels.map((column, columnIndex) => {
      const cell = set.data?.[columnIndex];
      return { row: String(set.name ?? ""), rowIndex, column: String(column), columnIndex, value: cellNumber(cell), text: cellText(cell) };
    })
  );
}

/** The `rows` dataset: one record per row with its name, its index and a field per column label, a number where the cell reads as one, else the cell as it is. The fields `row` and `rowIndex` take precedence over columns of these names; a column named `__proto__` is left out. */
export function rowRecords(datasets: ChartDataSets): RowRecord[] {
  const labels = datasets?.labels ?? [];
  return (datasets?.sets ?? []).map((set, rowIndex) => {
    const record: RowRecord = {};
    labels.forEach((label, columnIndex) => {
      const key = String(label);
      if (key === "__proto__") return;
      const cell = set.data?.[columnIndex];
      record[key] = cellNumber(cell) ?? (typeof cell === "string" ? cell : null);
    });
    record.row = String(set.name ?? "");
    record.rowIndex = rowIndex;
    return record;
  });
}

/** The spec of a new Vega-Lite tab: the table as grouped bars, a group per column and a bar per row. */
export function starterSpec(): Record<string, unknown> {
  return {
    width: "container",
    height: 300,
    data: { name: TABLE_DATA },
    mark: "bar",
    encoding: {
      x: { field: "column", type: "nominal", sort: { field: "columnIndex", op: "min" }, title: null },
      xOffset: { field: "row", sort: { field: "rowIndex", op: "min" } },
      y: { field: "value", type: "quantitative", title: null },
      color: { field: "row", type: "nominal", sort: { field: "rowIndex", op: "min" }, title: null },
    },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Keys whose values are data, not spec: they are neither checked nor read as spec. */
const DATA_KEYS = new Set(["values"]);

/** Why a part of a spec is refused, or undefined. Walks the whole spec except inline data. */
function refusal(node: unknown, depth: number, topLevel: boolean): string | undefined {
  if (depth > 64) return "the spec is nested too deeply";
  if (typeof node === "string") {
    // CSS url() in a color or cursor would load a file.
    return /url\s*\(/i.test(node) ? `the value "${node.slice(0, 40)}" contains url(), which could load a file` : undefined;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = refusal(item, depth + 1, false);
      if (found) return found;
    }
    return undefined;
  }
  if (!isRecord(node)) return undefined;
  for (const [key, value] of Object.entries(node)) {
    if (key === "url") return "url is not allowed: a spec cannot load data or images";
    if (key === "href") return "href is not allowed: a spec cannot hold links";
    if (key === "usermeta") return "usermeta is not allowed";
    if (key === "graticule") return "the graticule generator is not allowed";
    if (key === "cursor" && !(typeof value === "string" && /^[a-z-]+$/i.test(value))) return "cursor must be a cursor keyword such as pointer";
    if (key === "name" && value === "cursor") return "the name cursor is reserved";
    if (key === "sequence") {
      const found = sequenceRefusal(value);
      if (found) return found;
      continue;
    }
    if (DATA_KEYS.has(key)) continue;
    if (topLevel && key === "datasets") continue;
    const found = refusal(value, depth + 1, false);
    if (found) return found;
  }
  return undefined;
}

function sequenceRefusal(value: unknown): string | undefined {
  if (!isRecord(value)) return "a sequence needs start and stop numbers";
  const { start, stop, step = 1 } = value;
  if (typeof start !== "number" || typeof stop !== "number" || typeof step !== "number" || step === 0) return "a sequence needs start, stop and step numbers";
  const count = Math.ceil((stop - start) / step);
  return Number.isFinite(count) && count <= MAX_SEQUENCE_VALUES ? undefined : `a sequence may produce at most ${MAX_SEQUENCE_VALUES} values`;
}

/**
 * Checks a Vega-Lite spec from a document before it is drawn, and returns a private copy to draw. Refused: specs larger
 * than MAX_SPEC_BYTES, anything that loads or links (`url` data and images, `href`), `usermeta`, CSS `url()` values,
 * cursors other than keywords, the `graticule` generator and `sequence` generators of more than MAX_SEQUENCE_VALUES values.
 * Inline `values` and the spec's own `datasets` are data and stay unchecked. A spec without `data` reads the `table` dataset.
 */
export function checkSpec(spec: unknown): SpecCheck {
  if (!isRecord(spec)) return { ok: false, tooLarge: false, reason: "the spec is not a JSON object" };
  let text: string;
  try {
    text = JSON.stringify(spec);
  } catch {
    return { ok: false, tooLarge: false, reason: "the spec is not JSON" };
  }
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_SPEC_BYTES) return { ok: false, tooLarge: true, reason: `the spec has ${bytes} bytes, more than ${MAX_SPEC_BYTES}` };
  const copy = JSON.parse(text) as Record<string, unknown>;
  const reason = refusal(copy, 0, true);
  if (reason) return { ok: false, tooLarge: false, reason };
  if (!("data" in copy)) copy.data = { name: TABLE_DATA };
  return { ok: true, spec: copy };
}
