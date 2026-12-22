// Interaction checks for the price scale's "+" badge, the wheel zoom, the A button and Auto Fit
// Data, driven through a jsdom document: the badge paints in the theme surface with a ring-plus,
// pressing it opens the five-action menu, "Draw horizontal line" commits a real drawing, the
// wheel zooms time over the plot and only the price scale over the price axis (around the price
// under the pointer, taking the scale off Auto Fit Data), the A button toggles Auto Fit Data, and
// Auto Fit Data fits the visible candles or, when off, keeps the manual price range through zoom
// and pan.
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { MeridianChart } from './chart';
import { DEFAULT_VISIBLE_BARS } from './core/time-scale';
import { meridianDark } from './themes';

// A recording 2d context: every method call and property set lands in `ops`, so a test can ask
// what was painted without a real canvas.
function makeCtx(): ProxyObject {
  const ops: Op[] = [];
  const state: Record<string | symbol, unknown> = {};
  const proxy = new Proxy(state, {
    get(target, prop) {
      if (prop === '__ops') return ops;
      if (prop === 'measureText') return (text: unknown) => ({ width: String(text).length * 7 });
      if (prop in target) return target[prop];
      return (...args: unknown[]) => {
        ops.push({ op: String(prop), args });
      };
    },
    set(target, prop, value) {
      target[prop] = value;
      ops.push({ op: String(prop), value });
      return true;
    },
  });
  return proxy as ProxyObject;
}

type Op = { op: string; value?: unknown; args?: unknown[] };
type ProxyObject = Record<string | symbol, unknown> & { __ops: Op[] };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function setup() {
  const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>', { pretendToBeVisual: true });
  const { window } = dom;
  const win = window as unknown as Record<string, unknown>;
  if (!win.ResizeObserver) {
    win.ResizeObserver = class {
      constructor(private readonly callback: (entries?: unknown[]) => void) {}
      observe() { queueMicrotask(() => this.callback([])); }
      unobserve() {}
      disconnect() {}
    };
  }
  if (!win.IntersectionObserver) {
    win.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (!win.matchMedia) {
    win.matchMedia = (query: string) => ({ matches: false, media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false });
  }
  window.HTMLElement.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 500, width: 800, height: 500, toJSON: () => ({}) }) as DOMRect;
  const contexts = new Map<Element, ProxyObject>();
  window.HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    if (kind !== '2d') return null;
    let ctx = contexts.get(this);
    if (!ctx) {
      ctx = makeCtx();
      contexts.set(this, ctx);
    }
    return ctx as unknown as CanvasRenderingContext2D;
  } as typeof window.HTMLCanvasElement.prototype.getContext;
  const elementProto = window.Element.prototype as unknown as Record<string, unknown>;
  elementProto.setPointerCapture ??= () => {};
  elementProto.releasePointerCapture ??= () => {};
  elementProto.hasPointerCapture ??= () => false;
  return { window, dom };
}

test('the price scale badge opens its menu, draws a horizontal line, the price axis zooms vertically and the plot zooms time', async () => {
  const { window, dom } = setup();
  const actions: [string, number][] = [];
  const provider = {
    getBars: async (_symbol: string, _timeframe: string, range: { limit: number }) =>
      Array.from({ length: Math.min(range.limit, 300) }, (_, index) => ({
        time: Date.UTC(2026, 0, 1) + index * 86_400_000,
        open: 100 + index * 0.2,
        high: 102 + index * 0.2,
        low: 98 + index * 0.2,
        close: 101 + index * 0.2,
        volume: 1000,
      })),
  };
  const host = window.document.getElementById('host')!;
  const chart = new MeridianChart(host, {
    symbol: 'TEST',
    timeframe: '1D',
    provider,
    theme: meridianDark,
    historyBars: 200,
    onScalePriceAction: (action, price) => { actions.push([action, price]); },
  });
  try {
    await wait(120);
    const chart_ = chart as unknown as Record<string, never> as {
      barList: unknown[]; plotWidth: number; hover: { x: number; y: number } | null; motion: string | null;
      timeScale: { spacing: number; rightEdge: number; lastIndex: number; rightMarginBars: number; xToIndex: (x: number) => number; visible: () => { from: number; to: number } };
      panes: { scale: { min: number; max: number; isAuto: boolean; margins: { top: number; bottom: number }; priceToY: (price: number) => number; yToPrice: (y: number) => number } }[];
      scaleButtonAt: (hover: { x: number; y: number } | null) => { x: number; y: number } | null;
    };
    assert.ok(chart_.barList.length > 0, 'the provider bars loaded');
    assert.ok(chart_.plotWidth > 0, 'the chart laid itself out');

    const canvas = host.querySelector('canvas')!;
    const fire = (type: string, x: number, y: number) => {
      const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }) as MouseEvent & Record<string, unknown>;
      event.pointerType = 'mouse';
      event.pointerId = 1;
      return event;
    };

    // Hovering shows the crosshair's theme-surface price badge with the ring-plus button.
    canvas.dispatchEvent(fire('pointermove', 500, 250));
    await wait(60);
    const overlay = host.querySelector('canvas.mc-overlay')!;
    const ops = (overlay.getContext('2d') as unknown as ProxyObject).__ops;
    assert.ok(ops.some((entry) => entry.op === 'fillStyle' && entry.value === meridianDark.ui.surfaceRaised), 'the badge takes the theme surface');
    assert.ok(ops.some((entry) => entry.op === 'strokeStyle' && entry.value === meridianDark.ui.border), 'the badge carries a soft border');
    assert.ok(ops.some((entry) => entry.op === 'arc' && entry.args?.[2] === 6.5), 'the badge carries the ring-plus');
    assert.ok(ops.some((entry) => entry.op === 'fillText'), 'the badge shows the price');
    assert.ok(ops.some((entry) => entry.op === 'roundRect' && entry.args?.[0] === chart_.plotWidth + 3), 'the price tag sits on the scale');
    assert.ok(ops.some((entry) => entry.op === 'roundRect' && entry.args?.[0] === chart_.plotWidth - 32), 'the + button is its own square a little off the scale');

    // The hand cursor appears over the "+" button, as in TradingView.
    assert.equal(canvas.style.cursor, 'crosshair', 'the plain plot shows the crosshair cursor');
    const button = chart_.scaleButtonAt(chart_.hover);
    assert.ok(button, 'the scale button sits at the crosshair');
    canvas.dispatchEvent(fire('pointermove', button!.x, button!.y));
    assert.equal(canvas.style.cursor, 'pointer', 'the cursor becomes a hand over the + button');

    // Pressing the ring-plus opens the five-action menu.
    canvas.dispatchEvent(fire('pointerdown', button!.x, button!.y));
    const menu = window.document.querySelector('.mc-menu-popup');
    assert.ok(menu, 'pressing the plus opens the menu');
    const items = Array.from(menu!.querySelectorAll('.mc-item')) as HTMLElement[];
    assert.equal(items.length, 5, 'the menu holds the five TradingView actions');
    assert.ok(items.some((item) => (item.textContent ?? '').includes('Add alert at')), 'alert action');
    assert.ok(items.some((item) => (item.textContent ?? '').includes('Draw horizontal line at')), 'draw-line action');

    // "Draw horizontal line" commits a real horizontal-line drawing and tells the host.
    items.find((item) => (item.textContent ?? '').includes('Draw horizontal line'))!.click();
    await wait(30);
    assert.ok(chart.drawings().some((drawing) => drawing.type === 'horizontal-line'), 'a horizontal line was drawn');
    assert.ok(actions.some(([action]) => action === 'draw-line'), 'the host hears of the drawn line');

    // The alert action reaches the host too.
    canvas.dispatchEvent(fire('pointerdown', button!.x, button!.y));
    const menuAgain = window.document.querySelector('.mc-menu-popup')!;
    Array.from(menuAgain.querySelectorAll('.mc-item')).find((item) => (item.textContent ?? '').includes('Add alert'))!.click();
    assert.ok(actions.some(([action, price]) => action === 'alert' && typeof price === 'number'), 'the host hears of the alert');

    // The A button at the foot of the price axis shows Auto Fit Data in force: lit while the
    // price scale fits the visible candles, dimmed once the user takes the scale in hand.
    const scale = chart_.panes[0].scale;
    const ts = chart_.timeScale;
    const autoButton = host.querySelector<HTMLElement>('.mc-auto-button')!;
    const anchorX = chart_.plotWidth / 2;
    const fittedSpan = () => {
      const { from, to } = ts.visible();
      const bars = chart_.barList as { low: number; high: number }[];
      let low = Infinity;
      let high = -Infinity;
      for (let index = from; index <= to; index++) {
        low = Math.min(low, bars[index].low);
        high = Math.max(high, bars[index].high);
      }
      return (high - low) / (1 - scale.margins.top - scale.margins.bottom);
    };
    assert.ok(autoButton.classList.contains('is-active'), 'the A button is lit while Auto Fit Data is on');
    assert.equal(autoButton.getAttribute('aria-pressed'), 'true');

    // The wheel over the price axis zooms the PRICE scale only: a notch up narrows the range by
    // 3% around the price under the pointer, which keeps its row; the bar spacing and scroll
    // offset stay put, and the scale leaves Auto Fit Data.
    const spacingBefore = ts.spacing;
    const edgeBefore = ts.rightEdge;
    const spanAuto = scale.max - scale.min;
    const pivotY = 250;
    const pivotPrice = scale.yToPrice(pivotY);
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: chart_.plotWidth + 20, clientY: pivotY, deltaY: -100, deltaMode: 0 }));
    await wait(60);
    assert.equal(scale.isAuto, false, 'wheel over the price axis takes the scale off Auto Fit Data');
    assert.ok(Math.abs((scale.max - scale.min) / spanAuto - 1 / 1.03) < 1e-9, 'a notch up narrows the price range by 3%');
    assert.ok(Math.abs(scale.priceToY(pivotPrice) - pivotY) < 1e-6, 'the price under the pointer keeps its row');
    assert.equal(ts.spacing, spacingBefore, 'wheel over the price axis never changes the bar spacing');
    assert.equal(ts.rightEdge, edgeBefore, 'wheel over the price axis never scrolls the plot');
    assert.equal(autoButton.classList.contains('is-active'), false, 'the A button dims once the price scale is manual');
    assert.equal(autoButton.getAttribute('aria-pressed'), 'false');

    // Wheel down over the price axis widens the manual range back around the pointer's price.
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: chart_.plotWidth + 20, clientY: pivotY, deltaY: 100, deltaMode: 0 }));
    await wait(60);
    assert.ok(Math.abs((scale.max - scale.min) - spanAuto) < 1e-9, 'wheel down over the price axis widens the range by 3%');
    assert.ok(Math.abs(scale.priceToY(pivotPrice) - pivotY) < 1e-6, 'the anchor price still keeps its row zooming out');
    assert.equal(ts.spacing, spacingBefore, 'zooming the price out never changes the bar spacing');
    assert.equal(scale.isAuto, false, 'zooming the price axis by wheel stays manual');

    // Clicking the A button toggles Auto Fit Data: on fits the visible candles again, off locks
    // the fitted range as the manual range.
    autoButton.click();
    await wait(60);
    assert.equal(scale.isAuto, true, 'clicking A turns Auto Fit Data back on');
    assert.ok(autoButton.classList.contains('is-active'), 'the A button lights for Auto Fit Data');
    assert.ok(Math.abs((scale.max - scale.min) - fittedSpan()) < 1e-9, 'Auto Fit Data fits the visible candles again');
    autoButton.click();
    await wait(60);
    assert.equal(scale.isAuto, false, 'clicking A again turns Auto Fit Data off');
    assert.equal(autoButton.classList.contains('is-active'), false, 'the A button dims again');
    const manualSpan = scale.max - scale.min;

    // While Auto Fit Data is off, zooming time over the plot anchors at the bar under the pointer:
    // that bar stays at the same pixel, the right edge absorbs the zoom, and the manual price
    // range is untouched.
    const indexAtPointer = ts.xToIndex(anchorX);
    const edgeAtPointer = ts.rightEdge;
    const spacingAtPointer = ts.spacing;
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: anchorX, clientY: 250, deltaY: -100, deltaMode: 0 }));
    await wait(60);
    assert.ok(Math.abs(ts.spacing / spacingAtPointer - 1.1) < 1e-9, 'one notch over the plot zooms the bar spacing by 1.1x');
    assert.ok(Math.abs(ts.xToIndex(anchorX) - indexAtPointer) < 1e-6, 'the bar under the pointer stays in place');
    assert.notEqual(ts.rightEdge, edgeAtPointer, 'the right edge absorbs the zoom');
    assert.ok(Math.abs((scale.max - scale.min) - manualSpan) < 1e-9, 'zooming with Auto Fit Data off keeps the manual price range');

    // Ctrl + wheel keeps the same pointer anchor instead of switching to the price scale.
    const indexAtCtrl = ts.xToIndex(anchorX);
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: anchorX, clientY: 250, deltaY: -100, ctrlKey: true, deltaMode: 0 }));
    await wait(60);
    assert.ok(Math.abs(ts.xToIndex(anchorX) - indexAtCtrl) < 1e-6, 'Ctrl + wheel keeps the bar under the pointer in place');
    assert.ok(Math.abs((scale.max - scale.min) - manualSpan) < 1e-9, 'Ctrl + wheel leaves the manual price range intact');

    // Shift + wheel scrolls the plot sideways without changing the bar spacing.
    const spacingShift = ts.spacing;
    const edgeShift = ts.rightEdge;
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: anchorX, clientY: 250, deltaY: -100, shiftKey: true, deltaMode: 0 }));
    await wait(60);
    assert.equal(ts.spacing, spacingShift, 'Shift + wheel leaves the zoom alone');
    assert.ok(ts.rightEdge > edgeShift, 'Shift + wheel scrolls the plot');

    // A horizontal wheel step scrolls the same way.
    const edgeX = ts.rightEdge;
    const spacingX = ts.spacing;
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: anchorX, clientY: 250, deltaX: 100, deltaY: 0, deltaMode: 0 }));
    await wait(60);
    assert.equal(ts.spacing, spacingX, 'a horizontal wheel leaves the zoom alone');
    assert.ok(ts.rightEdge > edgeX, 'a horizontal wheel scrolls the plot');

    // Double-click on the price axis returns it to Auto Fit Data, fitting the bars visible now;
    // the A button lights up again.
    canvas.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: chart_.plotWidth + 20, clientY: 250 }));
    await wait(60);
    assert.equal(scale.isAuto, true, 'a double-click on the price axis returns the scale to Auto Fit Data');
    assert.ok(Math.abs((scale.max - scale.min) - fittedSpan()) < 1e-9, 'the double-click refits the price scale to the visible candles');
    assert.ok(autoButton.classList.contains('is-active'), 'the A button lights after the double-click reset');

    // Double-click on the time axis resets the bar spacing and returns to the latest bar.
    ts.spacing = 20;
    canvas.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: 300, clientY: 480 }));
    await wait(30);
    assert.equal(ts.spacing, chart_.plotWidth / DEFAULT_VISIBLE_BARS, 'a double-click on the time axis resets the bar spacing to the default view');
    assert.equal(ts.rightEdge, ts.lastIndex + ts.rightMarginBars, 'the time axis reset returns to the latest bar');

  } finally {
    dom.window.close();
  }
});

test('Auto Fit Data fits only the visible candles and locking it keeps the manual price range', async () => {
  const { window, dom } = setup();
  // Rising bars: each spans 99 + i to 101 + i, so a fit that reached off-screen bars would be
  // visibly too wide.
  const provider = {
    getBars: async (_symbol: string, _timeframe: string, range: { limit: number }) =>
      Array.from({ length: Math.min(range.limit, 300) }, (_, index) => ({
        time: Date.UTC(2026, 0, 1) + index * 86_400_000,
        open: 100 + index,
        high: 101 + index,
        low: 99 + index,
        close: 100.5 + index,
        volume: 1000,
      })),
  };
  const host = window.document.getElementById('host')!;
  const chart = new MeridianChart(host, { symbol: 'TEST', timeframe: '1D', provider, theme: meridianDark, historyBars: 200 });
  try {
    await wait(120);
    const chart_ = chart as unknown as Record<string, never> as {
      plotWidth: number;
      autoButton: HTMLElement;
      timeScale: { spacing: number; rightEdge: number; lastIndex: number; xToIndex: (x: number) => number; visible: () => { from: number; to: number } };
      panes: { scale: { min: number; max: number; isAuto: boolean; yToPrice: (y: number) => number } }[];
    };
    const scale = chart_.panes[0].scale;
    const ts = chart_.timeScale;
    const canvas = host.querySelector('canvas')!;
    // The fitted range is the lowest low and highest high of the candles whose slot touches the
    // plot, with the 10% top/bottom padding: 10% of the padded span is 12.5% of the data span.
    const fitted = () => {
      const { from, to } = ts.visible();
      const low = 99 + from;
      const high = 101 + to;
      const pad = (high - low) * 0.125;
      return { min: low - pad, max: high + pad };
    };
    const assertFittedToVisible = (label: string) => {
      const expected = fitted();
      assert.ok(Math.abs(scale.min - expected.min) < 1e-6, `${label}: the axis starts at the lowest visible low plus padding`);
      assert.ok(Math.abs(scale.max - expected.max) < 1e-6, `${label}: the axis ends at the highest visible high plus padding`);
    };
    assert.equal(scale.isAuto, true, 'a fresh chart starts in Auto Fit Data');
    const first = ts.visible();
    assert.ok(first.from > 0, 'the view starts on the latest bars, so earlier bars are off-screen');
    assertFittedToVisible('initial view');
    assert.ok(scale.min > 99 + 0.5, 'off-screen earlier lows do not widen the range');

    const openScaleMenu = () => {
      canvas.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: chart_.plotWidth + 20, clientY: 250 }));
      const popup = window.document.querySelector('.mc-menu-popup');
      assert.ok(popup, 'right-clicking the price axis opens the scale menu');
      const item = Array.from(popup!.querySelectorAll('.mc-item')).find((entry) => (entry.textContent ?? '').includes('Auto Fit Data')) as HTMLElement | undefined;
      assert.ok(item, 'the scale menu carries the Auto Fit Data checkbox');
      return item!;
    };
    const wheel = (x: number, deltaY: number) => canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: 250, deltaY, deltaMode: 0 }));

    // Unchecking Auto Fit Data locks the price range exactly where it was.
    let item = openScaleMenu();
    assert.equal(item.getAttribute('aria-checked'), 'true', 'Auto Fit Data is checked while the scale is automatic');
    item.click();
    await wait(60);
    assert.equal(scale.isAuto, false, 'unchecking Auto Fit Data turns it off');
    assertFittedToVisible('the range left behind by Auto Fit Data');
    const lockedMin = scale.min;
    const lockedMax = scale.max;

    // With Auto Fit Data off, wheel zoom and pan keep the manual range intact while the time axis
    // moves.
    const spacing = ts.spacing;
    const edge = ts.rightEdge;
    wheel(chart_.plotWidth / 2, -100);
    await wait(60);
    assert.ok(Math.abs(ts.spacing / spacing - 1.1) < 1e-9, 'the wheel zooms the time axis while Auto Fit Data is off');
    assert.equal(scale.min, lockedMin, 'wheel zoom leaves the locked lower price bound alone');
    assert.equal(scale.max, lockedMax, 'wheel zoom leaves the locked upper price bound alone');

    const fire = (type: string, x: number, y: number) => {
      const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }) as MouseEvent & Record<string, unknown>;
      event.pointerType = 'mouse';
      event.pointerId = 1;
      return event;
    };
    const startX = chart_.plotWidth * 0.65;
    canvas.dispatchEvent(fire('pointerdown', startX, 250));
    canvas.dispatchEvent(fire('pointermove', startX - 140, 250));
    canvas.dispatchEvent(fire('pointerup', startX - 140, 250));
    await wait(60);
    assert.ok(ts.rightEdge > edge, 'the drag pans the time axis');
    assert.ok(Math.abs(ts.spacing / spacing - 1.1) < 1e-9, 'the pan does not change the bar spacing');
    assert.equal(scale.min, lockedMin, 'panning leaves the locked lower price bound alone');
    assert.equal(scale.max, lockedMax, 'panning leaves the locked upper price bound alone');

    // The checkbox reflects the locked state; checking it again turns Auto Fit Data back on and
    // refits the price scale to the bars visible now.
    item = openScaleMenu();
    assert.equal(item.getAttribute('aria-checked'), 'false', 'the checkbox reads unchecked while the scale is manual');
    item.click();
    await wait(60);
    assert.equal(scale.isAuto, true, 'checking Auto Fit Data turns it back on');
    assertFittedToVisible('after turning Auto Fit Data back on');

    // While it is on, a wheel zoom over the plot zooms time and price together: the bar spacing
    // widens by a tenth and the price range narrows by the same ratio around the price under the
    // pointer, so the candles grow wider and taller in one ratio and Auto Fit Data stays on.
    const spanBefore = scale.max - scale.min;
    const spacingBeforeWheel = ts.spacing;
    const pointerPrice = scale.yToPrice(250);
    wheel(chart_.plotWidth / 2, -100);
    await wait(60);
    assert.equal(scale.isAuto, true, 'a proportional zoom keeps Auto Fit Data on');
    assert.ok(Math.abs(ts.spacing / spacingBeforeWheel - 1.1) < 1e-9, 'the wheel widens the bar spacing by 1.1x');
    assert.ok(Math.abs((scale.max - scale.min) / spanBefore - 1 / 1.1) < 1e-9, 'the price range narrows by the same ratio that the bars widen');
    assert.ok(Math.abs(scale.yToPrice(250) - pointerPrice) < 1e-6, 'the price under the pointer keeps its row');
    assert.equal(chart_.autoButton.classList.contains('is-active'), true, 'the A button stays lit through a proportional zoom');
  } finally {
    dom.window.close();
  }
});

test('Auto Fit Data zooms price and time in one ratio around the pointer and refits the visible bars on a pan', async () => {
  const { window, dom } = setup();
  // Rising candles: each bar spans 99 + i to 101 + i. A fit that reached off-screen bars, or
  // kept the range from the previous zoom level, would leave the visible range the wrong size.
  const provider = {
    getBars: async (_symbol: string, _timeframe: string, range: { limit: number }) =>
      Array.from({ length: Math.min(range.limit, 300) }, (_, index) => ({
        time: Date.UTC(2026, 0, 1) + index * 86_400_000,
        open: 100 + index,
        high: 101 + index,
        low: 99 + index,
        close: 100.5 + index,
        volume: 1000,
      })),
  };
  const host = window.document.getElementById('host')!;
  const chart = new MeridianChart(host, { symbol: 'TEST', timeframe: '1D', provider, theme: meridianDark, historyBars: 200 });
  try {
    await wait(120);
    const chart_ = chart as unknown as Record<string, never> as {
      plotWidth: number;
      autoButton: HTMLElement;
      timeScale: { spacing: number; visible: () => { from: number; to: number } };
      panes: { scale: { min: number; max: number; isAuto: boolean; priceToY: (price: number) => number; yToPrice: (y: number) => number } }[];
    };
    const scale = chart_.panes[0].scale;
    const ts = chart_.timeScale;
    const canvas = host.querySelector('canvas')!;
    // The fitted range is the lowest low and highest high of the candles whose slot touches the
    // plot, with the 10% top/bottom padding: 10% of the padded span is 12.5% of the data span.
    const fitted = () => {
      const { from, to } = ts.visible();
      const low = 99 + from;
      const high = 101 + to;
      const pad = (high - low) * 0.125;
      return { min: low - pad, max: high + pad };
    };
    const assertFitted = (label: string) => {
      const expected = fitted();
      assert.ok(Math.abs(scale.min - expected.min) < 1e-6, `${label}: the axis starts at the lowest visible low plus padding`);
      assert.ok(Math.abs(scale.max - expected.max) < 1e-6, `${label}: the axis ends at the highest visible high plus padding`);
    };
    assertFitted('initial view');
    const wheelAt = (x: number, deltaY: number, deltaX = 0) => {
      canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: 250, deltaY, deltaX, deltaMode: 0 }));
    };
    const candleHeight = (index: number) => scale.priceToY(101 + index) - scale.priceToY(99 + index);

    // Zooming in over the plot widens the bar spacing. Auto Fit Data narrows the price bounds
    // on the same tick by the exact inverse ratio around the price under the pointer, so the
    // candles grow wider and taller together and the pointer price keeps its row.
    const spacingBefore = ts.spacing;
    const edgeBefore = ts.visible();
    const rangeBefore = scale.max - scale.min;
    const heightBefore = candleHeight(edgeBefore.to);
    const pointerPrice = scale.yToPrice(250);
    wheelAt(chart_.plotWidth / 2, -100);
    const zoomIn = ts.spacing / spacingBefore;
    assert.ok(Math.abs(zoomIn - 1.1) < 1e-9, 'the wheel tick widens the bar spacing by 1.1x');
    assert.ok(Math.abs((scale.max - scale.min) / rangeBefore - 1 / zoomIn) < 1e-9, 'the price range narrows by the inverse of the spacing change on the same tick');
    assert.ok(Math.abs(scale.yToPrice(250) - pointerPrice) < 1e-6, 'the price under the pointer keeps its row');
    const afterZoomIn = ts.visible();
    assert.ok(afterZoomIn.to - afterZoomIn.from < edgeBefore.to - edgeBefore.from, 'the wheel tick leaves fewer bars on screen');
    assert.ok(Math.abs(candleHeight(afterZoomIn.to) / heightBefore - zoomIn) < 1e-9, 'candles grow taller by the same ratio that they grow wider');
    assert.equal(scale.isAuto, true, 'a proportional zoom keeps Auto Fit Data on');
    assert.equal(chart_.autoButton.classList.contains('is-active'), true, 'the A button stays lit through a proportional zoom');
    // A second tick compounds the ratio: 1.1 x 1.1 wider and taller, never refitting in between.
    const heightAfterOne = candleHeight(afterZoomIn.to);
    wheelAt(chart_.plotWidth / 2, -100);
    assert.ok(Math.abs(ts.spacing / spacingBefore - 1.21) < 1e-9, 'the second tick widens the bars to 1.21x');
    assert.ok(Math.abs((scale.max - scale.min) / rangeBefore - 1 / 1.21) < 1e-9, 'the second tick narrows the price range to 1/1.21');
    assert.ok(Math.abs(candleHeight(afterZoomIn.to) / heightAfterOne - 1.1) < 1e-9, 'candles grow taller by 1.1x again');
    await wait(60);
    assert.ok(Math.abs((scale.max - scale.min) / rangeBefore - 1 / 1.21) < 1e-9, 'the repaint keeps the proportional range');

    // Zooming back out reverses it: the range widens by the same ratio the spacing shrinks.
    const rangeZoomedIn = scale.max - scale.min;
    wheelAt(chart_.plotWidth / 2, 100);
    assert.ok(Math.abs(ts.spacing / spacingBefore - 1.1) < 1e-9, 'zooming out brings the spacing back to 1.1x');
    assert.ok(Math.abs(scale.max - scale.min - rangeZoomedIn * 1.1) < 1e-9, 'zooming out widens the price range by 1.1x');
    await wait(60);
    assert.ok(Math.abs(scale.max - scale.min - rangeZoomedIn * 1.1) < 1e-9, 'the repaint keeps the zoomed-out proportional range');

    // Once the zoom stops, Auto Fit Data refits the visible candles on its own, without a pan.
    await wait(260);
    assert.equal(scale.isAuto, true, 'settling onto the visible candles keeps Auto Fit Data on');
    assertFitted('after the zoom settles without a pan');

    // Panning to older bars is not a zoom: Auto Fit Data refits the price scale to the candles
    // now visible on the pan tick itself.
    const beforePan = ts.visible();
    wheelAt(chart_.plotWidth / 2, 0, -100);
    assert.ok(ts.visible().from < beforePan.from, 'a horizontal wheel scroll brings older bars into view');
    assertFitted('right after the pan tick');
    await wait(60);
    assertFitted('after the pan repaint');

    // With Auto Fit Data off, the wheel still zooms time only: the manual price bounds stay put.
    scale.isAuto = false;
    const manualMin = scale.min;
    const manualMax = scale.max;
    const spacingManual = ts.spacing;
    wheelAt(chart_.plotWidth / 2, -100);
    assert.ok(ts.spacing > spacingManual, 'the wheel still zooms the time axis while Auto Fit Data is off');
    assert.equal(scale.min, manualMin, 'a manual scale keeps its lower bound through a wheel zoom');
    assert.equal(scale.max, manualMax, 'a manual scale keeps its upper bound through a wheel zoom');
    wheelAt(chart_.plotWidth / 2, 0, -100);
    assert.equal(scale.min, manualMin, 'a manual scale keeps its lower bound through a pan');
    assert.equal(scale.max, manualMax, 'a manual scale keeps its upper bound through a pan');
  } finally {
    dom.window.close();
  }
});

test('the scale menu names the pending type that can rest at the price', async () => {
  const { window, dom } = setup();
  const provider = {
    getBars: async (_symbol: string, _timeframe: string, range: { limit: number }) =>
      Array.from({ length: Math.min(range.limit, 300) }, (_, index) => ({
        time: Date.UTC(2026, 0, 1) + index * 86_400_000,
        open: 100 + index * 0.2,
        high: 102 + index * 0.2,
        low: 98 + index * 0.2,
        close: 101 + index * 0.2,
        volume: 1000,
      })),
  };
  const host = window.document.getElementById('host')!;
  const chart = new MeridianChart(host, { symbol: 'TEST', timeframe: '1D', provider, theme: meridianDark, historyBars: 200 });
  try {
    await wait(120);
    const chart_ = chart as unknown as Record<string, never> as {
      hover: { x: number; y: number } | null;
      panes: { scale: { min: number; max: number; priceToY: (price: number) => number } }[];
      scaleButtonAt: (hover: { x: number; y: number } | null) => { x: number; y: number } | null;
      closeMenu?: () => void;
    };
    chart.setBidPrice(130);
    chart.setAskPrice(130.1);
    const canvas = host.querySelector('canvas')!;
    const fire = (type: string, x: number, y: number) => {
      const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }) as MouseEvent & Record<string, unknown>;
      event.pointerType = 'mouse';
      event.pointerId = 1;
      return event;
    };
    const labelsAt = (price: number): string[] => {
      canvas.dispatchEvent(fire('pointermove', 500, chart_.panes[0].scale.priceToY(price)));
      const button = chart_.scaleButtonAt(chart_.hover)!;
      canvas.dispatchEvent(fire('pointerdown', button.x, button.y));
      const menu = window.document.querySelector('.mc-menu-popup');
      assert.ok(menu, `the menu opens at ${price}`);
      const labels = Array.from(menu!.querySelectorAll('.mc-item')).map((item) => item.textContent ?? '');
      chart_.closeMenu?.();
      return labels;
    };

    const below = labelsAt(125);
    assert.ok(below.some((label) => label.startsWith('Sell TEST @') && label.endsWith('stop')), 'a sell below the market is a stop');
    assert.ok(below.some((label) => label.startsWith('Buy TEST @') && label.endsWith('limit')), 'a buy below the market is a limit');

    const above = labelsAt(140);
    assert.ok(above.some((label) => label.startsWith('Sell TEST @') && label.endsWith('limit')), 'a sell above the market is a limit');
    assert.ok(above.some((label) => label.startsWith('Buy TEST @') && label.endsWith('stop')), 'a buy above the market is a stop');
  } finally {
    dom.window.close();
  }
});

test('a symbol or timeframe change sends the price scale back to auto-fit', async () => {
  const { window, dom } = setup();
  const provider = {
    getBars: async (_symbol: string, _timeframe: string, range: { limit: number }) =>
      Array.from({ length: Math.min(range.limit, 300) }, (_, index) => ({
        time: Date.UTC(2026, 0, 1) + index * 86_400_000,
        open: 100 + index * 0.2,
        high: 102 + index * 0.2,
        low: 98 + index * 0.2,
        close: 101 + index * 0.2,
        volume: 1000,
      })),
  };
  const host = window.document.getElementById('host')!;
  const chart = new MeridianChart(host, {
    symbol: 'TEST',
    timeframe: '1D',
    provider,
    theme: meridianDark,
    historyBars: 200,
  });
  try {
    await wait(120);
    const chart_ = chart as unknown as Record<string, never> as {
      plotWidth: number;
      timeScale: { spacing: number };
      panes: { scale: { isAuto: boolean; stretch: (factor: number) => void } }[];
    };
    const scale = chart_.panes[0].scale;
    const plotWidth = chart_.plotWidth;

    // A manual drag takes the scale out of auto mode.
    scale.stretch(2);
    assert.equal(scale.isAuto, false, 'a manual stretch leaves auto mode');

    // A timeframe change on its own sends the scale and the time axis back home.
    chart_.timeScale.spacing = 14;
    await chart.setMarket('TEST', '4h');
    assert.equal(scale.isAuto, true, 'a timeframe change returns the price scale to auto-fit');
    assert.equal(chart_.timeScale.spacing, plotWidth / DEFAULT_VISIBLE_BARS, 'the timeframe change returns the time axis to its default spacing');

    // A symbol change does the same, even when the timeframe stays put.
    scale.stretch(1.5);
    await chart.setMarket('OTHER', '4h');
    assert.equal(scale.isAuto, true, 'a symbol change returns the price scale to auto-fit');
  } finally {
    dom.window.close();
  }
});

test('a draggable price line is grabbed by holding it, and its drop is heard by the host', async () => {
  const { window, dom } = setup();
  const drops: [string, number][] = [];
  const provider = {
    getBars: async (_symbol: string, _timeframe: string, range: { limit: number }) =>
      Array.from({ length: Math.min(range.limit, 300) }, (_, index) => ({
        time: Date.UTC(2026, 0, 1) + index * 86_400_000,
        open: 100 + index * 0.2,
        high: 102 + index * 0.2,
        low: 98 + index * 0.2,
        close: 101 + index * 0.2,
        volume: 1000,
      })),
  };
  const host = window.document.getElementById('host')!;
  const chart = new MeridianChart(host, {
    symbol: 'TEST',
    timeframe: '1D',
    provider,
    theme: meridianDark,
    historyBars: 200,
    onPriceLineDragEnd: (id, price) => { drops.push([id, price]); },
  });
  try {
    await wait(120);
    const chart_ = chart as unknown as Record<string, never> as {
      priceLines: { id: string; price: number; isDraggable?: boolean }[];
      panes: { scale: { priceToY: (price: number) => number; yToPrice: (y: number) => number } }[];
    };
    chart.setPriceLines([{ id: 'alert-1', price: 130, color: '#ff9800', style: 'dashed', label: 'Alert', isDraggable: true }]);
    const canvas = host.querySelector('canvas')!;
    const y = chart_.panes[0].scale.priceToY(130);
    const fire = (type: string, x: number, at: number) => {
      const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: at }) as MouseEvent & Record<string, unknown>;
      event.pointerType = 'mouse';
      event.pointerId = 1;
      return event;
    };

    // Hovering over the line shows the up-down cursor.
    canvas.dispatchEvent(fire('pointermove', 400, y));
    assert.equal(canvas.style.cursor, 'ns-resize', 'the line shows the up-down cursor');

    // Hold and drag up: the price preview follows, and the drop is reported to the host.
    canvas.dispatchEvent(fire('pointerdown', 400, y));
    canvas.dispatchEvent(fire('pointermove', 400, y - 50));
    canvas.dispatchEvent(fire('pointerup', 400, y - 50));
    assert.equal(drops.length, 1, 'the host hears of the drop');
    const [id, price] = drops[0]!;
    assert.equal(id, 'alert-1', 'the dropped line is the alert');
    assert.ok(price > 130, 'dragging up raised the price');
    // The committed line has not moved until the host confirms it.
    assert.equal(chart_.priceLines[0]!.price, 130, 'the set line waits for the host');

    // A click without moving does not open the confirmation.
    drops.length = 0;
    canvas.dispatchEvent(fire('pointerdown', 400, y));
    canvas.dispatchEvent(fire('pointerup', 400, y));
    assert.equal(drops.length, 0, 'a still click does not edit the alert');
  } finally {
    dom.window.close();
  }
});

test('stay in drawing mode holds only the brushes; every other tool returns to the cursor', async () => {
  const { window, dom } = setup();
  const provider = {
    getBars: async (_symbol: string, _timeframe: string, range: { limit: number }) =>
      Array.from({ length: Math.min(range.limit, 300) }, (_, index) => ({
        time: Date.UTC(2026, 0, 1) + index * 86_400_000,
        open: 100 + index * 0.2,
        high: 102 + index * 0.2,
        low: 98 + index * 0.2,
        close: 101 + index * 0.2,
        volume: 1000,
      })),
  };
  const host = window.document.getElementById('host')!;
  const chart = new MeridianChart(host, {
    symbol: 'TEST',
    timeframe: '1D',
    provider,
    theme: meridianDark,
    historyBars: 200,
  });
  try {
    await wait(120);
    const canvas = host.querySelector('canvas')!;
    const fire = (type: string, x: number, y: number) => {
      const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }) as MouseEvent & Record<string, unknown>;
      event.pointerType = 'mouse';
      event.pointerId = 1;
      return event;
    };
    const stroke = (tool: string) => {
      chart.setDrawingTools({ tool });
      canvas.dispatchEvent(fire('pointerdown', 300, 220));
      canvas.dispatchEvent(fire('pointermove', 320, 230));
      canvas.dispatchEvent(fire('pointermove', 340, 240));
      canvas.dispatchEvent(fire('pointerup', 340, 240));
    };

    chart.setDrawingTools({ isStayMode: true });

    // Freehand brushes stay in hand after a stroke, so marks can be drawn one after another.
    stroke('brush');
    assert.equal(chart.drawings().at(-1)?.type, 'brush', 'the brush stroke was drawn');
    assert.equal(chart.drawingTools().tool, 'brush', 'the brush stays in hand after a stroke');
    stroke('highlighter');
    assert.equal(chart.drawings().at(-1)?.type, 'highlighter', 'the highlighter stroke was drawn');
    assert.equal(chart.drawingTools().tool, 'highlighter', 'the highlighter stays in hand after a stroke');

    // Every other tool goes back to the cross cursor after its drawing.
    chart.setDrawingTools({ tool: 'trend-line' });
    canvas.dispatchEvent(fire('pointerdown', 300, 220));
    canvas.dispatchEvent(fire('pointermove', 380, 260));
    canvas.dispatchEvent(fire('pointerup', 380, 260));
    assert.equal(chart.drawings().at(-1)?.type, 'trend-line', 'the trend line was drawn');
    assert.equal(chart.drawingTools().tool, null, 'a trend line returns to the cursor');

    // With the stay switch off even the brushes let go.
    chart.setDrawingTools({ isStayMode: false });
    stroke('brush');
    assert.equal(chart.drawings().at(-1)?.type, 'brush', 'the second brush stroke was drawn');
    assert.equal(chart.drawingTools().tool, null, 'with stay mode off the brush returns to the cursor');
  } finally {
    dom.window.close();
  }
});
