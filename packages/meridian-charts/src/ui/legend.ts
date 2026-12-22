import { iconSvg } from './icons';
import { element } from './styles';

export interface LegendValue {
  text: string;
  color: string;
}

export interface LegendEntry {
  id: string;
  title: string;
  values: LegendValue[];
  isHidden: boolean;
}

export interface LegendActions {
  toggle: (id: string) => void;
  settings: (id: string) => void;
  remove: (id: string) => void;
}

// How many indicator rows the legend shows in the chart corner before the rest move behind
// the "..." button.
const MAX_VISIBLE_ENTRIES = 3;

// One pane's legend: an optional title row (symbol and OHLC on the price pane) and a row per
// study with hide, settings and remove buttons on hover. Only the first three studies stay
// inline; the rest sit in a scrollable list behind a "..." button under the third row.
export class Legend {
  readonly element: HTMLElement;
  private signature = '';
  private entries: LegendEntry[] = [];
  private title: { text: string; values: LegendValue[] } | null = null;
  private titleRow: HTMLElement | null = null;
  private visibleRows: HTMLElement[] = [];
  private popupRows: HTMLElement[] = [];
  private moreButton: HTMLButtonElement | null = null;
  private popup: HTMLElement | null = null;
  private isMoreOpen = false;
  private isListening = false;

  constructor(host: HTMLElement, private readonly actions: LegendActions, private readonly isMain = false) {
    this.element = element('div', `mc-legend${isMain ? ' is-main' : ''}`, host);
  }

  destroy(): void {
    this.listen(false);
    this.isMoreOpen = false;
    this.popup = null;
    this.popupRows = [];
    this.element.remove();
  }

  // The price pane's legend clears the one-click strip when the host sets --mc-legend-shift
  // on the chart window; sub-pane legends stay at their own pane's top.
  place(top: number): void {
    const offset = `${top + 6}px`;
    this.element.style.top = this.isMain ? `calc(${offset} + var(--mc-legend-shift, 0px))` : offset;
  }

  update(title: { text: string; values: LegendValue[] } | null, entries: LegendEntry[]): void {
    this.title = title;
    this.entries = entries;
    const signature = JSON.stringify([
      title?.text,
      title?.values.length,
      entries.map((entry) => [entry.id, entry.title, entry.isHidden, entry.values.length]),
    ]);
    if (signature !== this.signature) {
      this.signature = signature;
      this.build();
    }
    this.fillRows();
  }

  private build(): void {
    this.element.replaceChildren();
    this.popup = null;
    this.titleRow = null;
    this.visibleRows = [];
    this.popupRows = [];
    this.moreButton = null;
    if (this.title) {
      this.titleRow = element('div', 'mc-legend-row is-title', this.element);
      element('span', 'mc-legend-title', this.titleRow).textContent = this.title.text;
      this.appendValueSlots(element('span', 'mc-legend-values', this.titleRow), this.title.values);
    }
    for (const entry of this.entries.slice(0, MAX_VISIBLE_ENTRIES)) {
      this.visibleRows.push(this.makeRow(this.element, entry));
    }
    if (this.entries.length > MAX_VISIBLE_ENTRIES) {
      const extra = this.entries.length - MAX_VISIBLE_ENTRIES;
      const more = element('button', 'mc-legend-more', this.element);
      more.type = 'button';
      more.textContent = '...';
      more.title = `More indicators (${extra})`;
      more.setAttribute('aria-label', `More indicators (${extra})`);
      more.setAttribute('aria-haspopup', 'menu');
      more.setAttribute('aria-expanded', String(this.isMoreOpen));
      more.classList.toggle('is-open', this.isMoreOpen);
      more.onpointerdown = (event) => event.stopPropagation();
      more.onclick = (event) => {
        event.stopPropagation();
        this.setMoreOpen(!this.isMoreOpen);
      };
      this.moreButton = more;
      if (this.isMoreOpen) this.renderPopup();
    } else if (this.isMoreOpen) {
      this.setMoreOpen(false);
    }
  }

  private makeRow(parent: HTMLElement, entry: LegendEntry): HTMLElement {
    const row = element('div', `mc-legend-row${entry.isHidden ? ' is-hidden' : ''}`, parent);
    element('span', 'mc-legend-title', row).textContent = entry.title;
    this.appendValueSlots(element('span', 'mc-legend-values', row), entry.values);
    const actions = element('span', 'mc-legend-actions', row);
    const add = (icon: string, label: string, action: () => void, closeMore = false) => {
      const button = element('button', undefined, actions);
      button.type = 'button';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.innerHTML = iconSvg(icon, 18);
      button.onpointerdown = (event) => event.stopPropagation();
      button.onclick = (event) => {
        event.stopPropagation();
        if (closeMore) this.setMoreOpen(false);
        action();
      };
    };
    add(entry.isHidden ? 'eye-off' : 'eye', entry.isHidden ? 'Show' : 'Hide', () => this.actions.toggle(entry.id));
    add('settings', 'Settings', () => this.actions.settings(entry.id), true);
    add('close', 'Remove', () => this.actions.remove(entry.id));
    row.ondblclick = () => {
      this.setMoreOpen(false);
      this.actions.settings(entry.id);
    };
    return row;
  }

  private appendValueSlots(holder: HTMLElement, values: LegendValue[]): void {
    for (const value of values) element('span', undefined, holder).textContent = value.text;
  }

  private setMoreOpen(open: boolean): void {
    if (this.isMoreOpen === open) return;
    this.isMoreOpen = open;
    if (this.moreButton) {
      this.moreButton.setAttribute('aria-expanded', String(open));
      this.moreButton.classList.toggle('is-open', open);
    }
    this.renderPopup();
  }

  // The hidden indicators in a scrollable list under the "..." button. Shown inside the legend so
  // it follows the legend when a pane moves, and kept while indicators are toggled or removed.
  private renderPopup(): void {
    this.popup?.remove();
    this.popup = null;
    this.popupRows = [];
    if (!this.isMoreOpen || this.entries.length <= MAX_VISIBLE_ENTRIES) {
      this.listen(false);
      return;
    }
    const popup = element('div', 'mc-legend-popup', this.element);
    popup.setAttribute('role', 'menu');
    popup.setAttribute('aria-label', 'More indicators');
    popup.onpointerdown = (event) => event.stopPropagation();
    for (const entry of this.entries.slice(MAX_VISIBLE_ENTRIES)) {
      this.popupRows.push(this.makeRow(popup, entry));
    }
    this.popup = popup;
    this.listen(true);
    this.fitPopup();
    this.fillRows();
  }

  // Keep the list inside the chart: shorter charts shrink the list and it scrolls instead of
  // running off the bottom edge.
  private fitPopup(): void {
    const popup = this.popup;
    const host = this.element.parentElement;
    if (!popup) return;
    popup.style.maxHeight = '';
    if (!host || !host.clientHeight) return;
    const top = this.element.offsetTop + popup.offsetTop;
    const available = host.clientHeight - top - 10;
    popup.style.maxHeight = `${Math.max(72, Math.min(280, Math.floor(available)))}px`;
  }

  private fillRows(): void {
    if (this.titleRow && this.title) this.fillRow(this.titleRow, this.title.values);
    this.entries.slice(0, MAX_VISIBLE_ENTRIES).forEach((entry, index) => {
      const row = this.visibleRows[index];
      if (row) this.fillRow(row, entry.values);
    });
    this.entries.slice(MAX_VISIBLE_ENTRIES).forEach((entry, index) => {
      const row = this.popupRows[index];
      if (row) this.fillRow(row, entry.values);
    });
  }

  private fillRow(row: HTMLElement, values: LegendValue[]): void {
    const holder = row.querySelector('.mc-legend-values');
    if (!holder) return;
    values.forEach((value, index) => {
      const slot = holder.children[index] as HTMLElement | undefined;
      if (!slot) return;
      if (slot.textContent !== value.text) slot.textContent = value.text;
      slot.style.color = value.color;
    });
  }

  private readonly onOutside = (event: Event): void => {
    if (!this.popup) return;
    const target = event.target as Node | null;
    if (target && this.element.contains(target)) return;
    this.setMoreOpen(false);
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.popup) return;
    event.stopPropagation();
    this.setMoreOpen(false);
  };

  private listen(on: boolean): void {
    if (on === this.isListening) return;
    this.isListening = on;
    const doc = this.element.ownerDocument;
    if (on) {
      doc.addEventListener('pointerdown', this.onOutside, true);
      doc.addEventListener('keydown', this.onKey, true);
    } else {
      doc.removeEventListener('pointerdown', this.onOutside, true);
      doc.removeEventListener('keydown', this.onKey, true);
    }
  }
}
