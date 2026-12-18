import { css } from "lit";

export default css`
  :host {
    display: block;
    box-sizing: border-box;
    min-width: min(300px, 100%);
    max-width: 2100px;
    min-height: 20rem;
    container-type: inline-size;
    color: var(--ww-text-color, inherit);
    font-family: var(--ww-font-family, inherit);
    --sl-font-sans: var(--ww-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol');
  }

  div {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  #main {
    outline: 1px solid lightgray;
    height: 32rem;
    min-height: 20rem;
    width: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  #main > * {
    padding-left: 10px;
    padding-right: 10px;
    padding-top: 6px;
    padding-bottom: 6px;
    box-sizing: border-box;
  }

  #settings {
    color: var(--sl-color-gray-600);
    font-size: var(--sl-font-size-medium);
    line-height: var(--sl-line-height-medium);
    font-weight: 400;

    overflow: auto;
    padding-top: 0px !important;
    width: min(30rem, calc(100% - 2rem));
    max-height: 85%;
    box-sizing: border-box;
  }
  #settings form {
    text-align: end;
  }
  #settings-wrapper {
    display: flex;
    flex-direction: column;
    gap: 0.25em;
  }
  .hidden {
    display: none !important;
  }

  .chart-settings-host {
    display: contents;
  }

  .chart-tabs {
    --indicator-color: var(--ww-theme-accent-1, var(--sl-color-primary-700, #0369a1));
    display: flex;
    align-items: center;
    gap: .5rem;
    border-block-end: 1px solid var(--sl-color-neutral-200);
  }

  /* Keep the close buttons next to their tabs without nesting interactive controls. */
  .tab-scroll {
    display: grid;
    overflow-x: auto;
    min-inline-size: 0;
    overscroll-behavior-inline: contain;
    scrollbar-width: thin;
  }

  [role="tablist"] {
    display: grid;
    grid-column: 1 / -1;
    grid-row: 1;
    grid-template-columns: subgrid;
  }

  [role="tab"] {
    position: relative;
    border: 0;
    padding: .75rem 1rem;
    background: transparent;
    color: var(--sl-color-neutral-700);
    font: 500 .875rem var(--sl-font-sans);
    cursor: pointer;
  }

  [role="tab"].can-close {
    padding-inline-end: 2rem;
  }

  [role="tab"]:hover,
  [role="tab"][aria-selected="true"] {
    color: var(--sl-color-primary-700, #0369a1);
  }

  [role="tab"][aria-selected="true"]::after {
    content: "";
    position: absolute;
    inset-inline: 0;
    inset-block-end: 0;
    border-block-end: 2px solid var(--indicator-color);
  }

  [role="tab"]:focus-visible,
  .tab-label-editing:focus {
    outline: 2px solid currentColor;
    outline-offset: -2px;
  }

  .tab-close {
    grid-row: 1;
    align-self: center;
    justify-self: end;
    margin-inline-end: 4px;
    z-index: 1;
  }

  .tab-add-button {
    font-size: 1.25rem;
  }

  .tab-add-button::part(base),
  .tab-close::part(base) {
    min-inline-size: 24px;
    min-block-size: 24px;
    justify-content: center;
    align-items: center;
    color: var(--sl-color-neutral-600);
  }

  .tab-label-text {
    display: block;
    max-inline-size: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tab-label-editing {
    grid-row: 1;
    min-inline-size: 0;
    inline-size: 100%;
    box-sizing: border-box;
    align-self: stretch;
    font: inherit;
    z-index: 2;
  }

  .panel-shell {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background: var(--ww-surface, var(--sl-color-neutral-0, Canvas));
  }

  .viz-type-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    background: var(--ww-surface, var(--sl-color-neutral-0, Canvas));
    border-bottom: 1px solid var(--sl-color-neutral-200, #eee);
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  .select-chart-type {
    max-width: 135px;
    flex-shrink: 1;
    min-width: 0;
  }

  .select-axis {
    flex: 1;
    min-width: 80px;
  }

  .viz-type-label {
    font-size: 0.8em;
    color: var(--sl-color-neutral-700, CanvasText);
    font-weight: 400;
  }

  .select-regression::part(form-control-label) {
    position: absolute;
    clip-path: inset(50%);
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
  }

  .analysis-row .select-regression {
    flex: 0 1 auto;
    min-width: 150px;
    max-width: 210px;
  }

  .analysis-row sl-checkbox {
    font-size: 0.85em;
  }

  .analysis-warning {
    color: var(--sl-color-warning-600, #e08700);
    font-size: 1.05em;
    cursor: help;
    line-height: 1;
  }

  .data-linked {
    margin: 0;
    padding: 6px 10px;
    font-size: 0.8125rem;
    border-bottom: 1px solid var(--sl-color-neutral-200, #eee);
  }

  .data-actions-row {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    padding: 6px 10px;
    background: var(--ww-surface, var(--sl-color-neutral-0, Canvas));
    border-bottom: 1px solid var(--sl-color-neutral-200, #eee);
    flex-shrink: 0;
  }

  .viz-type-divider {
    width: 1px;
    height: 24px;
    background: var(--sl-color-neutral-300, #ddd);
    margin: 0 8px;
  }

  .data-content {
    flex: 1;
    min-height: 0;
    overflow: auto;
    background: var(--ww-surface, var(--sl-color-neutral-0, Canvas));
    padding: 10px;
    box-sizing: border-box;
  }

  .data-content > * {
    height: 100%;
    min-height: 0;
  }

  .chart-display-wrap {
    flex: 1;
    position: relative;
    display: flex;
    overflow: hidden;
    padding: 0;
  }

  .chart-host-wrap {
    position: absolute;
    inset: 0;
    padding: 10px;
    box-sizing: border-box;
  }

  /* Keeps Shoelace dropdowns from becoming too narrow to read */
  sl-select::part(listbox) {
    min-width: 200px !important;
    white-space: nowrap !important;
  }

  /* Compact vertical spacing for the HTML legend */
  .html-legend-container {
    display: flex;
    flex-wrap: wrap;
    row-gap: 4px !important;
    column-gap: 8px !important;
    padding: 4px 8px !important;
    max-height: 50px !important;
    overflow-y: auto;
  }

  @container (max-width: 37.5rem) {
    #main {
      height: 40rem;
    }

    #main > * {
      padding-left: 4px;
      padding-right: 4px;
    }
    
    .viz-type-row {
      padding: 6px 4px;
      gap: 6px;
      flex-wrap: wrap; /* Wrap onto the next row */
    }
    
    .viz-type-label,
    .viz-type-divider {
      display: none; /* Labels ausblenden, um Platz zu sparen */
    }

    /* The slotted text also names the native button inside Shoelace. */
    .btn-label {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    
    .chart-host-wrap {
      padding: 4px;
    }

    /* * Instead of shrinking the buttons to 44px and making them unreadable,
     * give them a flexible, readable width on mobile devices.
     */
    wwci-select[icon],
    sl-select.select-axis,
    sl-select.select-regression {
      flex: 1 1 120px; /* Grow and shrink, base width 120px */
      min-width: 100px;
    }

    /* Keep text and values visible in the closed state */
    sl-select.select-axis::part(display-input),
    sl-select.select-regression::part(display-input) {
      display: inline-block !important;
    }

    /* Compact legend height on mobile devices */
    .html-legend-container {
      max-height: 40px !important;
    }
  }

  @media (pointer: coarse) {
    .analysis-row sl-checkbox::part(base) {
      min-height: 34px;
      align-items: center;
    }
    .data-actions-row sl-button::part(base),
    .viz-type-row sl-button::part(base) {
      min-height: 40px;
      align-items: center;
    }
  }

  .chart-empty-state {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--sl-color-neutral-700, CanvasText);
    font-size: 0.95rem;
    text-align: center;
    padding: 1rem;
  }

  /* Printed: the chart of the active tab at the page width, without the controls. */
  @media print {
    :host {
      max-width: none;
      min-height: 0;
    }
    #main {
      height: auto;
      min-height: 0;
      outline: none;
      overflow: visible;
    }
    .chart-tabs,
    #settings,
    #data-panel,
    .viz-type-row,
    .data-actions-row {
      display: none !important;
    }
    #chart-panel.hidden {
      display: flex !important;
    }
    .panel-shell {
      overflow: visible;
    }
    .chart-display-wrap {
      flex: none;
      display: block;
      height: 26rem;
      overflow: visible;
      break-inside: avoid;
    }
    .chart-host-wrap {
      position: static;
      height: 100%;
      padding: 0;
    }
    /* A Vega-Lite chart scales to the page width and takes the height it needs. */
    .chart-display-wrap.vega-lite {
      height: auto;
    }
    .chart-empty-state {
      justify-content: flex-start;
    }
    .html-legend-container {
      max-height: none !important;
      overflow: visible;
    }
  }

  /* The state during the print dialog: lays out the chart panel at its screen size so the charts can be measured before the page is printed. */
  #main.printing #data-panel {
    display: none !important;
  }
  #main.printing #chart-panel.hidden {
    display: flex !important;
  }
`;
