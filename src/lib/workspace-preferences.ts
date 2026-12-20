import { restoreSettings } from '@meridian/charts/settings';
import { drawingSyncs } from './chart-layouts';
import { presetName } from './presets';
import { replayModes, replaySpeeds } from './replay-model';
import { restoreLook } from './look';
import type { WorkspaceState } from './workspace';

export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };

type JsonObject = { readonly [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject => value !== null && typeof value === 'object' && !Array.isArray(value);

function fail(message: string): never {
  throw new Error(message);
}

// Profile names are their ids, so they must already be valid names.
function presetId(id: string): string {
  const isValid = (() => { try { return presetName(id) === id; } catch { return false; } })();
  return isValid ? id : fail(`"${id}" is not a valid name.`);
}

const workspacePreferenceChecks: Readonly<Record<string, (value: Json) => boolean>> = {
  theme: (value) => typeof value === 'string' && !!value,
  look: (value) => isObject(value),
  drawingSync: (value) => drawingSyncs.some((candidate) => candidate.key === value),
  isCrosshairSyncedByDefault: (value) => typeof value === 'boolean',
  replayMode: (value) => replayModes.some((candidate) => candidate.key === value),
  replaySpeed: (value) => replaySpeeds.some((candidate) => candidate.key === value),
  defaultChartSettings: (value) => value === null || isObject(value),
  defaultChartTheme: (value) => value === null || typeof value === 'string',
  activeProfile: (value) => typeof value === 'string' && (() => { try { return presetId(value) === value; } catch { return false; } })(),
};

// Fields a newer build added are left alone; the known ones must hold valid values.
export function checkWorkspacePreferences(value: Json): void {
  if (!isObject(value)) fail('Preferences must be an object.');
  for (const [key, field] of Object.entries(value)) if (workspacePreferenceChecks[key] && !workspacePreferenceChecks[key](field)) fail(`The ${key} preference is invalid.`);
}

function applyWorkspacePreferences(state: WorkspaceState, value: JsonObject): Partial<WorkspaceState> {
  const patch: Partial<WorkspaceState> = {};
  const known = (key: string) => key in value && !!workspacePreferenceChecks[key];
  if (known('theme')) patch.theme = value.theme as string;
  if (known('look')) patch.look = restoreLook(value.look);
  if (known('drawingSync')) patch.drawingSync = value.drawingSync as WorkspaceState['drawingSync'];
  if (known('isCrosshairSyncedByDefault')) patch.isCrosshairSyncedByDefault = value.isCrosshairSyncedByDefault as boolean;
  if (known('replayMode')) patch.replayMode = value.replayMode as WorkspaceState['replayMode'];
  if (known('replaySpeed')) patch.replaySpeed = value.replaySpeed as WorkspaceState['replaySpeed'];
  if (known('defaultChartSettings')) patch.defaultChartSettings = value.defaultChartSettings === null ? undefined : restoreSettings(value.defaultChartSettings);
  if (known('defaultChartTheme')) patch.defaultChartTheme = value.defaultChartTheme === null ? undefined : value.defaultChartTheme as string;
  if (known('activeProfile') && state.profiles.some((profile) => profile.name === value.activeProfile)) patch.activeProfile = value.activeProfile as string;
  return patch;
}

export function applyPreferencesChange(state: WorkspaceState, value: Json): Partial<WorkspaceState> {
  checkWorkspacePreferences(value);
  return applyWorkspacePreferences(state, value as JsonObject);
}
