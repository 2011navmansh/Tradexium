import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { EMBEDDED_ENDPOINTS_FILE, decodeEndpoints, encodeEndpoints, feedEndpointOf, shippedEndpoints } from './shipped-endpoints';

test('the embedded addresses round-trip and are not readable in the package', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'shipped-endpoints-'));
  try {
    const endpoints = { feed: feedEndpointOf('https://feed.example.net/', 'https://cdn.example.net') };
    const encoded = encodeEndpoints(endpoints);
    assert.equal(encoded.includes('example'), false);
    assert.equal(Buffer.from(encoded, 'base64').toString('latin1').includes('example'), false);
    const expected = { feed: { url: 'https://feed.example.net', filesUrl: 'https://cdn.example.net' } };
    assert.deepEqual(decodeEndpoints(encoded), expected);
    assert.deepEqual(shippedEndpoints({}, directory), {}, 'a build without addresses has no feed');
    await writeFile(join(directory, EMBEDDED_ENDPOINTS_FILE), encoded);
    assert.deepEqual(shippedEndpoints({}, directory), expected);
    assert.deepEqual(shippedEndpoints({ TRADEXIUM_FEED_URL: 'http://127.0.0.1:8787' }, directory), { feed: { url: 'http://127.0.0.1:8787' } }, 'development overrides the embedded feed');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('only https addresses are accepted, except on this computer', () => {
  assert.throws(() => feedEndpointOf('http://feed.example.net'), /https/);
  assert.equal(feedEndpointOf('http://localhost:8787').url, 'http://localhost:8787');
  assert.throws(() => decodeEndpoints(encodeEndpoints({ feed: { url: 'http://feed.example.net' } })), /https/);
});
