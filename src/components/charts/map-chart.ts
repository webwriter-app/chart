import { css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { str } from "@lit/localize";
import { LitElementWw } from "@webwriter/lit";
import { widgetMsg } from "@webwriter/lit/localize";
import type { ChartDataSets } from "../../model/models";
import { mapFeatures, mapHeight, mapSpec, mapView, matchRows, MAP_DATA, WORLD, type MapSettings, type RegionMatch, type RegionSet } from "../../model/regions";
import { loadRegionSet } from "../../geodata/index";
import { themedPalette } from "../theme";
import { CHART_PALETTE } from "./chart-helpers";
import { vegaTheme } from "./vega-lite-chart";
import type { VegaLiteView } from "./vega-lite-runtime";

declare global {
  interface HTMLElementTagNameMap {
    "map-chart": MapChart;
  }
}

/** The most names of rows that the note under a map lists. */
const MAX_LISTED = 12;

type Shapes = { type: "Feature"; id?: unknown; geometry: unknown }[];
const shapesOfSet = new WeakMap<RegionSet, Shapes>();

/** A region set without regions, for the table of a map whose set is unknown. */
const emptySet = (id: string): RegionSet => ({ id, projection: {}, aspect: 1, regions: [], topology: { type: "Topology", objects: { regions: { type: "GeometryCollection", geometries: [] } }, arcs: [] } });

/** The name of a country in a language, by its ISO 3166-1 alpha-2 code; the code where the browser has no name. */
export function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale || "en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * A chart tab of the type Map: the regions of a region set coloured by a column of the table, the rows naming the
 * regions by code or name. Draws with Vega from the set's bundled shapes, which it loads when it first shows the set,
 * and keeps a table of the regions and values for screen readers.
 */
export class MapChart extends LitElementWw {
  static styles = css`
    :host {
      display: block;
      width: 100%;
      min-width: 0;
      overflow: auto;
    }
    .map-container {
      width: 100%;
    }
    .map-container[hidden] {
      display: none;
    }
    .map-container svg.marks {
      display: block;
      max-width: 100%;
      height: auto;
    }
    .map-note {
      margin: 0.25rem 0.75rem;
      font-size: 0.85rem;
      text-align: start;
      overflow-wrap: anywhere;
    }
    .map-problem {
      margin: 1rem;
      color: #b00020;
      text-align: start;
    }
    .map-table {
      border-collapse: collapse;
      margin: 0.5rem 0.75rem;
      text-align: start;
    }
    .map-table th,
    .map-table td {
      border: 1px solid #ccc;
      padding: 2px 6px;
    }
    .map-table.sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
      border: 0;
    }
    @media print {
      :host {
        overflow: visible;
      }
      .map-container svg.marks {
        width: 100%;
        height: auto;
        max-height: 26rem;
      }
    }
  `;

  protected readonly msg = widgetMsg(this);

  /** The tab's `map`: the region set, the column and the colors. */
  @property({ attribute: false })
  accessor settings: MapSettings | undefined = undefined;

  /** The widget's table: a row per region, named by its code or name. */
  @property({ attribute: false })
  accessor datasets: ChartDataSets = { labels: [], sets: [] };

  /** The widget's title, which names the map for screen readers. */
  @property()
  accessor label = "";

  /** The language of region names that no row gives, such as "de". */
  @property()
  accessor locale = "en";

  /** Why no map is drawn, shown in its place. */
  @state()
  accessor problem: string | null = null;

  @state()
  accessor busy = false;

  @state()
  accessor regionSet: RegionSet | null = null;

  @state()
  accessor match: RegionMatch | null = null;

  #current: VegaLiteView | null = null;
  #build = 0;
  #width = 0;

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
    if (changed.has("settings") || changed.has("datasets") || changed.has("label") || changed.has("locale")) void this.#rebuild();
  }

  /** Draws the map again at its container's width: before printing and when the tab is shown. */
  refreshChart() {
    const width = this.#container()?.clientWidth ?? 0;
    if (width > 0 && Math.abs(width - this.#width) > 1) void this.#rebuild();
  }

  /** The map drawn on a canvas at the screen's pixel density, for the PNG export. Null while no map is drawn. */
  async toCanvas(): Promise<HTMLCanvasElement | null> {
    const view = this.#current?.view;
    if (!view || this.problem) return null;
    return (await view.toCanvas(window.devicePixelRatio || 1)) as unknown as HTMLCanvasElement;
  }

  #container() {
    return this.renderRoot?.querySelector<HTMLElement>(".map-container") ?? null;
  }

  #finalize() {
    this.#current?.view.finalize();
    this.#current = null;
  }

  #fail(build: number, reason: string) {
    if (build === this.#build) this.problem = this.msg(str`This map cannot be drawn: ${reason}`);
  }

  /** What the map shows, for its accessible name and the caption of its table. */
  #description(set: RegionSet | null) {
    const what = !set || set.id === WORLD ? this.msg("World map") : this.msg(str`Map of ${countryName(set.id, this.locale)}`);
    return this.label ? `${this.label}: ${what}` : what;
  }

  async #rebuild() {
    const build = ++this.#build;
    const view = mapView({ map: this.settings });
    this.busy = true;
    try {
      let set = this.regionSet?.id === view.regions ? this.regionSet : null;
      if (!set) {
        set = (await loadRegionSet(view.regions)) ?? null;
        if (build !== this.#build) return;
        this.regionSet = set;
        if (!set) {
          this.#finalize();
          // The table of the rows takes the map's place.
          this.match = matchRows(emptySet(view.regions), this.datasets, view.column);
          this.problem = this.msg(str`There is no map of the regions "${view.regions}".`);
          return;
        }
      }
      const match = matchRows(set, this.datasets, view.column);
      this.match = match;
      const runtime = await import("./vega-lite-runtime");
      await this.updateComplete;
      const container = this.#container();
      if (build !== this.#build || !container) return;
      this.#finalize();
      this.problem = null;
      container.replaceChildren();
      let shapes = shapesOfSet.get(set);
      if (!shapes) {
        shapes = runtime.topologyFeatures(set.topology, "regions");
        shapesOfSet.set(set, shapes);
      }
      this.#width = container.clientWidth;
      const spec = mapSpec(set, match, {
        colors: view.colors,
        accent: themedPalette(this, CHART_PALETTE)[0],
        height: mapHeight(set, this.#width),
        regionTitle: this.msg("Region"),
      });
      this.#current = runtime.createView(spec, container, { theme: vegaTheme(this), description: this.#description(set), onError: (message) => this.#fail(build, message) });
      this.#current.view.data(MAP_DATA, mapFeatures(set, match, shapes, this.locale));
      await this.#current.view.runAsync();
    } catch (error) {
      if (build !== this.#build) return;
      this.#finalize();
      this.#fail(build, (error as Error)?.message ?? String(error));
    } finally {
      if (build === this.#build) this.busy = false;
    }
  }

  /** The rows that the map does not show: names of no region of the set, regions an earlier row named, regions without a shape. */
  #offMap(): string[] {
    const set = this.regionSet, match = this.match;
    if (!set || !match) return [];
    const drawn = new Set(set.topology.objects.regions.geometries.map((geometry) => String(geometry.id)));
    return match.rows.filter((row) => !row.region || !drawn.has(row.region[0])).map((row) => row.name);
  }

  render() {
    const match = this.match;
    const offMap = this.#offMap();
    const listed = offMap.length > MAX_LISTED ? [...offMap.slice(0, MAX_LISTED), "…"] : offMap;
    return html`
      <div class="map-container" aria-busy=${this.busy ? "true" : "false"} ?hidden=${!!this.problem}></div>
      ${this.problem ? html`<p class="map-problem" role="alert">${this.problem}</p>` : nothing}
      ${offMap.length > 0 && !this.problem ? html`<p class="map-note">${this.msg(str`Not on the map: ${listed.join(", ")}`)}</p>` : nothing}
      ${match && match.rows.length > 0
        ? html`<table class="map-table ${this.problem ? "" : "sr-only"}" data-testid="map-table">
            <caption>${this.#description(this.regionSet)}</caption>
            <thead><tr><th scope="col">${this.msg("Region")}</th><th scope="col">${match.label || this.msg("Value")}</th></tr></thead>
            <tbody>
              ${match.rows.map((row) => html`<tr><th scope="row">${row.name}</th><td>${row.text}</td></tr>`)}
            </tbody>
          </table>`
        : nothing}
    `;
  }
}
