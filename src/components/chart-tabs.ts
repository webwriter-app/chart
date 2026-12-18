import { html, nothing } from "lit";
import { repeat } from "lit/directives/repeat.js";
import IconX from "@tabler/icons/outline/x.svg";
import IconPlus from "@tabler/icons/outline/plus.svg";
import type { WebwriterChart } from "../widgets/webwriter-chart";

const DATA_TAB_ID = "data";
export const SCATTER_TAB_ID = "viz-scatterplot-fixed";

/** Puts the label of a tab into edit mode and places the caret at its end. */
export function startRename(host: WebwriterChart, e: Event, id: string) {
  e.stopPropagation();
  const currentName =
    id === DATA_TAB_ID
      ? host.dataTabName
      : id === SCATTER_TAB_ID
      ? host.scatterplotTabName
      : host.sharedState.visualizations?.find((v) => v.id === id)?.name;
  if (!currentName) return;
  host.editingVisualizationId = id;
  host.editingVisualizationName = currentName;
  host.updateComplete.then(() => {
    const input = host.renderRoot.querySelector<HTMLInputElement>(".tab-label-editing");
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
  });
}

/** Stores the new name of the tab being renamed. An empty name keeps the old one. */
export function commitRename(host: WebwriterChart, nameOverride?: string) {
  const editingId = host.editingVisualizationId;
  if (!editingId) return;
  const nextName = (nameOverride ?? host.editingVisualizationName).replace(/\s+/g, " ").trim();
  if (nextName.length > 0) {
    if (editingId === DATA_TAB_ID) {
      host.dataTabName = nextName;
    } else if (editingId === SCATTER_TAB_ID) {
      host.scatterplotTabName = nextName;
    } else {
      const current = host.sharedState.visualizations?.find((v) => v.id === editingId);
      if (current && nextName !== current.name) {
        host.sharedState = {
          ...host.sharedState,
          visualizations: (host.sharedState.visualizations ?? []).map((viz) => (viz.id === editingId ? { ...viz, name: nextName } : viz)),
        };
      }
    }
  }
  host.editingVisualizationId = null;
  host.editingVisualizationName = "";
  host.requestUpdate();
}

/** A chart change saves the selected visualization. Use explicit activation when navigating by keyboard. */
export function renderChartTabs(host: WebwriterChart, isScatterTab: boolean, dataVisible: boolean, allowData: boolean) {
  const state = host.sharedState;
  const tabs = [
    ...(allowData ? [{ id: DATA_TAB_ID, text: host.dataTabName === "Data" ? host.msg("Data") : host.dataTabName, closable: false }] : []),
    { id: SCATTER_TAB_ID, text: host.scatterplotTabName === "Scatter plot" ? host.msg("Scatter plot") : host.scatterplotTabName, closable: false },
    ...(state.visualizations ?? []).map((viz, index) => ({
      id: viz.id, text: viz.name.replace(/^Chart\b/, host.msg("Chart")), closable: index > 0,
    })),
  ];
  const active = dataVisible ? DATA_TAB_ID : isScatterTab ? SCATTER_TAB_ID : (state.activeVisualizationId ?? state.visualizations?.[0]?.id ?? SCATTER_TAB_ID);
  const editing = tabs.findIndex(tab => tab.id === host.editingVisualizationId);
  const focusSelected = () => host.updateComplete.then(() => {
    host.renderRoot.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  });
  const close = (id: string) => {
    host.removeVisualization(id);
    focusSelected();
  };
  const handleKey = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const tab = tabs[index];
    if (event.key === "F2") {
      event.preventDefault();
      host.startInlineTabRename(event, tab.id);
    } else if (event.key === "Delete" && tab.closable) {
      event.preventDefault();
      event.stopPropagation();
      close(tab.id);
    } else if (!("focusGroup" in HTMLElement.prototype)) {
      const current = event.currentTarget as HTMLButtonElement;
      const forward = current.matches(":dir(rtl)") ? -1 : 1;
      const keys: Record<string, number> = {
        Home: 0, End: tabs.length - 1, ArrowLeft: index - forward, ArrowRight: index + forward,
      };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      const next = (keys[event.key] + tabs.length) % tabs.length;
      current.parentElement!.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
    }
  };

  return html`
    <div class="chart-tabs">
      <div class="tab-scroll" style="grid-template-columns: repeat(${tabs.length}, max-content)">
        <div role="tablist" focusgroup="tablist nomemory wrap" aria-label=${host.msg("Chart")}>
          ${repeat(tabs, tab => tab.id, (tab, index) => html`
            <button type="button" id="chart-tab-${tab.id}" role="tab" class=${tab.closable ? "can-close" : ""}
              aria-selected=${String(tab.id === active)} ?focusgroupstart=${tab.id === active}
              tabindex=${"focusGroup" in HTMLElement.prototype ? nothing : tab.id === active ? 0 : -1}
              @click=${() => { if (tab.id !== active) host.showPanel(tab.id); }}
              @dblclick=${(event: MouseEvent) => host.startInlineTabRename(event, tab.id)}
              @keydown=${(event: KeyboardEvent) => handleKey(event, index)}>
              <span class="tab-label-text">${tab.text}</span>
            </button>
          `)}
        </div>
        ${tabs.map((tab, index) => tab.closable ? html`
          <sl-icon-button class="tab-close" style="grid-column: ${index + 1}"
            src=${IconX} label="${host.msg("Close")} ${tab.text}"
            @click=${() => close(tab.id)}></sl-icon-button>
        ` : nothing)}
        ${editing < 0 ? nothing : html`
          <input type="text" class="tab-label-editing" style="grid-column: ${editing + 1}"
            aria-label=${tabs[editing].text} .value=${host.editingVisualizationName}
            @keydown=${(event: KeyboardEvent) => {
              host.handleInlineTabRenameKeydown(event);
              if (!host.editingVisualizationId) focusSelected();
            }}
            @blur=${(event: FocusEvent) => host.commitInlineTabRename((event.currentTarget as HTMLInputElement).value)} />
        `}
      </div>
      <sl-tooltip content=${host.msg("Add visualization")}>
        <sl-icon-button src=${IconPlus} label=${host.msg("Add visualization")} class="tab-add-button"
          @click=${() => { host.addVisualization(); focusSelected(); }}></sl-icon-button>
      </sl-tooltip>
    </div>
  `;
}
