import { Buffer } from 'buffer';
import { Gunzip, Inflate, Unzlib, deflateSync } from 'fflate';

// The browser build's node:zlib: raw deflate both ways, and the whole-stream unzip the MT5 client
// uses for the broker's compressed symbol list (gzip, zlib or raw deflate, as Node's unzipSync reads).

export function deflateRawSync(data: Uint8Array): Buffer {
  return Buffer.from(deflateSync(data));
}

// fflate inflates a whole push before reporting it, so the input goes in small slices: a slice can
// expand at most about a thousandfold, which keeps the overshoot past the limit bounded.
const SLICE = 16 * 1024;

export function inflateRawSync(data: Uint8Array, options: { readonly maxOutputLength?: number } = {}): Buffer {
  return inflateWith(Inflate, data, options.maxOutputLength);
}

function inflateWith(Stream: typeof Inflate | typeof Gunzip | typeof Unzlib, data: Uint8Array, maxOutputLength = Infinity): Buffer {
  const parts: Uint8Array[] = [];
  let size = 0;
  const stream = new Stream((chunk: Uint8Array) => {
    size += chunk.length;
    if (size > maxOutputLength) throw new RangeError('Cannot create a Buffer larger than maxOutputLength');
    parts.push(chunk);
  });
  for (let start = 0; start < data.length; start += SLICE) {
    const end = Math.min(start + SLICE, data.length);
    stream.push(data.subarray(start, end), end === data.length);
  }
  if (data.length === 0) stream.push(data, true);
  return Buffer.concat(parts);
}

// Node's zlib.unzipSync takes gzip or zlib-wrapped deflate and picks the one from the header.
export function unzipSync(data: Uint8Array, options: { readonly maxOutputLength?: number } = {}): Buffer {
  const isGzip = data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b;
  const isZlib = data.length >= 2 && (data[0] & 0x0f) === 8 && ((data[0] << 8) + data[1]) % 31 === 0;
  return inflateWith(isGzip ? Gunzip : isZlib ? Unzlib : Inflate, data, options.maxOutputLength);
}
