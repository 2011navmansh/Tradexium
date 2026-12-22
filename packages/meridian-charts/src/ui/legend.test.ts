// Checks for the chart legend: only three indicator rows stay inline, the rest wait behind the
// "..." button in a scrollable list, and the price pane's legend can be shifted below a host's
// one-click strip without moving sub-pane legends.
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { Legend, type LegendActions, type LegendEntry, type LegendValue } from './legend';

function setup() {
  const dom = new JSDOM('<!doctype html><html><body><div id="host"><div id="chart"></div></div></body></html>');
  const host = dom.window.document.getElementById('host')!;
  const chart = dom.window.document.getElementById('chart')!;
  return { dom, host, chart };
}

function entry(index: number, overrides: Partial<LegendEntry> = {}): LegendEntry {
  return { id: `study-${index}`, title: `Indicator ${index}`, values: [{ text: `${index}.00`, color: '#ffffff' }], isHidden: false, ...overrides };
}

function recorder() {
  const calls: string[] = [];
  const actions: LegendActions = {
    toggle: (id) => calls.push(`toggle:${id}`),
    settings: (id) => calls.push(`settings:${id}`),
    remove: (id) => calls.push(`remove:${id}`),
  };
  return { calls, actions };
}

const rowsOf = (element: Element) => Array.from(element.children).filter((child) => child.classList.contains('mc-legend-row'));

test('three indicator rows stay inline and the rest sit behind the "..." list', () => {
  const { dom, chart } = setup();
  const { actions } = recorder();
  const legend = new Legend(chart, actions, true);
  legend.place(0);
  const entries = Array.from({ length: 10 }, (_, index) => entry(index));
  legend.update({ text: 'GOLD - M1', values: [{ text: '3593.07', color: '#089981' }] }, entries);

  assert.match(legend.element.style.top, /var\(--mc-legend-shift/);
  assert.ok(legend.element.classList.contains('is-main'));
  assert.equal(rowsOf(legend.element).length, 4, 'title row plus three indicator rows');
  assert.equal(legend.element.querySelectorAll('.mc-legend-row.is-title').length, 1);

  const more = legend.element.querySelector<HTMLButtonElement>('.mc-legend-more')!;
  assert.equal(more.textContent, '...');
  assert.equal(more.getAttribute('aria-label'), 'More indicators (7)');
  assert.equal(more.getAttribute('aria-expanded'), 'false');
  assert.equal(legend.element.querySelector('.mc-legend-popup'), null);

  more.click();
  const popup = legend.element.querySelector<HTMLElement>('.mc-legend-popup')!;
  assert.ok(popup);
  assert.equal(popup.getAttribute('role'), 'menu');
  assert.equal(rowsOf(popup).length, 7, 'every indicator past the third');
  assert.equal(rowsOf(popup)[0].querySelector('.mc-legend-title')?.textContent, 'Indicator 3');
  assert.equal(more.getAttribute('aria-expanded'), 'true');
  assert.ok(more.classList.contains('is-open'));

  // Values keep updating in both the inline rows and the open list.
  legend.update(
    { text: 'GOLD - M1', values: [{ text: '3600.50', color: '#f23645' }] },
    entries.map((candidate, index) => index === 4 ? { ...candidate, values: [{ text: '404.00', color: '#f23645' }] } : candidate),
  );
  assert.equal(rowsOf(popup)[1].querySelector('.mc-legend-values span')?.textContent, '404.00');

  more.click();
  assert.equal(legend.element.querySelector('.mc-legend-popup'), null);
  assert.equal(more.getAttribute('aria-expanded'), 'false');
  legend.destroy();
  dom.window.close();
});

test('the list holds every extra indicator, so ten or more still all fit', () => {
  const { dom, chart } = setup();
  const legend = new Legend(chart, recorder().actions, true);
  legend.update(null, Array.from({ length: 14 }, (_, index) => entry(index)));
  const more = legend.element.querySelector<HTMLButtonElement>('.mc-legend-more')!;
  more.click();
  const popup = legend.element.querySelector<HTMLElement>('.mc-legend-popup')!;
  assert.equal(rowsOf(legend.element).length, 3);
  assert.equal(rowsOf(popup).length, 11);
  assert.equal(more.getAttribute('aria-label'), 'More indicators (11)');
  legend.destroy();
  dom.window.close();
});

test('a short chart caps the list height so it scrolls instead of running off the pane', () => {
  const { dom, chart } = setup();
  Object.defineProperty(chart, 'clientHeight', { configurable: true, value: 200 });
  const legend = new Legend(chart, recorder().actions, true);
  legend.place(0);
  legend.update(null, Array.from({ length: 12 }, (_, index) => entry(index)));
  legend.element.querySelector<HTMLButtonElement>('.mc-legend-more')!.click();
  const popup = legend.element.querySelector<HTMLElement>('.mc-legend-popup')!;
  assert.equal(popup.style.maxHeight, '190px');
  legend.destroy();
  dom.window.close();
});

test('hide, settings and remove act on the indicator they belong to', () => {
  const { dom, chart } = setup();
  const { calls, actions } = recorder();
  const legend = new Legend(chart, actions, true);
  const entries = Array.from({ length: 6 }, (_, index) => entry(index, index === 1 ? { isHidden: true } : {}));
  legend.update(null, entries);
  const inline = rowsOf(legend.element);
  assert.equal(inline.length, 3);
  assert.ok(inline[1].classList.contains('is-hidden'));
  assert.equal(inline[1].querySelector('.mc-legend-actions button')?.getAttribute('aria-label'), 'Show');

  inline[0].querySelector<HTMLButtonElement>('button[aria-label="Hide"]')!.click();
  inline[0].querySelector<HTMLButtonElement>('button[aria-label="Remove"]')!.click();
  assert.deepEqual(calls, ['toggle:study-0', 'remove:study-0']);

  legend.element.querySelector<HTMLButtonElement>('.mc-legend-more')!.click();
  const popup = legend.element.querySelector<HTMLElement>('.mc-legend-popup')!;
  const row = rowsOf(popup)[1];
  row.querySelector<HTMLButtonElement>('button[aria-label="Settings"]')!.click();
  assert.deepEqual(calls, ['toggle:study-0', 'remove:study-0', 'settings:study-4']);
  assert.equal(legend.element.querySelector('.mc-legend-popup'), null, 'settings closes the list');

  legend.destroy();
  dom.window.close();
});

test('an outside press or Escape closes the list, and three indicators need no "..."', () => {
  const { dom, chart } = setup();
  const legend = new Legend(chart, recorder().actions, true);
  legend.update(null, Array.from({ length: 5 }, (_, index) => entry(index)));
  const more = legend.element.querySelector<HTMLButtonElement>('.mc-legend-more')!;

  more.click();
  dom.window.document.body.dispatchEvent(new dom.window.MouseEvent('pointerdown', { bubbles: true }));
  assert.equal(legend.element.querySelector('.mc-legend-popup'), null);

  more.click();
  dom.window.document.body.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(legend.element.querySelector('.mc-legend-popup'), null);

  legend.update(null, [entry(0), entry(1), entry(2)]);
  assert.equal(legend.element.querySelector('.mc-legend-more'), null);
  assert.equal(rowsOf(legend.element).length, 3);

  legend.destroy();
  dom.window.close();
});

test('sub-pane legends stay at their pane top and are not marked as the main legend', () => {
  const { dom, chart } = setup();
  const legend = new Legend(chart, recorder().actions);
  legend.place(120);
  assert.equal(legend.element.style.top, '126px');
  assert.equal(legend.element.classList.contains('is-main'), false);
  legend.destroy();
  dom.window.close();
});

test('an empty legend paints no rows', () => {
  const { dom, chart } = setup();
  const legend = new Legend(chart, recorder().actions, true);
  legend.update(null, []);
  assert.equal(legend.element.children.length, 0);
  legend.destroy();
  dom.window.close();
});

// A value's colour comes from the plot; the row keeps the last text when the same value updates.
test('value slots keep their colour', () => {
  const { dom, chart } = setup();
  const values: LegendValue[] = [{ text: '12.34', color: '#2962ff' }];
  const legend = new Legend(chart, recorder().actions, true);
  legend.update(null, [{ ...entry(0), values }]);
  const slot = legend.element.querySelector<HTMLElement>('.mc-legend-values span')!;
  assert.equal(slot.style.color, 'rgb(41, 98, 255)');
  legend.destroy();
  dom.window.close();
});
