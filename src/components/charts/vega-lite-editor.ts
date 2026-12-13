import { css, html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { LitElementWw } from "@webwriter/lit";
import { widgetMsg } from "@webwriter/lit/localize";
import SlButton from "@shoelace-style/shoelace/dist/components/button/button.component.js";

declare global {
  interface HTMLElementTagNameMap {
    "vega-lite-editor": VegaLiteEditor;
  }
}

/** The JSON of a Vega-Lite tab's spec in a text field. Apply (or Ctrl+Enter) sends `wwci-spec-change` with the parsed spec; Cancel restores the saved one. */
export class VegaLiteEditor extends LitElementWw {
  static scopedElements = { "sl-button": SlButton };

  static styles = css`
    :host {
      display: block;
      padding: 6px 10px;
      border-bottom: 1px solid #eee;
      text-align: start;
    }
    label {
      display: block;
      font-size: 0.85rem;
      margin-bottom: 4px;
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
      height: 9rem;
      resize: vertical;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.8rem;
      tab-size: 2;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 4px;
    }
    .error {
      margin: 4px 0 0;
      color: #b00020;
      font-size: 0.85rem;
      overflow-wrap: anywhere;
    }
  `;

  protected readonly msg = widgetMsg(this);

  /** The saved spec. */
  @property({ attribute: false })
  accessor spec: unknown = undefined;

  @state()
  accessor text = "";

  @state()
  accessor error: string | null = null;

  @state()
  accessor dirty = false;

  protected willUpdate(changed: PropertyValues) {
    super.willUpdate(changed);
    // A saved spec that changes elsewhere replaces the text unless it has unapplied edits.
    if (changed.has("spec") && !this.dirty) this.#reset();
  }

  /** Puts the focus into the text field. */
  focus(options?: FocusOptions) {
    this.renderRoot.querySelector("textarea")?.focus(options);
  }

  #reset() {
    this.text = JSON.stringify(this.spec ?? {}, null, 2);
    this.error = null;
    this.dirty = false;
  }

  /** Parses the text and sends it as the new spec. Shows why when it is not a JSON object. */
  apply() {
    let spec: unknown;
    try {
      spec = JSON.parse(this.text);
    } catch (error) {
      this.error = `${this.msg("The text is not valid JSON.")} ${(error as Error).message}`;
      return;
    }
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
      this.error = this.msg("The text is not valid JSON.");
      return;
    }
    this.dirty = false;
    this.error = null;
    this.dispatchEvent(new CustomEvent("wwci-spec-change", { detail: { spec }, bubbles: true, composed: true }));
  }

  render() {
    return html`
      <label for="spec">Vega-Lite (JSON)</label>
      <textarea
        id="spec"
        spellcheck="false"
        autocomplete="off"
        aria-invalid=${this.error ? "true" : "false"}
        aria-describedby="error"
        .value=${this.text}
        @input=${(e: InputEvent) => {
          this.text = (e.target as HTMLTextAreaElement).value;
          this.dirty = true;
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            this.apply();
          }
        }}
      ></textarea>
      <div class="actions">
        <sl-button size="small" variant="primary" ?disabled=${!this.dirty} @click=${() => this.apply()}>${this.msg("Apply")}</sl-button>
        <sl-button size="small" ?disabled=${!this.dirty} @click=${() => this.#reset()}>${this.msg("Cancel")}</sl-button>
      </div>
      <p id="error" class="error" role="alert">${this.error ?? nothing}</p>
    `;
  }
}
