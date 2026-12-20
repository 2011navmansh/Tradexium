// An MT5-compatible order execution engine: the six core order types, the bid/ask rules of a
// trading terminal, SL/TP validation and the PENDING -> OPEN -> CLOSED life of every order.
//
// Core price rules (as MetaTrader applies them):
//   * BUY orders fill at the ASK, SELL orders at the BID.
//   * An open BUY position's stop loss and take profit are watched on the BID,
//     an open SELL position's on the ASK.
// Pending orders wait for the market to reach their entry: limits sit on the near side of the
// price (buy limit below the ask, sell limit above the bid), stops on the far side (buy stop
// above the ask, sell stop below the bid).

import type { SymbolSpec } from './protocol';

export type EngineOrderType = 'buy' | 'sell' | 'buyLimit' | 'sellLimit' | 'buyStop' | 'sellStop';

export type OrderState = 'PENDING' | 'OPEN' | 'CLOSED';
export type CloseReason = 'SL' | 'TP' | 'MANUAL';

export interface EngineQuote {
  bid: number;
  ask: number;
}

// The slice of a symbol the engine needs to validate an order.
export type EngineTerms = Pick<SymbolSpec, 'point' | 'stopsLevel'> &
  Partial<Pick<SymbolSpec, 'digits' | 'freezeLevel' | 'volumeMin' | 'volumeMax' | 'volumeStep'>>;

export interface EngineOrder {
  id: number;
  symbol: string;
  type: EngineOrderType;
  side: 'buy' | 'sell';
  volume: number;
  // The fill price of a market order, or the entry price of a pending one.
  entry: number;
  sl?: number;
  tp?: number;
  state: OrderState;
  // Why it closed: the stop, the target, or the trader's hand.
  reason?: CloseReason;
  openedAt: number;
  closedAt?: number;
}

export interface PlaceOrderRequest {
  symbol: string;
  type: EngineOrderType;
  volume: number;
  quote: EngineQuote;
  terms: EngineTerms;
  // The pending entry; market orders take it from the quote instead.
  price?: number;
  sl?: number;
  tp?: number;
}

export type PlaceResult = { order: EngineOrder } | { error: string };

export interface ModifyOrderRequest {
  price?: number;
  sl?: number;
  tp?: number;
}

const SIDE_OF_TYPE: Record<EngineOrderType, 'buy' | 'sell'> = {
  buy: 'buy',
  sell: 'sell',
  buyLimit: 'buy',
  sellLimit: 'sell',
  buyStop: 'buy',
  sellStop: 'sell',
};

const PENDING_TYPES: readonly EngineOrderType[] = ['buyLimit', 'sellLimit', 'buyStop', 'sellStop'];

const isPending = (type: EngineOrderType): boolean => PENDING_TYPES.includes(type);

// The price a pending order waits for on its side of the book.
const marketPriceOf = (side: 'buy' | 'sell', quote: EngineQuote): number => (side === 'buy' ? quote.ask : quote.bid);

export class OrderEngine {
  private readonly orders: EngineOrder[] = [];
  private nextId = 1;

  constructor(private readonly now: () => number = () => Date.now()) {}

  // 1. Placement and validation. A market order opens at once; a pending one waits in PENDING.
  placeOrder(request: PlaceOrderRequest): PlaceResult {
    const { symbol, type, volume, quote, terms } = request;
    const side = SIDE_OF_TYPE[type];
    if (!(quote.bid > 0) || !(quote.ask > 0)) return { error: 'Waiting for a live quote.' };
    if (!(volume > 0)) return { error: 'The volume must be positive.' };
    if (terms.volumeMin !== undefined && volume < terms.volumeMin - 1e-9) return { error: `The volume is below the symbol minimum of ${terms.volumeMin}.` };
    if (terms.volumeMax !== undefined && volume > terms.volumeMax + 1e-9) return { error: `The volume is above the symbol maximum of ${terms.volumeMax}.` };
    if (terms.volumeStep !== undefined && terms.volumeStep > 0) {
      const steps = volume / terms.volumeStep;
      if (Math.abs(steps - Math.round(steps)) > 1e-9) return { error: `The volume must be a step of ${terms.volumeStep}.` };
    }
    const entry = isPending(type) ? request.price ?? NaN : marketPriceOf(side, quote);
    if (isPending(type) && !(entry > 0)) return { error: 'A pending order needs its entry price.' };
    // Where a pending order may sit against the live price on its side.
    const live = marketPriceOf(side, quote);
    if (type === 'buyLimit' && entry >= quote.ask) return { error: `A buy limit must sit below the ask (${quote.ask}).` };
    if (type === 'sellLimit' && entry <= quote.bid) return { error: `A sell limit must sit above the bid (${quote.bid}).` };
    if (type === 'buyStop' && entry <= quote.ask) return { error: `A buy stop must sit above the ask (${quote.ask}).` };
    if (type === 'sellStop' && entry >= quote.bid) return { error: `A sell stop must sit below the bid (${quote.bid}).` };
    // The stop and target must sit on the losing and winning side of the entry.
    const sl = request.sl;
    const tp = request.tp;
    if (sl !== undefined && (side === 'buy' ? sl >= entry : sl <= entry)) return { error: `A ${side} stop loss must be ${side === 'buy' ? 'below' : 'above'} the entry.` };
    if (tp !== undefined && (side === 'buy' ? tp <= entry : tp >= entry)) return { error: `A ${side} take profit must be ${side === 'buy' ? 'above' : 'below'} the entry.` };
    // The broker's stops level, in points, keeps the entry and its stops off each other's shoulder.
    const minimumGap = Math.max(terms.stopsLevel, 0) * terms.point;
    if (minimumGap > 0) {
      if (sl !== undefined && Math.abs(sl - entry) < minimumGap) return { error: `The stop loss is closer than the broker's stops level of ${terms.stopsLevel} points.` };
      if (tp !== undefined && Math.abs(tp - entry) < minimumGap) return { error: `The take profit is closer than the broker's stops level of ${terms.stopsLevel} points.` };
      if (isPending(type) && Math.abs(entry - live) < minimumGap) return { error: `The entry is closer than the broker's stops level of ${terms.stopsLevel} points to the current price.` };
    }
    const order: EngineOrder = {
      id: this.nextId++,
      symbol,
      type,
      side,
      volume,
      entry: Number(entry.toFixed(terms.digits ?? 5)),
      ...(sl !== undefined ? { sl } : {}),
      ...(tp !== undefined ? { tp } : {}),
      state: isPending(type) ? 'PENDING' : 'OPEN',
      openedAt: this.now(),
    };
    this.orders.push(order);
    return { order };
  }

  // 2. The tick processor: pending orders fill when the market reaches their entry, open
  // positions close when their stop or target is crossed. Returns the orders that changed.
  onTick(symbol: string, bid: number, ask: number): EngineOrder[] {
    const changed: EngineOrder[] = [];
    for (const order of this.orders) {
      if (order.symbol !== symbol) continue;
      if (order.state === 'PENDING') {
        if (!this.isTriggered(order, bid, ask)) continue;
        order.state = 'OPEN';
        order.openedAt = this.now();
        changed.push(order);
        continue;
      }
      if (order.state !== 'OPEN') continue;
      // A buy position is watched on the bid, a sell position on the ask.
      const triggerPrice = order.side === 'buy' ? bid : ask;
      const reason = this.exitReason(order, triggerPrice);
      if (!reason) continue;
      order.state = 'CLOSED';
      order.reason = reason;
      order.closedAt = this.now();
      changed.push(order);
    }
    return changed;
  }

  // 3. State management: a manual close of anything not closed yet.
  closeOrder(id: number, reason: CloseReason = 'MANUAL'): EngineOrder | null {
    const order = this.orders.find((item) => item.id === id);
    if (!order || order.state === 'CLOSED') return null;
    order.state = 'CLOSED';
    order.reason = reason;
    order.closedAt = this.now();
    return order;
  }

  // Moving the lines of a live order or position, checked against the same side rules.
  modifyOrder(id: number, patch: ModifyOrderRequest): PlaceResult {
    const order = this.orders.find((item) => item.id === id);
    if (!order) return { error: 'No such order.' };
    if (order.state === 'CLOSED') return { error: 'A closed order cannot be modified.' };
    const entry = patch.price ?? order.entry;
    if (!(entry > 0)) return { error: 'The price must be positive.' };
    const sl = patch.sl ?? order.sl;
    const tp = patch.tp ?? order.tp;
    if (sl !== undefined && (order.side === 'buy' ? sl >= entry : sl <= entry)) return { error: `A ${order.side} stop loss must be ${order.side === 'buy' ? 'below' : 'above'} the entry.` };
    if (tp !== undefined && (order.side === 'buy' ? tp <= entry : tp >= entry)) return { error: `A ${order.side} take profit must be ${order.side === 'buy' ? 'above' : 'below'} the entry.` };
    order.entry = entry;
    if (sl !== undefined) order.sl = sl;
    if (tp !== undefined) order.tp = tp;
    return { order };
  }

  list(symbol?: string): EngineOrder[] {
    return this.orders.filter((order) => !symbol || order.symbol === symbol).map((order) => ({ ...order }));
  }

  private isTriggered(order: EngineOrder, bid: number, ask: number): boolean {
    switch (order.type) {
      case 'buyLimit': return ask <= order.entry;
      case 'sellLimit': return bid >= order.entry;
      case 'buyStop': return ask >= order.entry;
      case 'sellStop': return bid <= order.entry;
      default: return false;
    }
  }

  // The stop beats the target when one tick crosses both.
  private exitReason(order: EngineOrder, triggerPrice: number): CloseReason | null {
    const isBuy = order.side === 'buy';
    if (order.sl !== undefined && (isBuy ? triggerPrice <= order.sl : triggerPrice >= order.sl)) return 'SL';
    if (order.tp !== undefined && (isBuy ? triggerPrice >= order.tp : triggerPrice <= order.tp)) return 'TP';
    return null;
  }
}
