import { useState } from 'react';
import { useStore } from '../../../src/lib/store';
import { prefs } from '../prefs';
import { customThemes, newThemeId, parseThemeJSON, removeCustomTheme, saveCustomTheme, themeJSON, type CustomThemeRecord } from '../custom-themes';
import { Segmented, SwitchRow } from './Controls';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

const selectThemes = (state: { themes: readonly CustomThemeRecord[] }) => state.themes;

const modeOptions = [
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
] as const;

// The two starting palettes, the chart package's own dark and light themes, so a new theme begins
// where TradingView's defaults do.
const darkDefaults = { up: '#089981', down: '#f23645', background: '#1c1c1e', grid: '#2a2a2d', text: '#b4b4b9', crosshair: '#8e8e93', border: '#3a3a3c' };
const lightDefaults = { up: '#089981', down: '#f23645', background: '#ffffff', grid: '#f0f3fa', text: '#131722', crosshair: '#9598a1', border: '#e0e3eb' };

interface Draft {
  readonly label: string;
  readonly mode: 'dark' | 'light';
  readonly up: string;
  readonly down: string;
  readonly background: string;
  readonly hasGradient: boolean;
  readonly gradient: string;
  readonly grid: string;
  readonly text: string;
  readonly crosshair: string;
  readonly border: string;
}

const blankDraft = (mode: 'dark' | 'light' = 'dark'): Draft => ({
  label: '', mode,
  up: darkDefaults.up, down: darkDefaults.down, background: darkDefaults.background,
  hasGradient: false, gradient: mode === 'light' ? '#f2f4f8' : '#2c2c2e',
  grid: darkDefaults.grid, text: darkDefaults.text, crosshair: darkDefaults.crosshair, border: darkDefaults.border,
});

const recordOf = (draft: Draft, id: string): CustomThemeRecord => ({
  id, label: draft.label.trim() || 'My theme', mode: draft.mode,
  up: draft.up, down: draft.down, background: draft.background,
  backgroundGradient: draft.hasGradient ? draft.gradient : null,
  grid: draft.grid, text: draft.text, crosshair: draft.crosshair, border: draft.border,
});

// The custom theme editor: a palette of the chart's own colours, a dark or light starting point,
// and save, delete, import and export. A saved theme colours every chart; the application keeps
// the built-in skin's surfaces, exactly as the desktop's custom themes do.
export function ThemeEditorSheet({ onClose }: { onClose: () => void }) {
  const themes = useStore(customThemes, selectThemes);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [imported, setImported] = useState('');
  const [notice, setNotice] = useState('');

  const patch = (next: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...next } : current));

  const startNew = () => {
    setEditingId(null);
    setDraft(blankDraft());
    setNotice('');
  };

  const startEdit = (record: CustomThemeRecord) => {
    setEditingId(record.id);
    setDraft({
      label: record.label, mode: record.mode, up: record.up, down: record.down, background: record.background,
      hasGradient: record.backgroundGradient !== null, gradient: record.backgroundGradient ?? (record.mode === 'light' ? '#f2f4f8' : '#2c2c2e'),
      grid: record.grid, text: record.text, crosshair: record.crosshair, border: record.border,
    });
    setNotice('');
  };

  // Switching the starting point replaces only the colours still sitting at the other mode's
  // default, so choices already made survive the flip.
  const pickMode = (mode: 'dark' | 'light') => {
    const current = draft;
    if (!current || current.mode === mode) return;
    const from = mode === 'light' ? darkDefaults : lightDefaults;
    const to = mode === 'light' ? lightDefaults : darkDefaults;
    const kept = <K extends keyof typeof to>(key: K) => current[key] === from[key] ? to[key] : current[key];
    patch({ mode, up: kept('up'), down: kept('down'), background: kept('background'), grid: kept('grid'), text: kept('text'), crosshair: kept('crosshair'), border: kept('border') });
  };

  const save = () => {
    if (!draft) return;
    const record = recordOf(draft, editingId ?? newThemeId(draft.label || 'My theme'));
    saveCustomTheme(record);
    setNotice(`Saved "${record.label}". Pick it under Settings → Chart themes to use it.`);
    setDraft(null);
    setEditingId(null);
  };

  const remove = () => {
    if (editingId) removeCustomTheme(editingId);
    setDraft(null);
    setEditingId(null);
  };

  const copyJson = () => {
    if (!draft) return;
    void navigator.clipboard.writeText(themeJSON(recordOf(draft, editingId ?? newThemeId(draft.label || 'My theme'))))
      .then(() => setNotice('Theme JSON copied to the clipboard.'))
      .catch(() => setNotice('The clipboard could not be reached.'));
  };

  const importTheme = () => {
    const record = parseThemeJSON(imported);
    if (!record) { setNotice('That is not a theme record. Paste the JSON a theme was exported with.'); return; }
    saveCustomTheme(record);
    setImported('');
    setNotice(`Imported "${record.label}".`);
  };

  const colourRow = (label: string, value: string, set: (value: string) => void) => (
    <div className="field-row">
      <span className="grow">{label}</span>
      <input className="color-well tap" type="color" aria-label={label} value={value} onChange={(event) => set(event.target.value)} />
    </div>
  );

  return (
    <Sheet title="Chart themes" isTall onClose={onClose}>
      {!draft && (
        <>
          <p className="account-lead">Your own chart palettes. Each keeps the chart's colours — up and down candles, background, grid and text — while the app keeps your built-in skin's surfaces.</p>
          <ul className="list card">
            {themes.length === 0 && <li><div className="list-row"><span className="grow">No custom themes yet. Make one below.</span></div></li>}
            {themes.map((record) => (
              <li key={record.id}>
                <div className="list-row">
                  <span className="theme-preview" style={{ background: record.background }}>
                    <i style={{ background: record.up }} /><i style={{ background: record.down }} /><i style={{ background: record.text }} />
                  </span>
                  <span className="grow"><b>{record.label}</b><small>{record.mode === 'light' ? 'Light' : 'Dark'} chart theme</small></span>
                  <button className="secondary-button tap" onClick={() => { prefs.set({ chartTheme: record.id }); setNotice(`"${record.label}" is now the chart's palette.`); }}>Use</button>
                  <button className="secondary-button tap" aria-label={`Edit ${record.label}`} onClick={() => startEdit(record)}><Icon name="pencil" size={15} /></button>
                  <button className="secondary-button tap" aria-label={`Delete ${record.label}`} onClick={() => removeCustomTheme(record.id)}><Icon name="trash" size={15} /></button>
                </div>
              </li>
            ))}
          </ul>
          <button className="btn is-primary tap" onClick={startNew}><Icon name="plus" size={16} /> New chart theme</button>
          <section className="sheet-section">
            <h3>Import a theme</h3>
            <label className="field-label">Paste a theme's JSON
              <textarea className="note-field is-area" rows={4} placeholder='{ "label": "My theme", "mode": "dark", ... }' value={imported} onChange={(event) => setImported(event.target.value)} />
            </label>
            <button className="secondary-button tap" disabled={!imported.trim()} onClick={importTheme}>Import</button>
          </section>
          {notice && <p className="notice is-quiet">{notice}</p>}
        </>
      )}

      {draft && (
        <>
          <div className="theme-preview is-wide" style={{ background: draft.background }}>
            <i style={{ background: draft.grid }} />
            <i style={{ background: draft.up }} /><i style={{ background: draft.down }} />
            <i style={{ background: draft.text }} /><i style={{ background: draft.crosshair }} />
          </div>
          <label className="field-label">Theme name
            <input className="note-field" value={draft.label} placeholder="Midnight teal" onChange={(event) => patch({ label: event.target.value })} />
          </label>
          <Segmented label="Starting point" value={draft.mode} options={modeOptions} onChange={pickMode} />
          <div className="group-card">
            {colourRow('Body up', draft.up, (up) => patch({ up }))}
            {colourRow('Body down', draft.down, (down) => patch({ down }))}
            {colourRow('Background', draft.background, (background) => patch({ background }))}
            <SwitchRow label="Gradient background" detail="The background fades to a second colour at the bottom." isOn={draft.hasGradient} onChange={(hasGradient) => patch({ hasGradient })} />
            {draft.hasGradient && colourRow('Gradient to', draft.gradient, (gradient) => patch({ gradient }))}
            {colourRow('Grid', draft.grid, (grid) => patch({ grid }))}
            {colourRow('Text', draft.text, (text) => patch({ text }))}
            {colourRow('Crosshair', draft.crosshair, (crosshair) => patch({ crosshair }))}
            {colourRow('Axis lines', draft.border, (border) => patch({ border }))}
          </div>
          <div className="account-actions">
            <button className="secondary-button tap" onClick={() => { setDraft(null); setEditingId(null); }}>Cancel</button>
            {editingId && <button className="danger-button tap" onClick={remove}><Icon name="trash" size={16} /> Delete</button>}
            <button className="btn is-primary tap" onClick={save}>Save theme</button>
          </div>
          <button className="text-button tap" onClick={copyJson}>Export as JSON</button>
          {notice && <p className="notice is-quiet">{notice}</p>}
        </>
      )}
    </Sheet>
  );
}
