import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface DetectedBrowser {
  readonly exe: string;
  // Chromium profile passed as --profile-directory; Firefox opens its default profile.
  readonly profileDirectory?: string;
}

export interface BrowserRoots {
  readonly localAppData: string;
  readonly appData: string;
  readonly programFiles: readonly string[];
}

export function browserRoots(env: NodeJS.ProcessEnv = process.env): BrowserRoots {
  return {
    localAppData: env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'),
    appData: env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'),
    programFiles: [env.ProgramFiles, env['ProgramFiles(x86)']].filter((dir): dir is string => !!dir),
  };
}

interface Candidate extends DetectedBrowser {
  readonly activity: bigint;
}

const firstExisting = (paths: readonly string[]): string | undefined => paths.find((candidate) => existsSync(candidate));

// Chromium timestamps count microseconds from 1601, Firefox from 1970; `epochOffset` brings
// Chromium's onto the Unix epoch so activity compares across browsers.
const CHROMIUM_EPOCH_OFFSET = 11644473600000000n;

// A browser's cookie store is locked while it runs, so each read works on a copy. Only whether
// the host has a cookie, and when it was last used, is read here — never a cookie value. Times
// come back as text: Chromium's microsecond timestamps exceed Number.MAX_SAFE_INTEGER.
function latestActivity(file: string, query: string, host: string, epochOffset: bigint): bigint | null {
  let dir: string | undefined;
  let db: DatabaseSync | undefined;
  try {
    dir = mkdtempSync(path.join(os.tmpdir(), 'tradexium-browser-'));
    const copy = path.join(dir, 'cookies.db');
    copyFileSync(file, copy);
    db = new DatabaseSync(copy, { readOnly: true });
    const rows = db.prepare(query).all(host, `.${host}`) as Record<string, unknown>[];
    const values = rows.flatMap((row) => Object.values(row)).flatMap((value) => {
      if (typeof value !== 'string') return [];
      try { return [BigInt(value)]; } catch { return []; }
    });
    return values.length ? values.reduce((latest, value) => value > latest ? value : latest) - epochOffset : null;
  } catch {
    return null;
  } finally {
    db?.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
}

function chromiumProfiles(userData: string): { directory: string; file: string }[] {
  if (!existsSync(userData)) return [];
  return readdirSync(userData, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && (entry.name === 'Default' || /^Profile \d+$/.test(entry.name)))
    .flatMap((entry) => {
      const file = [path.join(userData, entry.name, 'Network', 'Cookies'), path.join(userData, entry.name, 'Cookies')]
        .find((candidate) => existsSync(candidate));
      return file ? [{ directory: entry.name, file }] : [];
    });
}

// The installed browser whose profile most recently used a cookie for `host`, so a site can be
// opened where the user is already signed in to it. Null when no installed browser has one.
export function findBrowserWithHostCookie(host: string, roots: BrowserRoots = browserRoots()): DetectedBrowser | null {
  const best: { current: Candidate | null } = { current: null };
  const consider = (candidate: Candidate) => {
    if (!best.current || candidate.activity > best.current.activity) best.current = candidate;
  };
  const chromium: { userData: string; exes: readonly string[] }[] = [
    {
      userData: path.join(roots.localAppData, 'BraveSoftware', 'Brave-Browser', 'User Data'),
      exes: [
        path.join(roots.localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
        ...roots.programFiles.map((dir) => path.join(dir, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')),
      ],
    },
    {
      userData: path.join(roots.localAppData, 'Google', 'Chrome', 'User Data'),
      exes: [
        path.join(roots.localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        ...roots.programFiles.map((dir) => path.join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe')),
      ],
    },
    {
      userData: path.join(roots.localAppData, 'Microsoft', 'Edge', 'User Data'),
      exes: [
        path.join(roots.localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        ...roots.programFiles.map((dir) => path.join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe')),
      ],
    },
  ];
  for (const browser of chromium) {
    const exe = firstExisting(browser.exes);
    if (!exe) continue;
    for (const profile of chromiumProfiles(browser.userData)) {
      const activity = latestActivity(profile.file, 'SELECT CAST(creation_utc AS TEXT), CAST(last_access_utc AS TEXT) FROM cookies WHERE host_key = ? OR host_key = ?', host, CHROMIUM_EPOCH_OFFSET);
      if (activity !== null) consider({ exe, profileDirectory: profile.directory, activity });
    }
  }
  const firefoxExe = firstExisting(roots.programFiles.map((dir) => path.join(dir, 'Mozilla Firefox', 'firefox.exe')));
  const profilesDir = path.join(roots.appData, 'Mozilla', 'Firefox', 'Profiles');
  if (firefoxExe && existsSync(profilesDir)) {
    for (const entry of readdirSync(profilesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const file = path.join(profilesDir, entry.name, 'cookies.sqlite');
      if (!existsSync(file)) continue;
      const activity = latestActivity(file, 'SELECT CAST(lastAccessed AS TEXT) FROM moz_cookies WHERE host = ? OR host = ?', host, 0n);
      if (activity !== null) consider({ exe: firefoxExe, activity });
    }
  }
  const found = best.current;
  return found ? (found.profileDirectory ? { exe: found.exe, profileDirectory: found.profileDirectory } : { exe: found.exe }) : null;
}
