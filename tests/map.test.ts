/// <reference types="mocha" />
import "mocha/mocha.js"
import { assert } from "chai"
import { getMochaConfig } from "@webwriter/build/test"
import { WebwriterChart } from "../src/widgets/webwriter-chart"
import { findRegion, mapSpec, mapView, matchRows, normalizeRegion, regionName, WORLD, type RegionSet } from "../src/model/regions"
import { hasRegionSet, loadRegionSet, SUBDIVISION_SETS } from "../src/geodata/index"
import { availableCharts } from "../src/components/charts/chart-registry"
import { mount, saved, unmountAll, wait, waitFor } from "./helpers"

mocha.setup(getMochaConfig())
void WebwriterChart

type Row = [name: string, ...cells: (number | string | null)[]]

const table = (labels: string[], rows: Row[]) => ({
  labels,
  sets: rows.map(([name, ...data]) => ({ name, color: "#3f51b5", colors: [], data: data as (number | string)[] })),
})

/** Pupils per Land, with a row that names no Land and one that names Bayern a second time. */
const laender = () => table(["Schüler", "Partei"], [
  ["Bayern", 1650, "CSU"], ["Baden-Wuerttemberg", 1500, "Grüne"], ["NRW", 2500, "CDU"], ["DE-BE", 450, "SPD"],
  ["Atlantis", 7, "?"], ["Bavaria", 9, "CSU"],
])

type MapTab = { id: string; name: string; selectedType: string; map?: object }
const mapTab = (map: object, id = "viz-1"): MapTab => ({ id, name: "Karte", selectedType: "Map", map })

function widgetWith(datasets: object, visualizations: MapTab[], { edit = false, title = "Schulen", teacherOptions = {} } = {}) {
  const data = { visualizations, activeVisualizationId: visualizations[0].id, teacherOptions, chart: { title, datasets } }
  return mount(`<webwriter-chart showchart><script type="application/json" slot="data">${JSON.stringify(data)}</script></webwriter-chart>`, { edit })
}

const mapOf = (widget: any) => widget.shadowRoot.querySelector("map-chart")
/** The regions a map draws: the gray layer of all regions first, then the regions with a value. */
const shapes = (widget: any) => Array.from(mapOf(widget)?.shadowRoot.querySelectorAll(".map-container g.mark-shape.role-mark") ?? []).map((group: any) => Array.from(group.children) as SVGPathElement[])
const problemOf = (widget: any) => mapOf(widget)?.shadowRoot.querySelector(".map-problem")?.textContent ?? ""
const noteOf = (widget: any) => mapOf(widget)?.shadowRoot.querySelector(".map-note")?.textContent ?? ""
const tableOf = (widget: any) => mapOf(widget)?.shadowRoot.querySelector('[data-testid="map-table"]') as HTMLTableElement | null

async function drawn(widget: any, regions: number, shown: number): Promise<SVGPathElement[][]> {
  try {
    return await waitFor<SVGPathElement[][] | false>(() => {
      const layers = shapes(widget)
      return layers.length === 2 && layers[0].length === regions && layers[1].length === shown && layers
    }, `${regions} regions, ${shown} with values`) as SVGPathElement[][]
  } catch (error) {
    throw new Error(`${(error as Error).message} (got ${shapes(widget).map((layer) => layer.length)}, problem "${problemOf(widget)}")`)
  }
}

const sets: Record<string, RegionSet> = {}
async function set(id: string) {
  sets[id] ??= (await loadRegionSet(id))!
  return sets[id]
}

describe("Map tabs", function () {
  this.timeout(30000)
  afterEach(unmountAll)

  describe("regions", function () {
    it("matches names and codes by one key", function () {
      assert.equal(normalizeRegion("  Baden-Württemberg "), "baden württemberg")
      assert.equal(normalizeRegion("Côte d’Ivoire"), "côte d ivoire")
      assert.equal(normalizeRegion("Côte d'Ivoire"), "cote d ivoire", "combining marks are dropped")
      assert.equal(normalizeRegion("U.S.A."), "u s a")
      assert.equal(normalizeRegion("DE-BY"), "de by")
    })

    it("finds countries by ISO codes and names in several languages", async function () {
      const world = await set(WORLD)
      for (const name of ["DE", "deu", "Germany", "Deutschland", "Allemagne", "Federal Republic of Germany"]) assert.equal(findRegion(world, name)?.[0], "DEU", name)
      for (const name of ["Côte d'Ivoire", "Cote d'Ivoire", "Ivory Coast", "Elfenbeinküste", "CI", "CIV"]) assert.equal(findRegion(world, name)?.[0], "CIV", name)
      for (const name of ["USA", "U.S.A.", "United States", "Vereinigte Staaten"]) assert.equal(findRegion(world, name)?.[0], "USA", name)
      assert.equal(findRegion(world, "Österreich")?.[0], "AUT")
      assert.equal(findRegion(world, "Oesterreich")?.[0], "AUT", "umlauts written out")
      assert.isUndefined(findRegion(world, "Atlantis"))
      assert.isUndefined(findRegion(world, "Antarctica"), "Antarctica is not on the world map")
    })

    it("finds German Länder and US states by names and codes", async function () {
      const de = await set("DE"), us = await set("US")
      for (const name of ["Bayern", "Bavaria", "BY", "DE-BY", "Freistaat Bayern"]) assert.equal(findRegion(de, name)?.[0], "DE-BY", name)
      for (const name of ["Baden-Württemberg", "Baden-Wuerttemberg", "Baden-Wurttemberg", "BW"]) assert.equal(findRegion(de, name)?.[0], "DE-BW", name)
      assert.equal(findRegion(de, "Nordrhein-Westfalen")?.[0], "DE-NW")
      for (const name of ["California", "CA", "US-CA", "Kalifornien"]) assert.equal(findRegion(us, name)?.[0], "US-CA", name)
      assert.equal(findRegion(us, "District of Columbia")?.[0], "US-DC")
      assert.lengthOf(de.regions, 16)
      assert.lengthOf(us.regions, 51)
    })

    it("groups French, Italian, Spanish and British units into their regions", async function () {
      assert.equal(findRegion(await set("FR"), "Île-de-France")?.[0], "FR-IDF")
      assert.equal(findRegion(await set("FR"), "Bretagne")?.[0], "FR-BRE")
      assert.equal(findRegion(await set("IT"), "Lombardei")?.[0], "IT-25")
      assert.equal(findRegion(await set("ES"), "Katalonien")?.[0], "ES-CT")
      assert.equal(findRegion(await set("GB"), "Schottland")?.[0], "GB-SCT")
      assert.lengthOf((await set("GB")).regions, 4)
    })

    it("bundles every set with normalized, unique keys and a shape per drawn region", async function () {
      this.timeout(120000)
      assert.isTrue(hasRegionSet(WORLD) && hasRegionSet("DE") && hasRegionSet("US") && hasRegionSet("AT") && hasRegionSet("CH"))
      assert.isFalse(hasRegionSet("ZZ"))
      assert.isUndefined(await loadRegionSet("ZZ"))
      assert.isUndefined(await loadRegionSet("de"), "set ids are upper case")
      assert.isAbove(SUBDIVISION_SETS.length, 150)
      for (const id of [WORLD, ...SUBDIVISION_SETS]) {
        const regionSet = await set(id)
        assert.equal(regionSet.id, id)
        assert.isAbove(regionSet.aspect, 0, id)
        const keys = new Set<string>(), ids = new Set<string>()
        for (const [region, en, de, aliases] of regionSet.regions) {
          assert.isTrue(!!region && !!en && !!de, `${id} ${region}`)
          ids.add(region)
          for (const key of aliases) {
            assert.equal(normalizeRegion(key), key, `${id} ${region} "${key}"`)
            assert.isFalse(keys.has(key), `${id}: "${key}" names two regions`)
            keys.add(key)
          }
        }
        for (const geometry of regionSet.topology.objects.regions.geometries) assert.isTrue(ids.has(String(geometry.id)), `${id}: shape ${geometry.id}`)
      }
    })
  })

  describe("settings", function () {
    it("reads the map settings and falls back to the defaults", function () {
      assert.deepEqual(mapView(undefined), { regions: WORLD, column: undefined, colors: undefined })
      assert.deepEqual(mapView({ map: { regions: "de", column: "Partei", colors: ["#FFFFFF", "#000000"] } }), { regions: "DE", column: "Partei", colors: ["#ffffff", "#000000"] })
      assert.equal(mapView({ map: { regions: "Germany" } }).regions, WORLD)
      for (const colors of [["#fff", "#000"], ["#ffffff"], ["#ffffff", "#000000", "#123456", "#654321"], ["url(https://evil.example/x.svg#p)", "#000000"], ["#ffffff", "red"]]) {
        assert.isUndefined(mapView({ map: { colors } as any }).colors, JSON.stringify(colors))
      }
    })

    it("reads the rows as regions, numbers or categories", async function () {
      const de = await set("DE")
      const match = matchRows(de, laender())
      assert.deepEqual(match.rows.map((row) => [row.name, row.region?.[0] ?? null, row.value]), [
        ["Bayern", "DE-BY", 1650], ["Baden-Wuerttemberg", "DE-BW", 1500], ["NRW", "DE-NW", 2500], ["DE-BE", "DE-BE", 450], ["Atlantis", null, 7], ["Bavaria", null, 9],
      ])
      assert.isTrue(match.numeric)
      assert.equal(match.label, "Schüler")
      const parties = matchRows(de, laender(), "Partei")
      assert.isFalse(parties.numeric)
      assert.equal(parties.column, 1)
      assert.equal(matchRows(de, laender(), "no such column").column, 0)
    })

    it("builds a spec that draws every region and colours those with values", async function () {
      const de = await set("DE")
      const spec = mapSpec(de, matchRows(de, laender()), { accent: "#3f51b5", height: 400, regionTitle: "Region" }) as any
      assert.deepEqual(spec.data, { name: "regions" })
      assert.deepEqual(spec.projection, de.projection)
      assert.equal(spec.layer[0].mark.fill, "#dddddd")
      assert.deepEqual(spec.layer[1].encoding.color.scale.range, ["#e8eaf6", "#3f51b5"])
      const three = mapSpec(de, matchRows(de, laender()), { colors: ["#ff0000", "#ffffff", "#0000ff"], accent: "#3f51b5", height: 400, regionTitle: "Region" }) as any
      assert.deepEqual(three.layer[1].encoding.color.scale, { range: ["#ff0000", "#ffffff", "#0000ff"], domainMid: 1475, interpolate: "lab" })
      const parties = mapSpec(de, matchRows(de, laender(), "Partei"), { accent: "#3f51b5", height: 400, regionTitle: "Region" }) as any
      assert.deepEqual(parties.layer[1].encoding.color, { field: "text", type: "nominal", title: "Partei", scale: { domain: ["CSU", "Grüne", "CDU", "SPD"] } })
      assert.notInclude(JSON.stringify(spec), "url")
    })
  })

  describe("drawing", function () {
    it("colours the Länder by a column, with a legend and a table for screen readers", async function () {
      const widget = widgetWith(laender(), [mapTab({ regions: "DE" })])
      const [, valued] = await drawn(widget, 16, 4)
      const fills = valued.map((path) => path.getAttribute("fill"))
      assert.lengthOf(new Set(fills), 4, `fills ${fills}`)
      const container = mapOf(widget).shadowRoot.querySelector(".map-container") as HTMLElement
      assert.match(container.getAttribute("aria-label") ?? "", /^Schulen: Map of Germany/)
      const svg = container.querySelector("svg") as SVGSVGElement
      assert.isOk(svg.querySelector(".role-legend"), "no legend")
      assert.match(noteOf(widget), /Atlantis, Bavaria/)
      const rows = Array.from(tableOf(widget)!.querySelectorAll("tbody tr")).map((row) => Array.from(row.children).map((cell) => cell.textContent))
      assert.deepEqual(rows[0], ["Bayern", "1650"])
      assert.lengthOf(rows, 6)
      assert.isTrue(tableOf(widget)!.classList.contains("sr-only"))
    })

    it("colours regions by category when the column holds text", async function () {
      const widget = widgetWith(laender(), [mapTab({ regions: "DE", column: "Partei" })])
      const [, valued] = await drawn(widget, 16, 4)
      assert.lengthOf(new Set(valued.map((path) => path.getAttribute("fill"))), 4)
      assert.include(mapOf(widget).shadowRoot.querySelector(".role-legend")?.textContent ?? "", "Grüne")
    })

    it("draws the countries of the world and the US states", async function () {
      const world = widgetWith(table(["Einwohner"], [["Deutschland", 84], ["FRA", 68], ["Polen", 37]]), [mapTab({ regions: "world" })])
      await drawn(world, 239, 3)
      unmountAll()
      const us = widgetWith(table(["Population"], [["California", 39], ["TX", 30], ["New York", 19]]), [mapTab({ regions: "us" })])
      await drawn(us, 51, 3)
    })

    it("follows edits of the table", async function () {
      const widget = widgetWith(laender(), [mapTab({ regions: "DE" })], { edit: true })
      await drawn(widget, 16, 4)
      const datasets = laender()
      datasets.sets.push({ name: "Hessen", color: "#3f51b5", colors: [], data: [640, "CDU"] })
      widget.sharedState = { ...widget.sharedState, chart: { ...widget.sharedState.chart, datasets } }
      await drawn(widget, 16, 5)
    })

    it("never draws colors that could load a file", async function () {
      const widget = widgetWith(laender(), [mapTab({ regions: "DE", colors: ["url(https://evil.example/p.svg#p)", "#000000"] })])
      await drawn(widget, 16, 4)
      assert.notInclude(mapOf(widget).shadowRoot.innerHTML, "evil.example")
    })

    it("shows the table in place of a map of unknown regions", async function () {
      const widget = widgetWith(laender(), [mapTab({ regions: "ZZ" })])
      await waitFor(() => /no map of the regions "ZZ"/.test(problemOf(widget)), "the problem")
      const shown = (await waitFor(() => tableOf(widget), "the table"))!
      assert.isFalse(shown.classList.contains("sr-only"))
      assert.lengthOf(shown.querySelectorAll("tbody tr"), 6)
    })
  })

  describe("editing", function () {
    it("offers the map as a chart type and turns a tab into a world map", async function () {
      assert.include(availableCharts, "Map")
      const widget = widgetWith(table(["Einwohner"], [["Deutschland", 84], ["Frankreich", 68]]), [{ id: "viz-1", name: "Balken", selectedType: "Bar" }], { edit: true })
      await widget.updateComplete
      widget.changeVizType("viz-1", "Map")
      await drawn(widget, 239, 2)
      assert.deepEqual(saved(widget).visualizations[0].map, { regions: "world" })
      widget.changeVizMap("viz-1", { column: "Einwohner" })
      await waitFor(() => saved(widget).visualizations[0].map.column === "Einwohner", "the column")
      assert.equal(saved(widget).visualizations[0].map.regions, "world", "the regions changed")
      // Back and forth keeps the settings.
      widget.changeVizType("viz-1", "Line")
      widget.changeVizType("viz-1", "Map")
      await waitFor(() => saved(widget).visualizations[0].selectedType === "Map", "the type")
      assert.deepEqual(saved(widget).visualizations[0].map, { regions: "world", column: "Einwohner" })
    })

    it("adds a row for each region the table lacks", async function () {
      const widget = widgetWith(table(["Schüler"], [["Bayern", 1650], ["Atlantis", 7]]), [mapTab({ regions: "DE" })], { edit: true })
      await drawn(widget, 16, 1)
      const button = await waitFor(() => widget.shadowRoot.querySelector("sl-button.add-regions"), "the button")
      button.click()
      await waitFor(() => saved(widget).chart.datasets.sets.length === 17, "16 Länder and Atlantis")
      const names = saved(widget).chart.datasets.sets.map((row: any) => row.name)
      assert.deepEqual(names.slice(0, 2), ["Bayern", "Atlantis"])
      assert.notInclude(names.slice(2), "Bayern")
      // Named in the widget's language.
      const nrw = (await set("DE")).regions.find((region) => region[0] === "DE-NW")!
      assert.include(names, regionName(nrw, widget.localize.getLocale()))
      assert.deepEqual(saved(widget).chart.datasets.sets[2].data, [null])
      await widget.addMapRegions("viz-1")
      await wait(100)
      assert.lengthOf(saved(widget).chart.datasets.sets, 17, "a second call added rows")
    })

    it("keeps the region controls from learners without changeOptions, and adding rows from those without addRemoveData", async function () {
      const widget = widgetWith(laender(), [mapTab({ regions: "DE" })], { teacherOptions: { changeOptions: false, addRemoveData: false } })
      await drawn(widget, 16, 4)
      const select = await waitFor(() => widget.shadowRoot.querySelector("wwci-select.select-regions"), "the region select")
      assert.isTrue(select.disabled)
      assert.isNull(widget.shadowRoot.querySelector("sl-button.add-regions"))
    })

    it("reads a map block without writing it", async function () {
      for (const edit of [false, true]) {
        const widget = widgetWith(laender(), [mapTab({ regions: "DE", column: "Schüler", colors: ["#ffffff", "#08306b"] })], { edit })
        const text = widget.querySelector('script[slot="data"]').textContent
        await drawn(widget, 16, 4)
        await wait(300)
        assert.equal(widget.querySelector('script[slot="data"]').textContent, text)
        unmountAll()
      }
    })
  })
})

mocha.run()
