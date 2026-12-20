// Where a chart's prices come from. Broker symbols are bare names; every other feed's symbols carry
// its prefix (HYPERLIQUID:BTC), so the symbol alone routes a chart and never matches a broker name.
export const feeds = [
  { key: 'broker', label: 'Broker', prefix: '' },
  { key: 'hyperliquid', label: 'Hyperliquid', prefix: 'HYPERLIQUID:' },
  { key: 'tradexium', label: 'Tradexium Feed', prefix: 'TRADEXIUM:' },
] as const;

export type DataFeed = (typeof feeds)[number]['key'];

// A market a data feed lists. `name` is the prefixed symbol charts use.
export interface FeedSymbol {
  readonly digits: number;
  readonly name: string;
  readonly path: string;
  readonly description: string;
}

export interface FeedQuote {
  readonly bid: number;
  readonly ask: number;
  readonly time: number;
  readonly symbol: string;
}

const prefixOf = (feed: DataFeed) => feeds.find((candidate) => candidate.key === feed)!.prefix;

// Symbols saved before the Tradexium rename carry this feed's previous prefix. They still name
// Tradexium Feed markets, so routing and name stripping accept both; new symbols are qualified
// with the current prefix only.
const legacyPrefixes: Partial<Record<DataFeed, string>> = { tradexium: 'OPENTERM:' };

export function feedOf(symbol: string): DataFeed {
  return feeds.find((feed) => feed.prefix && (symbol.startsWith(feed.prefix) || (legacyPrefixes[feed.key] ? symbol.startsWith(legacyPrefixes[feed.key]!) : false)))?.key ?? 'broker';
}

export const isBrokerSymbol = (symbol: string) => feedOf(symbol) === 'broker';

// The feed's own name for the market: BTC for HYPERLIQUID:BTC.
export function feedSymbol(symbol: string): string {
  const feed = feedOf(symbol);
  const legacy = legacyPrefixes[feed];
  return legacy && symbol.startsWith(legacy) ? symbol.slice(legacy.length) : symbol.slice(prefixOf(feed).length);
}

export const qualifiedSymbol = (feed: DataFeed, name: string) => `${prefixOf(feed)}${name}`;

// The current prefixed form of a feed symbol, so a legacy-prefixed saved symbol finds the same
// market, quotes and digits as a new one. Broker symbols are already bare.
export function normalizedFeedSymbol(symbol: string): string {
  const feed = feedOf(symbol);
  return feed === 'broker' ? symbol : qualifiedSymbol(feed, feedSymbol(symbol));
}

// Only the broker trades. A data feed's market may not be listed by the broker, and no feed has an
// account here to trade it with.
export const canTradeSymbol = (symbol: string) => isBrokerSymbol(symbol);

export function dataOnlyHint(symbol: string): string {
  return `${feeds.find((feed) => feed.key === feedOf(symbol))!.label} charts are data only, so trading is off`;
}
