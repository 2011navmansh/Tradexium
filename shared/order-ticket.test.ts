// The ticket's pre-trade rules: the side of every pending type against the live book, the stop
// and target on the losing and winning side of the entry, the stops level, the volume steps,
// the rounding to the symbol's digits, the risk and margin preview, the expiration wire values,
// the filling pick and the broker's codes in words.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { SymbolSpec } from './protocol';
import {
  buildTradeRequest, describeRetcode, entryOf, expirationSeconds, normalizeTicket, pickFilling,
  riskSummary, sideOfType, spreadWarning, validateTicket, type TicketInput,
} from './order-ticket';

const gold: SymbolSpec = {
  tickSize: 0.01, freezeLevel: 0, executionMode: 2, fillingFlags: 3, expirationFlags: 3, orderFlags: 0,
  name: 'GOLD', path: 'XAUUSD', tradeMode: 'Full access', description: 'Gold vs US Dollar',
  currencyBase: 'XAU', currencyProfit: 'USD', currencyMargin: 'USD',
  point: 0.01, digits: 2, spread: 51, swapLong: 0, swapShort: 0,
  volumeMin: 0.01, volumeMax: 100, stopsLevel: 20, volumeStep: 0.01, contractSize: 100,
  visible: true, isSpreadFloat: false,
};

const quote = { bid: 3650.0, ask: 3650.5 };

const ticket = (over: Partial<TicketInput> = {}): TicketInput => ({
  symbol: 'GOLD', type: 'buy', volume: 0.1, price: 0, stopLimitPrice: 0,
  sl: 0, tp: 0, deviation: 0, comment: '', expiration: { mode: 'gtc' }, ...over,
});

test('market orders fill at the ask for a buy and the bid for a sell', () => {
  assert.equal(sideOfType('buy'), 'buy');
  assert.equal(sideOfType('sellStopLimit'), 'sell');
  assert.equal(entryOf(ticket({ type: 'buy' }), quote), 3650.5);
  assert.equal(entryOf(ticket({ type: 'sell' }), quote), 3650.0);
  assert.deepEqual(validateTicket(ticket(), quote, gold), []);
});

test('each pending type sits on its side of the book', () => {
  assert.deepEqual(validateTicket(ticket({ type: 'buyLimit', price: 3640 }), quote, gold), []);
  assert.match(validateTicket(ticket({ type: 'buyLimit', price: 3660 }), quote, gold)[0], /buy limit must sit below the ask/);
  assert.deepEqual(validateTicket(ticket({ type: 'sellLimit', price: 3660 }), quote, gold), []);
  assert.match(validateTicket(ticket({ type: 'sellLimit', price: 3640 }), quote, gold)[0], /sell limit must sit above the bid/);
  assert.deepEqual(validateTicket(ticket({ type: 'buyStop', price: 3660 }), quote, gold), []);
  assert.match(validateTicket(ticket({ type: 'buyStop', price: 3640 }), quote, gold)[0], /buy stop must sit above the ask/);
  assert.deepEqual(validateTicket(ticket({ type: 'sellStop', price: 3640 }), quote, gold), []);
  assert.match(validateTicket(ticket({ type: 'sellStop', price: 3660 }), quote, gold)[0], /sell stop must sit below the bid/);
});

test('stop-limit orders need a trigger and a limit leg on the right side', () => {
  assert.deepEqual(validateTicket(ticket({ type: 'buyStopLimit', price: 3660, stopLimitPrice: 3655 }), quote, gold), []);
  const buy = validateTicket(ticket({ type: 'buyStopLimit', price: 3660, stopLimitPrice: 3665 }), quote, gold);
  assert.match(buy[0], /limit price must sit below its stop/);
  const missing = validateTicket(ticket({ type: 'buyStopLimit', price: 3660 }), quote, gold);
  assert.match(missing[0], /limit price must sit below its stop/);
  assert.deepEqual(validateTicket(ticket({ type: 'sellStopLimit', price: 3640, stopLimitPrice: 3645 }), quote, gold), []);
  const sell = validateTicket(ticket({ type: 'sellStopLimit', price: 3640, stopLimitPrice: 3635 }), quote, gold);
  assert.match(sell[0], /limit price must sit above its stop/);
});

test('stops and targets sit on the losing and winning side of the entry', () => {
  const buy = ticket({ type: 'buy', sl: 3660, tp: 3640 });
  const errors = validateTicket(buy, quote, gold);
  assert.ok(errors.some((error) => /buy stop loss must be below/.test(error)));
  assert.ok(errors.some((error) => /buy take profit must be above/.test(error)));
  const sell = ticket({ type: 'sell', sl: 3640, tp: 3660 });
  const sellErrors = validateTicket(sell, quote, gold);
  assert.ok(sellErrors.some((error) => /sell stop loss must be above/.test(error)));
  assert.ok(sellErrors.some((error) => /sell take profit must be below/.test(error)));
  assert.deepEqual(validateTicket(ticket({ type: 'buy', sl: 3640, tp: 3660 }), quote, gold), []);
});

test('the stops level keeps the levels off each other', () => {
  // 20 points of stops level on a 0.01 point symbol is 0.20 of price.
  const close = validateTicket(ticket({ type: 'buy', sl: 3650.4, tp: 3650.55 }), quote, gold);
  assert.ok(close.some((error) => /stop loss is closer than the broker's stops level/.test(error)));
  assert.ok(close.some((error) => /take profit is closer than the broker's stops level/.test(error)));
  const far = validateTicket(ticket({ type: 'buy', sl: 3640, tp: 3660 }), quote, gold);
  assert.deepEqual(far, []);
  // A pending entry too close to the live price is refused the same way.
  const tight = validateTicket(ticket({ type: 'buyLimit', price: 3650.45 }), quote, gold);
  assert.ok(tight.some((error) => /entry is closer than the broker's stops level/.test(error)));
});

test('the volume obeys the symbol minimum, maximum and step', () => {
  assert.match(validateTicket(ticket({ volume: 0 }), quote, gold)[0], /volume must be positive/);
  assert.match(validateTicket(ticket({ volume: 0.005 }), quote, gold)[0], /below the symbol minimum/);
  assert.match(validateTicket(ticket({ volume: 250 }), quote, gold)[0], /above the symbol maximum/);
  assert.match(validateTicket(ticket({ volume: 0.115 }), quote, gold)[0], /step of 0.01/);
});

test('a specified expiration must be in the future', () => {
  const past = validateTicket(ticket({ expiration: { mode: 'specified', time: Date.now() - 60_000 } }), quote, gold);
  assert.match(past[0], /future date and time/);
  assert.deepEqual(validateTicket(ticket({ expiration: { mode: 'specified', time: Date.now() + 3_600_000 } }), quote, gold), []);
});

test('normalization rounds prices to the digits and the volume to the step', () => {
  const normalized = normalizeTicket(ticket({ volume: 0.115, price: 3649.999, sl: 3640.004, tp: 3660.006 }), gold);
  assert.equal(normalized.volume, 0.12);
  assert.equal(normalized.price, 3650);
  assert.equal(normalized.sl, 3640);
  assert.equal(normalized.tp, 3660.01);
});

test('the risk preview prices the stop, the target and the margin', () => {
  // 0.10 lots of GOLD at 100 ounces: one dollar of price is ten dollars of risk.
  const summary = riskSummary(ticket({ sl: 3640, tp: 3660 }), quote, gold, 100);
  assert.equal(summary.risk, 105);
  assert.equal(summary.reward, 95);
  assert.equal(summary.ratio, 95 / 105);
  assert.equal(summary.margin, 0.1 * 100 * 3650.5 / 100);
  const without = riskSummary(ticket(), quote, gold, 100);
  assert.equal(without.risk, 0);
  assert.equal(without.ratio, null);
});

test('the spread warning speaks when the slip allowance is tighter than the book', () => {
  // 51 points of spread on GOLD.
  assert.equal(spreadWarning(ticket({ deviation: 60 }), quote, gold), null);
  assert.match(spreadWarning(ticket({ deviation: 40 }), quote, gold) ?? '', /wider than the 40 points/);
  assert.equal(spreadWarning(ticket({ type: 'buyLimit', price: 3640, deviation: 1 }), quote, gold), null);
});

test('expiration wire values: GTC is zero, Today is the end of the day', () => {
  const now = Date.UTC(2026, 11, 21, 15, 30);
  assert.equal(expirationSeconds({ mode: 'gtc' }, now), 0);
  const today = expirationSeconds({ mode: 'today' }, now);
  assert.ok(today > now / 1000 && today <= now / 1000 + 86_400, 'today ends within the next day');
  assert.equal(expirationSeconds({ mode: 'specified', time: now + 7_200_000 }, now), (now + 7_200_000) / 1000);
});

test('the filling pick takes the best mode the symbol carries', () => {
  assert.equal(pickFilling(3), 1);
  assert.equal(pickFilling(2), 2);
  assert.equal(pickFilling(4), 4);
  assert.equal(pickFilling(0), undefined);
  assert.equal(pickFilling(undefined), undefined);
});

test('the broker codes read as reasons', () => {
  assert.match(describeRetcode(10016), /Invalid stops/);
  assert.match(describeRetcode(10019), /No money/);
  assert.match(describeRetcode(10030), /Unsupported filling/);
  assert.match(describeRetcode(10004), /Requote/);
  assert.match(describeRetcode(12345), /code 12345/);
});

test('the payload builder sends a deal for market and a pending order for the rest', () => {
  const market = buildTradeRequest(ticket({ sl: 3640, tp: 3660, comment: 'ticket test' }));
  assert.equal(market.action, 'deal');
  assert.equal(market.type, 'buy');
  assert.equal(market.sl, 3640);
  assert.equal(market.tp, 3660);
  assert.equal(market.comment, 'ticket test');

  const pending = buildTradeRequest(ticket({ type: 'buyStopLimit', price: 3660, stopLimitPrice: 3655, expiration: { mode: 'specified', time: Date.UTC(2026, 11, 22, 12) } }));
  assert.equal(pending.action, 'pending');
  assert.equal(pending.type, 'buyStopLimit');
  assert.equal(pending.price, 3660);
  assert.equal(pending.stoplimit, 3655);
  assert.equal(pending.expiration, Date.UTC(2026, 11, 22, 12) / 1000);

  const gtc = buildTradeRequest(ticket({ type: 'sellLimit', price: 3660 }));
  assert.equal(gtc.action, 'pending');
  assert.equal(gtc.expiration, undefined);
});