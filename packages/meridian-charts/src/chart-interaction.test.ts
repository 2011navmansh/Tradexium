// Interaction checks for the price scale's "+" badge and the wheel zoom, driven through a jsdom
// document: the badge paints in the theme surface with a ring-plus, pressing it opens the
// five-action menu, "Draw horizontal line" commits a real drawing, and the wheel over the scale
// eases the range over frames instead of jumping it in one notch.
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { MeridianChart } from './chart';
import { DEFAULT_TIME_SPACING } from './core/time-scale';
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

test('the price scale badge opens its menu, draws a horizontal line, and the wheel eases the scale', async () => {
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
      timeScale: { spacing: number; rightEdge: number; lastIndex: number; rightMarginBars: number; xToIndex: (x: number) => number };
      panes: { scale: { min: number; max: number; isAuto: boolean; stretch: (factor: number) => void } }[];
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

    // TradingView's wheel over the price axis: the wheel zooms the PRICE scale around its centre
    // at once and hands it from Auto to the user; the time scale is never touched from there.
    const scale = chart_.panes[0].scale;
    const ts = chart_.timeScale;
    const spacingBefore = ts.spacing;
    const spanAuto = scale.max - scale.min;
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: chart_.plotWidth + 20, clientY: 250, deltaY: -100, deltaMode: 0 }));
    await wait(60);
    assert.equal(scale.isAuto, false, 'wheel over the price axis takes the scale off Auto');
    assert.ok(scale.max - scale.min < spanAuto, 'wheel up narrows the price range at once');
    assert.ok(Math.abs((scale.max - scale.min) / spanAuto - 1 / 1.03) < 1e-6, 'one notch narrows the range by 3%');
    assert.equal(ts.spacing, spacingBefore, 'the price axis never zooms the time scale');

    const spanManual = scale.max - scale.min;
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: chart_.plotWidth + 20, clientY: 250, deltaY: 100, deltaMode: 0 }));
    await wait(60);
    assert.ok(scale.max - scale.min > spanManual, 'wheel down widens the price range');
    assert.equal(ts.spacing, spacingBefore, 'the wheel on the price axis still leaves time alone');

    // Over the plot the wheel zooms TIME only: one notch is a tenth of the bar spacing, anchored
    // at the right edge so the right offset (empty future bars) stays put, and the manual price
    // range is left exactly where the user set it.
    const rightOffsetBefore = ts.rightEdge - ts.lastIndex;
    const manualSpan = scale.max - scale.min;
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: chart_.plotWidth / 2, clientY: 250, deltaY: -100, deltaMode: 0 }));
    await wait(60);
    assert.ok(Math.abs(ts.spacing / spacingBefore - 1.1) < 1e-9, 'one notch zooms the bar spacing by 1.1x');
    assert.ok(Math.abs((ts.rightEdge - ts.lastIndex) - rightOffsetBefore) < 1e-9, 'the right offset stays put');
    assert.ok(Math.abs((scale.max - scale.min) - manualSpan) < 1e-9, 'the time zoom leaves the manual price scale untouched');

    // Ctrl + wheel zooms around the bar under the pointer instead.
    const anchorX = chart_.plotWidth / 2;
    const indexAtPointer = ts.xToIndex(anchorX);
    canvas.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: anchorX, clientY: 250, deltaY: -100, ctrlKey: true, deltaMode: 0 }));
    await wait(60);
    assert.ok(Math.abs(ts.xToIndex(anchorX) - indexAtPointer) < 1e-6, 'Ctrl + wheel keeps the bar under the pointer in place');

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

    // Double-click on the price axis returns it to Auto (fitting the data again).
    canvas.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: chart_.plotWidth + 20, clientY: 250 }));
    await wait(60);
    assert.equal(scale.isAuto, true, 'a double-click on the price axis returns the scale to Auto');

    // Double-click on the time axis resets the bar spacing and returns to the latest bar.
    ts.spacing = 20;
    canvas.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: 300, clientY: 480 }));
    await wait(30);
    assert.equal(ts.spacing, DEFAULT_TIME_SPACING, 'a double-click on the time axis resets the bar spacing');
    assert.equal(ts.rightEdge, ts.lastIndex + ts.rightMarginBars, 'the time axis reset returns to the latest bar');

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
      timeScale: { spacing: number };
      panes: { scale: { isAuto: boolean; stretch: (factor: number) => void } }[];
    };
    const scale = chart_.panes[0].scale;

    // A manual drag takes the scale out of auto mode.
    scale.stretch(2);
    assert.equal(scale.isAuto, false, 'a manual stretch leaves auto mode');

    // A timeframe change on its own sends the scale and the time axis back home.
    chart_.timeScale.spacing = 14;
    await chart.setMarket('TEST', '4h');
    assert.equal(scale.isAuto, true, 'a timeframe change returns the price scale to auto-fit');
    assert.equal(chart_.timeScale.spacing, DEFAULT_TIME_SPACING, 'the time axis returns to its default spacing');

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
