import { css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { str } from "@lit/localize";
import { LitElementWw } from "@webwriter/lit";
import { widgetMsg } from "@webwriter/lit/localize";
import type { ChartDataSets } from "../../model/models";
import { checkSpec, rowRecords, tableRecords, ROWS_DATA, TABLE_DATA } from "../../model/vega-lite";
import { themedPalette, themedText } from "../theme";
import { CHART_PALETTE } from "./chart-helpers";
import type { VegaLiteView } from "./vega-lite-runtime";

declare global {
  interface HTMLElementTagNameMap {
    "vega-lite-chart": VegaLiteChart;
  }
}

/** The theme of the document as Vega-Lite config defaults: series colors, font and text color. A spec's own config wins. */
export function vegaTheme(host: Element): Record<string, unknown> {
  const text = themedText(host);
  const config: Record<string, unknown> = { background: "transparent", range: { category: themedPalette(host, CHART_PALETTE) } };
  if (text.family) config.font = text.family;
  if (text.color) {
    const color = text.color;
    config.axis = { labelColor: color, titleColor: color };
    config.legend = { labelColor: color, titleColor: color };
    config.header = { labelColor: color, titleColor: color };
    config.title = { color, subtitleColor: color };
    config.text = { color };
  }
  return config;
}

/** The text of a Vega-Lite title: a string, lines, or an object with `text`. */
function titleText(title: unknown): string {
  const text = title && typeof title === "object" && !Array.isArray(title) ? (title as { text?: unknown }).text : title;
  if (typeof text === "string") return text;
  return Array.isArray(text) ? text.filter((line) => typeof line === "string").join(" ") : "";
}

/** A chart tab of the type Vega-Lite: draws its spec as SVG from the widget's table, or says why it cannot. */
export class VegaLiteChart extends LitElementWw {
  static styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: auto;
    }
    .vega-container {
      width: 100%;
    }
    .vega-container[hidden] {
      display: none;
    }
    .vega-container svg.marks {
      display: block;
      max-width: 100%;
      height: auto;
    }
    .vega-problem {
      margin: 1rem;
      color: #b00020;
      text-align: start;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    @media print {
      :host {
        overflow: visible;
        height: auto;
      }
      .vega-container svg.marks {
        width: 100%;
        height: auto;
        max-height: 26rem;
      }
    }
  `;

  protected readonly msg = widgetMsg(this);

  /** The Vega-Lite spec of the tab, as saved in the data block. */
  @property({ attribute: false })
  accessor spec: unknown = undefined;

  /** The widget's table, which the spec reads as the `table` and `rows` datasets. */
  @property({ attribute: false })
  accessor datasets: ChartDataSets = { labels: [], sets: [] };

  /** The widget's title: the chart's accessible name when the spec has no description or title. */
  @property()
  accessor label = "";

  /** Why the spec is not drawn, shown in place of the chart. */
  @state()
  accessor problem: string | null = null;

  @state()
  accessor busy = false;

  #current: VegaLiteView | null = null;
  #build = 0;

  #connection?: AbortController;

  connectedCallback() {
    super.connectedCallback();
    this.#connection = new AbortController();
    this.ownerDocument.addEventListener("ww-themechange", () => void this.#rebuild(), {
      signal: this.#connection.signal,
    });
    if (this.hasUpdated && !this.#current) void this.#rebuild();
  }

  disconnectedCallback() {
    this.#connection?.abort();
    super.disconnectedCallback();
    this.#build++;
    this.#finalize();
  }

  protected updated(changed: PropertyValues) {
    super.updated(changed);
    if (changed.has("spec") || changed.has("label")) void this.#rebuild();
    else if (changed.has("datasets")) void this.#updateData();
  }

  /** Takes the container's width again: before printing and when the tab is shown. */
  refreshChart() {
    const current = this.#current;
    const container = this.#container();
    if (!current || !container) return;
    const width = container.clientWidth, height = container.clientHeight;
    let changed = false;
    if (current.containerWidth && width > 0 && current.view.signal("width") !== width) {
      current.view.signal("width", width);
      changed = true;
    }
    if (current.containerHeight && height > 0 && current.view.signal("height") !== height) {
      current.view.signal("height", height);
      changed = true;
    }
    if (changed) current.view.run();
  }

  /** The chart drawn on a canvas at the screen's pixel density, for the PNG export. Null while no chart is drawn. */
  async toCanvas(): Promise<HTMLCanvasElement | null> {
    const view = this.#current?.view;
    if (!view || this.problem) return null;
    return (await view.toCanvas(window.devicePixelRatio || 1)) as unknown as HTMLCanvasElement;
  }

  #container() {
    return this.renderRoot?.querySelector<HTMLElement>(".vega-container") ?? null;
  }

  #finalize() {
    this.#current?.view.finalize();
    this.#current = null;
  }

  #fail(build: number, reason: string) {
    if (build === this.#build) this.problem = this.msg(str`This Vega-Lite spec cannot be drawn: ${reason}`);
  }

  #setData() {
    const current = this.#current;
    if (!current) return;
    if (current.datasets.has(TABLE_DATA)) current.view.data(TABLE_DATA, tableRecords(this.datasets));
    if (current.datasets.has(ROWS_DATA)) current.view.data(ROWS_DATA, rowRecords(this.datasets));
  }

  async #updateData() {
    const current = this.#current;
    if (!current) return;
    this.#setData();
    try {
      await current.view.runAsync();
    } catch (error) {
      this.#fail(this.#build, (error as Error)?.message ?? String(error));
    }
  }

  async #rebuild() {
    const build = ++this.#build;
    this.#finalize();
    const checked = checkSpec(this.spec);
    if (!checked.ok) {
      this.problem = checked.tooLarge
        ? this.msg("This Vega-Lite spec is larger than 64 KiB, so it is not drawn.")
        : this.msg(str`This Vega-Lite spec cannot be drawn: ${checked.reason}`);
      return;
    }
    this.problem = null;
    this.busy = true;
    try {
      const runtime = await import("./vega-lite-runtime");
      await this.updateComplete;
      const container = this.#container();
      if (build !== this.#build || !container) return;
      container.replaceChildren();
      const spec = checked.spec;
      const description = typeof spec.description === "string" && spec.description ? spec.description : titleText(spec.title) || this.label;
      this.#current = runtime.createView(spec, container, {
        theme: vegaTheme(this),
        description,
        onError: (message) => this.#fail(build, message),
      });
      this.#setData();
      await this.#current.view.runAsync();
    } catch (error) {
      if (build !== this.#build) return;
      this.#finalize();
      this.#fail(build, (error as Error)?.message ?? String(error));
    } finally {
      if (build === this.#build) this.busy = false;
    }
  }

  render() {
    return html`
      <div class="vega-container" aria-busy=${this.busy ? "true" : "false"} ?hidden=${!!this.problem}></div>
      ${this.problem ? html`<p class="vega-problem" role="alert">${this.problem}</p>` : nothing}
    `;
  }
}
