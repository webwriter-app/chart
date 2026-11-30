import { str, type MsgFn } from "@lit/localize";
import type { ChartState, RegressionType } from "../model/models";
import { availableRegressions } from "./charts/chart-registry";
import { isLegacyScatterDatasets } from "../model/scatter-data";

/** The regression names that blocks of version 1 saved. */
const LEGACY_REGRESSIONS: Record<string, RegressionType> = {
  linear: "Linear Regression",
  quadratic: "Polynomial Regression",
  loess: "Local Regression",
};

/** The regression model of a saved name: the current names, those of version 1, and those with underscores for spaces that the model menu used to write. Other values stay as they are. */
function savedRegression(name: unknown): RegressionType | undefined {
  // Only a text names a model; a block written by hand may hold anything else, which falls back to the default.
  if (typeof name !== "string") return undefined;
  const spaced = name.replaceAll("_", " ");
  return LEGACY_REGRESSIONS[name] ?? availableRegressions.find((known) => known === spaced) ?? (name as RegressionType);
}

/** The state of a widget without a data block. The titles come from the catalog, so they follow the language. */
export function defaultChartState(msg: MsgFn): ChartState {
  return {
    teacherOptions: { showOptions: true, showData: true, showLockedOptions: true, changeData: true, changeOptions: true, addRemoveData: true },
    scatterDatasets: { title: msg("My scatter plot"), sets: [], selected: { axis: { x: "None", y: "None" }, dataset_indexes: [] } },
    regressionType: "none",
    scatterLines: [],
    visualizations: [{ id: "viz-1", name: msg(str`Chart ${1}`), selectedType: "Bar" }],
    activeVisualizationId: "viz-1",
    chart: { selectedType: "Bar", title: msg("My Chart"), datasets: { labels: [], sets: [] }, options: {}, optionsLocked: {}, optionDefinition: {} },
  };
}

/** The saved data block on top of the defaults. Missing keys of the teacher options and the chart fall back to the defaults. */
export function mergeChartState(defaults: ChartState, saved: Partial<ChartState>): ChartState {
  // Plot edits that were not applied do not outlive the page, whatever an older block says.
  const { hasPendingScatterChanges, ...authored } = saved;
  return {
    ...defaults,
    ...authored,
    regressionType: savedRegression(authored.regressionType) ?? defaults.regressionType,
    teacherOptions: { ...defaults.teacherOptions, ...authored.teacherOptions },
    chart: { ...defaults.chart, ...authored.chart },
  };
}

/** What a state writes to the data block: the key set of the saved block, minus the option definitions the code derives. */
export function authoredState(value: ChartState, saved: Partial<ChartState>): Partial<ChartState> {
  // Plot edits that were not applied yet and the scatter plot's datasets, which the code derives from the table, stay out of the block as well.
  const { chart: { optionDefinition, ...chart }, hasPendingScatterChanges, scatterDatasets, ...authored } = value;
  const next = { ...authored, chart } as Partial<ChartState>;
  // The points of a version 1 block stay until the scatter plot has moved them into the table, and go then.
  if (isLegacyScatterDatasets(scatterDatasets)) next.scatterDatasets = scatterDatasets;
  else if (isLegacyScatterDatasets(saved.scatterDatasets)) next.scatterDatasets = undefined;
  // An older block's copies of the derived keys go with the next change instead (staleKeys).
  const derived = new Set(["hasPendingScatterChanges", "scatterDatasets"]);
  const removed = Object.fromEntries(Object.keys(saved).filter((key) => !(key in next) && !derived.has(key)).map((key) => [key, undefined]));
  return { ...removed, ...next };
}

/** The keys of an older block that the widget derives or ignores: unapplied plot edits and derived scatter datasets. Removing them is left to the next change, so that reading a block never writes it. */
export function staleKeys(saved: Partial<ChartState>): Partial<ChartState> {
  const stale: Partial<ChartState> = {};
  if ("hasPendingScatterChanges" in saved) stale.hasPendingScatterChanges = undefined;
  if ("scatterDatasets" in saved && !isLegacyScatterDatasets(saved.scatterDatasets)) stale.scatterDatasets = undefined;
  return stale;
}
