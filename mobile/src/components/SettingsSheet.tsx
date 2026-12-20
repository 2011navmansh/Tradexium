import { getTheme } from '@meridian/charts';
import { accents, candlePalettes, cornerStyles, motionChoices, skins, typefaces } from '../../../src/lib/look';
import { useState } from 'react';
import { useStore } from '../../../src/lib/store';
import { feed, type FeedStatus } from '../feed';
import { mt5 } from '../host/mt5';
import { prefs, type Prefs } from '../prefs';
import { customThemes, type CustomThemeRecord } from '../custom-themes';
import { isNativeApp } from '../native';
import { openFullSite } from '../../../src/lib/phone-layout';
import { DragSheet, type Detent } from './DragSheet';
import { Segmented, SwitchRow } from './Controls';
import { Icon } from './Icon';
import { ThemeEditorSheet } from './ThemeEditorSheet';

const selectPrefs = (state: Prefs) => state;
const selectFeed = (state: { status: FeedStatus; markets: readonly unknown[] }) => state;
const selectThemes = (state: { themes: readonly CustomThemeRecord[] }) => state.themes;
const selectLive = (state: { phase: string }) => state.phase === 'ready';

const feedStatusLabels: Record<FeedStatus, string> = {
  unset: 'Not set up in this build',
  loading: 'Connecting',
  ready: 'Connected',
  failed: 'Cannot be reached',
};

interface SettingsSheetProps {
  readonly onClose: () => void;
}

export function SettingsSheet({ onClose }: SettingsSheetProps) {
  const [detent, setDetent] = useState<Detent>('full');
  const [isEditingThemes, setIsEditingThemes] = useState(false);
  const { skin, up, chartTheme, accent, font, motion, corners, hasGrid, isSolid } = useStore(prefs, selectPrefs);
  const themes = useStore(customThemes, selectThemes);
  const { status, markets } = useStore(feed.state, selectFeed);
  const isLive = useStore(mt5.state, selectLive);
  const head = (close: () => void) => (
    <div className="sheet-title">
      <h2>Settings</h2>
      <button className="text-button tap" onClick={close}>Done</button>
    </div>
  );

  return (
    <>
      <DragSheet label="Settings" head={head} detent={detent} onDetent={setDetent} onClose={onClose}>
        {() => (
          <>
            <section className="settings-group is-first">
              <h2>Theme</h2>
              <button className={skin === 'system' ? 'list-row card tap is-sel' : 'list-row card tap'} aria-pressed={skin === 'system'} onClick={() => prefs.set({ skin: 'system' })}>
                <Icon name="phone" />
                <span className="grow">Match the phone<small>Dark or Light, following the system setting</small></span>
                {skin === 'system' && <Icon name="check" />}
              </button>
              <div className="theme-grid">
                {skins.map((item) => (
                  <button key={item.key} className={skin === item.key ? 'theme-tile tap is-sel' : 'theme-tile tap'} aria-pressed={skin === item.key} onClick={() => prefs.set({ skin: item.key })}>
                    <span className="theme-swatch a5" data-theme={item.key} data-up={up}>
                      <i className="is-up" /><i className="is-down" /><i className="is-up" /><i className="is-accent" />
                    </span>
                    <span>{getTheme(item.themeId)?.label.replace(/^Meridian /, '') ?? item.key}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="settings-group">
              <h2>Appearance</h2>
              <div className="chips is-inline" role="radiogroup" aria-label="Accent colour">
                {accents.map((item) => (
                  <button key={item.key} role="radio" aria-checked={accent === item.key} className={accent === item.key ? 'chip tap is-on' : 'chip tap'} onClick={() => prefs.set({ accent: item.key })}>
                    <span className="accent-dot" style={{ background: `var(--accent-${item.key})` }} />
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="group-card settings-fields">
                <Segmented label="Corners" value={corners} options={cornerStyles} onChange={(corners) => prefs.set({ corners })} />
                <Segmented label="Font" value={font} options={typefaces} onChange={(font) => prefs.set({ font })} />
                <Segmented label="Motion" value={motion} options={motionChoices} onChange={(motion) => prefs.set({ motion })} />
                <SwitchRow label="Grid lines" detail="A faint grid behind the chart and the panels." isOn={hasGrid} onChange={(hasGrid) => prefs.set({ hasGrid })} />
                <SwitchRow label="Solid surfaces" detail="Opaque cards instead of frosted glass." isOn={isSolid} onChange={(isSolid) => prefs.set({ isSolid })} />
              </div>
            </section>

            <section className="settings-group">
              <h2>Candle colours</h2>
              <ul className="list card">
                {candlePalettes.map((palette) => (
                  <li key={palette.key}>
                    <button className={palette.key === up ? 'list-row tap is-sel' : 'list-row tap'} aria-pressed={palette.key === up} onClick={() => prefs.set({ up: palette.key })}>
                      <span className="palette-dots a5" data-up={palette.key}><i className="is-up" /><i className="is-down" /></span>
                      <span className="grow">{palette.label}<small>{palette.description}</small></span>
                      {palette.key === up && <Icon name="check" />}
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="settings-group">
              <h2>Chart themes</h2>
              <p className="settings-hint">A custom theme colours the chart's own palette — candles, background, grid and text — while the app keeps your skin's surfaces.</p>
              <ul className="list card">
                <li>
                  <button className={chartTheme === null ? 'list-row tap is-sel' : 'list-row tap'} aria-pressed={chartTheme === null} onClick={() => prefs.set({ chartTheme: null })}>
                    <Icon name="gear" />
                    <span className="grow">Built-in skin<small>The chart follows the theme above</small></span>
                    {chartTheme === null && <Icon name="check" />}
                  </button>
                </li>
                {themes.map((record) => (
                  <li key={record.id}>
                    <button className={chartTheme === record.id ? 'list-row tap is-sel' : 'list-row tap'} aria-pressed={chartTheme === record.id} onClick={() => prefs.set({ chartTheme: record.id })}>
                      <span className="theme-preview" style={{ background: record.background }}>
                        <i style={{ background: record.up }} /><i style={{ background: record.down }} /><i style={{ background: record.text }} />
                      </span>
                      <span className="grow">{record.label}<small>{record.mode === 'light' ? 'Light' : 'Dark'} custom theme</small></span>
                      {chartTheme === record.id && <Icon name="check" />}
                    </button>
                  </li>
                ))}
              </ul>
              <button className="secondary-button tap" onClick={() => setIsEditingThemes(true)}><Icon name="plus" size={16} /> New or edit chart themes</button>
            </section>

            <section className="settings-group">
              <h2>Data</h2>
              <div className="list card">
                <div className="list-row">
                  <Icon name="globe" />
                  <span className="grow">Tradexium Feed<small>{feedStatusLabels[status]}{status === 'ready' ? `, ${markets.length} markets` : ''}</small></span>
                  <span className={status === 'ready' ? 'status-dot is-on' : 'status-dot'} />
                </div>
                <div className="list-row">
                  <Icon name="trade" />
                  <span className="grow">MetaTrader 5<small>{isLive ? 'Signed in; charts and trades run on your broker' : 'Sign in from the Trade tool on the chart screen'}</small></span>
                  <span className={isLive ? 'status-dot is-on' : 'status-dot'} />
                </div>
              </div>
            </section>

            <section className="settings-group">
              <h2>About</h2>
              <div className="list card">
                <div className="list-row">
                  <Icon name="trade" />
                  <span className="grow">Live trading<small>Sign in to your MetaTrader 5 broker, place one-click and pending orders, and watch positions, orders and history — all on the chart screen.</small></span>
                </div>
                <button className="list-row tap" onClick={() => prefs.set({ hasSeenWelcome: false })}>
                  <Icon name="reset" />
                  <span className="grow">Show the welcome screen</span>
                  <Icon name="chevr" />
                </button>
                {!isNativeApp && (
                  <button className="list-row tap" onClick={openFullSite}>
                    <Icon name="globe" />
                    <span className="grow">Full site<small>The desktop layout, with every panel and tool</small></span>
                    <Icon name="chevr" />
                  </button>
                )}
              </div>
            </section>
          </>
        )}
      </DragSheet>
      {isEditingThemes && <ThemeEditorSheet onClose={() => setIsEditingThemes(false)} />}
    </>
  );
}
