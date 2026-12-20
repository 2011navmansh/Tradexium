import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OrderEngine, type EngineQuote, type EngineTerms, type EngineOrder } from './order-engine';

const EURUSD: EngineTerms = { point: 0.00001, stopsLevel: 0, digits: 5, volumeMin: 0.01, volumeMax: 100, volumeStep: 0.01 };
const QUOTE: EngineQuote = { bid: 1.0998, ask: 1.1002 };

const opened = (result: ReturnType<OrderEngine['placeOrder']>): EngineOrder => {
  assert.ok('order' in result, `expected an order, got ${JSON.stringify(result)}`);
  return result.order;
};
const refused = (result: ReturnType<OrderEngine['placeOrder']>): string => {
  assert.ok('error' in result, `expected an error, got ${JSON.stringify(result)}`);
  return result.error;
};

test('market orders fill at their side of the spread and open at once', () => {
  let clock = 0;
  const engine = new OrderEngine(() => (clock += 1000));
  const buy = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.1, quote: QUOTE, terms: EURUSD }));
  assert.equal(buy.side, 'buy');
  assert.equal(buy.entry, 1.1002, 'a buy fills at the ask');
  assert.equal(buy.state, 'OPEN');
  const sell = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'sell', volume: 0.2, quote: QUOTE, terms: EURUSD }));
  assert.equal(sell.entry, 1.0998, 'a sell fills at the bid');
  assert.equal(sell.state, 'OPEN');
  assert.equal(engine.list('EURUSD').length, 2);
});

test('pending orders sit on their side of the market and the wrong side is refused', () => {
  const engine = new OrderEngine();
  assert.equal(opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buyLimit', volume: 0.1, price: 1.099, quote: QUOTE, terms: EURUSD })).state, 'PENDING');
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buyLimit', volume: 0.1, price: 1.1005, quote: QUOTE, terms: EURUSD })), /below the ask/);
  assert.equal(opened(engine.placeOrder({ symbol: 'EURUSD', type: 'sellLimit', volume: 0.1, price: 1.101, quote: QUOTE, terms: EURUSD })).state, 'PENDING');
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'sellLimit', volume: 0.1, price: 1.0995, quote: QUOTE, terms: EURUSD })), /above the bid/);
  assert.equal(opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buyStop', volume: 0.1, price: 1.101, quote: QUOTE, terms: EURUSD })).state, 'PENDING');
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buyStop', volume: 0.1, price: 1.0995, quote: QUOTE, terms: EURUSD })), /above the ask/);
  assert.equal(opened(engine.placeOrder({ symbol: 'EURUSD', type: 'sellStop', volume: 0.1, price: 1.099, quote: QUOTE, terms: EURUSD })).state, 'PENDING');
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'sellStop', volume: 0.1, price: 1.101, quote: QUOTE, terms: EURUSD })), /below the bid/);
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buyLimit', volume: 0.1, quote: QUOTE, terms: EURUSD })), /entry price/);
});

test('a pending order fills only when the market reaches its entry', () => {
  const engine = new OrderEngine();
  const limit = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buyLimit', volume: 0.1, price: 1.099, quote: QUOTE, terms: EURUSD }));
  assert.equal(engine.onTick('EURUSD', 1.0985, 1.0989)[0]?.id, limit.id, 'the ask dropping to the entry fills it');
  assert.equal(limit.state, 'OPEN');
  assert.equal(limit.entry, 1.099);

  const stop = opened(engine.placeOrder({ symbol: 'GBPUSD', type: 'buyStop', volume: 0.1, price: 1.271, quote: { bid: 1.2698, ask: 1.2702 }, terms: { point: 0.00001, stopsLevel: 0 } }));
  engine.onTick('GBPUSD', 1.2699, 1.2703);
  assert.equal(stop.state, 'PENDING', 'a tick short of the stop leaves it pending');
  const changed = engine.onTick('GBPUSD', 1.2706, 1.2711);
  assert.equal(changed[0]?.id, stop.id);
  assert.equal(stop.state, 'OPEN');

  const sellLimit = opened(engine.placeOrder({ symbol: 'GBPUSD', type: 'sellLimit', volume: 0.1, price: 1.2705, quote: { bid: 1.2698, ask: 1.2702 }, terms: { point: 0.00001, stopsLevel: 0 } }));
  engine.onTick('EURUSD', 1.09, 1.0904);
  assert.equal(sellLimit.state, 'PENDING', 'another symbol leaves it alone');
  engine.onTick('GBPUSD', 1.271, 1.2714);
  assert.equal(sellLimit.state, 'OPEN', 'the bid rising to the entry fills a sell limit');
});

test('the stop and target must sit on the right side of the entry', () => {
  const engine = new OrderEngine();
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.1, quote: QUOTE, terms: EURUSD, sl: 1.1005 })), /stop loss must be below/);
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.1, quote: QUOTE, terms: EURUSD, tp: 1.099 })), /take profit must be above/);
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'sell', volume: 0.1, quote: QUOTE, terms: EURUSD, sl: 1.099 })), /stop loss must be above/);
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'sell', volume: 0.1, quote: QUOTE, terms: EURUSD, tp: 1.1005 })), /take profit must be below/);
  const ok = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'sell', volume: 0.1, quote: QUOTE, terms: EURUSD, sl: 1.1008, tp: 1.0988 }));
  assert.equal(ok.sl, 1.1008);
  assert.equal(ok.tp, 1.0988);
});

test('the broker stops level keeps entry and stops apart by points', () => {
  const terms: EngineTerms = { ...EURUSD, stopsLevel: 10 };
  const engine = new OrderEngine();
  const ok = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.1, quote: QUOTE, terms, sl: 1.0992, tp: 1.1012 }));
  assert.equal(ok.entry, 1.1002, 'ten points of room on both sides');
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.1, quote: QUOTE, terms, sl: 1.10015 })), /stops level/);
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buyLimit', volume: 0.1, price: 1.10015, quote: QUOTE, terms })), /stops level/);
});

test('open positions close on their stop or target at the right side of the book', () => {
  const engine = new OrderEngine();
  const long = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.1, quote: QUOTE, terms: EURUSD, sl: 1.098, tp: 1.102 }));
  const short = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'sell', volume: 0.1, quote: QUOTE, terms: EURUSD, sl: 1.102, tp: 1.098 }));
  assert.deepEqual(engine.onTick('EURUSD', 1.0999, 1.1003), [], 'inside the stops nothing happens');
  let changed = engine.onTick('EURUSD', 1.0978, 1.0982);
  assert.equal(changed[0]?.id, long.id);
  assert.equal(changed[0]?.reason, 'SL', 'the bid crossing the buy stop closes it');
  assert.equal(short.state, 'OPEN', 'the sell is still open on its ask side');
  changed = engine.onTick('EURUSD', 1.099, 1.0979);
  assert.equal(changed[0]?.id, short.id);
  assert.equal(changed[0]?.reason, 'TP', 'the ask reaching the sell target closes it');
  assert.equal(short.state, 'CLOSED');
});

test('a gap past the stop closes the position on the stop', () => {
  const engine = new OrderEngine();
  const long = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.1, quote: QUOTE, terms: EURUSD, sl: 1.0995, tp: 1.1015 }));
  const changed = engine.onTick('EURUSD', 1.098, 1.0984);
  assert.equal(changed[0]?.reason, 'SL', 'the gap past the stop closes it on the stop');
  assert.equal(long.state, 'CLOSED');
});

test('a manual close ends the order and a second one does nothing', () => {
  const engine = new OrderEngine();
  const pending = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'sellStop', volume: 0.1, price: 1.098, quote: QUOTE, terms: EURUSD }));
  const closed = engine.closeOrder(pending.id);
  assert.equal(closed?.state, 'CLOSED');
  assert.equal(closed?.reason, 'MANUAL');
  assert.equal(engine.closeOrder(pending.id), null, 'closing twice is a no-op');
});

test('volume is checked against the symbol minimum, maximum and step', () => {
  const engine = new OrderEngine();
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.105, quote: QUOTE, terms: EURUSD })), /step/);
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 150, quote: QUOTE, terms: EURUSD })), /maximum/);
  assert.match(refused(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: -0.1, quote: QUOTE, terms: EURUSD })), /positive/);
  assert.equal(opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buy', volume: 0.25, quote: QUOTE, terms: EURUSD })).volume, 0.25);
});

test('modify moves the lines and keeps them on the right side', () => {
  const engine = new OrderEngine();
  const long = opened(engine.placeOrder({ symbol: 'EURUSD', type: 'buyLimit', volume: 0.1, price: 1.099, quote: QUOTE, terms: EURUSD }));
  const moved = opened(engine.modifyOrder(long.id, { price: 1.0985, sl: 1.0975, tp: 1.0995 }));
  assert.equal(moved.entry, 1.0985);
  assert.match(refused(engine.modifyOrder(long.id, { sl: 1.1005 })), /stop loss must be below/);
  assert.match(refused(engine.modifyOrder(999, { sl: 1.09 })), /No such order/);
});
