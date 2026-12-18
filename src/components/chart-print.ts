import type { WebwriterChart } from "../widgets/webwriter-chart";

const CHART_ELEMENTS = "bar-chart, line-chart, pie-chart, doughnut-chart, polar-chart, radar-chart, scatter-chart-js, vega-lite-chart, map-chart";

/** Show the chart even on the Data tab. Chart.js and Vega-Lite need to measure the visible panel. */
export function watchPrint(host: WebwriterChart, signal: AbortSignal) {
  const view = host.ownerDocument.defaultView;
  if (!view) return;
  const media = view.matchMedia("print");
  let dialog = false;
  const update = () => {
    const printing = !signal.aborted && (dialog || media.matches);
    const main = host.renderRoot.querySelector("#main");
    if (!main || main.classList.contains("printing") === printing) return;
    main.classList.toggle("printing", printing);
    if (!signal.aborted) {
      main.querySelectorAll(CHART_ELEMENTS).forEach((chart) => (chart as { refreshChart?: () => void }).refreshChart?.());
    }
  };
  view.addEventListener("beforeprint", () => {
    dialog = true;
    update();
  }, { signal });
  view.addEventListener("afterprint", () => {
    dialog = false;
    update();
  }, { signal });
  media.addEventListener("change", update, { signal });
  signal.addEventListener("abort", update, { once: true });
  // The host may first render in a document already using print media.
  void host.updateComplete.then(() => {
    if (!signal.aborted) update();
  });
}
