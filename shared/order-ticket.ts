// The order ticket's pre-trade checks and payload builder: the rules a MetaTrader terminal
// applies before an order leaves the terminal — the side of each pending type against the live
// book, the stop and target on the losing and winning side of the entry, the broker's stops
// level, volume steps, price rounding to the symbol's digits, order expiration and the filling
// mode. Everything here is pure and synchronous, so the ticket validates a draft in well under
// a millisecond from cached symbol terms and the latest tick; only a valid draft is handed to
// the network lane.

import type { OrderTypeKey, SymbolSpec, TradeRequest } from './protocol';

export type ExpirationMode = 'gtc' | 'today' | 'specified';

export interface TicketExpiration {
  mode: ExpirationMode;
  // The instant of a 'specified' expiration, in epoch milliseconds.
  time?: number;
}

export interface TicketInput {
  symbol: string;
  type: OrderTypeKey;
  volume: number;
  // The pending entry; a market order takes its fill from the quote instead.
  price: number;
  // The limit leg of a stop-limit order; zero for every other type.
  stopLimitPrice: number;
  sl: number;
  tp: number;
  // The most the trader will slip on a market order, in points. The web wire has no slot for it,
  // so the ticket only warns when the live spread is wider than the allowance.
  deviation: number;
  comment: string;
  expiration: TicketExpiration;
}

export interface TicketQuote {
  bid: number;
  ask: number;
}

// The six pending types the ticket's dropdown offers; market buy and sell are the two tabs'
// instant-execution pair.
export const PENDING_TICKET_TYPES = ['buyLimit', 'sellLimit', 'buyStop', 'sellStop', 'buyStopLimit', 'sellStopLimit'] as const satisfies readonly OrderTypeKey[];

const SIDE_OF_TYPE: Record<OrderTypeKey, 'buy' | 'sell'> = {
  buy: 'buy', sell: 'sell', buyLimit: 'buy', sellLimit: 'sell',
  buyStop: 'buy', sellStop: 'sell', buyStopLimit: 'buy', sellStopLimit: 'sell',
};

export const sideOfType = (type: OrderTypeKey): 'buy' | 'sell' => SIDE_OF_TYPE[type];

const isPending = (type: OrderTypeKey): boolean => type !== 'buy' && type !== 'sell';

// The price the ticket measures against: the fill of a market order (buy at the ask, sell at
// the bid), the entry of a pending one.
export function entryOf(input: TicketInput, quote: TicketQuote): number {
  if (!isPending(input.type)) return sideOfType(input.type) === 'buy' ? quote.ask : quote.bid;
  return input.price;
}

// Every rule the broker would apply, in words the trader can act on. An empty list means the
// draft may go to the network lane as-is.
export function validateTicket(input: TicketInput, quote: TicketQuote, spec: SymbolSpec, now: number = Date.now()): string[] {
  const errors: string[] = [];
  const side = sideOfType(input.type);
  const point = spec.point > 0 ? spec.point : 10 ** -Math.min(Math.max(spec.digits, 0), 8);
  const price = (value: number) => value.toFixed(spec.digits);

  if (!(input.volume > 0)) errors.push('The volume must be positive.');
  else {
    if (spec.volumeMin > 0 && input.volume < spec.volumeMin - 1e-9) errors.push(`The volume is below the symbol minimum of ${spec.volumeMin} lots.`);
    if (spec.volumeMax > 0 && input.volume > spec.volumeMax + 1e-9) errors.push(`The volume is above the symbol maximum of ${spec.volumeMax} lots.`);
    const step = spec.volumeStep > 0 ? spec.volumeStep : 0;
    if (step > 0) {
      const steps = input.volume / step;
      if (Math.abs(steps - Math.round(steps)) > 1e-9) errors.push(`The volume must be a step of ${step} lots.`);
    }
  }

  if (!(quote.bid > 0) || !(quote.ask > 0)) {
    errors.push('Waiting for a live quote.');
    return errors;
  }

  const entry = entryOf(input, quote);
  if (isPending(input.type)) {
    if (!(entry > 0)) errors.push('A pending order needs its entry price.');
    else {
      if (input.type === 'buyLimit' && entry >= quote.ask) errors.push(`A buy limit must sit below the ask (${price(quote.ask)}).`);
      if (input.type === 'sellLimit' && entry <= quote.bid) errors.push(`A sell limit must sit above the bid (${price(quote.bid)}).`);
      if (input.type === 'buyStop' && entry <= quote.ask) errors.push(`A buy stop must sit above the ask (${price(quote.ask)}).`);
      if (input.type === 'sellStop' && entry >= quote.bid) errors.push(`A sell stop must sit below the bid (${price(quote.bid)}).`);
      if (input.type === 'buyStopLimit') {
        if (entry <= quote.ask) errors.push(`A buy stop limit's stop must sit above the ask (${price(quote.ask)}).`);
        if (!(input.stopLimitPrice > 0) || input.stopLimitPrice >= entry) errors.push(`A buy stop limit's limit price must sit below its stop (${price(entry)}).`);
      }
      if (input.type === 'sellStopLimit') {
        if (entry >= quote.bid) errors.push(`A sell stop limit's stop must sit below the bid (${price(quote.bid)}).`);
        if (!(input.stopLimitPrice > 0) || input.stopLimitPrice <= entry) errors.push(`A sell stop limit's limit price must sit above its stop (${price(entry)}).`);
      }
    }
  }

  if (entry > 0) {
    if (input.sl > 0 && (side === 'buy' ? input.sl >= entry : input.sl <= entry)) {
      errors.push(`A ${side} stop loss must be ${side === 'buy' ? 'below' : 'above'} the entry of ${price(entry)}.`);
    }
    if (input.tp > 0 && (side === 'buy' ? input.tp <= entry : input.tp >= entry)) {
      errors.push(`A ${side} take profit must be ${side === 'buy' ? 'above' : 'below'} the entry of ${price(entry)}.`);
    }
    // The broker's stops level, in points, keeps the entry and its stops off each other's shoulder.
    const minimumGap = Math.max(spec.stopsLevel, 0) * point;
    if (minimumGap > 0) {
      if (input.sl > 0 && Math.abs(input.sl - entry) < minimumGap - 1e-12) {
        errors.push(`The stop loss is closer than the broker's stops level of ${spec.stopsLevel} points (${price(minimumGap)}).`);
      }
      if (input.tp > 0 && Math.abs(input.tp - entry) < minimumGap - 1e-12) {
        errors.push(`The take profit is closer than the broker's stops level of ${spec.stopsLevel} points (${price(minimumGap)}).`);
      }
      if (isPending(input.type)) {
        const live = side === 'buy' ? quote.ask : quote.bid;
        if (Math.abs(entry - live) < minimumGap - 1e-12) {
          errors.push(`The entry is closer than the broker's stops level of ${spec.stopsLevel} points to the current price.`);
        }
      }
    }
  }

  if (input.expiration.mode === 'specified' && !(input.expiration.time && input.expiration.time > now)) {
    errors.push('The specified expiration must be a future date and time.');
  }

  return errors;
}

// Rounds prices to the symbol's digits and the volume to its step, so the payload never carries
// a price the broker would re-round or reject.
export function normalizeTicket(input: TicketInput, spec: SymbolSpec): TicketInput {
  const digits = Math.min(Math.max(spec.digits, 0), 8);
  const round = (value: number) => value > 0 ? Number(value.toFixed(digits)) : 0;
  const step = spec.volumeStep > 0 ? spec.volumeStep : 0.01;
  const lots = Math.max(step, Math.round(input.volume / step) * step);
  return {
    ...input,
    volume: Number(lots.toFixed(4)),
    price: round(input.price),
    stopLimitPrice: round(input.stopLimitPrice),
    sl: round(input.sl),
    tp: round(input.tp),
  };
}

export interface RiskSummary {
  // The loss if the stop is hit and the gain if the target is hit, in the account's money.
  risk: number;
  reward: number;
  // Reward over risk; null when either side is missing.
  ratio: number | null;
  // The margin the position would lock, from contract size and the account's leverage.
  margin: number;
}

export function riskSummary(input: TicketInput, quote: TicketQuote, spec: SymbolSpec, leverage: number): RiskSummary {
  const entry = entryOf(input, quote) || input.price || quote.bid;
  const units = input.volume * (spec.contractSize > 0 ? spec.contractSize : 1);
  const risk = input.sl > 0 && entry > 0 ? Math.abs(entry - input.sl) * units : 0;
  const reward = input.tp > 0 && entry > 0 ? Math.abs(input.tp - entry) * units : 0;
  const ratio = risk > 0 && reward > 0 ? reward / risk : null;
  const margin = entry > 0 ? units * entry / (leverage > 0 ? leverage : 1) : 0;
  return { risk, reward, ratio, margin };
}

// A warning, not an error: the web wire has no slot for a numeric deviation, so the ticket only
// tells the trader when the live spread is wider than the slip they allowed.
export function spreadWarning(input: TicketInput, quote: TicketQuote, spec: SymbolSpec): string | null {
  if (isPending(input.type) || !(input.deviation > 0) || !(quote.bid > 0) || !(quote.ask > 0)) return null;
  const spread = (quote.ask - quote.bid) / (spec.point > 0 ? spec.point : 10 ** -Math.min(Math.max(spec.digits, 0), 8));
  if (spread > input.deviation) {
    return `The live spread is ${Math.round(spread)} points, wider than the ${input.deviation} points of slippage you allowed.`;
  }
  return null;
}

// The wire expiration: 0 for good-till-cancelled, the end of today for a same-day order, and
// the chosen instant in epoch seconds for a specified one.
export function expirationSeconds(expiration: TicketExpiration, now: number = Date.now()): number {
  if (expiration.mode === 'gtc') return 0;
  if (expiration.mode === 'today') {
    const day = new Date(now);
    return Math.floor(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime() / 1000);
  }
  return Math.floor((expiration.time ?? 0) / 1000);
}

// The filling modes a symbol supports, best first. The ticket picks one the symbol carries so
// the broker never answers 10030 (unsupported filling).
export const FILLING_PREFERENCE = ['fok', 'ioc', 'return'] as const;
const FILLING_BIT: Record<(typeof FILLING_PREFERENCE)[number], number> = { fok: 1, ioc: 2, return: 4 };

export function pickFilling(flags: number | undefined): number | undefined {
  if (flags === undefined || flags <= 0) return undefined;
  for (const name of FILLING_PREFERENCE) if (flags & FILLING_BIT[name]) return FILLING_BIT[name];
  return undefined;
}

// The broker's return codes in words, so a refusal reads as a reason and not a number.
const RETCODE_WORDS: Record<number, string> = {
  10004: 'Requote: the price moved while the order was sent; send it again at the new price.',
  10014: 'Invalid volume: the lot size is outside what the symbol allows.',
  10015: 'Invalid price: the order price does not fit the symbol’s tick size.',
  10016: 'Invalid stops: the stop loss or take profit is too close to the price for the symbol’s stops level.',
  10017: 'Trading is disabled for this symbol on this account.',
  10018: 'Market closed: the symbol does not accept orders right now.',
  10019: 'No money: the account margin is not enough for this volume.',
  10021: 'Price off: the order price is no longer valid.',
  10022: 'Invalid expiration: the symbol does not accept that expiration.',
  10030: 'Unsupported filling mode: the broker does not accept the order’s filling policy.',
  10033: 'Too many orders: the account has reached its pending-order limit.',
  10034: 'Too much volume: the volume exceeds the symbol’s maximum.',
};

export function describeRetcode(code: number): string {
  return RETCODE_WORDS[code] ?? `Broker returned code ${code}.`;
}

// The payload the network lane sends: a market order is a deal, a pending one a pending order
// with its entry, limit leg and expiration.
export function buildTradeRequest(input: TicketInput): TradeRequest {
  const common = {
    symbol: input.symbol,
    volume: input.volume,
    ...(input.sl > 0 ? { sl: input.sl } : {}),
    ...(input.tp > 0 ? { tp: input.tp } : {}),
    ...(input.comment ? { comment: input.comment } : {}),
  };
  if (!isPending(input.type)) return { action: 'deal', type: input.type, ...common };
  return {
    action: 'pending',
    type: input.type,
    ...common,
    price: input.price,
    ...(input.stopLimitPrice > 0 ? { stoplimit: input.stopLimitPrice } : {}),
    ...(expirationSeconds(input.expiration) > 0 ? { expiration: expirationSeconds(input.expiration) } : {}),
  };
}