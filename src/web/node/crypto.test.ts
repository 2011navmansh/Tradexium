import assert from 'node:assert/strict';
import * as node from 'node:crypto';
import test from 'node:test';
import * as zlib from 'node:zlib';
import * as shim from './crypto';
import * as shimZlib from './zlib';

const key = node.randomBytes(32);
const nonce = node.randomBytes(12);
const aad = Buffer.from('{"epoch":1,"purpose":"state"}');
const plaintext = Buffer.from('Tradexium sync record '.repeat(50));

function sealWith(crypto: typeof node | typeof shim, data: Buffer): Buffer {
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce).setAAD(aad);
  return Buffer.concat([cipher.update(data), cipher.final(), cipher.getAuthTag()]);
}

function openWith(crypto: typeof node | typeof shim, sealed: Buffer): Buffer {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce).setAAD(aad);
  decipher.setAuthTag(sealed.subarray(sealed.length - 16));
  return Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
}

test('AES-256-GCM seals exactly as Node does and opens what Node sealed', () => {
  const sealed = sealWith(shim, plaintext);
  assert.deepEqual(sealed, sealWith(node as never, plaintext));
  assert.deepEqual(openWith(node as never, sealed), plaintext);
  assert.deepEqual(openWith(shim, sealWith(node as never, plaintext)), plaintext);
});

test('AES-256-GCM refuses a changed tag, ciphertext or context', () => {
  const sealed = sealWith(shim, plaintext);
  const badTag = Buffer.from(sealed);
  badTag[badTag.length - 1] ^= 1;
  assert.throws(() => openWith(shim, badTag));
  const badText = Buffer.from(sealed);
  badText[0] ^= 1;
  assert.throws(() => openWith(shim, badText));
  const decipher = shim.createDecipheriv('aes-256-gcm', key, nonce).setAAD(Buffer.from('{"epoch":2}'));
  decipher.setAuthTag(sealed.subarray(sealed.length - 16));
  decipher.update(sealed.subarray(0, sealed.length - 16));
  assert.throws(() => decipher.final());
});

test('SHA-256, HMAC and HKDF match Node', () => {
  assert.equal(shim.createHash('sha256').update('a').update(Buffer.from('b')).digest('hex'), node.createHash('sha256').update('ab').digest('hex'));
  assert.deepEqual(shim.createHash('sha256').update(plaintext).digest(), node.createHash('sha256').update(plaintext).digest());
  assert.equal(shim.createHmac('sha256', 'tradexium-account-group').update('user').digest('hex'), node.createHmac('sha256', 'tradexium-account-group').update('user').digest('hex'));
  assert.equal(shim.createHmac('sha256', key).update('commits').digest('base64'), node.createHmac('sha256', key).update('commits').digest('base64'));
  assert.deepEqual(Buffer.from(shim.hkdfSync('sha256', key, Buffer.from('salt'), 'record|chart:1', 32)), Buffer.from(node.hkdfSync('sha256', key, Buffer.from('salt'), 'record|chart:1', 32)));
});

test('other algorithms and the desktop-only parts refuse plainly', () => {
  assert.throws(() => shim.createHash('md5'), /not available/);
  assert.throws(() => shim.createCipheriv('aes-128-cbc', key, nonce), /not available/);
  assert.throws(() => shim.scryptSync(), /desktop app/);
});

test('random values have the asked size and range', () => {
  assert.equal(shim.randomBytes(70_000).length, 70_000);
  assert.notDeepEqual(shim.randomBytes(16), shim.randomBytes(16));
  for (let index = 0; index < 500; index++) {
    const value = shim.randomInt(1, 8);
    assert.ok(Number.isInteger(value) && value >= 1 && value < 8);
  }
  assert.ok(shim.randomInt(2 ** 47) < 2 ** 47);
  assert.throws(() => shim.randomInt(5, 5), RangeError);
});

test('raw deflate reads Node output and Node reads its output', () => {
  const json = Buffer.from(JSON.stringify({ drawings: Array.from({ length: 200 }, (_, index) => ({ index, kind: 'trend' })) }));
  assert.deepEqual(zlib.inflateRawSync(shimZlib.deflateRawSync(json)), json);
  assert.deepEqual(shimZlib.inflateRawSync(zlib.deflateRawSync(json)), json);
});

test('raw inflate stops at the output limit and refuses a cut stream', () => {
  const bomb = zlib.deflateRawSync(Buffer.alloc(1024 * 1024));
  assert.throws(() => shimZlib.inflateRawSync(bomb, { maxOutputLength: 1024 }), RangeError);
  assert.equal(shimZlib.inflateRawSync(bomb, { maxOutputLength: 2 * 1024 * 1024 }).length, 1024 * 1024);
  const whole = zlib.deflateRawSync(Buffer.from('x'.repeat(5000) + Math.random()));
  assert.throws(() => shimZlib.inflateRawSync(whole.subarray(0, whole.length - 4)));
});

test('AES-256-CBC with a zero IV matches Node both ways, as the MT5 web transport uses it', () => {
  const zero = Buffer.alloc(16);
  const data = Buffer.from('mt5 command payload '.repeat(7));
  const seal = (crypto: typeof node | typeof shim) => { const cipher = crypto.createCipheriv('aes-256-cbc', key, zero); return Buffer.concat([cipher.update(data), cipher.final()]); };
  const open = (crypto: typeof node | typeof shim, sealed: Buffer) => { const decipher = crypto.createDecipheriv('aes-256-cbc', key, zero); return Buffer.concat([decipher.update(sealed), decipher.final()]); };
  const sealed = seal(shim);
  assert.deepEqual(sealed, seal(node as never));
  assert.equal(sealed.length % 16, 0);
  assert.deepEqual(open(shim, sealed), data);
  assert.deepEqual(open(shim, seal(node as never)), data);
  assert.throws(() => shim.createCipheriv('aes-128-cbc', Buffer.alloc(16), zero), /not available/);
});

test('unzip reads gzip and zlib streams that Node wrote, and stops at the output limit', () => {
  const json = Buffer.from(JSON.stringify({ symbols: Array.from({ length: 500 }, (_, index) => ({ index, name: `SYM${index}` })) }));
  for (const packed of [zlib.gzipSync(json), zlib.deflateSync(json)]) {
    assert.deepEqual(shimZlib.unzipSync(packed), json);
  }
  assert.deepEqual(shimZlib.unzipSync(zlib.gzipSync(json), { maxOutputLength: json.length }), json);
  assert.throws(() => shimZlib.unzipSync(zlib.gzipSync(Buffer.alloc(1024 * 1024)), { maxOutputLength: 4096 }), RangeError);
  const cut = zlib.gzipSync(json);
  assert.throws(() => shimZlib.unzipSync(cut.subarray(0, cut.length - 20)));
});

test('a large bomb stops long before it is inflated whole', () => {
  const bomb = zlib.deflateRawSync(Buffer.alloc(256 * 1024 * 1024), { level: 9 });
  const started = performance.now();
  assert.throws(() => shimZlib.inflateRawSync(bomb, { maxOutputLength: 1024 * 1024 }), RangeError);
  assert.ok(performance.now() - started < 500, 'inflated far past the limit before stopping');
});
