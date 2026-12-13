import type { ChartDataSets, Visualization } from "./models";
import { cellNumber } from "./vega-lite";

/** The region set of the countries. The other sets are the first-level subdivisions of a country, named by its ISO 3166-1 alpha-2 code, such as "DE". */
export const WORLD = "world";

/** The name of the dataset of a map's regions, which the widget supplies to the map's spec. */
export const MAP_DATA = "regions";

/** A region of a set: its id (ISO 3166-1 alpha-3 for countries, mostly ISO 3166-2 for subdivisions), its English and German names, and the keys of the names and codes it matches (see normalizeRegion). */
export type Region = [id: string, en: string, de: string, aliases: string[]];

/**
 * A region set as src/geodata holds it: the projection that draws it, the height of its map as a share of the width,
 * its regions and their shapes as TopoJSON (object `regions`, geometries by region id). Regions without a shape, such as
 * overseas departments, are matched but not drawn.
 */
export type RegionSet = {
  id: string;
  projection: Record<string, unknown>;
  aspect: number;
  regions: Region[];
  topology: { type: "Topology"; objects: { regions: { type: "GeometryCollection"; geometries: { id?: string | number }[] } }; arcs: unknown[]; transform?: unknown };
};

/** The `map` of a Map tab as the data block holds it (schemas/chart.schema.json). */
export type MapSettings = { regions?: string; column?: string; colors?: string[] };

/** The settings of a Map tab that the widget draws with: unknown or malformed values fall back to the defaults. */
export type MapView = { regions: string; column: string | undefined; colors: string[] | undefined };

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** The settings of a Map tab: `regions` "world" or a country code (any case), `column` a column label, `colors` two or three #rrggbb colors from low to high. Anything else takes the default: the countries, the first column, the theme's colors. */
export function mapView(viz: Pick<Visualization, "map"> | undefined): MapView {
  const settings: MapSettings = viz?.map && typeof viz.map === "object" && !Array.isArray(viz.map) ? viz.map : {};
  const regions = typeof settings.regions === "string" && /^[a-z]{2}$/i.test(settings.regions) ? settings.regions.toUpperCase() : WORLD;
  const column = typeof settings.column === "string" ? settings.column : undefined;
  const colors = Array.isArray(settings.colors) && (settings.colors.length === 2 || settings.colors.length === 3)
    && settings.colors.every((color) => typeof color === "string" && HEX_COLOR.test(color))
    ? settings.colors.map((color) => color.toLowerCase())
    : undefined;
  return { regions, column, colors };
}

/**
 * The key a region name or code is matched by: lower case, without combining marks, every run of characters other than
 * letters and digits one space, trimmed. "Baden-Württemberg" and "baden württemberg" match; the region sets also hold
 * the names without accents and with German umlauts written out ("Baden-Wuerttemberg"). scripts/geodata.mjs and the
 * edumix ingest service use the same rule.
 */
export function normalizeRegion(text: string): string {
  return String(text).toLowerCase().replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const indexes = new WeakMap<RegionSet, Map<string, Region>>();

/** The region of a set that a name or code names, or undefined. */
export function findRegion(set: RegionSet, name: string): Region | undefined {
  let index = indexes.get(set);
  if (!index) {
    index = new Map();
    for (const region of set.regions) for (const key of region[3]) index.set(key, region);
    indexes.set(set, index);
  }
  return index.get(normalizeRegion(name));
}

/** The name of a region in a language: German for de, else English. */
export function regionName(region: Region, lang: string): string {
  return /^de\b/i.test(lang) ? region[2] : region[1];
}

/** A row of the table as the map reads it: its name, the region it names (null for none, or for a region an earlier row named), and its cell in the map's column. */
export type MapRow = { row: number; name: string; region: Region | null; value: number | null; text: string };

/** What a map shows of the table: the rows, the column it colours by, and whether that column holds numbers (else its texts are categories). */
export type RegionMatch = { rows: MapRow[]; column: number; label: string; numeric: boolean };

/**
 * The rows of the table as regions of a set, valued by the column with the label `column` (the first column if none has
 * it). A row whose name names no region, or a region an earlier row named, is not on the map; rows without a name are
 * left out. The column counts as numbers unless the cell of a region holds text that does not read as one.
 */
export function matchRows(set: RegionSet, datasets: ChartDataSets, column?: string): RegionMatch {
  const labels = datasets?.labels ?? [];
  const index = column === undefined ? 0 : Math.max(0, labels.indexOf(column));
  const taken = new Set<string>();
  const rows: MapRow[] = [];
  let numeric = true;
  (datasets?.sets ?? []).forEach((entry, row) => {
    const name = String(entry?.name ?? "").trim();
    if (!name) return;
    const cell = entry.data?.[index];
    const text = cell === null || cell === undefined ? "" : String(cell).trim();
    const value = cellNumber(cell);
    let region: Region | null = findRegion(set, name) ?? null;
    if (region && taken.has(region[0])) region = null;
    if (region) taken.add(region[0]);
    if (region && text && value === null) numeric = false;
    rows.push({ row, name, region, value, text });
  });
  return { rows, column: index, label: String(labels[index] ?? ""), numeric };
}

/** A region as the map draws it: its GeoJSON feature with the row that names it. `shown` says whether it has a value to colour it by. */
export type MapFeature = {
  type: "Feature";
  id: string;
  geometry: unknown;
  properties: Record<string, never>;
  name: string;
  value: number | null;
  text: string;
  shown: boolean;
};

/** The regions of a set as features to draw, from the set's shapes as GeoJSON features with the region id as `id`: each with the name of the row that names it (else its own name in the language) and that row's value. */
export function mapFeatures(set: RegionSet, match: RegionMatch, shapes: { id?: unknown; geometry: unknown }[], lang: string): MapFeature[] {
  const rows = new Map<string, MapRow>();
  for (const row of match.rows) if (row.region) rows.set(row.region[0], row);
  const regions = new Map(set.regions.map((region) => [region[0], region]));
  const features: MapFeature[] = [];
  for (const shape of shapes) {
    const region = regions.get(String(shape.id));
    if (!region || !shape.geometry) continue;
    const row = rows.get(region[0]);
    const shown = !!row && (match.numeric ? row.value !== null : row.text !== "");
    features.push({ type: "Feature", id: region[0], geometry: shape.geometry, properties: {}, name: row?.name ?? regionName(region, lang), value: row?.value ?? null, text: row?.text ?? "", shown });
  }
  return features;
}

/** A color between white and a #rrggbb color: the low end of a map's default scale. Other colors give a light gray. */
function tint(color: string, share: number): string {
  if (!HEX_COLOR.test(color)) return "#eeeeee";
  const channel = (offset: number) => Math.round(255 - (255 - parseInt(color.slice(offset, offset + 2), 16)) * share).toString(16).padStart(2, "0");
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/** The fill of regions without a value. */
export const NO_DATA_COLOR = "#dddddd";

/**
 * The Vega-Lite spec of a map: the set's regions in its projection, gray without a value, coloured by the values of the
 * map's column on a sequential scale (numbers; `colors` gives its two or three stops, else from a tint of `accent` to
 * `accent`) or by category (text, in the order the table first names them), with a legend and the region and value as
 * tooltip. It reads the regions from the dataset MAP_DATA (mapFeatures).
 */
export function mapSpec(set: RegionSet, match: RegionMatch, options: { colors?: string[]; accent: string; height: number; regionTitle: string }): Record<string, unknown> {
  const title = match.label || null;
  const name = { field: "name", type: "nominal", title: options.regionTitle };
  let color: Record<string, unknown>;
  if (match.numeric) {
    const values = match.rows.filter((row) => row.region && row.value !== null).map((row) => row.value as number);
    const scale: Record<string, unknown> = options.colors ? { range: options.colors } : { range: [tint(options.accent, 0.12), options.accent] };
    if (options.colors?.length === 3 && values.length > 0) scale.domainMid = (Math.min(...values) + Math.max(...values)) / 2;
    scale.interpolate = "lab";
    color = { field: "value", type: "quantitative", title, scale };
  } else {
    const categories = [...new Set(match.rows.filter((row) => row.region && row.text).map((row) => row.text))];
    color = { field: "text", type: "nominal", title, scale: { domain: categories } };
  }
  const value = { field: color.field, type: color.type, title };
  const outline = { stroke: "#ffffff", strokeWidth: 0.5, aria: false };
  return {
    width: "container",
    height: options.height,
    data: { name: MAP_DATA },
    projection: { ...set.projection },
    layer: [
      { mark: { type: "geoshape", fill: NO_DATA_COLOR, ...outline }, encoding: { tooltip: [name] } },
      { transform: [{ filter: { field: "shown", equal: true } }], mark: { type: "geoshape", ...outline }, encoding: { color, tooltip: [name, value] } },
    ],
  };
}

/** The height of a map of a set at a width: the set's aspect, within 180 and 560 px. */
export function mapHeight(set: Pick<RegionSet, "aspect">, width: number): number {
  const aspect = Number.isFinite(set.aspect) && set.aspect > 0 ? set.aspect : 0.6;
  return Math.round(Math.min(560, Math.max(180, (width > 0 ? width : 600) * aspect)));
}
