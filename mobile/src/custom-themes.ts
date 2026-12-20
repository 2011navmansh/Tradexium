import { createTheme, meridianDark, meridianLight, registerTheme, type MeridianMode, type ThemePatch } from '@meridian/charts/themes';
import { Store } from '../../src/lib/store';

// Chart themes the person made on the phone. Each keeps the chart's own colours; the rest of the
// application uses the built-in theme of the same brightness, exactly as the desktop's custom
// themes do. Nothing here reads a workspace or a session: the records stand alone in storage.

const KEY = 'tradexium.mobile.custom-themes.v1';

export interface CustomThemeRecord {
  readonly id: string;
  readonly label: string;
  readonly mode: MeridianMode;
  readonly up: string;
  readonly down: string;
  readonly background: string;
  readonly backgroundGradient: string | null;
  readonly grid: string;
  readonly text: string;
  readonly crosshair: string;
  readonly border: string;
}

const isColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

function recordOf(value: unknown): CustomThemeRecord | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<Record<keyof CustomThemeRecord, unknown>>;
  if (typeof item.id !== 'string' || !item.id || typeof item.label !== 'string' || !item.label) return null;
  if (item.mode !== 'dark' && item.mode !== 'light') return null;
  if (!isColour(item.up) || !isColour(item.down) || !isColour(item.background) || !isColour(item.grid) || !isColour(item.text) || !isColour(item.crosshair) || !isColour(item.border)) return null;
  if (item.backgroundGradient !== null && !isColour(item.backgroundGradient)) return null;
  return {
    id: item.id, label: item.label, mode: item.mode, up: item.up, down: item.down, background: item.background,
    backgroundGradient: item.backgroundGradient ?? null, grid: item.grid, text: item.text, crosshair: item.crosshair, border: item.border,
  };
}

function load(): CustomThemeRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.map(recordOf).filter((record): record is CustomThemeRecord => !!record) : [];
  } catch {
    return [];
  }
}

export const customThemes = new Store<{ themes: readonly CustomThemeRecord[] }>({ themes: load() });

customThemes.subscribe(() => {
  try { localStorage.setItem(KEY, JSON.stringify(customThemes.get().themes)); } catch {
    // Storage full or blocked: the themes still work for this run.
  }
});

export function patchOf(record: CustomThemeRecord): ThemePatch {
  return {
    id: record.id,
    label: record.label,
    mode: record.mode,
    chart: {
      up: record.up,
      down: record.down,
      background: record.background,
      ...(record.backgroundGradient ? { backgroundGradient: record.backgroundGradient } : {}),
      grid: record.grid,
      text: record.text,
      crosshair: record.crosshair,
      border: record.border,
    },
  };
}

function register(record: CustomThemeRecord): void {
  registerTheme(createTheme(record.mode === 'light' ? meridianLight : meridianDark, patchOf(record)));
}

customThemes.get().themes.forEach(register);

export function newThemeId(label: string): string {
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'theme';
  return `custom-${slug}-${Date.now().toString(36)}`;
}

// Saves a record and registers its theme, so the chart can pick it up right away.
export function saveCustomTheme(record: CustomThemeRecord): CustomThemeRecord {
  register(record);
  customThemes.set((state) => ({ themes: [...state.themes.filter((item) => item.id !== record.id), record] }));
  return record;
}

export function removeCustomTheme(id: string): void {
  customThemes.set((state) => ({ themes: state.themes.filter((item) => item.id !== id) }));
}

export function themeJSON(record: CustomThemeRecord): string {
  return JSON.stringify({
    id: record.id, label: record.label, mode: record.mode, up: record.up, down: record.down, background: record.background,
    backgroundGradient: record.backgroundGradient, grid: record.grid, text: record.text, crosshair: record.crosshair, border: record.border,
  }, null, 2);
}

// A pasted theme record; null when it is not one of ours.
export function parseThemeJSON(text: string): CustomThemeRecord | null {
  try {
    return recordOf(JSON.parse(text));
  } catch {
    return null;
  }
}
