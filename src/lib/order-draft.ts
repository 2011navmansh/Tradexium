import { Store } from './store';

export type OrderKind = 'market' | 'limit' | 'stop';

export interface OrderDraft {
  symbol: string;
  side: 'buy' | 'sell';
  kind: OrderKind;
  volume: number;
  price: number;
  sl: number;
  tp: number;
  isTrailingOn: boolean;
  trailDistance: number;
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
  side: 'buy',
  kind: 'market',
  volume: 0.1,
  price: 0,
  sl: 0,
  tp: 0,
  isTrailingOn: false,
  trailDistance: 0,
});