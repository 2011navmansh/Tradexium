import type { ChartSettings, MeridianTheme, PriceStyle } from '@meridian/charts';
import type { Timeframe } from '../../../shared/protocol';
import { prefs } from '../prefs';
import { formatPercent, formatPrice, useMarketPrice } from '../use-market';
import { ChartView } from './ChartView';

interface MiniChartProps {
  readonly settings: ChartSettings;
  readonly theme: MeridianTheme;
  readonly symbol: string;
  readonly timeframe: Timeframe;
  readonly priceStyle: PriceStyle;
  readonly isLive: boolean;
}

// Another market beside the main chart in a split layout, without indicators; its label makes it
// the main chart.
export function MiniChart({ settings, theme, symbol, timeframe, priceStyle, isLive }: MiniChartProps) {
  const price = useMarketPrice(symbol);
  return (
    <div className="chart-cell">
      <ChartView settings={settings} theme={theme} symbol={symbol} timeframe={timeframe} priceStyle={priceStyle} isLive={isLive} isPrimary={false} />
      <button className="cell-label tap" aria-label={`Show ${symbol} as the main chart`} onClick={() => prefs.set({ symbol })}>
        <b>{symbol}</b>
        <span className="num">{formatPrice(price.price, price.digits)}</span>
        <span className="num" data-tone={price.change >= 0 ? 'up' : 'down'}>{formatPercent(price.percent)}</span>
      </button>
    </div>
  );
}
