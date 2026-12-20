import type { Bar as ChartBar, DataProvider } from '@meridian/charts';
import type { Bar } from '../../../shared/protocol';
import { fromChartTimeframe } from '../../../src/lib/mt5-timeframes';
import { mt5 } from './mt5';

const PAGE_BARS = 5000;

const toChartBar = (bar: Bar): ChartBar => ({ time: bar.time * 1000, open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume });

// Broker bars and quotes from the signed-in MT5 account, for the chart of a trading symbol. It has
// the same shape as the public feed's provider, so a chart swaps to it while an account is live.
export const mt5Provider: DataProvider = {
  async getBars(symbol, chartTimeframe, range) {
    const timeframe = fromChartTimeframe(chartTimeframe);
    if (!timeframe) throw new Error(`MetaTrader 5 has no ${chartTimeframe} timeframe.`);
    const pages: ChartBar[][] = [];
    let to = range.to === undefined ? undefined : Math.ceil(range.to / 1000);
    for (let left = range.limit; left > 0;) {
      const count = Math.min(left, PAGE_BARS);
      const page = await mt5.request('rates.get', { symbol, timeframe, count, ...(to === undefined ? {} : { to }) });
      if (page.length) pages.unshift(page.map(toChartBar));
      if (page.length < count) break;
      left -= page.length;
      to = page[0].time;
    }
    return pages.flat();
  },

  subscribe(symbol, chartTimeframe, onBar) {
    const timeframe = fromChartTimeframe(chartTimeframe);
    if (!timeframe) return () => undefined;
    void mt5.request('rates.subscribe', { symbol, timeframe }).catch(() => undefined);
    const off = mt5.onBar((barSymbol, barTimeframe, bar) => {
      if (barSymbol === symbol && barTimeframe === timeframe) onBar(toChartBar(bar));
    });
    return () => {
      off();
      void mt5.request('rates.unsubscribe', { symbol, timeframe }).catch(() => undefined);
    };
  },

  subscribeQuotes(symbol, onPrice) {
    let seen: unknown;
    const send = () => {
      const tick = mt5.ticks.get().ticks[symbol];
      if (!tick || tick === seen) return;
      seen = tick;
      onPrice(tick.last > 0 ? tick.last : tick.bid, tick.time);
    };
    send();
    return mt5.ticks.subscribe(send);
  },

  async getSymbolInfo(symbol) {
    const spec = mt5.symbolSpec(symbol);
    if (!spec) return undefined;
    return { description: spec.description, tickSize: spec.tickSize && spec.tickSize > 0 ? spec.tickSize : spec.point };
  },
};
