import { mt5 } from './host/mt5';
import { tickBars } from './host/mt5-provider';
import { prefs } from './prefs';

// Starts the broker side of the app: the last account signs itself back in when its password was
// saved, the broker's live quotes cover the watchlist and the chart's symbol, and every quote feeds
// the seconds-bar book the S1/S5/S15/S30 charts are built from.
export function startTrading(): void {
  mt5.ticks.subscribe(() => {
    for (const tick of Object.values(mt5.ticks.get().ticks)) tickBars.add(tick.symbol, tick.time, tick.bid);
  });

  let wasReady = false;
  const watch = () => {
    if (mt5.state.get().phase !== 'ready') return;
    const { watchlist, symbol } = prefs.get();
    void mt5.watchQuotes([...watchlist, symbol]);
  };
  mt5.state.subscribe(() => {
    const isReady = mt5.state.get().phase === 'ready';
    if (isReady && !wasReady) watch();
    wasReady = isReady;
  });
  // A new symbol on the chart or a watchlist change renews the broker's quote subscription.
  prefs.subscribe(() => {
    if (mt5.state.get().phase === 'ready') watch();
  });

  void mt5.restore();
}
