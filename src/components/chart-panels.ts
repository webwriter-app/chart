import { html, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import IconTrash from "@tabler/icons/outline/trash.svg";
import { getChart } from "./charts/chart-registry";
import { renderRegressionRow, renderVizTypeRow } from "./chart-toolbar";
import type { Visualization } from "../model/models";
import { chartAxisProps } from "../model/viz-axes";
import type { WebwriterChart } from "../widgets/webwriter-chart";

/** The data table panel with its clear button. */
export function renderDataPanel(host: WebwriterChart, visible: boolean, canAddRemoveData: boolean, hasChartData: boolean) {
  return html`
    <div id="data-panel" role="tabpanel" aria-labelledby=${visible ? "chart-tab-data" : nothing} ?hidden=${!visible} class="panel-shell ${visible ? '' : 'hidden'}">
      ${host.dataLinked
        ? html`<p class="data-linked" role="status">${host.msg("The data comes from a connected widget. Changes to the table are not kept while it is connected.")}</p>`
        : ""}
      ${canAddRemoveData && hasChartData && !host.dataLinked
        ? html`<div class="data-actions-row">
            <sl-button
              size="small"
              variant="danger"
              outline
              aria-label=${host.msg("Clear Data")}
              @click=${() => host.clearChartData()}
            >
              <sl-icon slot="prefix" src=${IconTrash}></sl-icon>
              <span class="btn-label">${host.msg("Clear Data")}</span>
            </sl-button>
          </div>`
        : ""}
      <div class="data-content">
        <wwci-dataset-input
          .sharedState=${host.sharedState}
          .lang=${host.lang}
          @wwci-state-change=${host.onStateChange}
        ></wwci-dataset-input>
      </div>
    </div>
  `;
}

/** The chart of a Vega-Lite tab, drawn from its spec. */
function renderVegaLite(host: WebwriterChart, viz: Visualization) {
  const state = host.sharedState;
  return keyed(viz.id, html`
    <div class="chart-host-wrap">
      <vega-lite-chart
        tabindex="0"
        .spec=${viz.spec}
        .datasets=${state.chart.datasets}
        label=${state.chart.title}
      ></vega-lite-chart>
    </div>
  `);
}

/** The map of a Map tab, drawn from its settings. */
function renderMap(host: WebwriterChart, viz: Visualization) {
  const state = host.sharedState;
  return keyed(viz.id, html`
    <div class="chart-host-wrap">
      <map-chart
        .settings=${viz.map}
        .datasets=${state.chart.datasets}
        label=${state.chart.title}
        locale=${host.localize.getLocale()}
      ></map-chart>
    </div>
  `);
}

/** The chart of the active visualization: the scatter plot, or the chart element of the selected type. */
function renderChartDisplay(host: WebwriterChart, viz: Visualization | undefined, isScatterTab: boolean) {
  const state = host.sharedState;
  const labels = state.chart.datasets.labels ?? [];
  const validScatterAxes = labels.length >= 2 && host.scatterXAxis !== host.scatterYAxis;
  const axes = chartAxisProps(viz, labels, state.chart.datasets.sets ?? []);
  const vegaLite = !isScatterTab && viz?.selectedType === "Vega-Lite";
  const map = !isScatterTab && viz?.selectedType === "Map";

  return html`
    <div id="display-chart" class="chart-display-wrap ${vegaLite || map ? "vega-lite" : ""}" part="chart">
      <div class="chart-host-wrap"
           style="display:${isScatterTab && validScatterAxes ? 'block' : 'none'};">
        <scatter-chart-js
          style="display:block; width:100%; height:100%;"
          .datasets=${state.chart.datasets}
          .xAxisIndex=${host.scatterXAxis}
          .yAxisIndex=${host.scatterYAxis}
          label=${state.chart.title}
          .sharedState=${state}
          .lang=${host.lang}
          @wwci-state-change=${host.onStateChange}
        ></scatter-chart-js>
      </div>

      ${isScatterTab && !validScatterAxes ? html`
        <div class="chart-empty-state">
          ${host.msg("Please select two different values for X and Y axis.")}
        </div>
      ` : ""}

      ${vegaLite && viz ? renderVegaLite(host, viz) : ""}
      ${map && viz ? renderMap(host, viz) : ""}

      ${!isScatterTab && !vegaLite && !map
        ? keyed(
            axes.key,
            getChart(
              viz?.selectedType ?? "Bar",
              state.chart.datasets,
              state.chart.title,
              state.teacherOptions,
              host.onStateChange,
              state,
              axes.xAxis,
              axes.yColumns,
              axes.xCategories,
              axes.scaleLabel,
            )
          )
        : ""}
    </div>
  `;
}

/** The chart panel with the toolbar rows and the chart, or a hint while there is no data. */
export function renderChartPanel(
  host: WebwriterChart,
  visible: boolean,
  viz: Visualization | undefined,
  isScatterTab: boolean,
  canChangeOptions: boolean,
  editing: boolean,
  hasChartData: boolean,
) {
  return html`
    <div id="chart-panel" role="tabpanel" aria-labelledby=${visible ? `chart-tab-${host.sharedState.activeVisualizationId ?? viz?.id ?? "viz-scatterplot-fixed"}` : nothing}
      ?hidden=${!visible} tabindex=${visible && !hasChartData ? 0 : nothing} class="panel-shell ${visible ? '' : 'hidden'}">
      ${hasChartData
        ? html`
            ${renderVizTypeRow(host, viz, isScatterTab, canChangeOptions)}
            ${isScatterTab ? renderRegressionRow(host, editing) : ""}
            ${!isScatterTab && viz?.selectedType === "Vega-Lite" && canChangeOptions && host.specEditorOpen
              ? html`<vega-lite-editor
                  .spec=${viz.spec}
                  @wwci-spec-change=${(e: CustomEvent) => host.changeVizSpec(viz.id, e.detail.spec)}
                ></vega-lite-editor>`
              : ""}
            ${renderChartDisplay(host, viz, isScatterTab)}
          `
        : html`
            <div class="chart-empty-state">
              ${host.msg("Please add data first to display the graph.")}
            </div>
          `}
    </div>
  `;
}
