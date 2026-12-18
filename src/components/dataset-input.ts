import { readChartFile } from "./chart-exchange";
import { html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { str } from "@lit/localize";
import { state } from "lit/decorators.js";
import {
  EditableSet,
  PREDEFINED_COLORS,
  getDistributedColor,
  normalizeSetColors,
  sanitizeTableData,
} from "../model/dataset-table";
import { ChartDataSet } from "../model/models";

import style from "./dataset-input.styles";
import SlIconButton from "@shoelace-style/shoelace/dist/components/icon-button/icon-button.component.js";
import SlButton from "@shoelace-style/shoelace/dist/components/button/button.component.js";
import SlIcon from "@shoelace-style/shoelace/dist/components/icon/icon.component.js";

import IconTrash from "@tabler/icons/outline/trash.svg";
import IconPlus from "@tabler/icons/outline/plus.svg";
import IconTableImport from "@tabler/icons/outline/table-import.svg";
import IconTablePlus from "@tabler/icons/outline/table-plus.svg";
import { StateComponent } from "./stateful-component";

declare global {
  interface HTMLElementTagNameMap {
    "wwci-dataset-input": DatasetInput;
  }
}

export class DatasetInput extends StateComponent {
static styles = style;

  @state() private accessor _openColorPicker: number | null = null;
  @state() private accessor _fileError = "";
  private fileRequest = 0;

  disconnectedCallback() {
    this.fileRequest++;
    super.disconnectedCallback();
  }

@state() private accessor _isDragging = false;

  static scopedElements = {
    "sl-icon-button": SlIconButton,
    "sl-button": SlButton,
    "sl-icon": SlIcon,
  };

handleFileUpload = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    this._processFile(input.files[0]);
    input.value = ""; // Reset input
  };

  private _renderColorSwatch(color: string, rowIdx: number, canEdit: boolean) {
    const sets = this.sharedState.chart.datasets.sets;
    const label = `${this.msg("Pick custom color")} · ${sets[rowIdx].name}`;
    const id = `palette-${rowIdx}`;
    const choose = (value: string) => {
      if (!canEdit) return;
      this.applyDatasetChanges(sets.map((set, i) => i === rowIdx ? { ...set, color: value } : set));
    };
    const custom = html`<input type="color" .value=${color} aria-label=${label} ?disabled=${!canEdit}
      @input=${(event: Event) => choose((event.currentTarget as HTMLInputElement).value)}
      @change=${(event: Event) => (event.currentTarget as Element).closest<HTMLElement>("[popover]")?.hidePopover()} />`;
    if (!("popover" in HTMLElement.prototype)) return custom;
    return html`
      <div class="color-swatch-wrap">
        <button type="button" class="color-swatch-btn" popovertarget=${id} aria-label=${label}
          style=${styleMap({backgroundColor: color})} ?disabled=${!canEdit}></button>
        <div class="color-popover" id=${id} popover
          @beforetoggle=${(event: ToggleEvent) => {
            if (event.newState === "open") this._openColorPicker = rowIdx;
            else if (this._openColorPicker === rowIdx) this._openColorPicker = null;
          }}>
          ${this._openColorPicker === rowIdx ? html`
            ${PREDEFINED_COLORS.map(c => html`
              <button type="button" class="color-popover-swatch" aria-pressed=${String(color === c)}
                style=${styleMap({backgroundColor: c})} title=${c} aria-label=${c}
                popovertarget=${id} popovertargetaction="hide" @click=${() => choose(c)}></button>
            `)}
            <div class="color-popover-custom" title=${this.msg("Pick custom color")}>+${custom}</div>
          ` : nothing}
        </div>
      </div>
    `;
  }

private applyDatasetChanges(newSets: EditableSet[], newLabels?: string[], newTitle?: string) {
    if (!newSets || newSets.length === 0) return;
    const normalizedSets = normalizeSetColors(sanitizeTableData(newSets));

    this.sharedState = {
      ...this.sharedState,
      chart: {
        ...this.sharedState.chart,
        title: newTitle !== undefined ? newTitle : this.sharedState.chart.title,
        datasets: {
          ...this.sharedState.chart.datasets,
          labels: newLabels !== undefined ? newLabels : this.sharedState.chart.datasets.labels,
          sets: normalizedSets as unknown as ChartDataSet[],
        },
      },
    };
    this.dispatchStateChange();
  }

initializeManualEntry() {
    this.sharedState = {
      ...this.sharedState,
      chart: {
        ...this.sharedState.chart,
        title: this.msg("My Chart"),
        datasets: {
          labels: [],
          sets: [
            { name: this.msg(str`Series ${1}`), color: getDistributedColor(0), colors: [], data: [] },
          ],
        },
      },
    };
    this.dispatchStateChange();
  }

addDataset() {
    const existing = this.sharedState.chart.datasets.sets;
    const colCount = existing.length > 0 ? existing[0].data.length : this.sharedState.chart.datasets.labels.length;
    const rowColor = getDistributedColor(existing.length);
    const newSets = [...existing, {
      name: this.msg(str`Series ${existing.length + 1}`),
      color: rowColor,
      colors: Array.from({ length: colCount }, () => rowColor),
      data: Array.from({ length: colCount }, () => null),
    }];
    this.applyDatasetChanges(newSets);
  }

addColumn() {
    const updatedSets = this.sharedState.chart.datasets.sets.map((d, index) => ({
      ...d,
      data: [...d.data, null],
      colors: [...d.colors, d.color || getDistributedColor(index)],
    }));
    const updatedLabels = [
      ...this.sharedState.chart.datasets.labels,
      this.msg(str`Category ${this.sharedState.chart.datasets.labels.length + 1}`),
    ];
    this.applyDatasetChanges(updatedSets, updatedLabels);
  }

deleteColumn(i: number) {
    const updatedSets = this.sharedState.chart.datasets.sets.map((d) => ({
      ...d,
      data: d.data.filter((_, j) => j !== i),
      colors: d.colors.filter((_, j) => j !== i),
    }));
    const updatedLabels = this.sharedState.chart.datasets.labels.filter((_, j) => j !== i);
    this.applyDatasetChanges(updatedSets, updatedLabels);
  }

deleteDataset(i: number) {
    const updatedSets = this.sharedState.chart.datasets.sets.filter((_, j) => j !== i);
    this.applyDatasetChanges(updatedSets);
  }

  private async _processFile(file: File) {
    const request = ++this.fileRequest;
    const initial = this.sharedState.chart.datasets;
    this._fileError = "";
    try {
      const csv = file.type === "text/csv" || /\.csv$/i.test(file.name);
      const data = await readChartFile(this, file, csv, this.msg);
      if (request === this.fileRequest && this.isConnected && this.sharedState.chart.datasets === initial &&
          (this.editing || this.sharedState.teacherOptions.changeData)) {
        this.applyDatasetChanges(data.sets, data.labels, data.title || this.sharedState.chart.title);
      }
    } catch (error) {
      if (request === this.fileRequest && this.isConnected) this._fileError = (error as Error).message;
    }
  }

private _handleDragOver(e: DragEvent) {
    e.preventDefault();
    this._isDragging = true;
  }

private _handleDragLeave(e: DragEvent) {
    e.preventDefault();
    this._isDragging = false;
  }

private _handleDrop(e: DragEvent) {
    e.preventDefault();
    this._isDragging = false;
    if (e.dataTransfer && e.dataTransfer.files.length > 0) {
      this._processFile(e.dataTransfer.files[0]);
    }
  }

render() {
    const canEdit = this.editing || this.sharedState.teacherOptions.changeData;
    const canAddRemove = this.editing || this.sharedState.teacherOptions.addRemoveData;

    if (this.sharedState.chart.datasets.sets.length === 0) {
      return html`
        <div class="empty-state">
          ${canEdit ? html`
            <div 
              class="upload-zone ${this._isDragging ? 'drag-over' : ''}"
              @dragover=${this._handleDragOver}
              @dragleave=${this._handleDragLeave}
              @drop=${this._handleDrop}
            >
              <h3>${this.msg("Brought your own dataset?")}</h3>
              <p>${this.msg("Upload or drag and drop an Excel (.xlsx) or CSV file here.")}</p>
              <div role="alert">${this._fileError}</div>
              <input type="file" id="data-uploader" aria-label=${this.msg("Choose File")}
                accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                class="hidden-file-input"
                @change=${this.handleFileUpload} />
              <sl-button variant="primary" @click=${() => this.shadowRoot?.getElementById('data-uploader')?.click()}>
                <sl-icon src=${IconTableImport} class="table-btn" ></sl-icon>
                ${this.msg("Choose File")}
              </sl-button>
            </div>
            <div class="empty-divider">${this.msg("OR")}</div>
            <sl-button variant="default" @click=${() => this.initializeManualEntry()}>
              <sl-icon src=${IconTablePlus} class="table-btn" ></sl-icon>
              ${this.msg("Create Empty Table")}
            </sl-button>
          ` : html`<p class="empty-title">${this.msg("No data available.")}</p>`}
        </div>
      `;
    }

    const { labels, sets } = this.sharedState.chart.datasets;

    return html`
      <div class="table-wrapper">
        <div class="table-scroll-container">
          <table class="data-table" aria-label=${this.sharedState.chart.title || this.msg("Data")}>
            <thead>
              <tr>
                <th class="corner-cell row-label-cell" scope="col">
                  <input
                    class="cell-input title-input"
                    type="text"
                    .value=${this.sharedState.chart.title}
                    aria-label=${this.msg("Chart Title")}
                    placeholder=${this.msg("Chart Title")}
                    ?disabled=${!canEdit}
                    @focus=${(e: FocusEvent) => {
                      const input = e.target as HTMLInputElement;
                      setTimeout(() => input.select(), 0);
                    }}
                    @input=${(e: Event) => {
                      this.sharedState = { ...this.sharedState, chart: { ...this.sharedState.chart, title: (e.target as HTMLInputElement).value } };
                      this.dispatchStateChange();
                    }}
                  />
                </th>

                ${labels.map((label, i) => html`
                  <th scope="col" aria-label=${label || this.msg(str`Category ${i + 1}`)}>
                    <div class="header-content">
                      <input
                        class="cell-input"
                        type="text"
                        .value=${label}
                        aria-label=${this.msg(str`Category ${i + 1}`)}
                        placeholder=${this.msg(str`Category ${i + 1}`)}
                        ?disabled=${!canEdit}
                        @focus=${(e: FocusEvent) => {
                        const input = e.target as HTMLInputElement;
                        setTimeout(() => input.select(), 0);
                      }}
                        @input=${(e: Event) => {
                          const newLabels = [...labels];
                          newLabels[i] = (e.target as HTMLInputElement).value;
                          this.sharedState = { ...this.sharedState, chart: { ...this.sharedState.chart, datasets: { ...this.sharedState.chart.datasets, labels: newLabels } } };
                          this.dispatchStateChange();
                        }}
                      />
                      ${canAddRemove ? html`
                        <sl-icon-button src=${IconTrash} class="delete-btn" label="${this.msg("Delete")} · ${label || this.msg(str`Category ${i + 1}`)}" @click=${() => this.deleteColumn(i)}></sl-icon-button>
                      ` : ""}
                    </div>
                  </th>
                `)}

                ${canAddRemove ? html`
                  <th class="add-cell" scope="col">
                    <sl-icon-button src=${IconPlus} class="add-btn" label="+ ${this.msg(str`Category ${labels.length + 1}`)}" @click=${() => this.addColumn()}></sl-icon-button>
                  </th>
                ` : ""}
              </tr>
            </thead>

            <tbody>
              ${sets.map((dataset, i) => html`
                <tr>
                  <th class="row-label-cell" scope="row" aria-label=${dataset.name || this.msg(str`Series ${i + 1}`)}>
                    <div class="row-header-content">
                      ${this._renderColorSwatch(dataset.color, i, canEdit)}
                      <input
                        class="cell-input"
                        type="text"
                        .value=${dataset.name}
                        aria-label=${this.msg(str`Series ${i + 1}`)}
                        placeholder=${this.msg(str`Series ${i + 1}`)}
                        ?disabled=${!canEdit}
                        @focus=${(e: FocusEvent) => {
                          const input = e.target as HTMLInputElement;
                          setTimeout(() => input.select(), 0);
                        }}
                        @input=${(e: Event) => {
                          const newSets = JSON.parse(JSON.stringify(sets));
                          newSets[i].name = (e.target as HTMLInputElement).value;
                          this.applyDatasetChanges(newSets);
                        }}
                      />
                      ${canAddRemove ? html`
                        <sl-icon-button src=${IconTrash} class="delete-btn" label="${this.msg("Delete")} · ${dataset.name || this.msg(str`Series ${i + 1}`)}" @click=${() => this.deleteDataset(i)}></sl-icon-button>
                      ` : ""}
                    </div>
                  </th>

                  ${dataset.data.map((value, j) => html`
                    <td class="data-cell">
                      <input
                        class="cell-input numeric"
                        type="text"
                        .value=${value === null ? "" : String(value)}
                        aria-label="${dataset.name || this.msg(str`Series ${i + 1}`)} · ${labels[j] || this.msg(str`Category ${j + 1}`)}"
                        placeholder="0"
                        ?disabled=${!canEdit}
                        @mousedown=${(e: MouseEvent) => { (e.target as HTMLInputElement).focus(); }}
                        @focus=${(e: FocusEvent) => {
                          const input = e.target as HTMLInputElement;
                          setTimeout(() => input.select(), 0);
                        }}
                        @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' && !e.isComposing && !e.defaultPrevented) (e.target as HTMLElement).blur(); }}
                        @input=${(e: Event) => {
                          const rawVal = (e.target as HTMLInputElement).value.trim();
                          const newSets = JSON.parse(JSON.stringify(sets));
                          newSets[i].data[j] = rawVal === "" ? null : rawVal;
                          this.applyDatasetChanges(newSets);
                        }}
                      />
                    </td>
                  `)}

                  ${canAddRemove ? html`<td class="empty-add-cell"></td>` : ""}
                </tr>
              `)}

              ${canAddRemove ? html`
                <tr>
                  <th class="row-label-cell add-row-cell" scope="row">
                    <sl-icon-button src=${IconPlus} class="add-btn" label="+ ${this.msg(str`Series ${sets.length + 1}`)}" @click=${() => this.addDataset()}></sl-icon-button>
                  </th>
                  ${labels.map(() => html`
                    <td class="empty-row-cell"></td>
                  `)}
                  <td class="empty-add-cell"></td>
                </tr>
              ` : ""}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
}