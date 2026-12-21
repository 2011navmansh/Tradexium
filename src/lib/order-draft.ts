import { Store } from './store';
import type { OrderTypeKey } from '../../shared/protocol';
import type { TicketExpiration } from '../../shared/order-ticket';

export type OrderKind = 'market' | 'limit' | 'stop';

export interface OrderDraft {
  symbol: string;
  // The single source of truth for the ticket: one of the eight MT5 order types.
  type: OrderTypeKey;
  side: 'buy' | 'sell';
  kind: OrderKind;
  volume: number;
  price: number;
  // The limit leg of a stop-limit order; zero for every other type.
  stopLimitPrice: number;
  sl: number;
  tp: number;
  // The slippage the trader allows on a market order, in points.
  deviation: number;
  comment: string;
  expiration: TicketExpiration;
  isTrailingOn: boolean;
  trailDistance: number;
}

// The side and kind a type implies, so the chart preview keeps working off the same draft.
export function typeShape(type: OrderTypeKey): { side: 'buy' | 'sell'; kind: OrderKind } {
  const isPending = type !== 'buy' && type !== 'sell';
  return {
    side: type.startsWith('buy') ? 'buy' : 'sell',
    kind: !isPending ? 'market' : type.includes('Stop') ? 'stop' : 'limit',
  };
}

// The side a level implies: a take profit at or above the entry, or a stop at or below it,
// makes the trade a buy; the mirrored positions make it a sell.
export function sideForLevel(field: 'sl' | 'tp', price: number, entry: number): OrderDraft['side'] {
  if (!(entry > 0)) return 'buy';
  return field === 'tp' ? (price >= entry ? 'buy' : 'sell') : (price <= entry ? 'buy' : 'sell');
}

// The floating order window and the chart's preview lines share one draft: dragging a line on
// the chart changes the window's fields, and the window's fields move the lines.
export const orderDraft = new Store<OrderDraft>({
  symbol: 'EURUSD',
  type: 'buy',
  side: 'buy',
  kind: 'market',
  volume: 0.01,
  price: 0,
  stopLimitPrice: 0,
  sl: 0,
  tp: 0,
  deviation: 0,
  comment: '',
  expiration: { mode: 'gtc' },
  isTrailingOn: false,
  trailDistance: 0,
});