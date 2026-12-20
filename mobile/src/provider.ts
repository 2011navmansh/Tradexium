import type { DataProvider } from '@meridian/charts';
import { feed } from './feed';
import { mt5 } from './host/mt5';
import { mt5Provider } from './host/mt5-provider';

// True while a broker account is signed in and its link is up.
export const isBrokerLive = (): boolean => mt5.state.get().phase === 'ready';

const none = () => undefined;

// The chart's data source: the broker's own bars and quotes while an account is live, the public
// Tradexium Feed otherwise. The chart is made once and swaps providers by being made again when
// this flips; every call below picks the side that is live right now.
export const tradingProvider: DataProvider = {
  getBars: (symbol, chartTimeframe, range) => (isBrokerLive() ? mt5Provider : feed.provider).getBars(symbol, chartTimeframe, range),
  subscribe: (symbol, chartTimeframe, onBar) => (isBrokerLive() ? mt5Provider : feed.provider).subscribe?.(symbol, chartTimeframe, onBar) ?? none,
  subscribeQuotes: (symbol, onPrice) => (isBrokerLive() ? mt5Provider : feed.provider).subscribeQuotes?.(symbol, onPrice) ?? none,
  getSymbolInfo: (symbol) => (isBrokerLive() ? mt5Provider : feed.provider).getSymbolInfo?.(symbol) ?? Promise.resolve(undefined),
};
