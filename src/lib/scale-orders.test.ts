import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TerminalApi } from '../../shared/protocol';

const terminal = { platform: 'linux', on: () => () => undefined, request: async () => null } as unknown as TerminalApi;
Object.defineProperty(globalThis, 'window', { configurable: true, value: { terminal } });

const modules = Promise.all([import('./scale-orders'), import('./commands'), import('./workspace'), import('./chart-tabs')]);

test('the price scale orders at the clicked price on the side of the market that can rest there', async () => {
  const [{ scaleOrderAt }] = await modules;
  const quote = { bid: 3599.07, ask: 3599.49 };
  assert.deepEqual(scaleOrderAt('buy', 3598.99, quote, 2), { type: 'buyLimit', price: 3598.99 }, 'a buy below the market waits as a limit');
  assert.deepEqual(scaleOrderAt('sell', 3598.99, quote, 2), { type: 'sellStop', price: 3598.99 }, 'a sell below the market waits as a stop');
  assert.deepEqual(scaleOrderAt('buy', 3601.65, quote, 2), { type: 'buyStop', price: 3601.65 }, 'a buy above the market waits as a stop');
  assert.deepEqual(scaleOrderAt('sell', 3601.65, quote, 2), { type: 'sellLimit', price: 3601.65 }, 'a sell above the market waits as a limit');
  assert.deepEqual(scaleOrderAt('order', 3598.99, quote, 2), { type: 'buyLimit', price: 3598.99 }, 'Add order starts on the buy side');
  assert.deepEqual(scaleOrderAt('order', 3601.65, quote, 2), { type: 'buyStop', price: 3601.65 });
  assert.deepEqual(scaleOrderAt('sell', 1.234567, undefined, 5), { type: 'sellLimit', price: 1.23457 }, 'without a quote the menu wording is kept');
  assert.deepEqual(scaleOrderAt('buy', 1.234567, undefined, 5), { type: 'buyStop', price: 1.23457 });
});

test('a ticket asked from the chart opens pending at the price the scale menu chose', async () => {
  const [, { newOrder }, { makeChart, workspace }, { makeTab }] = await modules;
  const chart = makeChart('GOLD', 'M15');
  workspace.set({ charts: [chart], tabs: [makeTab('tab', [chart.id])], activeTabId: 'tab', dialog: null, hasTradingAccount: true, isAnalysisMode: false });

  newOrder('GOLD', { type: 'sellStop', price: 3598.99, chartId: chart.id });
  assert.deepEqual(workspace.get().dialog, { kind: 'order', symbol: 'GOLD', chartId: chart.id, type: 'sellStop', price: 3598.99 });
});
