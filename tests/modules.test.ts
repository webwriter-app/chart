/// <reference types="mocha" />
import "mocha/mocha.js"
import { assert } from "chai"
import { connectEffect, getMochaConfig } from "@webwriter/build/test"
import { computed, signal } from "@webwriter/lit"
import { WebwriterChart } from "../src/widgets/webwriter-chart"
import rainCsv from "./fixtures/rain.csv"
import noRowsCsv from "./fixtures/no-rows.csv"
import snippet from "../snippets/scatterplot-exercise.html"
import barSnippet from "../snippets/bar+line-chart.html"
import meanSnippet from "../snippets/mean-median-exercise.html"
import pieSnippet from "../snippets/pie+doughnut-chart.html"
import polarSnippet from "../snippets/polar-area-chart.html"
import radarSnippet from "../snippets/radar-chart.html"
import sunscreenSnippet from "../snippets/sunscreen-exercise.html"
import vegaLiteSnippet from "../snippets/vega-lite-chart.html"
import { themedPalette } from "../src/components/theme"
import { availableRegressions } from "../src/components/charts/chart-registry"
import { block, mount, saved, unmountAll, wait, waitFor } from "./helpers"

mocha.setup(getMochaConfig())

const scatterOf = (widget: any) => widget.shadowRoot.querySelector("scatter-chart-js")

async function ready(widget: any) {
  await widget.updateComplete
  widget.showPanel("viz-scatterplot-fixed")
  await waitFor(() => scatterOf(widget)?._chart, "the scatter plot")
  await widget.updateComplete
  return scatterOf(widget)
}

const key = (name: string) => new KeyboardEvent("keydown", { key: name, bubbles: true, composed: true, cancelable: true })

describe("<webwriter-chart>", function () {
  this.timeout(30000)
  afterEach(unmountAll)

  for (const mode of ["read", "edit"]) {
    const edit = mode === "edit"
    describe(`${mode} mode`, function () {
      let widget: any, scatter: any
      beforeEach(async function () {
        widget = mount(snippet, { edit })
        scatter = await ready(widget)
      })

      it("renders the scatter plot from the data block", function () {
        assert.equal(widget.sharedState.chart.title, "Betriebszahlen")
        assert.lengthOf(scatter._plotPoints(), 11)
      })

      it("passes permissions to the components in the shadow tree", function () {
        assert.equal(scatter.editing, edit)
        assert.notProperty(saved(widget), "editable")
      })

      it("writes a state change to the data block once", async function () {
        const keysBefore = Object.keys(saved(widget)).sort().join()
        widget.sharedState = { ...widget.sharedState, regressionType: "none" }
        await waitFor(() => saved(widget).regressionType === "none", "the write")
        assert.lengthOf(widget.querySelectorAll('script[slot="data"]'), 1)
        assert.notProperty(saved(widget).chart, "optionDefinition")
        assert.equal(saved(widget).chart.title, "Betriebszahlen")
        assert.equal(Object.keys(saved(widget)).sort().join(), keysBefore)
      })

      it("takes over a change of the data block from outside", async function () {
        const data = saved(widget)
        data.chart.title = "Von aussen"
        block(widget)!.textContent = JSON.stringify(data)
        await waitFor(() => widget.sharedState.chart.title === "Von aussen", "the outside change")
      })

      it("removes the selection with the Delete key while the plot has the focus", async function () {
        const count = () => scatter._getWorkingSets().length
        const before = count()
        assert.isAbove(before, 1)
        scatter._sel.add(0); scatter._selCount = 1
        scatter.focus()
        const event = key("Delete")
        scatter.dispatchEvent(event)
        assert.isTrue(event.defaultPrevented, "the key was not handled")
        await waitFor(() => count() === before - 1, "the point to be removed")
      })

      it("leaves the key to the page without a selection", function () {
        scatter._sel.clear(); scatter._selCount = 0
        const before = scatter._getWorkingSets().length
        const event = key("Backspace")
        scatter.dispatchEvent(event)
        assert.isFalse(event.defaultPrevented, "Backspace was swallowed")
        assert.lengthOf(scatter._getWorkingSets(), before)
      })

      it("does not delete a selection from another control", function () {
        scatter._sel.add(0); scatter._selCount = 1
        widget.focus()
        assert.isTrue(document.activeElement === widget && !scatter.matches(":focus-within"), "the focus did not leave the plot")
        const before = scatter._getWorkingSets().length
        const event = key("Delete")
        widget.dispatchEvent(event)
        assert.isFalse(event.defaultPrevented, "Delete was handled outside the plot")
        assert.lengthOf(scatter._getWorkingSets(), before)
        scatter._sel.clear(); scatter._selCount = 0
      })

      it("moves between points, selects and clears with the keyboard", async function () {
        const canvas = scatter.shadowRoot.querySelector("#chart-canvas") as HTMLCanvasElement
        assert.isFalse(widget.hasAttribute("tabindex"), "the host must allow sequential focus into its controls")
        assert.isFalse(scatter.hasAttribute("tabindex"), "the plot must allow sequential focus into the canvas")
        assert.equal(canvas.tabIndex, 0, "the canvas is not a tab stop")
        assert.isString(canvas.getAttribute("aria-label"))
        canvas.focus()
        const press = (name: string, shift = false) => {
          const event = new KeyboardEvent("keydown", { key: name, shiftKey: shift, bubbles: true, composed: true, cancelable: true })
          canvas.dispatchEvent(event)
          return event
        }
        assert.isTrue(press("ArrowRight").defaultPrevented)
        const first = scatter._kbIdx
        assert.isNumber(first, "the cursor did not start")
        assert.include(scatter._announcement, "Point")
        press("ArrowRight"); press("ArrowUp")
        assert.isNumber(scatter._kbIdx)
        assert.isTrue(press("Enter").defaultPrevented)
        assert.isTrue(scatter._sel.has(scatter._kbIdx), "Enter did not select")
        assert.equal(scatter._selCount, 1)
        press(" ")
        assert.equal(scatter._selCount, 0, "Space did not deselect")
        assert.isFalse(press("Escape").defaultPrevented, "Escape without a selection was swallowed")
        scatter._sel.add(scatter._kbIdx); scatter._selCount = 1
        const at = () => Number(scatter._getWorkingSets()[scatter._kbIdx].data[scatter.xAxisIndex])
        const before = at()
        assert.isTrue(press("ArrowRight", true).defaultPrevented)
        assert.notEqual(at(), before, "Shift+ArrowRight did not move the point")
        assert.isTrue(scatter._hasPendingChanges)
        assert.isTrue(press("Escape").defaultPrevented)
        assert.equal(scatter._selCount, 0)
      })

      it("drags a selected point with a touch", async function () {
        const canvas = scatter.shadowRoot.querySelector("#chart-canvas") as HTMLCanvasElement
        const chart = scatter._chart
        const index = 0
        const xi = scatter.xAxisIndex, yi = scatter.yAxisIndex
        const set = scatter._getWorkingSets()[index]
        const startX = Number(set.data[xi])
        const rect = canvas.getBoundingClientRect()
        const at = (x: number, y: number) => new Touch({ identifier: 1, target: canvas, clientX: rect.left + x, clientY: rect.top + y })
        const px = chart.scales.x.getPixelForValue(Number(set.data[xi]))
        const py = chart.scales.y.getPixelForValue(Number(set.data[yi]))
        scatter._sel.add(index); scatter._selCount = 1
        const fire = (type: string, touch: Touch) => {
          const event = new TouchEvent(type, { touches: type === "touchend" ? [] : [touch], changedTouches: [touch], bubbles: true, cancelable: true })
          canvas.dispatchEvent(event)
          return event
        }
        assert.isTrue(fire("touchstart", at(px, py)).defaultPrevented, "the touch did not grab the selected point")
        fire("touchmove", at(px + 30, py - 30))
        fire("touchmove", at(px + 60, py - 40))
        fire("touchend", at(px + 60, py - 40))
        assert.isTrue(scatter._hasPendingChanges, "the point did not move")
        assert.isAbove(Number(scatter._getWorkingSets()[index].data[xi]), startX)
        assert.isFalse(scatter.ptr._touchDragging)
      })

      it("follows a print dialog with its panels", async function () {
        const main = widget.shadowRoot.querySelector("#main") as HTMLElement
        window.dispatchEvent(new Event("beforeprint"))
        assert.isTrue(main.classList.contains("printing"))
        window.dispatchEvent(new Event("afterprint"))
        assert.isFalse(main.classList.contains("printing"))
      })

      it("cleans up print listeners and panel state on disconnect", function () {
        const main = widget.shadowRoot.querySelector("#main") as HTMLElement
        const original = widget.className
        window.dispatchEvent(new Event("beforeprint"))
        try {
          assert.isTrue(main.classList.contains("printing"))
          assert.equal(widget.className, original)
          widget.remove()
          assert.isFalse(main.classList.contains("printing"))
          window.dispatchEvent(new Event("beforeprint"))
          assert.isFalse(main.classList.contains("printing"))
        } finally {
          window.dispatchEvent(new Event("afterprint"))
        }
      })

      it("starts renaming a tab with F2", async function () {
        const tab = widget.shadowRoot.querySelector('#chart-tab-data') as HTMLElement
        tab.dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true, composed: true, cancelable: true }))
        assert.equal(widget.editingVisualizationId, "data")
        await widget.updateComplete
        const title = widget.shadowRoot.querySelector(".tab-label-editing")!
        assert.isTrue(title.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, composed: true, cancelable: true })))
        assert.equal(widget.editingVisualizationId, "data")
        widget.cancelInlineTabRename()
      })

      it("keeps the delete action out of the drawer", function () {
        assert.isTrue(widget.options.deleteSelection.hidden)
        assert.isString(widget.options.configureChart.label)
      })
    })
  }

  it("follows contenteditable at runtime", async function () {
    const widget = mount(snippet)
    const scatter = await ready(widget)
    assert.isFalse(scatter.editing, "starts as reader")
    widget.setAttribute("contenteditable", "")
    await waitFor(() => scatter.editing === true, "edit mode")
    widget.removeAttribute("contenteditable")
    await waitFor(() => scatter.editing === false, "read mode again")
  })

  it("applies the defaults without a block and creates one with slot=data on the first change", async function () {
    const widget = mount("<webwriter-chart></webwriter-chart>", { edit: true })
    await widget.updateComplete
    assert.equal(widget.sharedState.chart.title, "My Chart")
    assert.isNull(block(widget), "a block appeared without a change")
    widget.sharedState = { ...widget.sharedState, regressionType: "linear" }
    await waitFor(() => block(widget), "the block")
    assert.equal(block(widget)!.getAttribute("slot"), "data")
    assert.equal(block(widget)!.getAttribute("type"), "application/json")
    assert.equal(saved(widget).regressionType, "linear")
  })

  describe("saved state", function () {
    const withBlock = (data: object) =>
      mount(`<webwriter-chart><script type="application/json" slot="data">${JSON.stringify(data)}</script></webwriter-chart>`, { edit: true })

    it("reads the regression names that older versions saved", async function () {
      const names = {
        linear: "Linear Regression", quadratic: "Polynomial Regression", loess: "Local Regression",
        Linear_Regression: "Linear Regression", Logarithmic_Regression: "Logarithmic Regression", "Local Regression": "Local Regression",
      }
      for (const [name, read] of Object.entries(names)) {
        const widget = withBlock({ regressionType: name })
        await widget.updateComplete
        assert.equal(widget.sharedState.regressionType, read, name)
      }
      for (const value of [null, 3]) {
        const widget = withBlock({ regressionType: value })
        await widget.updateComplete
        assert.equal(widget.sharedState.regressionType, "none", String(value))
      }
    })

    it("shows and picks the regression model in its menu", async function () {
      const widget = mount(snippet, { edit: true })
      const scatter = await ready(widget)
      const select = await waitFor(() => widget.shadowRoot.querySelector("sl-select.select-regression"), "the model menu")
      await waitFor(() => select.selectedOptions?.[0]?.getTextLabel() === "Linear Regression", "the saved model in the menu")
      select.value = String(availableRegressions.indexOf("Exponential Regression"))
      select.dispatchEvent(new CustomEvent("sl-change", { bubbles: true, composed: true }))
      await waitFor(() => saved(widget).regressionType === "Exponential Regression", "the write")
      await waitFor(() => scatter._computeChartAnnotations().formula, "the fitted curve")
    })

    it("moves the points of a version 1 scatter block into the table, with their title", async function () {
      const widget = withBlock({
        activeVisualizationId: "viz-scatterplot-fixed",
        scatterDatasets: {
          title: "Runs",
          sets: [{
            color: "#112233", name: "Run", ids: [1, 2, 3], labels: ["km", "min"], typeOfEachData: ["number", "number"],
            dimensional_data: [{ data: [5, 30], selected: false }, { data: [10, 62], selected: false }, { data: [8, 50], selected: false }],
            filter: { label: "", type: "none", index_in_labels: -1 },
          }],
          selected: { axis: { x: "min", y: "km" }, dataset_indexes: [0] },
        },
        chart: { title: "My fancy Chart", selectedType: "Scatter plot", datasets: { labels: ["Red"], sets: [{ name: "A", color: "#000000", colors: ["#000000"], data: [1] }] } },
      })
      await waitFor(() => widget.sharedState.chart.datasets.sets.length === 3, "the migration")
      assert.equal(widget.sharedState.chart.title, "Runs")
      assert.deepEqual(widget.sharedState.chart.datasets.labels, ["km", "min"])
      assert.deepEqual(widget.sharedState.chart.datasets.sets.map((set: any) => [set.name, ...set.data]), [["Run 1", 5, 30], ["Run 2", 10, 62], ["Run 3", 8, 50]])
      assert.equal(widget.scatterXAxis, 1)
      assert.equal(widget.scatterYAxis, 0)
      await waitFor(() => saved(widget).chart.title === "Runs", "the write")
      await waitFor(() => !("scatterDatasets" in saved(widget)), "the old points to leave the block")
      assert.lengthOf(saved(widget).chart.datasets.sets, 3)
    })

    it("keeps the points of a version 1 block until the scatter plot moves them into the table", async function () {
      const legacy = {
        title: "Runs",
        sets: [{ color: "#112233", name: "Run", ids: [1, 2], labels: ["km", "min"], typeOfEachData: ["number", "number"], dimensional_data: [{ data: [5, 30], selected: false }, { data: [10, 62], selected: false }], filter: { label: "", type: "none", index_in_labels: -1 } }],
        selected: { axis: { x: "km", y: "min" }, dataset_indexes: [0] },
      }
      const widget = withBlock({ activeVisualizationId: "viz-1", visualizations: [{ id: "viz-1", name: "Bars", selectedType: "Bar" }], scatterDatasets: legacy })
      await widget.updateComplete
      widget.sharedState = { ...widget.sharedState, regressionType: "Linear Regression" }
      await waitFor(() => saved(widget).regressionType === "Linear Regression", "the write")
      assert.deepEqual(saved(widget).scatterDatasets, legacy)
    })

    it("keeps unapplied plot edits out of the data block", async function () {
      const widget = mount(snippet, { edit: true })
      const scatter = await ready(widget)
      scatter._hasPendingChanges = true
      await waitFor(() => widget.sharedState.hasPendingScatterChanges, "the pending edits")
      await new Promise((resolve) => setTimeout(resolve, 100))
      assert.notProperty(saved(widget), "hasPendingScatterChanges")
      // A flag that an older version saved is ignored, and it goes with the next change, not with a read.
      const older = withBlock({ ...saved(widget), regressionType: "none", hasPendingScatterChanges: true })
      await older.updateComplete
      assert.notOk(older.sharedState.hasPendingScatterChanges, "pending edits came back from the block")
      older.sharedState = { ...older.sharedState }
      await wait(100)
      assert.isTrue(saved(older).hasPendingScatterChanges, "a state without a change wrote the block")
      older.sharedState = { ...older.sharedState, regressionType: "Linear Regression" }
      await waitFor(() => saved(older).regressionType === "Linear Regression", "the write")
      assert.notProperty(saved(older), "hasPendingScatterChanges")
    })

    it("derives the scatter datasets without writing them", async function () {
      const widget = mount(sunscreenSnippet)
      const text = block(widget)!.textContent
      await waitFor(() => widget.sharedState.scatterDatasets.sets.length === 12, "the derived datasets")
      await wait(300)
      assert.equal(block(widget)!.textContent, text)
      // A copy that an older version saved goes with the next change.
      const data = { ...JSON.parse(text!), scatterDatasets: widget.sharedState.scatterDatasets }
      unmountAll()
      const older = withBlock(data)
      await waitFor(() => older.sharedState.scatterDatasets.sets.length === 12, "the derived datasets")
      await wait(300)
      assert.property(saved(older), "scatterDatasets", "reading the block wrote it")
      older.sharedState = { ...older.sharedState, regressionType: "none" }
      await waitFor(() => saved(older).regressionType === "none", "the write")
      assert.notProperty(saved(older), "scatterDatasets")
    })

    it("offers Show Mean for a scatter plot of two number columns", async function () {
      const widget = mount(meanSnippet, { edit: true })
      await ready(widget)
      widget.configureChart()
      const settings = widget.shadowRoot.querySelector("wwci-chart-settings")
      const names = () => Array.from(settings.shadowRoot.querySelectorAll(".text"), (p: any) => p.textContent.trim())
      await waitFor(() => names().includes("Show Mean"), "Show Mean in the settings")
    })
  })

  it("lets learners apply plot edits to the table only with changeData and addRemoveData", async function () {
    const applyButton = (widget: any) => widget.shadowRoot.querySelector('sl-button[variant="primary"]')
    const base = saved(mount(snippet))
    unmountAll()
    // Each case turns one permission off; the author may apply edits regardless.
    for (const [key, edit] of [["changeData", false], ["addRemoveData", false], ["changeData", true]] as const) {
      const data = { ...base, teacherOptions: { ...base.teacherOptions, [key]: false } }
      const widget = mount(`<webwriter-chart scatter-x="1" scatter-y="0"><script type="application/json" slot="data">${JSON.stringify(data)}</script></webwriter-chart>`, { edit })
      const scatter = await ready(widget)
      const table = JSON.stringify(saved(widget).chart.datasets)
      scatter._sel.add(0); scatter._selCount = 1
      scatter.deleteSelection()
      await waitFor(() => scatter._hasPendingChanges, "the plot edit")
      if (edit) {
        await waitFor(() => applyButton(widget), "the Apply button for the author")
        widget.applyScatterChanges()
        await waitFor(() => JSON.stringify(saved(widget).chart.datasets) !== table, "the author's edit in the table")
      } else {
        assert.isNull(applyButton(widget), `the Apply button is offered without ${key}`)
        widget.applyScatterChanges()
        await wait(200)
        assert.equal(JSON.stringify(saved(widget).chart.datasets), table, `a plot edit reached the table without ${key}`)
      }
      unmountAll()
    }
    const open = mount(snippet)
    await ready(open)
    assert.isOk(await waitFor(() => applyButton(open), "the Apply button"), "the Apply button is missing for learners with both permissions")
  })

  describe("snippets", function () {
    const snippets: Record<string, string> = {
      "scatterplot-exercise": snippet, "mean-median-exercise": meanSnippet, "bar+line-chart": barSnippet, "pie+doughnut-chart": pieSnippet,
      "polar-area-chart": polarSnippet, "radar-chart": radarSnippet, "sunscreen-exercise": sunscreenSnippet, "vega-lite-chart": vegaLiteSnippet,
    }
    const plain = (name: string) => name.replace(/_/g, " ").trim()
    /** The names that the `yColumns` filter of a chart tab can list. */
    const series = (data: any, viz: any) => {
      const { labels, sets } = data.chart.datasets
      const x = viz.xAxisIndex ?? -1
      return (x === -2 ? sets.map((set: any) => set.name) : labels.filter((_: string, i: number) => i !== x)).map(plain)
    }
    const checkBlock = (data: any, where: string) => {
      for (const key of ["scatterDatasets", "lineDatasets", "hasPendingScatterChanges"]) assert.notProperty(data, key, where)
      assert.include(availableRegressions, data.regressionType ?? "none", where)
      // The Data tab adds and deletes columns in each row's colors, so every row needs the array.
      for (const set of data.chart.datasets.sets) assert.isArray(set.colors, `${where}: colors of ${set.name}`)
      for (const viz of data.visualizations ?? []) {
        for (const name of viz.yColumns ?? []) assert.include(series(data, viz), plain(name), `${where}: filter of ${viz.name}`)
      }
    }

    for (const [name, html] of Object.entries(snippets)) {
      it(`${name} holds a current data block, translated, without editor artifacts`, function () {
        const template = document.createElement("template")
        template.innerHTML = html
        const widget = template.content.querySelector("webwriter-chart")!
        assert.notMatch(widget.getAttribute("class") ?? "", /\bww-/)
        assert.isFalse(widget.hasAttribute("tabindex"))
        assert.isFalse(widget.hasAttribute("contenteditable"))
        const text = widget.querySelector('script[slot="data"]')!.textContent!
        checkBlock(JSON.parse(text), name)
        const localization = JSON.parse(template.content.querySelector("script.snippet-localization")?.textContent ?? "{}")
        const translations = localization[`${text.trim()}#1`]
        assert.isObject(translations, "the data block has no translations")
        for (const [locale, translated] of Object.entries(translations as Record<string, string>)) checkBlock(JSON.parse(translated), `${name} (${locale})`)
      })
    }

    it("reads the snippets and a short block without writing them", async function () {
      const short = `<webwriter-chart><script type="application/json" slot="data">{"chart":{"title":"T","datasets":{"labels":["a","b"],"sets":[{"name":"r","data":[1,2]}]}}}</script></webwriter-chart>`
      for (const [name, html] of Object.entries({ ...snippets, short })) {
        for (const edit of [false, true]) {
          const widget = mount(html, { edit })
          const text = block(widget)!.textContent
          await widget.updateComplete
          await wait(500)
          assert.equal(block(widget)!.textContent, text, `${name}${edit ? " in edit mode" : ""}`)
          unmountAll()
        }
      }
    })

    it("plots every runner of the mean and median exercise", async function () {
      const scatter = await ready(mount(meanSnippet))
      assert.lengthOf(scatter._plotPoints(), 30)
    })

    it("draws the Pie Chart tab as a pie", async function () {
      const widget = mount(pieSnippet)
      await waitFor(() => widget.shadowRoot.querySelector("pie-chart")?.chartHelper?.chart, "the pie chart")
    })

    it("plots every fruit in the scatter plot of the pie and doughnut snippet", async function () {
      const scatter = await ready(mount(pieSnippet))
      assert.lengthOf(scatter._plotPoints(), 6)
    })
  })

  describe("conversions and signals", function () {
    const empty = () => mount("<webwriter-chart></webwriter-chart>", { edit: true })
    const fragmentOf = (html: string) => document.createRange().createContextualFragment(html)
    const csvFile = (text: string, name = "data.csv") => new File([text], name, { type: "text/csv" })
    const datasets = (widget: any) => widget.sharedState.chart.datasets

    it("declares its conversions", function () {
      assert.hasAllKeys(WebwriterChart.conversions, ["table"])
      assert.hasAllKeys(WebwriterChart.conversions.table, ["from", "to"])
      assert.containsAllKeys(empty().options, ["importCsv", "importXlsx", "exportCsv", "exportPng"])
    })

    it("takes over a table and gives it back", async function () {
      const widget = empty()
      await widget.updateComplete
      const table = fragmentOf(`<table><caption>Weather</caption><thead><tr><th></th><th>Mon</th><th>Tue</th></tr></thead>
        <tbody><tr><th>Aachen</th><td>3</td><td>4,5</td></tr><tr><th>Köln</th><td>6</td><td></td></tr></tbody></table>`)
      assert.notEqual(WebwriterChart.conversions.table.from.call(widget, table), false)
      assert.equal(widget.sharedState.chart.title, "Weather")
      assert.deepEqual(datasets(widget).labels, ["Mon", "Tue"])
      assert.deepEqual(datasets(widget).sets.map((set: any) => [set.name, ...set.data]), [["Aachen", 3, 4.5], ["Köln", 6, 0]])
      const out = WebwriterChart.conversions.table.to.call(widget) as HTMLTableElement
      assert.equal(out.tagName, "TABLE")
      assert.isNull(out.parentNode)
      assert.deepEqual(Array.from(out.rows[0].cells, (cell) => cell.textContent), ["Weather", "Mon", "Tue"])
      assert.deepEqual(Array.from(out.rows[1].cells, (cell) => cell.textContent), ["Aachen", "3", "4.5"])
      const again = empty()
      await again.updateComplete
      WebwriterChart.conversions.table.from.call(again, fragmentOf(out.outerHTML))
      assert.deepEqual(datasets(again).sets.map((set: any) => set.data), datasets(widget).sets.map((set: any) => set.data))
    })

    it("declines a table it cannot use and an empty widget", async function () {
      const widget = empty()
      await widget.updateComplete
      assert.isFalse(WebwriterChart.conversions.table.from.call(widget, fragmentOf("<table><tr><td>one</td></tr></table>")))
      assert.isFalse(WebwriterChart.conversions.table.from.call(widget, fragmentOf("<p>no table</p>")))
      assert.isNull(WebwriterChart.conversions.table.to.call(widget))
    })

    it("imports a CSV file only when the apply function runs", async function () {
      const widget = empty()
      await widget.updateComplete
      const apply = await widget.importCsv([csvFile(rainCsv)])
      assert.lengthOf(datasets(widget).sets, 0, "changed before apply")
      apply()
      assert.equal(widget.sharedState.chart.title, "Rain days")
      assert.deepEqual(datasets(widget).labels, ["Jan", "Feb", "March, late"])
      assert.deepEqual(datasets(widget).sets.map((set: any) => [set.name, ...set.data]), [["Aachen", 12, 9.5, 14], ['Köln "Süd"', 8, 0, 11]])
    })

    it("rejects invalid CSV with a message and leaves the widget alone", async function () {
      const widget = empty()
      await widget.updateComplete
      let error: Error | undefined
      try { await widget.importCsv([csvFile(noRowsCsv)]) } catch (e) { error = e as Error }
      assert.match(error?.message ?? "", /header row/)
      assert.lengthOf(datasets(widget).sets, 0)
    })

    it("rejects oversized chart files and sparse sheets without reading or applying the data", async function () {
      const widget = empty()
      await widget.updateComplete
      const large = csvFile("x,y\na,1")
      Object.defineProperty(large, "size", { value: 1024 ** 2 + 1 })
      let read = false
      large.text = async () => { read = true; return "" }
      let message = ""
      try { await widget.importCsv([large]) } catch (e) { message = (e as Error).message }
      assert.include(message, "1 MiB")
      assert.isFalse(read)
      const sparse = csvFile("Title" + ",x".repeat(1000) + "\nrow,1".repeat(101))
      message = ""
      try { await widget.importCsv([sparse]) } catch (e) { message = (e as Error).message }
      assert.isNotEmpty(message)
      assert.lengthOf(datasets(widget).sets, 0)
    })

    it("exports CSV that imports to the same data", async function () {
      const source = mount(barSnippet)
      await source.updateComplete
      const file = source.exportCsv() as File
      assert.equal(file.type, "text/csv")
      assert.match(file.name, /\.csv$/)
      const target = empty()
      await target.updateComplete
      ;(await target.importCsv([file]))()
      const strip = (widget: any) => datasets(widget).sets.map((set: any) => [set.name, ...set.data])
      assert.deepEqual(strip(target), strip(source))
      assert.deepEqual(datasets(target).labels, datasets(source).labels)
      assert.equal(target.sharedState.chart.title, source.sharedState.chart.title)
    })

    it("exports a PNG of the chart on screen", async function () {
      const widget = mount(barSnippet)
      await widget.updateComplete
      const file = (await waitFor(() => widget.exportPng(), "the picture"))!
      assert.equal(file.type, "image/png")
      assert.isAbove(file.size, 200)
    })

    it("publishes the data as a table signal", async function () {
      const widget = mount(barSnippet)
      assert.equal(widget.signals.table.shape, "table")
      await widget.updateComplete
      const signal = widget.signals.table.signal
      assert.strictEqual(widget.signals.table.signal, signal, "the signal instance changes")
      await waitFor(() => signal.get(), "the table")
      const table = signal.get()
      assert.deepEqual(table.columns.slice(1), datasets(widget).labels)
      assert.lengthOf(table.rows, datasets(widget).sets.length)
      const sets = datasets(widget).sets.map((set: any, i: number) => i === 0 ? { ...set, name: "Changed" } : set)
      widget.sharedState = { ...widget.sharedState, chart: { ...widget.sharedState.chart, datasets: { ...datasets(widget), sets } } }
      await waitFor(() => signal.get().rows[0][0] === "Changed", "the changed table")
    })

    it("shows a connected table and returns to the saved data when the source ends", async function () {
      const widget = mount(barSnippet, { edit: true })
      await widget.updateComplete
      const savedSets = JSON.stringify(saved(widget).chart.datasets)
      const value = signal<any>({ columns: ["Run", "S", "I"], rows: [["one", 90, 10], ["two", 80, 20]] })
      const link = connectEffect(widget, "data-from", { shape: "table", signal: computed(() => value.get()) })
      await waitFor(() => widget.dataLinked, "the link")
      assert.deepEqual(datasets(widget).labels, ["S", "I"])
      assert.deepEqual(datasets(widget).sets.map((set: any) => set.name), ["one", "two"])
      value.set({ columns: ["Run", "S", "I"], rows: [["one", 70, 30]] })
      await waitFor(() => datasets(widget).sets.length === 1, "the new value")
      widget.sharedState = { ...widget.sharedState, regressionType: "none" }
      await waitFor(() => saved(widget).regressionType === "none", "the write")
      assert.equal(JSON.stringify(saved(widget).chart.datasets), savedSets, "linked data reached the data block")
      link.disconnect()
      await waitFor(() => !widget.dataLinked, "the end of the link")
      assert.equal(JSON.stringify(datasets(widget)), savedSets)
    })

    it("publishes the current linked table and restores the authored table on disconnect", async function () {
      const widget = mount(barSnippet, { edit: true })
      const published = widget.signals.table.signal
      await waitFor(() => published.get(), "the authored table")
      const original = JSON.stringify(published.get())
      const data = signal({ columns: ["Label", "A"], rows: [["First", 1]] })
      const link = connectEffect(widget, "data-from", { shape: "table", signal: computed(() => data.get()) })
      try {
        await waitFor(() => published.get()?.rows[0]?.[0] === "First", "the connected table")
        data.set({ columns: ["Label", "A"], rows: [["Revised", 2]] })
        await waitFor(() => published.get()?.rows[0]?.[0] === "Revised", "the changed table")
        assert.equal(published.get()?.rows[0]?.[1], 2)
      } finally {
        link.disconnect()
      }
      await waitFor(() => JSON.stringify(published.get()) === original, "the restored table")
    })

    it("imports an Excel file only when the apply function runs", async function () {
      const XLSX = await import("xlsx")
      const book = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Rain days", "Jan", "Feb"], ["Aachen", 12, 9], ["Köln", 8, 3]]), "Sheet1")
      const bytes = XLSX.write(book, { type: "array", bookType: "xlsx" })
      const type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      const file = new File([bytes], "rain.xlsx", { type })
      const widget = empty()
      assert.deepEqual(widget.options.importXlsx.accept.split(","), [".xlsx", type])
      await widget.updateComplete
      const apply = await widget.importXlsx([file])
      assert.lengthOf(datasets(widget).sets, 0, "changed before apply")
      apply()
      assert.deepEqual(datasets(widget).labels, ["Jan", "Feb"])
      assert.deepEqual(datasets(widget).sets.map((set: any) => [set.name, ...set.data]), [["Aachen", 12, 9], ["Köln", 8, 3]])
      let error: Error | undefined
      try { await widget.importXlsx([new File([], "bad.xlsx")]) } catch (e) { error = e as Error }
      assert.isDefined(error)
    })

    it("exports the PNG on the page background", async function () {
      const widget = mount(barSnippet)
      widget.style.backgroundColor = "rgb(20, 30, 40)"
      await widget.updateComplete
      const file = (await waitFor(() => widget.exportPng(), "the picture"))!
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement("canvas")
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const context = canvas.getContext("2d")!
      context.drawImage(bitmap, 0, 0)
      assert.deepEqual(Array.from(context.getImageData(1, 1, 1, 1).data), [20, 30, 40, 255])
    })

    it("connects the selected points with the L key", async function () {
      const widget = mount(snippet, { edit: true })
      const scatter: any = await ready(widget)
      const canvas = scatter.shadowRoot.querySelector("canvas")
      const key = (init: KeyboardEventInit) => canvas.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, composed: true, cancelable: true, ...init }))
      canvas.focus()
      key({ key: "ArrowRight" })
      const [first, second] = scatter._plotPoints().map((point: any) => point.index)
      scatter._sel.add(first); scatter._sel.add(second); scatter._selCount = 2
      const before = scatter._lines.length
      assert.isAtLeast(scatter._selCount, 2)
      key({ key: "l" })
      assert.equal(scatter._lines.length, before + 1)
      assert.equal(scatter._selCount, 0)
    })

    it("does not write scatter data derived from a connected table", async function () {
      const widget = mount(snippet, { edit: true })
      await ready(widget)
      const before = JSON.stringify(saved(widget).scatterDatasets)
      const value = signal<any>({ columns: ["Run", "A", "B"], rows: [["one", 1, 2], ["two", 3, 5], ["three", 4, 4]] })
      const link = connectEffect(widget, "data-from", { shape: "table", signal: computed(() => value.get()) })
      await waitFor(() => widget.dataLinked, "the link")
      await widget.updateComplete
      await new Promise((resolve) => setTimeout(resolve, 100))
      assert.equal(JSON.stringify(saved(widget).scatterDatasets), before)
      link.disconnect()
    })

    it("labels its data-from effect in the widget's language", async function () {
      const widget = mount(barSnippet)
      await widget.updateComplete
      assert.equal(widget.effects["data-from"].label, "Chart data from")
      const connect = widget.effects["data-from"].connect
      assert.deepEqual(widget.effects["data-from"].accepts, ["table"])
      widget.setAttribute("lang", "de")
      await waitFor(() => widget.effects["data-from"].label === "Diagrammdaten aus", "the German label")
      assert.strictEqual(widget.effects["data-from"].connect, connect)
    })

    it("ignores a source that is not a table", async function () {
      const widget = mount(barSnippet)
      await widget.updateComplete
      const labels = datasets(widget).labels
      const link = connectEffect(widget, "data-from", { shape: "table", signal: computed(() => 42) })
      await widget.updateComplete
      assert.isFalse(widget.dataLinked)
      assert.deepEqual(datasets(widget).labels, labels)
      link.disconnect()
    })
  })

  describe("layout and theme", function () {
    it("fits containers from 300 to 2100 px without sideways scrolling", async function () {
      const widget = mount(snippet)
      await ready(widget)
      const host = widget.parentElement as HTMLElement
      for (const width of [300, 768, 2100]) {
        host.style.width = width + "px"
        await waitFor(() => Math.round(widget.getBoundingClientRect().width) === width, `width ${width}`)
        assert.isAtMost(widget.scrollWidth, widget.clientWidth + 1, `scrolls sideways at ${width}`)
        assert.isAtLeast(widget.getBoundingClientRect().height, 320, `too low at ${width}`)
      }
    })

    it("takes text color, font and series colors from the document theme", async function () {
      const widget = mount(barSnippet)
      const wrapper = widget.parentElement as HTMLElement
      wrapper.style.cssText = "--ww-text-color: rgb(49, 93, 66); --ww-font-family: Georgia, serif; --ww-theme-accent-1: #315d42; --ww-theme-accent-2: rgb(79, 135, 94)"
      await widget.updateComplete
      assert.equal(getComputedStyle(widget).color, "rgb(49, 93, 66)")
      assert.include(getComputedStyle(widget).fontFamily, "Georgia")
      assert.equal(getComputedStyle(widget.shadowRoot.querySelector(".chart-tabs")).getPropertyValue("--indicator-color").trim(), "#315d42")
      const palette = themedPalette(widget, ["#111111", "#222222", "#333333"])
      assert.deepEqual(palette, ["#315d42", "#4f875e", "#333333"])
      const bar = await waitFor(() => widget.shadowRoot.querySelector("bar-chart")?.chartHelper?.chart, "the bar chart")
      assert.equal(bar.options.color, "#315d42")
      assert.include(bar.options.font.family, "Georgia")
    })

    it("refreshes chart text on theme changes and replaces a released canvas on reconnect", async function () {
      const widget = mount(barSnippet)
      const parent = widget.parentElement!
      const view = await waitFor(() => widget.shadowRoot.querySelector("bar-chart")?.chartHelper && widget.shadowRoot.querySelector("bar-chart"), "bar view")
      const original = view.chartHelper.chart
      parent.style.color = "rgb(197, 200, 202)"
      document.dispatchEvent(new Event("ww-themechange"))
      await view.updateComplete
      assert.equal(original.options.color, "#c5c8ca")
      const label = await waitFor(() => view.shadowRoot.querySelector(".html-legend-list button span:last-child"), "legend label")
      assert.equal(getComputedStyle(label).color, "rgb(197, 200, 202)")
      widget.remove()
      assert.isNull(original.canvas)
      assert.isUndefined(view.chartHelper)
      parent.append(widget)
      const current = await waitFor(() => widget.shadowRoot.querySelector("bar-chart")?.chartHelper?.chart, "restored bar chart")
      assert.notStrictEqual(current, original)
      assert.equal(current.options.color, "#c5c8ca")
      assert.isTrue(current.canvas.isConnected)
    })

    it("keeps the touch targets at 24 px or more", async function () {
      const widget = mount(barSnippet)
      await widget.updateComplete
      const size = (el: Element) => { const r = el.getBoundingClientRect(); return Math.min(r.width, r.height) }
      const add = await waitFor(() => widget.shadowRoot.querySelector(".tab-add-button"), "the add button")
      assert.isAtLeast(size(add), 24, "add visualization")
      const close = await waitFor(() => widget.shadowRoot.querySelector(".tab-close"), "a closable tab")
      await close.updateComplete
      assert.isAtLeast(size(close.shadowRoot.querySelector("button")), 24, "close tab")
      assert.isNull(close.closest('[role="tablist"]'), "closing a chart is a separate action")
      const selected = () => widget.shadowRoot.querySelector('[role="tab"][aria-selected="true"]')
      const panel = () => widget.shadowRoot.querySelector('[role="tabpanel"]:not([hidden])')
      assert.equal(panel().getAttribute("aria-labelledby"), selected().id)
      add.click()
      await widget.updateComplete
      const newTab = selected()
      assert.equal(panel().getAttribute("aria-labelledby"), newTab.id)
      newTab.dispatchEvent(key("Delete"))
      await widget.updateComplete
      assert.isFalse(newTab.isConnected)
      assert.equal(widget.shadowRoot.activeElement, selected())
      const scatter = await ready(mount(snippet))
      for (const button of scatter.shadowRoot.querySelectorAll(".btn-col sl-button")) assert.isAtLeast(size(button), 24, "plot tool")
    })

    it("names the data controls and lets the browser dismiss the color palette", async function () {
      const widget = mount(snippet, { edit: true })
      await widget.updateComplete
      widget.showPanel("data")
      const data = await waitFor(() => widget.shadowRoot.querySelector("wwci-dataset-input")?.shadowRoot, "table")
      const swatch = await waitFor(() => data.querySelector(".color-swatch-btn"), "swatch")
      assert.isNotEmpty(data.querySelector("table")?.getAttribute("aria-label"))
      assert.isNull(data.querySelector('thead th:not([scope="col"]), tbody th:not([scope="row"])'))
      for (const header of data.querySelectorAll("th[aria-label]")) {
        assert.equal(header.getAttribute("aria-label"), header.querySelector("input").value)
      }
      for (const control of data.querySelectorAll("sl-icon-button")) assert.isNotEmpty(control.label)
      for (const cell of data.querySelectorAll(".cell-input")) assert.isNotEmpty(cell.getAttribute("aria-label"))
      swatch.click()
      const choice = await waitFor(() => data.querySelector(":popover-open .color-popover-swatch"), "palette")
      assert.equal(choice.type, "button")
      choice.click()
      await widget.updateComplete
      assert.isNull(data.querySelector(":popover-open"))
    })

    it("keeps the chart defaults without a theme", async function () {
      const widget = mount(barSnippet)
      const bar = await waitFor(() => widget.shadowRoot.querySelector("bar-chart")?.chartHelper?.chart, "the bar chart")
      assert.notEqual(bar.options.color, "#315d42")
      assert.deepEqual(themedPalette(widget, ["#111111", "#222222"]), ["#111111", "#222222"])
    })
  })

  describe("localization", function () {
    it("switches the language by lang on the widget and on an ancestor", async function () {
      const widget = mount("<webwriter-chart></webwriter-chart>")
      await widget.updateComplete
      assert.equal(widget.msg("Close"), "Close")
      let changed = 0
      widget.addEventListener("optionschange", () => changed++)
      widget.setAttribute("lang", "de")
      await waitFor(() => widget.msg("Close") !== "Close", "German catalog")
      assert.equal(widget.options.configureChart.label, "Diagrammeinstellungen")
      assert.isAbove(changed, 0, "no optionschange for the drawer")
      await waitFor(() => widget.sharedState.chart.title === "Mein Diagramm", "localized default title")
      assert.equal(widget.getAttribute("lang"), "de")
      widget.removeAttribute("lang")
      const host = widget.parentElement as HTMLElement
      host.setAttribute("lang", "fr")
      await waitFor(() => widget.msg("Close") !== "Close" && widget.msg("Close") !== "Schließen", "inherited French")
      assert.isFalse(widget.hasAttribute("lang"), "inherited language was written to the widget")
    })

    it("lets components in the shadow tree follow the widget", async function () {
      const widget = mount(snippet)
      const scatter = await ready(widget)
      const english = scatter.msg("Close")
      widget.setAttribute("lang", "de")
      await waitFor(() => scatter.msg("Close") !== english, "child language")
    })
  })
})

mocha.run()
