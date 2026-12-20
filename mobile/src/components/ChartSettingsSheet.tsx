import { applySettingsFields, defaultSettings, settingsFields, type Field, type FieldValues, type MeridianTheme } from '@meridian/charts';
import { useState } from 'react';
import type { MeridianChart } from '@meridian/charts';
import { useStore } from '../../../src/lib/store';
import { prefs, type Prefs } from '../prefs';
import { Sheet } from './Sheet';
import { SwitchRow } from './Controls';

const selectSettings = (state: Prefs) => state.chartSettings;

// The whole chart settings surface the desktop dialog offers, as phone controls: tabs per group,
// switches for the booleans, colour wells with a "follow the theme" button, chips for the choices
// and steppers for the numbers. Every change applies to the live chart and is saved.
export function ChartSettingsSheet({ chart, theme, onClose }: { chart: MeridianChart | null; theme: MeridianTheme; onClose: () => void }) {
  const saved = useStore(prefs, selectSettings);
  const [values, setValues] = useState<FieldValues>(() => Object.fromEntries(settingsFields(saved, theme).map((field) => [field.key, field.value])) as FieldValues);
  const [tab, setTab] = useState(() => settingsFields(saved, theme).find((field) => field.tab)?.tab ?? '');

  const fields = settingsFields(saved, theme);
  const tabs = [...new Set(fields.map((field) => field.tab).filter((name): name is string => !!name))];
  const shown = fields.filter((field) => !tab || field.tab === tab);

  const change = (key: string, value: FieldValues[string]) => {
    const next = { ...values, [key]: value };
    setValues(next);
    const applied = applySettingsFields(next, theme);
    chart?.setSettings(applied);
    prefs.set({ chartSettings: applied });
  };

  const themeColorOf = (field: Field): string => {
    const { chart: tokens } = theme;
    switch (field.key) {
      case 'upColor': case 'borderUpColor': case 'wickUpColor': case 'bidPriceLineColor': return tokens.up;
      case 'downColor': case 'borderDownColor': case 'wickDownColor': return tokens.down;
      case 'background': case 'backgroundGradient': return tokens.background;
      case 'verticalGridColor': case 'horizontalGridColor': return tokens.grid;
      case 'textColor': return tokens.text;
      case 'crosshairColor': return tokens.crosshair;
      case 'scaleLineColor': case 'separatorColor': return tokens.border;
      case 'askPriceLineColor': return tokens.askLine;
      default: return typeof field.value === 'string' ? field.value : tokens.up;
    }
  };

  return (
    <Sheet title="Chart settings" isTall onClose={onClose}>
      <div className="chips" role="tablist" aria-label="Setting groups">
        {tabs.map((name) => (
          <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? 'chip tap is-on' : 'chip tap'} onClick={() => setTab(name)}>{name}</button>
        ))}
      </div>
      <div className="group-card settings-fields">
        {shown.map((field) => {
          if (field.type === 'checkbox') {
            return <SwitchRow key={field.key} label={field.label} isOn={!!values[field.key]} onChange={(isOn) => change(field.key, isOn)} />;
          }
          if (field.type === 'color') {
            return (
              <div key={field.key} className="field-row">
                <span className="grow">{field.label}</span>
                <button className="text-button tap" onClick={() => change(field.key, themeColorOf(field))}>Theme</button>
                <input className="color-well tap" type="color" aria-label={field.label} value={String(values[field.key])} onChange={(event) => change(field.key, event.target.value)} />
              </div>
            );
          }
          if (field.type === 'select') {
            return (
              <div key={field.key} className="field-row">
                <span className="grow">{field.label}</span>
                <div className="chips is-inline">
                  {field.options.map((option) => (
                    <button key={option} className={values[field.key] === option ? 'chip tap is-on' : 'chip tap'} aria-pressed={values[field.key] === option} onClick={() => change(field.key, option)}>{option}</button>
                  ))}
                </div>
              </div>
            );
          }
          if (field.type === 'number') {
            return (
              <div key={field.key} className="field-row">
                <span className="grow">{field.label}</span>
                <div className="volume-stepper">
                  <button className="tap" aria-label={`Less ${field.label}`} onClick={() => change(field.key, Math.max(field.min ?? 0, Number(values[field.key]) - (field.step ?? 1)))}>−</button>
                  <b className="num">{Number(values[field.key])}</b>
                  <button className="tap" aria-label={`More ${field.label}`} onClick={() => change(field.key, Math.min(field.max ?? 100, Number(values[field.key]) + (field.step ?? 1)))}>+</button>
                </div>
              </div>
            );
          }
          // Any other kind the settings surface grows later gets a plain labelled row.
          return (
            <div key={field.key} className="field-row">
              <span className="grow">{field.label}</span>
              <b className="num">{String(field.value)}</b>
            </div>
          );
        })}
      </div>
      <button className="secondary-button tap" onClick={() => {
        // The visible group goes back to the engine's own defaults; the other groups keep their
        // current values, and the chart and the saved prefs follow in one step.
        const group = settingsFields(defaultSettings, theme).filter((field) => !tab || field.tab === tab);
        const next = { ...values, ...Object.fromEntries(group.map((field) => [field.key, field.value])) } as FieldValues;
        setValues(next);
        const applied = applySettingsFields(next, theme);
        chart?.setSettings(applied);
        prefs.set({ chartSettings: applied });
      }}>Reset the visible group</button>
    </Sheet>
  );
}
