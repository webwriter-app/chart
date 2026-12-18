/// <reference types="mocha" />
import "mocha/mocha.js"
import { assert } from "chai"
import { getMochaConfig } from "@webwriter/build/test"
import "../src/widgets/webwriter-chart"
import { checkSpec, MAX_SPEC_BYTES, rowRecords, starterSpec, tableRecords } from "../src/model/vega-lite"
import { createView, guardedInterpreter, refusingLoader } from "../src/components/charts/vega-lite-runtime"
import vegaSnippet from "../snippets/vega-lite-chart.html"
import { mount, saved, unmountAll, wait, waitFor } from "./helpers"

mocha.setup(getMochaConfig())

const sortC = { field: "columnIndex", op: "min" }
const sortR = { field: "rowIndex", op: "min" }
const weatherColor = { field: "row", type: "nominal", sort: sortR, scale: { domain: ["Regen", "Sonne"], range: ["#1f77b4", "#ff7f0e"] }, title: null }
const top = { width: "container", height: 300 }

const weather = () => ({
  labels: ["Jan", "Feb", "Mär"],
  sets: [
    { name: "Regen", color: "#1f77b4", colors: [], data: [3, "4.5", 5] },
    { name: "Sonne", color: "#ff7f0e", colors: [], data: [5, 6, 7] },
  ],
})

/** The spec that the ingest service writes for clustered bars of two series over three categories, verbatim. */
const INGEST_EXAMPLE = JSON.parse(`{"data":{"name":"table"},"mark":"bar","encoding":{"x":{"field":"column","type":"nominal","sort":{"field":"columnIndex"},"title":null},"xOffset":{"field":"row","sort":{"field":"rowIndex"}},"y":{"field":"value","type":"quantitative","title":null},"color":{"field":"row","type":"nominal","sort":{"field":"rowIndex"},"scale":{"domain":["Regen","Sonne"],"range":["#1f77b4","#ff7f0e"]},"title":null}}}`)

type Viz = { id: string; name: string; selectedType: string; spec?: object }

function widgetWith(datasets: object, visualizations: Viz[], { edit = false, title = "Wetter", teacherOptions = {} } = {}) {
  const data = { visualizations, activeVisualizationId: visualizations[0].id, teacherOptions, chart: { title, datasets } }
  return mount(`<webwriter-chart showchart><script type="application/json" slot="data">${JSON.stringify(data)}</script></webwriter-chart>`, { edit })
}

const vegaTab = (spec: object, id = "viz-1"): Viz => ({ id, name: "Vega", selectedType: "Vega-Lite", spec })
const chartOf = (widget: any) => widget.shadowRoot.querySelector("vega-lite-chart")
const svgOf = (widget: any) => chartOf(widget)?.shadowRoot.querySelector(".vega-container svg.marks") as SVGSVGElement | null
/** The items of the marks of a type that the spec draws (not those of axes and legends). */
const marks = (widget: any, type: string) => Array.from(chartOf(widget)?.shadowRoot.querySelectorAll(`.vega-container g.mark-${type}.role-mark > *`) ?? []) as SVGElement[]
const problemOf = (widget: any) => chartOf(widget)?.shadowRoot.querySelector(".vega-problem")?.textContent ?? ""

async function drawn(widget: any, type: string, count: number) {
  try {
    await waitFor(() => marks(widget, type).length === count, `${count} ${type} marks`)
  } catch (error) {
    throw new Error(`${(error as Error).message} (got ${marks(widget, type).length}, problem "${problemOf(widget)}")`)
  }
  return marks(widget, type)
}

describe("Vega-Lite tabs", function () {
  this.timeout(30000)
  afterEach(unmountAll)

  describe("datasets", function () {
    it("gives the table as one record per cell with numbers by the widget's rule", function () {
      const records = tableRecords({ labels: ["a", "b", "c", "d"], sets: [{ name: "r1", color: "", colors: [], data: [1, "14.3", "14,3", null as any] }, { name: "r2", color: "", colors: [], data: [" 2 ", "x"] }] })
      assert.lengthOf(records, 8)
      assert.deepEqual(records[0], { row: "r1", rowIndex: 0, column: "a", columnIndex: 0, value: 1, text: "1" })
      assert.deepEqual(records.slice(1, 4).map((r) => [r.value, r.text]), [[14.3, "14.3"], [null, "14,3"], [null, ""]])
      assert.deepEqual(records.slice(4).map((r) => [r.row, r.rowIndex, r.column, r.columnIndex, r.value, r.text]), [
        ["r2", 1, "a", 0, 2, " 2 "], ["r2", 1, "b", 1, null, "x"], ["r2", 1, "c", 2, null, ""], ["r2", 1, "d", 3, null, ""],
      ])
    })

    it("gives the rows as one record per row, with the reserved fields winning", function () {
      const records = rowRecords({ labels: ["Masse", "Weg.Zeit", "row", "__proto__", "Name"], sets: [{ name: "A", color: "", colors: [], data: [1, "2.5", 9, 4, "Anna"] }, { name: "B", color: "", colors: [], data: [null as any, "n/a"] }] })
      assert.deepEqual(records[0], { Masse: 1, "Weg.Zeit": 2.5, row: "A", Name: "Anna", rowIndex: 0 })
      assert.deepEqual(records[1], { Masse: null, "Weg.Zeit": "n/a", row: "B", Name: null, rowIndex: 1 })
      assert.strictEqual(Object.getPrototypeOf(records[0]), Object.prototype)
    })
  })

  describe("security filter", function () {
    const refused = (spec: unknown, pattern: RegExp) => {
      const result = checkSpec(spec)
      assert.isFalse(result.ok, JSON.stringify(spec).slice(0, 80))
      if (!result.ok) assert.match(result.reason, pattern)
    }

    it("refuses url data anywhere", function () {
      refused({ data: { url: "https://example.invalid/data.json" }, mark: "point" }, /url/)
      refused({ layer: [{ data: { url: "data.csv" }, mark: "point" }] }, /url/)
      refused({ data: { name: "table" }, transform: [{ lookup: "row", from: { data: { url: "x.json" }, key: "row" } }], mark: "point" }, /url/)
      refused({ mark: "image", encoding: { url: { field: "text" } } }, /url/)
    })

    it("refuses links, usermeta, CSS url() and cursors that are not keywords", function () {
      refused({ mark: "bar", encoding: { href: { field: "text" } } }, /href/)
      refused({ mark: { type: "bar", href: "https://example.invalid" } }, /href/)
      refused({ mark: "bar", config: { mark: { href: "x" } } }, /href/)
      refused({ mark: "bar", usermeta: { embedOptions: {} } }, /usermeta/)
      refused({ mark: { type: "bar", fill: "url(https://example.invalid/a.svg#g)" } }, /url\(\)/)
      refused({ mark: { type: "bar", cursor: { expr: "'pointer'" } } }, /cursor/)
      refused({ mark: "bar", params: [{ name: "cursor", value: "wait" }] }, /cursor/)
      refused({ data: { graticule: true }, mark: "geoshape" }, /graticule/)
      refused({ data: { sequence: { start: 0, stop: 1e9 } }, mark: "point" }, /sequence/)
    })

    it("refuses a spec larger than 64 KiB and what is not an object", function () {
      const big = { mark: "point", description: "x".repeat(MAX_SPEC_BYTES) }
      const result = checkSpec(big)
      assert.isFalse(result.ok)
      assert.isTrue(!result.ok && result.tooLarge)
      for (const value of [null, [], "spec", 3]) assert.isFalse(checkSpec(value).ok)
    })

    it("lets inline data pass and gives a spec without data the table", function () {
      const result = checkSpec({ mark: "point", layer: [{ data: { values: [{ url: "https://example.invalid", href: "x" }] }, mark: "text" }], datasets: { other: [{ href: "y" }] } })
      assert.isTrue(result.ok)
      assert.deepEqual(result.ok && result.spec.data, { name: "table" })
      const sequence = checkSpec({ data: { sequence: { start: 0, stop: 100, step: 5 } }, mark: "point" })
      assert.isTrue(sequence.ok)
    })

    it("hands out a copy, so a check cannot be changed afterwards", function () {
      const spec = { data: { name: "rows" }, mark: "point" }
      const result = checkSpec(spec)
      assert.isTrue(result.ok)
      assert.notStrictEqual(result.ok && result.spec, spec)
      assert.notStrictEqual(result.ok && result.spec.data, spec.data)
    })
  })

  describe("drawing", function () {
    it("draws the ingest example from the table and draws again after a table edit", async function () {
      const widget = widgetWith(weather(), [vegaTab(INGEST_EXAMPLE)])
      const bars = await drawn(widget, "rect", 6)
      assert.deepEqual(bars.map((bar) => bar.getAttribute("fill")).sort(), ["#1f77b4", "#1f77b4", "#1f77b4", "#ff7f0e", "#ff7f0e", "#ff7f0e"])
      const container = chartOf(widget).shadowRoot.querySelector(".vega-container")
      assert.equal(container.getAttribute("role"), "graphics-document")
      assert.equal(container.getAttribute("aria-label"), "Wetter", "the widget title is the accessible name")
      // An edit in the Data tab arrives as a state change.
      const { chart } = widget.sharedState
      const datasets = { labels: [...chart.datasets.labels, "Apr"], sets: chart.datasets.sets.map((set: any, i: number) => ({ ...set, data: [...set.data, 8 + i] })) }
      widget.onStateChange(new CustomEvent("wwci-state-change", { detail: { state: { chart: { ...chart, datasets } } } }))
      await drawn(widget, "rect", 8)
      assert.equal(saved(widget).visualizations[0].spec.mark, "bar", "the spec stays as it was")
    })

    it("takes the width of its container, also after a resize", async function () {
      const widget = widgetWith(weather(), [vegaTab({ ...top, title: "Gestapelt", data: { name: "table" }, mark: "bar", encoding: { x: { field: "column", type: "nominal", sort: sortC }, y: { field: "value", type: "quantitative", stack: "zero" }, color: weatherColor } })])
      await drawn(widget, "rect", 6)
      const container = chartOf(widget).shadowRoot.querySelector(".vega-container") as HTMLElement
      const fits = () => Math.abs(Number(svgOf(widget)!.getAttribute("width")) - container.clientWidth) <= 1
      await waitFor(fits, "the container width")
      assert.equal(container.getAttribute("aria-label"), "Gestapelt", "the spec title is the accessible name")
      const host = widget.parentElement as HTMLElement
      host.style.width = "500px"
      await waitFor(() => container.clientWidth < 500 && fits(), "the narrower width")
      assert.isAtMost(widget.scrollWidth, widget.clientWidth + 1, "scrolls sideways")
    })

    // The specs that the ingest service writes for Office charts (stack, combos with a second axis, pies, stock, scatter, bubbles, data labels).
    const ingest: [string, () => object, object, Record<string, number>][] = [
      ["stacked bars", weather, { ...top, data: { name: "table" }, mark: "bar", encoding: { x: { field: "column", type: "nominal", sort: sortC, title: null }, y: { field: "value", type: "quantitative", stack: "zero", title: null }, color: weatherColor } }, { rect: 6 }],
      ["100 % areas", weather, { ...top, data: { name: "table" }, mark: "area", encoding: { x: { field: "column", type: "nominal", sort: sortC, title: null }, y: { field: "value", type: "quantitative", stack: "normalize", axis: { format: ".0%" }, title: null }, color: weatherColor } }, { area: 2 }],
      ["horizontal bars", weather, { ...top, data: { name: "table" }, mark: "bar", encoding: { y: { field: "column", type: "nominal", sort: sortC, title: null }, yOffset: { field: "row", sort: sortR }, x: { field: "value", type: "quantitative", stack: null, title: null }, color: weatherColor } }, { rect: 6 }],
      ["bars and a line on a second axis", weather, { ...top, title: "Kombi", data: { name: "table" }, layer: [
        { transform: [{ filter: { field: "rowIndex", oneOf: [0] } }], mark: "bar", encoding: { x: { field: "column", type: "nominal", sort: sortC, title: null }, y: { field: "value", type: "quantitative", title: null }, color: weatherColor } },
        { transform: [{ filter: { field: "rowIndex", oneOf: [1] } }], mark: { type: "line", point: true }, encoding: { x: { field: "column", type: "nominal", sort: sortC, title: null }, y: { field: "value", type: "quantitative", title: null, axis: { orient: "right" } }, color: weatherColor } },
      ], resolve: { scale: { y: "independent" } } }, { rect: 3, line: 1, symbol: 3 }],
      ["doughnut", weather, { ...top, data: { name: "table" }, transform: [{ filter: { field: "rowIndex", equal: 0 } }], mark: { type: "arc", innerRadius: 60 }, encoding: { theta: { field: "value", type: "quantitative", stack: true }, color: { field: "column", type: "nominal", sort: sortC }, order: { field: "columnIndex" } } }, { arc: 3 }],
      ["stock chart", () => ({ labels: ["Mo", "Di", "Mi", "Do"], sets: [["Open", 10, 12, 11, 13], ["High", 14, 15, 13, 16], ["Low", 9, 11, 10, 12], ["Close", 12, 11, 12, 15]].map(([name, ...data]) => ({ name, color: "#000000", colors: [], data })) }),
        { ...top, data: { name: "table" }, transform: [{ pivot: "rowIndex", value: "value", groupby: ["column", "columnIndex"] }], encoding: { x: { field: "column", type: "ordinal", sort: sortC, title: null }, color: { condition: { test: "datum['0'] <= datum['3']", value: "#06982d" }, value: "#ae1325" } }, layer: [
          { mark: "rule", encoding: { y: { field: "2", type: "quantitative", scale: { zero: false }, title: null }, y2: { field: "1" } } },
          { mark: "bar", encoding: { y: { field: "0", type: "quantitative" }, y2: { field: "3" } } },
        ] }, { rule: 4, rect: 4 }],
      ["scatter of rows with an escaped field name", () => ({ labels: ["Masse", "Weg.Zeit"], sets: [["A", 1, 2], ["B", 2, 3], ["C", 3, 5]].map(([name, ...data]) => ({ name, color: "#000000", colors: [], data })) }),
        { ...top, data: { name: "rows" }, mark: "point", encoding: { x: { field: "Masse", type: "quantitative", scale: { zero: false } }, y: { field: "Weg\\.Zeit", type: "quantitative", scale: { zero: false } }, color: { field: "row", type: "nominal", sort: sortR, scale: { domain: ["A", "B", "C"], range: ["#111111", "#222222", "#333333"] } } } }, { symbol: 3 }],
      ["bubbles and a line in row order", () => ({ labels: ["Masse", "Weg.Zeit", "Größe"], sets: [["A", 1, 2, 3], ["B", 2, 3, 5], ["C", 3, 5, 2]].map(([name, ...data]) => ({ name, color: "#000000", colors: [], data })) }),
        { ...top, data: { name: "rows" }, layer: [
          { mark: "circle", encoding: { x: { field: "Masse", type: "quantitative", scale: { zero: false } }, y: { field: "Weg\\.Zeit", type: "quantitative" }, size: { field: "Größe", type: "quantitative" } } },
          { mark: "line", encoding: { x: { field: "Masse", type: "quantitative" }, y: { field: "Weg\\.Zeit", type: "quantitative" }, order: { field: "rowIndex" } } },
        ] }, { symbol: 3, line: 1 }],
      ["data labels in a nested layer", weather, { ...top, data: { name: "table" }, encoding: { x: { field: "column", type: "nominal", sort: sortC, title: null }, xOffset: { field: "row", sort: sortR }, y: { field: "value", type: "quantitative", title: null } }, layer: [
        { mark: "bar", encoding: { color: weatherColor } },
        { layer: [{ mark: { type: "text", dy: -5 }, encoding: { text: { field: "value", type: "quantitative", format: ".0%" } } }] },
      ] }, { rect: 6, text: 6 }],
    ]

    for (const [name, table, spec, expected] of ingest) {
      it(`draws the ingest's ${name}`, async function () {
        // The ingest gives every top-level spec a title, which is also the chart's accessible name.
        const titled = { title: name, ...spec } as { title: string }
        const widget = widgetWith(table(), [vegaTab(titled)])
        for (const [type, count] of Object.entries(expected)) await drawn(widget, type, count)
        assert.equal(problemOf(widget), "")
        const container = chartOf(widget).shadowRoot.querySelector(".vega-container") as HTMLElement
        assert.equal(container.getAttribute("aria-label"), titled.title)
        await waitFor(() => Math.abs(Number(svgOf(widget)!.getAttribute("width")) - container.clientWidth) <= 1, "the container width")
        if (name === "stock chart") {
          // Open <= Close is green: Monday 10/12, Tuesday 12/11, Wednesday 11/12, Thursday 13/15.
          const fills = marks(widget, "rect").map((bar) => bar.getAttribute("fill"))
          assert.deepEqual(fills, ["#06982d", "#ae1325", "#06982d", "#06982d"])
        }
        if (name === "data labels in a nested layer") {
          assert.include(marks(widget, "text").map((text) => text.textContent), "450%")
        }
      })
    }

    it("draws both tabs of the snippet: a climate diagram and stacked days", async function () {
      const widget = mount(vegaSnippet)
      await drawn(widget, "line", 1)
      await drawn(widget, "rect", 12)
      await drawn(widget, "symbol", 12)
      widget.switchVisualization("viz-2")
      await drawn(widget, "rect", 24)
    })

    it("exports the Vega-Lite chart as PNG and the table as CSV", async function () {
      const widget = widgetWith(weather(), [vegaTab(INGEST_EXAMPLE)])
      await drawn(widget, "rect", 6)
      const png = (await waitFor(() => widget.exportPng(), "the picture"))!
      assert.equal(png.type, "image/png")
      assert.isAbove(png.size, 200)
      const csv = widget.exportCsv() as File
      assert.include(await csv.text(), "Regen")
    })

    it("refreshes for print", async function () {
      const widget = widgetWith(weather(), [vegaTab(INGEST_EXAMPLE)])
      await drawn(widget, "rect", 6)
      window.dispatchEvent(new Event("beforeprint"))
      window.dispatchEvent(new Event("afterprint"))
      assert.isOk(widget.shadowRoot.querySelector(".chart-display-wrap.vega-lite"))
      await drawn(widget, "rect", 6)
    })
  })

  describe("refused specs", function () {
    const bar = { id: "viz-2", name: "Bars", selectedType: "Bar" }

    it("shows why it refuses url data and keeps the rest of the widget working", async function () {
      const widget = widgetWith(weather(), [vegaTab({ data: { url: "https://example.invalid/data.json" }, mark: "point" }), bar])
      await waitFor(() => /url is not allowed/.test(problemOf(widget)), "the message")
      assert.isNull(svgOf(widget))
      assert.equal(chartOf(widget).shadowRoot.querySelector(".vega-problem").getAttribute("role"), "alert")
      widget.switchVisualization("viz-2")
      await waitFor(() => widget.shadowRoot.querySelector("bar-chart")?.chartHelper?.chart, "the bar chart of the other tab")
    })

    it("shows a message for a spec larger than 64 KiB", async function () {
      const widget = widgetWith(weather(), [vegaTab({ ...INGEST_EXAMPLE, description: "x".repeat(70000) })])
      await waitFor(() => /64 KiB/.test(problemOf(widget)), "the size message")
      assert.isNull(svgOf(widget))
    })

    it("shows the compile error of a broken spec", async function () {
      const widget = widgetWith(weather(), [vegaTab({ mark: "no-such-mark" })])
      await waitFor(() => /cannot be drawn/.test(problemOf(widget)), "the compile error")
    })

    it("runs no code from expressions that reach for constructors, Function or eval", async function () {
      const win = window as any
      delete win.__wwPwned
      const attempts = [
        "datum.constructor.constructor('window.__wwPwned = 1')()",
        "eval('window.__wwPwned = 1')",
        "datum.constructor",
        "join({join: datum.row.constructor.assign}, datum.row.constructor.prototype, {wwPolluted: 1})",
      ]
      for (const expression of attempts) {
        const widget = widgetWith(weather(), [vegaTab({ data: { name: "table" }, transform: [{ calculate: expression, as: "probe" }], mark: "point", encoding: { x: { field: "column", type: "nominal" } } })])
        await waitFor(() => /cannot be drawn/.test(problemOf(widget)), `the refusal of ${expression}`)
        unmountAll()
      }
      // Spelled so that no check can see the name: the guard hands out no constructors, prototypes or functions.
      const probes = {
        ctor: "datum['con' + 'structor'] == null ? 'blocked' : 'open'",
        proto: "datum.row['__pro' + 'to__'] == null ? 'blocked' : 'open'",
        literalProto: "datum['__proto__'] == null ? 'blocked' : 'open'",
        method: "datum.row.big == null ? 'blocked' : 'open'",
        gadget: "join({join: datum['con' + 'structor']}, 'x') == null ? 'blocked' : 'open'",
      }
      for (const [name, expression] of Object.entries(probes)) {
        const widget = widgetWith(weather(), [vegaTab({ data: { name: "table" }, transform: [{ filter: "datum.rowIndex == 0 && datum.columnIndex == 0" }, { calculate: expression, as: "probe" }], mark: "text", encoding: { text: { field: "probe" } } })])
        await waitFor(() => marks(widget, "text").length === 1 || /cannot be drawn/.test(problemOf(widget)), `the probe ${name}`)
        if (marks(widget, "text").length) assert.equal(marks(widget, "text")[0].textContent, "blocked", name)
        unmountAll()
      }
      assert.isUndefined(win.__wwPwned)
      assert.isUndefined(({} as any).wwPolluted)
    })

    it("keeps CSS url() out of colors that expressions compute", async function () {
      const widget = widgetWith(weather(), [vegaTab({ data: { name: "table" }, mark: { type: "bar", fill: { expr: "'ur' + 'l(https://example.invalid/a.svg#g)'" } }, encoding: { x: { field: "column", type: "nominal" }, y: { field: "value", type: "quantitative" } } })])
      const bars = await drawn(widget, "rect", 6)
      for (const bar of bars) assert.notMatch(bar.getAttribute("fill") ?? "", /url/i)
    })

    it("loads nothing, even for a spec that skips the filter", async function () {
      for (const method of ["load", "sanitize", "http", "file"] as const) {
        let failed = false
        try { await (refusingLoader[method] as any)("https://example.invalid/x.json") } catch { failed = true }
        assert.isTrue(failed, method)
      }
      const requests: string[] = []
      const fetchBefore = window.fetch
      const openBefore = XMLHttpRequest.prototype.open
      window.fetch = ((input: RequestInfo) => { requests.push(String(input)); return fetchBefore(input) }) as typeof fetch
      XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: any[]) { requests.push(String(args[1])); return (openBefore as any).apply(this, args) }
      try {
        const container = document.createElement("div")
        document.body.append(container)
        const errors: string[] = []
        const { view } = createView({ data: { url: "https://example.invalid/data.json" }, mark: "point", encoding: { x: { field: "a", type: "quantitative" } } }, container, { theme: {}, description: "probe", onError: (message) => errors.push(message) })
        await view.runAsync().catch(() => {})
        await wait(200)
        view.finalize()
        container.remove()
        assert.deepEqual(requests, [])
      } finally {
        window.fetch = fetchBefore
        XMLHttpRequest.prototype.open = openBefore
      }
      assert.hasAllKeys(guardedInterpreter, ["operator", "parameter", "event", "handler", "encode"])
    })
  })

  describe("editing", function () {
    const toggle = (widget: any) => widget.shadowRoot.querySelector("sl-button.spec-editor-toggle")
    const editorOf = (widget: any) => widget.shadowRoot.querySelector("vega-lite-editor")

    it("lets authors see, edit and apply the spec as JSON", async function () {
      const widget = widgetWith(weather(), [vegaTab(INGEST_EXAMPLE)], { edit: true })
      await drawn(widget, "rect", 6)
      ;(await waitFor(() => toggle(widget), "the editor button")).click()
      const editor = await waitFor(() => editorOf(widget), "the editor")
      await editor.updateComplete
      const textarea = editor.shadowRoot.querySelector("textarea") as HTMLTextAreaElement
      assert.isTrue(editor.shadowRoot.delegatesFocus)
      editor.focus({ preventScroll: true })
      assert.strictEqual(editor.shadowRoot.activeElement, textarea)
      assert.deepEqual(JSON.parse(textarea.value), INGEST_EXAMPLE)
      textarea.value = "{ not json"
      textarea.dispatchEvent(new InputEvent("input"))
      editor.apply()
      await editor.updateComplete
      assert.match(editor.shadowRoot.querySelector(".error").textContent, /not valid JSON/)
      assert.equal(saved(widget).visualizations[0].spec.mark, "bar", "invalid JSON reached the data block")
      textarea.value = JSON.stringify({ ...INGEST_EXAMPLE, mark: "line", encoding: { ...INGEST_EXAMPLE.encoding, xOffset: undefined } })
      textarea.dispatchEvent(new InputEvent("input"))
      editor.apply()
      await waitFor(() => saved(widget).visualizations[0].spec.mark === "line", "the applied spec in the data block")
      await drawn(widget, "line", 2)
      // A spec that does not compile shows its error under the editor.
      textarea.value = JSON.stringify({ mark: "no-such-mark" })
      textarea.dispatchEvent(new InputEvent("input"))
      editor.apply()
      await waitFor(() => /cannot be drawn/.test(problemOf(widget)), "the compile error")
    })

    it("opens the editor with the chart settings action", async function () {
      const widget = widgetWith(weather(), [vegaTab(INGEST_EXAMPLE)], { edit: true })
      await widget.updateComplete
      widget.configureChart()
      await waitFor(() => editorOf(widget), "the editor")
      assert.isFalse(widget.shadowRoot.querySelector("#settings").open, "the options dialog opened")
    })

    it("follows changeOptions for learners", async function () {
      const locked = widgetWith(weather(), [vegaTab(INGEST_EXAMPLE)], { teacherOptions: { changeOptions: false } })
      await drawn(locked, "rect", 6)
      assert.isNull(toggle(locked), "learners without changeOptions can edit the spec")
      unmountAll()
      const open = widgetWith(weather(), [vegaTab(INGEST_EXAMPLE)])
      await drawn(open, "rect", 6)
      assert.isOk(await waitFor(() => toggle(open), "the editor button"))
    })

    it("turns a tab into a Vega-Lite tab with grouped bars of the table", async function () {
      const widget = widgetWith(weather(), [{ id: "viz-1", name: "Bars", selectedType: "Bar" }], { edit: true })
      await widget.updateComplete
      widget.changeVizType("viz-1", "Vega-Lite")
      await drawn(widget, "rect", 6)
      assert.deepEqual(saved(widget).visualizations[0].spec, starterSpec())
      assert.equal(saved(widget).visualizations[0].selectedType, "Vega-Lite")
      // Back and forth keeps the spec.
      widget.changeVizType("viz-1", "Line")
      widget.changeVizType("viz-1", "Vega-Lite")
      await waitFor(() => saved(widget).visualizations[0].selectedType === "Vega-Lite", "the type")
      assert.deepEqual(saved(widget).visualizations[0].spec, starterSpec())
    })

    it("reads a Vega-Lite block without writing it", async function () {
      for (const edit of [false, true]) {
        const widget = widgetWith(weather(), [vegaTab(INGEST_EXAMPLE)], { edit })
        const text = widget.querySelector('script[slot="data"]').textContent
        await drawn(widget, "rect", 6)
        await wait(300)
        assert.equal(widget.querySelector('script[slot="data"]').textContent, text)
        unmountAll()
      }
    })
  })
})

mocha.run()
