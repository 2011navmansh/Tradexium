import { restoreSettings, type ChartSettings, type InputValue, type PriceStyle } from '@meridian/charts';
import { accents, candlePalettes, cornerStyles, motionChoices, skins, typefaces, type AccentKey, type CandlePalette, type CornerStyle, type MotionChoice, type SkinKey, type Typeface } from '../../src/lib/look';
import { Store } from '../../src/lib/store';
import type { Timeframe } from '../../shared/protocol';
import { chartLayouts, feedTimeframes, priceStyles, stripTimeframes, type ChartLayout } from './chart-options';
import { starterNames } from './markets';

export interface SavedIndicator {
  readonly type: string;
  readonly inputs: Record<string, InputValue>;
}

export type ThemeChoice = SkinKey | 'system';

export interface Prefs {
  readonly up: CandlePalette;
  readonly skin: ThemeChoice;
  // A custom theme's id for the chart's own palette; null keeps the built-in skin's chart colours.
  readonly chartTheme: string | null;
  readonly accent: AccentKey;
  readonly font: Typeface;
  readonly motion: MotionChoice;
  readonly corners: CornerStyle;
  readonly hasGrid: boolean;
  readonly isSolid: boolean;
  readonly symbol: string;
  readonly layout: ChartLayout;
  readonly chartSettings: ChartSettings;
  readonly timeframe: Timeframe;
  readonly priceStyle: PriceStyle;
  readonly watchlist: readonly string[];
  readonly pinnedFrames: readonly Timeframe[];
  readonly indicators: readonly SavedIndicator[];
  readonly hasSeenWelcome: boolean;
}

const KEY = 'tradexium-charts.prefs';

// The phone's chart hides the three status-line rows its own top bar and crosshair already show.
export const defaultChartSettings: ChartSettings = restoreSettings({ isTitleShown: false, isOhlcShown: false, isBarChangeShown: false });

export const defaultPrefs: Prefs = {
  up: 'green',
  skin: 'dark',
  chartTheme: null,
  accent: 'blue',
  font: 'system',
  motion: 'system',
  corners: 'round',
  hasGrid: true,
  isSolid: false,
  symbol: 'XAUUSD',
  layout: 'single',
  chartSettings: defaultChartSettings,
  timeframe: 'M15',
  priceStyle: 'candles',
  watchlist: starterNames,
  pinnedFrames: stripTimeframes,
  indicators: [{ type: 'ema', inputs: { length: 21 } }, { type: 'ema', inputs: { length: 50 } }],
  hasSeenWelcome: false,
};

// Anything missing or of the wrong kind in what was saved takes its default.
function restore(value: unknown): Prefs {
  if (!value || typeof value !== 'object') return defaultPrefs;
  const raw = value as Partial<Record<keyof Prefs, unknown>>;
  const isStrings = (list: unknown): list is string[] => Array.isArray(list) && list.every((item) => typeof item === 'string');
  const isIndicators = (list: unknown): list is SavedIndicator[] => Array.isArray(list) && list.every((item) => item && typeof item === 'object' && typeof (item as SavedIndicator).type === 'string' && typeof (item as SavedIndicator).inputs === 'object');
  const keyOf = <T extends { key: string }>(list: readonly T[], candidate: unknown, fallback: T['key']): T['key'] => list.find((item) => item.key === candidate)?.key ?? fallback;
  const pinned = isStrings(raw.pinnedFrames) && raw.pinnedFrames.length ? raw.pinnedFrames : null;
  return {
    up: keyOf(candlePalettes, raw.up, defaultPrefs.up),
    skin: raw.skin === 'system' || skins.some((skin) => skin.key === raw.skin) ? raw.skin as ThemeChoice : defaultPrefs.skin,
    chartTheme: typeof raw.chartTheme === 'string' && raw.chartTheme ? raw.chartTheme : null,
    accent: keyOf(accents, raw.accent, defaultPrefs.accent),
    font: keyOf(typefaces, raw.font, defaultPrefs.font),
    motion: keyOf(motionChoices, raw.motion, defaultPrefs.motion),
    corners: keyOf(cornerStyles, raw.corners, defaultPrefs.corners),
    hasGrid: typeof raw.hasGrid === 'boolean' ? raw.hasGrid : defaultPrefs.hasGrid,
    isSolid: typeof raw.isSolid === 'boolean' ? raw.isSolid : defaultPrefs.isSolid,
    symbol: typeof raw.symbol === 'string' && raw.symbol ? raw.symbol : defaultPrefs.symbol,
    layout: chartLayouts.some((layout) => layout.key === raw.layout) ? raw.layout as ChartLayout : defaultPrefs.layout,
    chartSettings: restoreSettings(raw.chartSettings ?? defaultChartSettings),
    timeframe: feedTimeframes.some((period) => period.key === raw.timeframe) ? raw.timeframe as Timeframe : defaultPrefs.timeframe,
    priceStyle: priceStyles.some((style) => style.key === raw.priceStyle) ? raw.priceStyle as PriceStyle : defaultPrefs.priceStyle,
    watchlist: isStrings(raw.watchlist) ? raw.watchlist : defaultPrefs.watchlist,
    pinnedFrames: pinned ? feedTimeframes.filter((period) => pinned.includes(period.key)).map((period) => period.key) : defaultPrefs.pinnedFrames,
    indicators: isIndicators(raw.indicators) ? raw.indicators : defaultPrefs.indicators,
    hasSeenWelcome: raw.hasSeenWelcome === true,
  };
}

function load(): Prefs {
  try {
    return restore(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return defaultPrefs;
  }
}

export const prefs = new Store<Prefs>(load());

prefs.subscribe(() => localStorage.setItem(KEY, JSON.stringify(prefs.get())));
