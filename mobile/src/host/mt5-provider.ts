import type { Bar as ChartBar, DataProvider } from '@meridian/charts';
import type { Bar, Timeframe } from '../../../shared/protocol';
import { TickBarBook } from '../../../src/lib/tick-bars';
import { fromChartTimeframe, isSecondsTimeframe, timeframeSeconds, type ChartTimeframe } from '../../../src/lib/mt5-timeframes';
import { mt5 } from './mt5';

const PAGE_BARS = 5000;
const HISTORY_BARS = 2000;

// Seconds bars for every symbol the broker sends quotes for, built from the ticks themselves:
// MetaTrader's web protocol has no seconds history.
export const tickBars = new TickBarBook();

const toChartBar = (bar: Bar): ChartBar => ({ time: bar.time * 1000, open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume });

const isBefore = (bar: ChartBar, to: number | undefined) => to === undefined || bar.time < to;

function timeframeOf(value: string): ChartTimeframe {
  const timeframe = fromChartTimeframe(value);
  if (!timeframe) throw new Error(`MetaTrader 5 has no ${value} timeframe.`);
  return timeframe;
}

// The link answers at most PAGE_BARS bars before a time, so a deeper load walks back page by page.
async function brokerBars(symbol: string, timeframe: Timeframe, limit: number, before: number | undefined): Promise<ChartBar[]> {
  const pages: ChartBar[][] = [];
  let to = before === undefined ? undefined : Math.ceil(before / 1000);
  for (let left = limit; left > 0;) {
    const count = Math.min(left, PAGE_BARS);
    const page = await mt5.request('rates.get', { symbol, timeframe, count, ...(to === undefined ? {} : { to }) });
    if (page.length) pages.unshift(page.map(toChartBar));
    if (page.length < count) break;
    left -= page.length;
    // The next page starts at the oldest bar of this one, back in the seconds the link speaks.
    to = Math.floor(page[0].time / 1000);
  }
  return pages.flat();
}

// Broker bars and quotes from the signed-in MT5 account, for the chart of a trading symbol. It has
// the same shape as the public feed's provider, so a chart swaps to it while an account is live.
export const mt5Provider: DataProvider = {
  async getBars(symbol, chartTimeframe, range) {
    const timeframe = timeframeOf(chartTimeframe);
    if (isSecondsTimeframe(timeframe)) {
      return tickBars.bars(symbol, timeframeSeconds(timeframe)).filter((bar) => isBefore(bar, range.to)).slice(-Math.max(range.limit, HISTORY_BARS));
    }
    // The first load keeps the depth MT5 users are used to; older pages use the chart's own size.
    const limit = range.to === undefined ? Math.max(range.limit, HISTORY_BARS) : range.limit;
    return brokerBars(symbol, timeframe, limit, range.to);
  },

  subscribe(symbol, chartTimeframe, onBar) {
    const timeframe = timeframeOf(chartTimeframe);
    if (isSecondsTimeframe(timeframe)) {
      const seconds = timeframeSeconds(timeframe);
      return tickBars.onBar((barSymbol) => {
        const bar = barSymbol === symbol ? tickBars.current(symbol, seconds) : null;
        if (bar) onBar(bar);
      });
    }
    void mt5.request('rates.subscribe', { symbol, timeframe }).catch(() => undefined);
    const off = mt5.onBar((barSymbol, barTimeframe, bar) => {
      if (barSymbol === symbol && barTimeframe === timeframe) onBar(toChartBar(bar));
    });
    return () => {
      off();
      void mt5.request('rates.unsubscribe', { symbol, timeframe }).catch(() => undefined);
    };
  },

  // MetaTrader charts follow the bid; a link with a last price leads with it.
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
