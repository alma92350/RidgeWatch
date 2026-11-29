/**
 * Short text codes for QR codes and copy-paste (pairing codes, save transfer): deflate + base64url.
 * Falls back to uncompressed bytes where the browser has no CompressionStream; the mode letter says which.
 */
export const toB64Url = (bytes: Uint8Array): string => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const fromB64Url = (text: string): Uint8Array => {
  const b = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([data]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** `prefix` + 'z' (deflated) or 'r' (raw) + base64url of the text. */
export async function packText(prefix: string, text: string): Promise<string> {
  const raw = new TextEncoder().encode(text);
  const z = typeof CompressionStream !== 'undefined';
  return prefix + (z ? 'z' : 'r') + toB64Url(z ? await pipe(raw, new CompressionStream('deflate-raw')) : raw);
}

/** The text in a code made by `packText`, or null when it is not one (wrong prefix, damaged). */
export async function unpackText(prefix: string, code: string): Promise<string | null> {
  try {
    const c = code.replace(/\s+/g, '');
    if (!c.startsWith(prefix)) return null;
    const mode = c[prefix.length];
    if (mode !== 'z' && mode !== 'r') return null;
    const bytes = fromB64Url(c.slice(prefix.length + 1));
    return new TextDecoder('utf-8', { fatal: true }).decode(mode === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes);
  } catch {
    return null;
  }
}
