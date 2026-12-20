import { createTheme, getTheme, meridianDark, type MeridianTheme } from '@meridian/charts';
import { skins, type SkinKey } from '../../src/lib/look';
import { readTokens, skinChartTokens, uiTokens } from '../../src/lib/theme-tokens';
import { Store } from '../../src/lib/store';
import { styleSystemBars } from './native';
import { prefs, type Prefs, type ThemeChoice } from './prefs';

export const resolveSkin = (choice: ThemeChoice, prefersDark: boolean): SkinKey => choice === 'system' ? prefersDark ? 'dark' : 'light' : choice;

// Hosted faces are bundled with the app and only fetched from disk once chosen.
const fontLoaders: Record<Exclude<Prefs['font'], 'system'>, () => Promise<unknown>> = {
  inter: () => import('@fontsource-variable/inter/wght.css'),
  geist: () => import('@fontsource-variable/geist/wght.css'),
  plex: () => Promise.all([import('@fontsource/ibm-plex-sans/400.css'), import('@fontsource/ibm-plex-sans/500.css'), import('@fontsource/ibm-plex-sans/600.css'), import('@fontsource/ibm-plex-sans/700.css')]),
  rounded: () => import('@fontsource-variable/nunito/wght.css'),
};

const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Puts the theme and the appearance choices on the page and returns the chart theme they resolve
// to. The token stylesheet stays the one place the eight built-in themes are written down: the
// chart's colours are read back from it. A custom theme keeps only the chart's own palette; the
// application keeps the built-in skin's surfaces.
export function applyLook(look: Pick<Prefs, 'skin' | 'up' | 'chartTheme' | 'accent' | 'font' | 'motion' | 'corners' | 'hasGrid' | 'isSolid'>, prefersDark: boolean): MeridianTheme {
  const root = document.documentElement;
  const skin = resolveSkin(look.skin, prefersDark);
  root.classList.add('a5');
  root.dataset.theme = skin;
  root.dataset.up = look.up;
  root.dataset.accent = look.accent;
  root.dataset.corners = look.corners;
  root.dataset.glass = look.isSolid ? 'solid' : 'glass';
  root.dataset.font = look.font;
  root.dataset.grid = look.hasGrid ? 'on' : 'off';
  root.dataset.motion = look.motion === 'reduced' || (look.motion === 'system' && prefersReducedMotion()) ? 'reduced' : 'full';
  const base = getTheme(skins.find((candidate) => candidate.key === skin)!.themeId) ?? meridianDark;
  const custom = look.chartTheme ? getTheme(look.chartTheme) : null;
  const chartBase = custom ?? base;
  root.style.colorScheme = chartBase.mode;
  const tokens = readTokens(root);
  const fontFamily = getComputedStyle(root).fontFamily;
  const chart = custom
    ? { ...custom.chart, fontFamily }
    : skinChartTokens(tokens, look.hasGrid, fontFamily);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tokens.bg);
  styleSystemBars(chartBase.mode, chart.background!);
  if (look.font !== 'system') void fontLoaders[look.font]().catch(() => undefined);
  return createTheme(chartBase, { id: chartBase.id, label: chartBase.label, ui: uiTokens(base, tokens), chart });
}

export const themeStore = new Store<{ theme: MeridianTheme }>({ theme: meridianDark });

// Keeps the page and the chart theme in step with the saved look, the phone's light or dark setting
// and the custom themes on offer.
export function startTheming(): void {
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const look = () => prefs.get();
  const lookKey = (state: Prefs) => [state.skin, state.up, state.chartTheme, state.accent, state.font, state.motion, state.corners, state.hasGrid, state.isSolid].join(' ');
  const update = () => themeStore.set({ theme: applyLook(look(), dark.matches) });
  let applied = lookKey(look());
  const onChange = () => {
    const key = lookKey(look());
    if (key === applied) return;
    applied = key;
    update();
  };
  prefs.subscribe(onChange);
  dark.addEventListener('change', update);
  motion.addEventListener('change', update);
  update();
  // The chart draws its text on a canvas, which does not redraw when the bundled font arrives.
  void document.fonts.ready.then(update);
}
