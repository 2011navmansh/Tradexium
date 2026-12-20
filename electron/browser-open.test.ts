import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openInSignedInBrowser } from './browser-open';

const url = 'https://accounts.example.com/oauth2/google?project=p';

test('a Google sign-in opens as a window in the browser profile that has the cookie', async () => {
  const launched: { exe: string; args: readonly string[] }[] = [];
  await openInSignedInBrowser(url, ['google.com', 'accounts.google.com'], async () => { assert.fail('used the fallback'); }, {
    find: (host) => host === 'google.com' ? { exe: 'C:\\brave.exe', profileDirectory: 'Profile 2' } : null,
    launch: async (exe, args) => { launched.push({ exe, args }); },
  }, true);
  assert.deepEqual(launched, [{ exe: 'C:\\brave.exe', args: ['--profile-directory=Profile 2', '--new-window', url] }]);
});

test('a Firefox profile uses Firefox’s own window flag', async () => {
  const launched: { exe: string; args: readonly string[] }[] = [];
  await openInSignedInBrowser(url, ['google.com'], async () => { assert.fail('used the fallback'); }, {
    find: () => ({ exe: 'C:\\firefox.exe' }),
    launch: async (exe, args) => { launched.push({ exe, args }); },
  }, true);
  assert.deepEqual(launched, [{ exe: 'C:\\firefox.exe', args: ['-new-window', url] }]);
});

test('no cookie anywhere opens the page in the default browser', async () => {
  const opened: string[] = [];
  await openInSignedInBrowser(url, ['google.com', 'accounts.google.com'], async (page) => { opened.push(page); }, {
    find: () => null,
    launch: async () => { assert.fail('launched a browser'); },
  }, true);
  assert.deepEqual(opened, [url]);
});

test('a browser that cannot be launched falls back to the default browser', async () => {
  const opened: string[] = [];
  await openInSignedInBrowser(url, ['google.com'], async (page) => { opened.push(page); }, {
    find: () => ({ exe: 'C:\\brave.exe' }),
    launch: async () => { throw new Error('not installed'); },
  }, true);
  assert.deepEqual(opened, [url]);
});
