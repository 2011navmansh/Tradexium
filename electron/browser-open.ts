import { spawn } from 'node:child_process';
import { findBrowserWithHostCookie, type BrowserRoots, type DetectedBrowser } from './browser-select';

export interface BrowserOpenDeps {
  // Defaults to the cookie-store scan below, so a sign-in page opens where the user is signed in.
  readonly find?: (host: string, roots?: BrowserRoots) => DetectedBrowser | null;
  readonly launch?: (exe: string, args: readonly string[]) => Promise<void>;
}

function launch(exe: string, args: readonly string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, [...args], { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

// Opens a page in the installed browser whose profile has the most recent cookie for one of `hosts`,
// with that profile selected, so the site sees the user's existing sign-in. Cookie values are never
// read or copied: the browser's own profile keeps its session. A browser with none of these cookies,
// or no installed browser at all, falls back to the system's default browser.
export async function openInSignedInBrowser(
  url: string,
  hosts: readonly string[],
  fallback: (url: string) => Promise<void>,
  deps: BrowserOpenDeps = {},
  isNewWindow = false,
): Promise<void> {
  const find = deps.find ?? findBrowserWithHostCookie;
  const start = deps.launch ?? launch;
  let browser: DetectedBrowser | null = null;
  for (const host of hosts) {
    browser = find(host);
    if (browser) break;
  }
  if (!browser) return fallback(url);
  const profile = browser.profileDirectory ? [`--profile-directory=${browser.profileDirectory}`] : [];
  // A sign-in asked for as a pop-up opens in its own window; Firefox spells the flag differently.
  const window = isNewWindow ? [/firefox/i.test(browser.exe) ? '-new-window' : '--new-window'] : [];
  try { await start(browser.exe, [...profile, ...window, url]); }
  catch { await fallback(url); }
}
