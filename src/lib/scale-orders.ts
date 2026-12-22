import type { OrderTypeKey } from '../../shared/protocol';

export interface ScaleOrderAction {
  readonly type: OrderTypeKey;
  readonly price: number;
}

interface Quote {
  readonly bid: number;
  readonly ask: number;
}

// The pending order the price scale's "+" menu places at its price: a buy below the market is a
// limit and above it a stop; a sell mirrors that. Without a live quote the menu keeps
// TradingView's wording (sell limit, buy stop). "Add order" starts on the buy side. The price is
// rounded to the symbol's digits, the same figure the scale shows.
export function scaleOrderAt(action: 'sell' | 'buy' | 'order', price: number, quote: Quote | undefined, digits: number): ScaleOrderAction {
  const level = Number(price.toFixed(Math.max(0, digits)));
  const bid = quote?.bid ?? 0;
  const ask = quote?.ask ?? 0;
  const hasQuote = bid > 0 && ask > 0;
  if (action === 'sell') return { type: hasQuote && level <= bid ? 'sellStop' : 'sellLimit', price: level };
  if (action === 'buy') return { type: hasQuote && level <= ask ? 'buyLimit' : 'buyStop', price: level };
  return { type: hasQuote && level > ask ? 'buyStop' : 'buyLimit', price: level };
}
