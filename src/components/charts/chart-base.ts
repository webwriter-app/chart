import { html, css, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { converter } from "../../model/chart-options";
import type { ChartDataSets, OptionDefinitions, OptionValues } from "../../model/models";
import { htmlLegendStyles } from "./html-legend";
import { StateComponent } from "../stateful-component";
import type { ChartHelper } from "./chart-helpers";
import { themedPalette } from "../theme";

export class GenericChart<
  T extends OptionDefinitions
> extends StateComponent {
  static styles = [
    css`
      :host {
        display: block;
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
      }
      .chart-shell {
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100%;
        min-height: 0;
      }
      .canvas-wrap {
        position: relative;
        flex: 1 1 0;
        min-height: 0;
        min-width: 0;
      }
    `,
    htmlLegendStyles,
  ];
  
  @property({ type: Array, converter })
  accessor datasets: ChartDataSets = { labels: [], sets: [] };

  @property({ type: String })
  accessor label = "";

  @property({ type: Boolean, converter })
  accessor hide_excat_values: boolean = false;

  @property({ type: Object, converter })
  accessor optionsDefinition: T = {} as T;

  @property({ type: Number })
  accessor xAxisIndex: number = -1;

  @property({ type: Array, converter })
  accessor yColumns: string[] = [];

  @property({ type: Array, converter })
  accessor xCategories: string[] = [];

  @property({ type: String })
  accessor scaleLabel: string = "";
  
  @state()
  accessor chartHelper: ChartHelper | undefined;

  /** The series colors: the base palette with the first entries replaced by the document's accent colors. */
  protected palette(base: readonly string[]): string[] {
    return themedPalette(this, base);
  }

  protected transformByXAxis(): {
    xLabels: string[];
    columns: Array<{ label: string; data: number[]; colIdx: number; color?: string; colors?: string[] }>;
  } {
    const { labels, sets } = this.datasets ?? {};
    if (!labels?.length || !sets?.length) return { xLabels: [], columns: [] };

    let xLabels: string[];
    let columns: Array<{ label: string; data: number[]; colIdx: number; color?: string; colors?: string[] }>;

    const normLabel = (s: string) => s.replace(/_/g, " ").trim();

    if (this.xAxisIndex === -2) {
      xLabels = labels.map(normLabel);
      columns = sets.map((set, i) => ({
        label: set.name,
        data: labels.map((_, j) => Number(set.data[j]) || 0),
        colIdx: i,
        color: set.color,
        colors: set.colors as string[],
      }));
    } else if (this.xAxisIndex < 0) {
      xLabels = sets.map((set) => set.name);
      columns = labels.map((label, colIdx) => ({
        label: normLabel(label),
        data: sets.map((set) => Number(set.data[colIdx]) || 0),
        colIdx,
      }));
    } else {
      const xIdx = Math.max(0, Math.min(this.xAxisIndex, labels.length - 1));
      xLabels = sets.map((set) => String(set.data[xIdx]));
      const yColIndexes = Array.from({ length: labels.length }, (_, i) => i).filter((i) => i !== xIdx);
      columns = yColIndexes.map((colIdx) => ({
        label: normLabel(labels[colIdx]),
        data: sets.map((set) => Number(set.data[colIdx]) || 0),
        colIdx,
      }));
    }

    if (this.yColumns?.length) {
      // Normalize underscores→spaces (WebWriter attribute serialization corrupts spaces)
      const norm = (s: string) => s.replace(/_/g, " ").trim();
      const yNorm = this.yColumns.map(norm);
      columns = columns.filter((col) => yNorm.includes(norm(col.label)));
    }

    // Deduplicate xLabels: merge rows with the same label (case-insensitive), summing values
    if (xLabels.length > 0) {
      const keyIdx = new Map<string, number>();
      const uniqueLabels: string[] = [];
      const mergedData: number[][] = columns.map(() => []);
      xLabels.forEach((label, i) => {
        const key = label.toLowerCase().trim();
        if (!keyIdx.has(key)) {
          keyIdx.set(key, uniqueLabels.length);
          uniqueLabels.push(label);
          columns.forEach((_, ci) => { mergedData[ci].push(0); });
        }
        const j = keyIdx.get(key)!;
        columns.forEach((col, ci) => { mergedData[ci][j] += col.data[i] ?? 0; });
      });
      if (uniqueLabels.length < xLabels.length) {
        xLabels = uniqueLabels;
        columns = columns.map((col, ci) => ({ ...col, data: mergedData[ci] }));
      }
    }

    if (this.xCategories?.length) {
      const norm = (s: string) => s.replace(/_/g, " ").trim();
      const catNorm = this.xCategories.map(norm);
      const keepIdxs = xLabels.reduce((acc: number[], label, i) => {
        if (catNorm.includes(norm(label))) acc.push(i);
        return acc;
      }, []);
      xLabels = keepIdxs.map((i) => xLabels[i]);
      columns = columns.map((col) => ({
        ...col,
        data: keepIdxs.map((i) => col.data[i]),
      }));
    }

    return { xLabels, columns };
  }

  // Subclasses override this to declare their chart options. The base class
  // handles merging defaults into sharedState on connectedCallback.
  protected getOptionDefinition(): OptionDefinitions {
    return {};
  }

  #connection?: AbortController;

  protected createChart() {}

  protected themeChanged() {
    this.chartHelper?.applyTheme(this);
    // Each chart also derives its series colors in updated().
    this.requestUpdate();
  }

  protected firstUpdated() {
    if (this.isConnected) this.createChart();
  }

  disconnectedCallback() {
    this.#connection?.abort();
    this.chartHelper?.destroy();
    this.chartHelper = undefined;
    super.disconnectedCallback();
  }

  connectedCallback() {
    super.connectedCallback();
    this.#connection = new AbortController();
    this.ownerDocument.addEventListener("ww-themechange", () => this.themeChanged(), {
      signal: this.#connection.signal,
    });
    if (this.hasUpdated) this.createChart();
    if (!this.sharedState?.chart) return;
    const optDef = this.getOptionDefinition();
    if (Object.keys(optDef).length === 0) return;
    this.sharedState.chart.optionDefinition = optDef;
    this.sharedState.chart.options = Object.entries(optDef).reduce(
      (acc: OptionValues, [key, value]) => {
        acc[key] = this.sharedState.chart.options?.[key] ?? value.default;
        return acc;
      },
      {}
    );
    this.requestUpdate();
  }

  /** Re-measure and redraw the Chart.js instance. Called by the root widget
   *  when this chart's tab becomes visible: updates that happened while the
   *  panel was display:none ran against a 0×0 canvas and need a layout pass. */
  refreshChart() {
    const chart = this.chartHelper?.chart;
    if (!chart) return;
    chart.resize();
    chart.update("none");
  }

  render() {
    return html`
      <div class="chart-shell">
        <div class="canvas-wrap"><canvas id="chart-canvas" role="img" aria-label=${this.label || nothing}></canvas></div>
        <div id="html-legend" class="html-legend-container"></div>
      </div>
    `;
  }
}
