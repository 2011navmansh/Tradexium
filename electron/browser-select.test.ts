import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { findBrowserWithHostCookie, type BrowserRoots } from './browser-select';

async function roots(): Promise<{ roots: BrowserRoots; cleanup: () => void }> {
  const base = path.join(os.tmpdir(), `tradexium-browser-select-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const roots: BrowserRoots = {
    localAppData: path.join(base, 'Local'),
    appData: path.join(base, 'Roaming'),
    programFiles: [path.join(base, 'Program Files')],
  };
  const chromiumCookies = (browserDir: string, profile: string, activity: bigint | null) => {
    const exeDir = path.join(roots.programFiles[0], browserDir, 'Application');
    mkdirSync(exeDir, { recursive: true });
    writeFileSync(path.join(exeDir, browserDir === 'BraveSoftware\\Brave-Browser' ? 'brave.exe' : 'chrome.exe'), '');
    const dir = path.join(roots.localAppData, browserDir, 'User Data', profile, 'Network');
    mkdirSync(dir, { recursive: true });
    const db = new DatabaseSync(path.join(dir, 'Cookies'));
    db.exec('CREATE TABLE cookies (host_key TEXT, creation_utc INTEGER, last_access_utc INTEGER)');
    const insert = db.prepare('INSERT INTO cookies VALUES (?, ?, ?)');
    if (activity !== null) insert.run('trading.example', activity, activity);
    else insert.run('example.com', 1, 1);
    db.close();
  };
  // Chromium-epoch microseconds (from 1601) for Unix-microsecond times 1_700e12 and 1_710e12;
  // Firefox's lastAccessed counts from 1970, so these also prove the epochs are normalised
  // before browsers are compared.
  chromiumCookies('BraveSoftware\\Brave-Browser', 'Default', 13344473600000000n);
  chromiumCookies('Google\\Chrome', 'Profile 1', 13354473600000000n);
  const firefoxDir = path.join(roots.appData, 'Mozilla', 'Firefox', 'Profiles', 'abc.default-release');
  mkdirSync(path.join(roots.programFiles[0], 'Mozilla Firefox'), { recursive: true });
  writeFileSync(path.join(roots.programFiles[0], 'Mozilla Firefox', 'firefox.exe'), '');
  mkdirSync(firefoxDir, { recursive: true });
  const firefox = new DatabaseSync(path.join(firefoxDir, 'cookies.sqlite'));
  firefox.exec('CREATE TABLE moz_cookies (host TEXT, lastAccessed INTEGER)');
  firefox.prepare('INSERT INTO moz_cookies VALUES (?, ?)').run('.trading.example', 1720000000000000n);
  firefox.close();
  return { roots, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

test('the browser with the most recent host cookie is selected, with its Chromium profile', async () => {
  const { roots: found, cleanup } = await roots();
  try {
    assert.deepEqual(findBrowserWithHostCookie('trading.example', found), {
      exe: path.join(found.programFiles[0], 'Mozilla Firefox', 'firefox.exe'),
    });
  } finally {
    cleanup();
  }
});

test('without a Firefox cookie the most recent Chromium profile is selected', async () => {
  const { roots: found, cleanup } = await roots();
  try {
    rmSync(path.join(found.appData, 'Mozilla', 'Firefox', 'Profiles', 'abc.default-release', 'cookies.sqlite'));
    assert.deepEqual(findBrowserWithHostCookie('trading.example', found), {
      exe: path.join(found.programFiles[0], 'Google', 'Chrome', 'Application', 'chrome.exe'),
      profileDirectory: 'Profile 1',
    });
    assert.equal(findBrowserWithHostCookie('absent.example', found), null);
  } finally {
    cleanup();
  }
});
