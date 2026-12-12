import { html, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { LitElementWw, computed, signal } from "@webwriter/lit";
import { Permissions } from "@webwriter/lit/permissions";
import { str, type MsgFn } from "@lit/localize";
import { localizer } from "@webwriter/lit/localize";
import { jsonData } from "@webwriter/lit/data";
import { Shortcuts } from "@webwriter/lit/shortcuts";
import { sourceLocale, targetLocales } from "../../localization/generated/locale-codes";

// Components
import { DatasetInput } from "../components/dataset-input";
import { ChartSettingsPanel } from "../components/chart-settings-panel";
import { commitRename, renderChartTabs, SCATTER_TAB_ID, startRename } from "../components/chart-tabs";
import { renderChartPanel, renderDataPanel } from "../components/chart-panels";
import { OptionSelect } from "../components/controls/option-select";
import { watchPrint } from "../components/chart-print";
import { authoredState, defaultChartState, mergeChartState, staleKeys } from "../components/chart-defaults";
import { exportCsv, exportPng, importCsv, importXlsx, loadTable, stateTable, toTable, defaultNames, XLSX_TYPE } from "../components/chart-exchange";
import { isDataTable, tableToData, type DataTable, type ImportedData } from "../model/dataset-exchange";

// Shoelace Components & Styles
import style from "../components/webwriter-chart.styles";
import "@shoelace-style/shoelace/dist/themes/light.css";
import SlSwitch from "@shoelace-style/shoelace/dist/components/switch/switch.component.js";
import SlButton from "@shoelace-style/shoelace/dist/components/button/button.component.js";
import SlCheckbox from "@shoelace-style/shoelace/dist/components/checkbox/checkbox.component.js";
import SlAlert from "@shoelace-style/shoelace/dist/components/alert/alert.component.js";
import SlIconButton from "@shoelace-style/shoelace/dist/components/icon-button/icon-button.component.js";
import SlTooltip from "@shoelace-style/shoelace/dist/components/tooltip/tooltip.component.js";
import SlTabGroup from "@shoelace-style/shoelace/dist/components/tab-group/tab-group.component.js";
import SlTab from "@shoelace-style/shoelace/dist/components/tab/tab.component.js";
import SlSelect from "@shoelace-style/shoelace/dist/components/select/select.component.js";
import SlOption from "@shoelace-style/shoelace/dist/components/option/option.component.js";

import SlIcon from "@shoelace-style/shoelace/dist/components/icon/icon.component.js";

// Charts & types
import { getOptionsDefinition, normalizeChartType } from "../components/charts/chart-registry";
import type { ChartType } from "../components/charts/chart-registry";
import { BarChart } from "../components/charts/bar-chart";
import { DoughnutChart } from "../components/charts/doughnut-chart";
import { PieChart } from "../components/charts/pie-chart";
import { LineChart } from "../components/charts/line-chart";
import { PolarChart } from "../components/charts/polar-area-chart";
import { RadarChart } from "../components/charts/radar-chart";
import { ScatterChartJs } from "../components/charts/scatter-chart";
import { VegaLiteChart } from "../components/charts/vega-lite-chart";
import { VegaLiteEditor } from "../components/charts/vega-lite-editor";
import { MapChart } from "../components/charts/map-chart";
import { starterSpec } from "../model/vega-lite";
import { mapView, matchRows, regionName, WORLD, type MapSettings } from "../model/regions";
import { loadRegionSet } from "../geodata/index";
import { getDistributedColor } from "../model/dataset-table";
import type { ChartState, OptionDefinitions, OptionValues, Visualization } from "../model/models";
import {
  deriveFixedScatterDatasets,
  migrateLegacyScatterDatasets,
  normalizeColumnIndexesInput,
  normalizeColumnsInput,
} from "../model/scatter-data";

declare global {
  interface HTMLElementTagNameMap {
    "webwriter-chart": WebwriterChart;
  }
}

/**
 * Shows one small table as charts that learners read, switch and explore: a Data tab, a Scatter plot with regression models and drawn lines, and chart tabs of the types Bar, Line, Pie, Doughnut, Polar Area, Radar, Map, which colours countries or the states and provinces of a country by a column, and Vega-Lite, whose spec can draw the table as nearly any chart (stacked, horizontal or combined bars, areas, a second value axis, bubbles, stock charts, histograms, box plots). Use it to compare chart types for the same data or to analyse how two number columns relate. It does not check answers: put tasks in the surrounding text.
 *
 * All content is one child `<script type="application/json" slot="data">`: the table in `chart.datasets`, the chart tabs in `visualizations`, learner permissions in `teacherOptions`. Without `showchart` the Data tab opens.
 *
 * @data {schemas/chart.schema.json} - The table, the chart tabs, the Scatter plot's model and lines, and what learners may change.
 * @part frame - The bordered box around the tabs and the active panel.
 * @part chart - The area that holds the chart.
 * @cssprop --ww-text-color - Text color of the widget and of the chart labels and legend.
 * @cssprop --ww-font-family - Font of the widget and of the chart labels and legend.
 * @cssprop --ww-theme-accent-1 - First chart palette color and the color of the active tab; `--ww-theme-accent-2` to `--ww-theme-accent-7` replace the next palette colors. Bar and line charts with `xAxisIndex` -2 and the scatter plot use the rows' own `color` instead.
 * @fires focus - A bubbling `focus` event when the frame is clicked.
 */
@customElement("webwriter-chart")
export class WebwriterChart extends LitElementWw {
  static styles = style;

  static scopedElements = {
    "sl-button": SlButton,
    "sl-switch": SlSwitch,
    "sl-checkbox": SlCheckbox,
    "sl-icon-button": SlIconButton,
    "sl-tooltip": SlTooltip,
    "wwci-dataset-input": DatasetInput,
    "wwci-chart-settings": ChartSettingsPanel,
    "bar-chart": BarChart,
    "doughnut-chart": DoughnutChart,
    "line-chart": LineChart,
    "pie-chart": PieChart,
    "polar-chart": PolarChart,
    "radar-chart": RadarChart,
    "scatter-chart-js": ScatterChartJs,
    "vega-lite-chart": VegaLiteChart,
    "vega-lite-editor": VegaLiteEditor,
    "map-chart": MapChart,
    "sl-tab-group": SlTabGroup,
    "sl-tab": SlTab,
    "sl-alert": SlAlert,
    "sl-select": SlSelect,
    "sl-option": SlOption,
    "wwci-select": OptionSelect,
    "sl-icon": SlIcon,
  };

  static convertFrom = { table: loadTable, ".csv": importCsv, "text/csv": importCsv, ".xlsx": importXlsx, [XLSX_TYPE]: importXlsx };
  static convertTo = { table: toTable, "text/csv": exportCsv, "image/png": exportPng };

  static signals = {
    /** The shown table: the title and column names as `columns`, then a row per set with its name and cells. Null while the table is empty. */
    table: { shape: "table", label: "Chart data" },
  };

  static effects = {
    /** Shows another widget's table, such as `#sim[history]`, in place of the saved one while connected: its first column holds the row names, the others become the columns. The saved table returns when the source goes. A table with fewer than two columns or no row is ignored. */
    "data-from": {
      label: "Chart data from",
      accepts: ["table"],
      connect(this: WebwriterChart, source: { get(): unknown }, lifetime: AbortSignal) {
        this.#source.set(source);
        lifetime.addEventListener("abort", () => this.#source.set(null), { once: true });
      },
    },
  };

  // The editor reads an effect label as text and does not call a function, so the instance gives the label in its language.
  /** @internal */
  get effects() {
    return { "data-from": { ...WebwriterChart.effects["data-from"], label: this.msg("Chart data from") } };
  }

  // The Delete key removes the selection of the scatter plot; the action stays out of the drawer.
  static override actions = {
    configureChart: { label: (widget: { msg: MsgFn }) => widget.msg("Chart settings") },
    clearChartData: {
      label: (widget: { msg: MsgFn }) => widget.msg("Clear Data"),
      confirm: (widget: { msg: MsgFn }) => widget.msg("Remove all data from the chart?"),
      intent: "danger" as const,
    },
    deleteSelection: { hidden: true, shortcut: ["Delete", "Backspace"] },
  };

  localize = localizer(this, {
    sourceLocale,
    targetLocales,
    prefer: { zh: "zh-Hans", no: "nb", pt: "pt-PT", sr: "sr-Cyrl", "sr-ijekavsk": "sr-Cyrl", cnr: "sr-Latn" },
    load: (locale) => import(`../../localization/generated/${locale}.ts`),
    drawer: true,
  });
  readonly msg = this.localize.msg;

  readonly #permissions = new Permissions(this);

  readonly #shortcuts = new Shortcuts(this);

  #lifetime?: AbortController;

  readonly #data = jsonData<Partial<ChartState>>(this, {
    defaults: {},
    changed: () => this.requestUpdate("sharedState", this.#merged?.state),
  });
  #merged?: { source: object; locale: string; linked: DataTable | null; state: ChartState };
  readonly #source = signal<{ get(): unknown } | null>(null);
  readonly #table = signal<DataTable | null>(null);

  /** @internal The readable signals that `static signals` declares. */
  signals = { table: computed(() => this.#table.get()) };

  /** Opens the tab named by `activeVisualizationId` in the data block instead of the Data tab. Follows the reader's tab. */
  @property({ type: Boolean, attribute: true, reflect: true }) accessor showChart: boolean = false;
  /** Set by the widget while the Data tab is open; markup cannot turn it off. Use `showchart` instead. */
  @property({ type: Boolean, attribute: true, reflect: true }) accessor showData: boolean = true;

  /** Zero-based index of the column in `chart.datasets.labels` that the Scatter plot puts on the x axis, such as `0`; the column should hold numbers. An index outside the columns means 0. */
  @property({ type: Number, attribute: "scatter-x", reflect: true })
  accessor scatterXAxis: number = 0;

  /** Zero-based index of the column on the y axis of the Scatter plot, such as `1`; it must differ from `scatter-x`. An equal or outside index means column 1, or 0 when `scatter-x` is not 0. */
  @property({ type: Number, attribute: "scatter-y", reflect: true })
  accessor scatterYAxis: number = 1;

  @state() accessor dataTabName = "Data";
  @state() accessor scatterplotTabName = "Scatter plot";
  @state() accessor editingVisualizationId: string | null = null;
  @state() accessor editingVisualizationName = "";
  /** @internal Whether the spec editor of Vega-Lite tabs is open. */
  @state() accessor specEditorOpen = false;

  /** The whole state: the data block merged over the defaults, with the table of a connected `data-from` source in place of the saved one. Setting it writes the data block (never the linked table). */
  get sharedState(): ChartState {
    const saved = this.#data.get();
    // Without a data block the defaults carry localized titles, so they follow the language.
    const locale = Object.keys(saved).length === 0 ? this.localize.getLocale() : "";
    const linked = this.#linkedTable();
    if (this.#merged?.source !== saved || this.#merged.locale !== locale || this.#merged.linked !== linked) {
      // Unapplied plot edits are kept only here, not in the block.
      const pending = this.#merged?.state.hasPendingScatterChanges ? { hasPendingScatterChanges: true } : {};
      const merged = { ...mergeChartState(defaultChartState(this.msg), saved), ...pending };
      const data = linked && tableToData(linked, defaultNames(this));
      this.#merged = {
        source: saved, locale, linked,
        state: data ? { ...merged, chart: { ...merged.chart, datasets: { labels: data.labels, sets: data.sets } } } : merged,
      };
    }
    return this.#merged.state;
  }

  set sharedState(value: ChartState) {
    const previous = this.#merged?.state;
    const linked = this.#linkedTable();
    // Linked data is shown, not saved: the table edits of this state do not reach the data block.
    const saved = this.#data.get() as Partial<ChartState>;
    const kept = linked ? { ...value, chart: { ...value.chart, datasets: saved.chart?.datasets ?? { labels: [], sets: [] } } } : value;
    this.#data.set(authoredState(kept, saved), { force: this.#data.invalid });
    // The value object changes only with a real change: keys that older versions saved and the code now derives go with it.
    if (this.#data.get() !== saved) this.#data.set(staleKeys(saved));
    const next = this.#data.get();
    this.#merged = { source: next, locale: Object.keys(next).length === 0 ? this.localize.getLocale() : "", linked, state: value };
    this.requestUpdate("sharedState", previous);
  }

  /** Whether the data comes from a connected widget (the `data-from` attribute). */
  get dataLinked() {
    return this.#linkedTable() !== null;
  }

  #linkedTable() {
    const value = this.#source.get()?.get();
    return isDataTable(value) && value.columns.length > 1 && value.rows.length > 0 ? value : null;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate("sharedState", undefined);
    this.addEventListener("wwci-state-change", this.onStateChange as EventListener);
    this.#lifetime = new AbortController();
    watchPrint(this, this.#lifetime.signal);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("wwci-state-change", this.onStateChange as EventListener);
    this.#lifetime?.abort();
    this.#lifetime = undefined;
  }

  protected override async scheduleUpdate(): Promise<unknown> {
    await new Promise<void>(res => requestAnimationFrame(() => res()));
    return super.scheduleUpdate();
  }

  protected firstUpdated(): void {
    this.tabIndex = -1;
  }

  protected override willUpdate(_changed: PropertyValues): void {
    super.willUpdate(_changed);

    if (this.showChart && this.showData) this.showData = false;

    const activeId = this.sharedState.activeVisualizationId;
    const vizs = this.sharedState.visualizations ?? [];
    if (
      activeId !== SCATTER_TAB_ID &&
      vizs.length > 0 &&
      !vizs.some((v) => v.id === activeId)
    ) {
      this.sharedState = { ...this.sharedState, activeVisualizationId: vizs[0].id };
    }

    if (
      _changed.has("sharedState") &&
      this.sharedState.activeVisualizationId === SCATTER_TAB_ID
    ) {
      const migrated = migrateLegacyScatterDatasets(this.sharedState);
      if (migrated) {
        this.sharedState = {
          ...this.sharedState,
          chart: { ...this.sharedState.chart, title: migrated.title, datasets: migrated.datasets },
        };
        this.scatterXAxis = migrated.xAxisIndex;
        this.scatterYAxis = migrated.yAxisIndex;
      }
    }
  }

  protected override updated(changedProperties: PropertyValues): void {
    super.updated(changedProperties);
    if (!changedProperties.has("sharedState")) return;
    const table = stateTable(this.sharedState);
    if (JSON.stringify(table) !== JSON.stringify(this.#table.get())) this.#table.set(table);
    if (this.sharedState.activeVisualizationId === SCATTER_TAB_ID && !this.dataLinked) {
      this.syncFixedScatterplotFromChartData();
    }
    const labels = this.sharedState.chart.datasets.labels ?? [];
    if (labels.length === 0) return;
    let xi = Number.isFinite(this.scatterXAxis) ? this.scatterXAxis : 0;
    let yi = Number.isFinite(this.scatterYAxis) ? this.scatterYAxis : 1;
    if (xi < 0 || xi >= labels.length) xi = 0;
    if (yi < 0 || yi >= labels.length || yi === xi) yi = xi === 0 ? 1 : 0;
    if (yi >= labels.length) yi = xi;
    if (xi !== this.scatterXAxis) this.scatterXAxis = xi;
    if (yi !== this.scatterYAxis) this.scatterYAxis = yi;
  }

  #scatter() {
    return this.renderRoot?.querySelector<ScatterChartJs>("scatter-chart-js") ?? null;
  }

  /** Deletes the selected point or line of the scatter plot (the action of the Delete and Backspace keys). Returns false, declining the key, unless the plot holds the focus and a selection. */
  deleteSelection() {
    const scatter = this.#scatter();
    if (!scatter?.hasSelection || !scatter.matches(":focus-within")) return false;
    scatter.deleteSelection();
  }

  /** Moves the edits made in the scatter plot into the data table; for learners only while `teacherOptions` allows `changeData` and `addRemoveData`. */
  applyScatterChanges() {
    if (this.mayApplyPlotEdits) this.#scatter()?.applyToData();
  }

  /** @internal Whether rows may be added and deleted: always while editing, for learners with `addRemoveData`. */
  get mayAddRemoveRows() {
    return this.#permissions.editing || !!this.sharedState.teacherOptions.addRemoveData;
  }

  /** @internal Whether plot edits may reach the table, which can change values and add or delete rows: always while editing, for learners with `changeData` and `addRemoveData`. */
  get mayApplyPlotEdits() {
    const { changeData, addRemoveData } = this.sharedState.teacherOptions;
    return this.#permissions.editing || (!!changeData && !!addRemoveData);
  }

  /** Opens the chart settings dialog with the options of the active tab; on a Vega-Lite tab, the editor of its spec; on a Map tab, the choice of its regions. */
  configureChart() {
    if (this.#activeViz()?.selectedType === "Map") {
      this.renderRoot.querySelector(".select-regions")?.shadowRoot?.querySelector<HTMLElement>("sl-select")?.focus();
      return;
    }
    if (this.#activeViz()?.selectedType === "Vega-Lite") {
      this.specEditorOpen = true;
      this.updateComplete.then(() => this.renderRoot.querySelector<VegaLiteEditor>("vega-lite-editor")?.focus());
      return;
    }
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>("#settings");
    if (dialog && !dialog.open) dialog.showModal();
  }

  /** @internal Opens or closes the spec editor of Vega-Lite tabs. */
  toggleSpecEditor() {
    this.specEditorOpen = !this.specEditorOpen;
  }

  #activeViz() {
    const { activeVisualizationId, visualizations } = this.sharedState;
    return activeVisualizationId === SCATTER_TAB_ID ? undefined : visualizations?.find((v) => v.id === activeVisualizationId);
  }

  /** @internal */
  normalizeColumns(value: unknown): string[] {
    return normalizeColumnsInput(value);
  }

  /** @internal */
  normalizeColumnIndexes(value: unknown, labels: string[]): number[] {
    return normalizeColumnIndexesInput(value, labels);
  }

  private syncFixedScatterplotFromChartData() {
    const nextScatterDatasets = deriveFixedScatterDatasets(this.sharedState, (index) => this.msg(str`Series ${index}`));
    if (JSON.stringify(nextScatterDatasets) !== JSON.stringify(this.sharedState.scatterDatasets)) {
      this.sharedState = { ...this.sharedState, scatterDatasets: nextScatterDatasets };
    }
  }

  private defaultOptions(definition: OptionDefinitions): OptionValues {
    return Object.fromEntries(Object.entries(definition).map(([key, def]) => [key, def.default]));
  }

  private refreshVisibleChart() {
    requestAnimationFrame(() => {
      const el = this.renderRoot.querySelector(
        "bar-chart, line-chart, pie-chart, doughnut-chart, polar-chart, radar-chart, vega-lite-chart, map-chart"
      ) as { refreshChart?: () => void } | null;
      el?.refreshChart?.();
    });
  }

  /** @internal */
  onStateChange = (e: CustomEvent) => {
    if (!e.detail || !e.detail.state) return;
    const incoming = e.detail.state;
    let nextState = { ...this.sharedState, ...incoming };

    if (incoming.chart?.options) {
      const activeVizId = this.sharedState.activeVisualizationId;
      const isScatter = activeVizId === SCATTER_TAB_ID;
      if (!isScatter) {
        nextState = {
          ...nextState,
          visualizations: (nextState.visualizations ?? []).map((v: Visualization) =>
            v.id === activeVizId ? { ...v, options: nextState.chart.options } : v
          ),
        };
      }
    }

    this.sharedState = nextState;
    e.stopPropagation();
  };

  /** @internal */
  handleTabShow(e: CustomEvent) {
    const panelId = e.detail.name;
    if (panelId === "data") {
      this.showData = true;
      this.showChart = false;
    } else if (panelId === SCATTER_TAB_ID) {
      this.showData = false;
      this.showChart = true;
      const optDef = getOptionsDefinition("Scatter plot");
      // Merge existing option values with defaults so toggles reflect correct initial state
      const options = Object.entries(optDef).reduce((acc: OptionValues, [key, def]) => {
        acc[key] = this.sharedState.chart.options?.[key] !== undefined
          ? this.sharedState.chart.options[key]
          : def.default;
        return acc;
      }, {});
      this.sharedState = {
        ...this.sharedState,
        activeVisualizationId: SCATTER_TAB_ID,
        chart: {
          ...this.sharedState.chart,
          selectedType: "Scatter plot",
          optionDefinition: optDef,
          options,
        },
      };
      this.requestUpdate();
    } else {
      this.showData = false;
      this.showChart = true;
      this.switchVisualization(panelId);
      this.refreshVisibleChart();
    }
    requestAnimationFrame(() => window.getSelection()?.empty());
  }

  /** @internal */
  handleTabClose(e: CustomEvent) {
    const panelId = (e.target as HTMLElement).getAttribute("panel");
    if (panelId) this.removeVisualization(panelId);
  }

  /** Adds a chart tab (a pie chart named "Chart n") and opens it. */
  addVisualization() {
    const vizs = this.sharedState.visualizations ?? [];
    const id = `viz-${Date.now()}`;
    const defaultType: ChartType = "Pie";
    const optDef = getOptionsDefinition(defaultType);
    const defaultOptions = this.defaultOptions(optDef);
    const newViz: Visualization = { id, name: this.msg(str`Chart ${vizs.length + 1}`), selectedType: defaultType, options: defaultOptions };
    this.sharedState = {
      ...this.sharedState,
      visualizations: [...vizs, newViz],
      activeVisualizationId: id,
    };
    this.showData = false;
    this.showChart = true;
    this.requestUpdate();
  }

  /** Removes the chart tab with this id; the last remaining chart tab is kept. */
  removeVisualization(id: string) {
    const vizs = this.sharedState.visualizations ?? [];
    if (vizs.length <= 1) return;
    const updated = vizs.filter((v) => v.id !== id);
    const activeId =
      this.sharedState.activeVisualizationId === id
        ? updated[updated.length - 1].id
        : this.sharedState.activeVisualizationId;
    this.sharedState = { ...this.sharedState, visualizations: updated, activeVisualizationId: activeId };
    if (updated.length === 0) {
      this.showData = true;
      this.showChart = false;
    }
    this.requestUpdate();
  }

  /** Opens the chart tab with this id and loads its saved options. */
  switchVisualization(id: string) {
    const viz = this.sharedState.visualizations.find((v) => v.id === id);
    const selectedType = normalizeChartType(viz?.selectedType ?? this.sharedState.chart.selectedType ?? "Bar");
    const optionDefinition = getOptionsDefinition(selectedType);
    // Restore this tab's saved options, falling back to chart-type defaults
    const options = viz?.options ?? this.defaultOptions(optionDefinition);
    this.sharedState = {
      ...this.sharedState,
      activeVisualizationId: id,
      chart: { ...this.sharedState.chart, selectedType, optionDefinition, options },
    };
    this.requestUpdate();
  }

  /** Changes the chart type of a tab and resets its options to the defaults of that type. A tab that becomes Vega-Lite keeps the spec it had, or gets one that draws the table as grouped bars; a tab that becomes a Map keeps its map settings, or shows the countries. */
  changeVizType(id: string, newType: ChartType) {
    const optionDefinition = getOptionsDefinition(newType);
    const defaultOptions = this.defaultOptions(optionDefinition);
    const updated: Visualization[] = (this.sharedState.visualizations ?? []).map((v) => {
      if (v.id !== id) return v;
      const spec = newType === "Vega-Lite" && !v.spec ? { spec: starterSpec() } : {};
      const map = newType === "Map" && !v.map ? { map: { regions: WORLD } } : {};
      return { ...v, selectedType: newType, options: defaultOptions, ...spec, ...map };
    });
    this.sharedState = {
      ...this.sharedState,
      visualizations: updated,
      chart: { ...this.sharedState.chart, selectedType: newType, optionDefinition, options: defaultOptions },
    };
    this.requestUpdate();
  }

  /** Changes fields of one visualization. */
  private patchViz(id: string, patch: Partial<Visualization>) {
    const updated: Visualization[] = (this.sharedState.visualizations ?? []).map((v) => (v.id === id ? { ...v, ...patch } : v));
    this.sharedState = { ...this.sharedState, visualizations: updated };
    this.requestUpdate();
  }

  /** @internal */
  changeVizColumns(id: string, columns: unknown) {
    this.patchViz(id, { visibleColumns: this.normalizeColumns(columns) });
  }

  /** Sets what a tab puts on the x axis: -1 the row names, -2 the column names, 0 or more the values of that column. Clears the tab's series and category filters. */
  changeVizXAxis(id: string, xIdx: number) {
    this.patchViz(id, { xAxisIndex: xIdx, yColumns: [], xCategories: [] });
  }

  /** Limits a bar, line, pie or doughnut tab to the series with these names; an empty list shows all. */
  changeVizYColumns(id: string, columns: string[]) {
    this.patchViz(id, { yColumns: columns });
  }

  /** Limits a tab to these column names: the spokes of a radar chart, or the x labels when the tab puts the column names on the x axis (-2). An empty list shows all. */
  changeVizXCategories(id: string, categories: string[]) {
    this.patchViz(id, { xCategories: categories });
  }

  /** Sets the Vega-Lite spec of a tab (a JSON object, see the data block's `spec`). */
  changeVizSpec(id: string, spec: Record<string, unknown>) {
    this.patchViz(id, { spec });
  }

  /** Changes the map settings of a tab (see the data block's `map`), such as `{"regions": "DE"}` or `{"column": "Population"}`; other settings stay. */
  changeVizMap(id: string, patch: MapSettings) {
    const viz = (this.sharedState.visualizations ?? []).find((v) => v.id === id);
    if (viz) this.patchViz(id, { map: { ...viz.map, ...patch } });
  }

  /** Adds a row for each region of a Map tab's region set that no row names yet, named in the widget's language and with empty cells; rows that name no region stay. Resolves when the rows are in. */
  async addMapRegions(id: string) {
    const viz = (this.sharedState.visualizations ?? []).find((v) => v.id === id);
    const set = viz && (await loadRegionSet(mapView(viz).regions));
    if (!set || this.dataLinked) return;
    const { labels, sets } = this.sharedState.chart.datasets;
    const named = new Set(matchRows(set, { labels, sets }).rows.flatMap((row) => (row.region ? [row.region[0]] : [])));
    const drawn = new Set(set.topology.objects.regions.geometries.map((geometry) => String(geometry.id)));
    const locale = this.localize.getLocale();
    const names = set.regions.filter((region) => drawn.has(region[0]) && !named.has(region[0])).map((region) => regionName(region, locale)).sort((a, b) => a.localeCompare(b, locale));
    if (names.length === 0) return;
    const added = names.map((name, index) => {
      const color = getDistributedColor(sets.length + index);
      return { name, color, colors: labels.map(() => color), data: labels.map(() => null as unknown as number) };
    });
    this.sharedState = { ...this.sharedState, chart: { ...this.sharedState.chart, datasets: { labels, sets: [...sets, ...added] } } };
    this.requestUpdate();
  }

  /** Sets the unit that a polar area chart appends to its outermost scale tick. */
  changeVizScaleLabel(id: string, label: string) {
    this.patchViz(id, { scaleLabel: label });
  }

  /** Removes all rows and columns of the table. */
  clearChartData() {
    this.sharedState = {
      ...this.sharedState,
      chart: { ...this.sharedState.chart, datasets: { labels: [], sets: [] } },
    };
    this.requestUpdate();
  }

  /** Sets one option of the scatter plot in `chart.options`, such as `showCorrelation`, and redraws it at once. */
  setScatterOption(key: string, value: string | number | boolean) {
    this.sharedState = {
      ...this.sharedState,
      chart: {
        ...this.sharedState.chart,
        options: { ...this.sharedState.chart.options, [key]: value },
      },
    };
  }

  /** @internal */
  startInlineTabRename(e: Event, id: string) {
    startRename(this, e, id);
  }

  /** @internal */
  commitInlineTabRename(nextNameOverride?: string) {
    commitRename(this, nextNameOverride);
  }

  /** @internal */
  cancelInlineTabRename() {
    this.editingVisualizationId = null;
    this.editingVisualizationName = "";
    this.requestUpdate();
  }

  /** @internal */
  handleInlineTabRenameKeydown(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      const nextName = (e.currentTarget as HTMLElement).textContent ?? "";
      this.commitInlineTabRename(nextName);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      this.cancelInlineTabRename();
    }
  }

  /** @internal */
  handleTabKeydownWhileEditing(e: KeyboardEvent, id: string) {
    if (this.editingVisualizationId === id) e.stopPropagation();
  }

  render() {
    const state = this.sharedState;
    const isScatterTab = state.activeVisualizationId === SCATTER_TAB_ID;
    const activeViz = isScatterTab
      ? undefined
      : state.visualizations?.find((v) => v.id === state.activeVisualizationId) ?? state.visualizations?.[0];

    if (isScatterTab) {
      state.chart.selectedType = "Scatter plot";
    } else if (activeViz) {
      state.chart.selectedType = normalizeChartType(activeViz.selectedType);
    } else {
      state.chart.selectedType = normalizeChartType(state.chart.selectedType ?? "Bar");
    }

    state.chart.optionDefinition = getOptionsDefinition(state.chart.selectedType);

    const editing = this.#permissions.editing;
    const canChangeOptions = editing || state.teacherOptions.changeOptions;
    const canAddRemoveData = editing || state.teacherOptions.addRemoveData;
    const hasChartData = (state.chart.datasets.labels?.length ?? 0) > 0;
    const showDataPanel = this.showData && (editing || state.teacherOptions.showData);
    return html`
      <dialog id="settings" aria-label=${this.msg("Chart settings")}>
        <form method="dialog"><button>${this.msg("Close")}</button></form>
        <div id="settings-wrapper">
          <wwci-chart-settings
            class="chart-settings-host"
            .sharedState=${state}
            .lang=${this.lang}
            @wwci-state-change=${this.onStateChange}
          ></wwci-chart-settings>
        </div>
      </dialog>

      <div
        id="main"
        part="frame"
        @selectstart=${(e: Event) => e.stopPropagation()}
        @dragstart=${(e: Event) => e.stopPropagation()}
        @click=${() => this.dispatchEvent(new FocusEvent("focus", { bubbles: true }))}
      >
        ${renderChartTabs(this, isScatterTab)}
        ${renderDataPanel(this, showDataPanel, canAddRemoveData, hasChartData)}
        ${renderChartPanel(this, !showDataPanel, activeViz, isScatterTab, canChangeOptions, editing, hasChartData)}
      </div>
    `;
  }
}
