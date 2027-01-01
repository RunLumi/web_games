import { compressSync, decompressSync, strFromU8, strToU8 } from 'fflate';

export const MAX_LINK_STATE_BYTES = 8_192;
export const MAX_LINK_STATE_FRAGMENT_CHARS = 12_000;

const PREFIX = 'v1.';

function toBase64Url(bytes: Uint8Array) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new RangeError('Link state is malformed.');
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new RangeError('Link state is malformed.');
  }
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

/** Compress a small, public game challenge for a URL fragment. */
export function encodeLinkState(value: unknown) {
  const json = JSON.stringify(value);
  if (typeof json !== 'string') throw new TypeError('Link state must be JSON serializable.');
  const input = strToU8(json);
  if (input.length > MAX_LINK_STATE_BYTES) throw new RangeError('Link state is too large.');

  // Without `mtime: 0` the header holds the current second, and one game gives many links.
  const encoded = PREFIX + toBase64Url(compressSync(input, { level: 6, mtime: 0 }));
  if (encoded.length > MAX_LINK_STATE_FRAGMENT_CHARS) throw new RangeError('Link state is too large.');
  return encoded;
}

/** Look up an untrusted array index without string coercion, floats, or prototype keys. */
export function pickAt<T>(items: readonly T[], index: unknown): T | undefined {
  return typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < items.length
    ? items[index]
    : undefined;
}

/** Decode bounded, versioned URL state. Callers must validate the returned shape. */
export function decodeLinkState<T = unknown>(value: string): T {
  if (typeof value !== 'string' || value.length > MAX_LINK_STATE_FRAGMENT_CHARS) {
    throw new RangeError('Link state is too large or invalid.');
  }
  if (!value.startsWith(PREFIX)) throw new RangeError('Link state version is not supported.');

  const compressed = fromBase64Url(value.slice(PREFIX.length));
  if (compressed.length > MAX_LINK_STATE_FRAGMENT_CHARS)
    throw new RangeError('Link state is too large.');

  try {
    const output = decompressSync(compressed, { out: new Uint8Array(MAX_LINK_STATE_BYTES + 1) });
    if (output.length > MAX_LINK_STATE_BYTES) throw new RangeError('Link state is too large.');
    return JSON.parse(strFromU8(output)) as T;
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new RangeError('Link state is corrupt or invalid.');
  }
}
