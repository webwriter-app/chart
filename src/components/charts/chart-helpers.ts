import { Chart } from "chart.js";
import type { ChartEvent, ChartType, LegendElement, LegendItem, LegendOptions, Scale } from "chart.js";
import { GenericChart } from "./chart-base";
import { themedText } from "../theme";

export const CHART_PALETTE = [
  "#3f51b5", "#f44336", "#4caf50", "#ff9800", "#9c27b0",
  "#00bcd4", "#795548", "#607d8b", "#e91e63", "#2196f3",
  "#8bc34a", "#ffc107",
];

export const LINE_PALETTE = [
  "#7986cb", "#ef9a9a", "#81c784", "#ffb74d", "#ce93d8",
  "#4dd0e1", "#a1887f", "#90a4ae", "#f48fb1", "#64b5f6",
  "#aed581", "#ffd54f",
];

function dimColor(c: string): string {
  if (typeof c !== "string" || c.length < 4) return c;
  if (c.startsWith("rgba(")) return c.replace(/,\s*[\d.]+\)$/, ", 0.15)");
  if (c.startsWith("rgb(")) return c.replace("rgb(", "rgba(").replace(")", ", 0.15)");
  const hex = c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c;
  return hex.slice(0, 7) + "26"; 
}

/** The style fields of a dataset that the legend highlighting changes. */
type StyledDataset = {
  backgroundColor?: string | string[];
  borderColor?: string | string[];
  borderWidth?: number | number[];
};

type AnyLegend = LegendElement<ChartType>;

function styledDatasets(legend: AnyLegend) {
  return legend.chart.data.datasets as unknown as StyledDataset[];
}

function dimDataset(ds: StyledDataset) {
  if (Array.isArray(ds.backgroundColor)) {
    ds.backgroundColor = ds.backgroundColor.map(dimColor);
  } else if (typeof ds.backgroundColor === "string") {
    ds.backgroundColor = dimColor(ds.backgroundColor);
  }
  if (Array.isArray(ds.borderColor)) {
    ds.borderColor = ds.borderColor.map(dimColor);
  } else if (typeof ds.borderColor === "string") {
    ds.borderColor = dimColor(ds.borderColor);
  }
}

export function getContext<T extends GenericChart<{}>>(
  this_: T,
  canvasId = "chart-canvas"
): CanvasRenderingContext2D {
  const canvas = (this_.shadowRoot?.getElementById(canvasId) || null) as HTMLCanvasElement | null;
  if (!canvas) throw new Error("No canvas found");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No context found");
  return ctx;
}

export function updateData(
  sources: object[],
  targets: object[]
) {
  if (sources.length < targets.length) {
    targets.splice(sources.length, targets.length - sources.length);
  }
  if (sources.length > targets.length) {
    for (let i = targets.length; i < sources.length; i++) {
      targets.push(sources[i]);
    }
  }
  targets.forEach((target, i) => Object.assign(target, sources[i]));
}

export function makeCircularLegendCallbacks() {
  let saved: { backgroundColor: string[]; borderWidth: number | number[] | undefined }[] = [];

  return {
    onHover(_e: ChartEvent, item: LegendItem, legend: AnyLegend) {
      if (legend.chart.canvas) legend.chart.canvas.style.cursor = "pointer";
      const c = legend.chart;
      const datasets = styledDatasets(legend);
      if (saved.length === 0) {
        datasets.forEach((ds) => {
          saved.push({ backgroundColor: [...(ds.backgroundColor as string[])], borderWidth: ds.borderWidth });
        });
      }
      datasets.forEach((ds, dsIdx) => {
        const origBw = saved[dsIdx]?.borderWidth ?? 1;
        const backgrounds = ds.backgroundColor as string[];
        const bwArr: number[] = Array.isArray(origBw)
          ? origBw
          : Array(backgrounds.length).fill(origBw);
        ds.backgroundColor = backgrounds.map((color, index) =>
          index === item.index
            ? color.slice(0, 7) + "80"
            : color.slice(0, 7) + "26"
        );
        ds.borderWidth = bwArr.map((_, index) =>
          index === item.index ? origBw as number : 0
        );
      });
      c.update("none");
    },
    onLeave(_e: ChartEvent, _item: LegendItem, legend: AnyLegend) {
      if (legend.chart.canvas) legend.chart.canvas.style.cursor = "";
      const c = legend.chart;
      if (saved.length > 0) {
        styledDatasets(legend).forEach((ds, i) => {
          if (saved[i]) {
            ds.backgroundColor = [...saved[i].backgroundColor];
            ds.borderWidth = saved[i].borderWidth;
          }
        });
        saved = [];
      }
      c.update("none");
    },
  };
}

export class ChartHelper {
  public chart: Chart<ChartType, number[], string>;
  private chartType: ChartType;

  public static create<T extends ChartType>(
    type: T,
    chart: Chart<T, number[], string>,
    host?: Element,
  ): ChartHelper {
    const helper = new ChartHelper();
    helper.initialize(type, chart as unknown as Chart<ChartType, number[], string>);
    if (host) helper.applyTheme(host);
    helper.setLegendHoverHighlight();
    helper.setupTouchDismiss();
    helper.setupMobileLegendTap();
    return helper;
  }

  private initialize(type: ChartType, chart: Chart<ChartType, number[], string>) {
    if (!chart) throw new Error("Invalid chart instance passed to ChartHelper.");
    if (!chart.options) throw new Error("Chart options are not initialized.");
    this.chart = chart;
    this.chartType = type;
  }

  #lifetime = new AbortController();

  destroy() {
    this.#lifetime.abort();
    this.chart.destroy();
  }

  /** Chart.js draws on canvas, so it needs the document's current text styles explicitly. */
  public applyTheme(host: Element) {
    const { color, family } = themedText(host);
    if (color) this.chart.options.color = color;
    this.chart.options.font = { ...this.chart.options.font, family: family ?? Chart.defaults.font.family };
  }

  public setTitle(_title: string) {
    if (!this.chart.options.plugins) this.chart.options.plugins = {};
    if (!this.chart.options.plugins.title) this.chart.options.plugins.title = {};
    this.chart.options.plugins.title.display = false;
  }

  public setYScales(
    dynamicSize: boolean,
    scaleMin: number,
    scaleMax: number,
    stepSize: number,
    yLabel = ""
  ) {
    if (!this.chart.options.scales) this.chart.options.scales = {};
    const title = { display: yLabel !== "", text: yLabel };
    if (!dynamicSize) {
      this.chart.options.scales.y = { min: scaleMin, max: scaleMax, ticks: { stepSize }, title };
    } else {
      this.chart.options.scales.y = {
        afterDataLimits(scale: Scale) { scale.max = Math.ceil(scale.max) + 1; },
        title,
      };
    }
  }

  public setRScalePadding() {
    if (!this.chart.options.scales) this.chart.options.scales = {};
    const r = this.chart.options.scales.r ?? {};
    this.chart.options.scales.r = {
      ...r,
      afterDataLimits(scale: Scale) { scale.max = Math.ceil(scale.max) + 1; },
    };
  }

  public setRScales(
    dynamicSize: boolean,
    scaleMin: number,
    scaleMax: number,
    stepSize: number,
    scaleLabel = ""
  ) {
    if (!this.chart.options.scales) this.chart.options.scales = {};
    const tickCallback = scaleLabel
      ? (value: number | string, i: number, ticks: unknown[]) =>
          i === ticks.length - 1 ? `${value} ${scaleLabel}` : String(value)
      : undefined;
    if (!dynamicSize) {
      this.chart.options.scales.r = {
        min: scaleMin,
        max: scaleMax,
        ticks: { stepSize, callback: tickCallback },
      };
    } else {
      this.chart.options.scales.r = {
        afterDataLimits(scale: Scale) { scale.max = Math.ceil(scale.max) + 1; },
        ticks: { callback: tickCallback },
      };
    }
  }

  public setIndexAxis(indexAxis: "x" | "y") {
    this.chart.options.indexAxis = indexAxis;
  }

  public setXLabels(labels: string[]) {
    this.chart.data.labels = labels;
  }

  public setHideExactValues(val: boolean) {
    if (!val) {
      this.chart.options.events = [
        "mousemove", "mouseout", "click", "touchstart", "touchmove",
      ];
    } else {
      this.chart.options.events = [];
    }
  }

  public setLineSmooth(isLineSmooth: boolean) {
    if (!this.chart.options.elements) this.chart.options.elements = {};
    if (!this.chart.options.elements.line) this.chart.options.elements.line = {};
    this.chart.options.elements.line.tension = isLineSmooth ? 0.4 : 0;
  }

  public setLegendHoverHighlight() {
    const chart = this.chart;
    const isCircular =
      this.chartType === "pie" ||
      this.chartType === "doughnut" ||
      this.chartType === "polarArea";

    if (!chart.options.plugins) chart.options.plugins = {};
    if (!chart.options.plugins.legend) chart.options.plugins.legend = {};

    // The legend is rendered as scrollable HTML below the canvas
    // (html-legend.ts); the native canvas legend stays off so it can
    // never squeeze the chart area.
    chart.options.plugins.legend.display = false;

    if (isCircular) {
      return;
    }
    let saved: StyledDataset[] = [];

    chart.options.plugins.legend.onHover = (_e: ChartEvent, item: LegendItem, legend: AnyLegend) => {
      const c = legend.chart;
      if (c.canvas) c.canvas.style.cursor = "pointer";

      if (saved.length === 0) {
        styledDatasets(legend).forEach((ds) => {
          saved.push({
            borderColor: Array.isArray(ds.borderColor) ? [...ds.borderColor] : ds.borderColor,
            backgroundColor: Array.isArray(ds.backgroundColor) ? [...ds.backgroundColor] : ds.backgroundColor,
            borderWidth: ds.borderWidth,
          });
        });
      }

      styledDatasets(legend).forEach((ds, i) => {
        if (i !== item.datasetIndex) {
          dimDataset(ds);
        } else {
          ds.borderWidth = (typeof ds.borderWidth === "number" ? ds.borderWidth : 1) * 1.5;
        }
      });

      c.update("none");
    };

    chart.options.plugins.legend.onLeave = (_e: ChartEvent, _item: LegendItem, legend: AnyLegend) => {
      const c = legend.chart;
      if (c.canvas) c.canvas.style.cursor = "";

      styledDatasets(legend).forEach((ds, i) => {
        if (saved[i]) {
          ds.borderColor = saved[i].borderColor;
          ds.backgroundColor = saved[i].backgroundColor;
          ds.borderWidth = saved[i].borderWidth;
        }
      });
      saved = [];

      c.update("none");
    };
  }

  /** Touch: a tap on empty chart area dismisses the active tooltip/highlight.
   *  A tap on an element is handled natively by Chart.js (touchstart is in
   *  the default event list) and shows the tooltip — "tap to select". */
  private setupTouchDismiss() {
    const chart = this.chart;
    const canvas = chart.canvas;
    if (!canvas) return;
    canvas.addEventListener(
      "touchstart",
      (e: TouchEvent) => {
        const els = chart.getElementsAtEventForMode(
          e as unknown as Event,
          "nearest",
          { intersect: true },
          false
        );
        if (els.length === 0) {
          chart.setActiveElements([]);
          chart.tooltip?.setActiveElements([], { x: 0, y: 0 });
          chart.update("none");
        }
      },
      { passive: true, signal: this.#lifetime.signal }
    );
  }

  /** Touch devices have no hover, so legend taps do double duty:
   *  first tap on an item = highlight (what hover does on desktop),
   *  second tap on the same item = default toggle (hide/show the data). */
  private setupMobileLegendTap() {
    const isCoarse =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(hover: none), (pointer: coarse)")?.matches ?? false);
    if (!isCoarse) return;
    const legend = this.chart.options.plugins!.legend!;
    const hoverFn = legend.onHover;
    const leaveFn = legend.onLeave;
    if (!hoverFn) return;
    // Circular types override legend onClick (per-index toggleDataVisibility)
    // instead of the generic per-dataset toggle
    const defaultToggle: LegendOptions<ChartType>["onClick"] =
      Chart.overrides[this.chartType]?.plugins?.legend?.onClick ??
      Chart.defaults.plugins.legend.onClick;
    let lastKey: string | null = null;
    legend.onClick = (e: ChartEvent, item: LegendItem, lg: AnyLegend) => {
      const key = `${item.datasetIndex ?? ""}:${item.index ?? ""}`;
      if (lastKey !== key) {
        lastKey = key;
        hoverFn.call(lg, e, item, lg);
      } else {
        lastKey = null;
        leaveFn?.call(lg, e, item, lg);
        defaultToggle?.call(lg, e, item, lg);
      }
    };
  }

  public update() {
    this.chart.update();
  }
}
