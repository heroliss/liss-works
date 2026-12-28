import { createPublicKey, verify } from 'node:crypto';

import { PANXU_PUBLIC_KEY, signingBytes } from '../src/lib/panxu-feed.ts';
export { panxuFeed } from '../src/lib/panxu-feed.ts';

const signingKey = createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519',
  x: Buffer.from(PANXU_PUBLIC_KEY, 'hex').toString('base64url') } });
const origin = 'https://panxu-dl.lumaliss.com/';

/** Verify the signature against GitHub's exact metadata, never against URLs supplied by the mirror. */
export function confirmMirror(feed, signature, publicKey = signingKey) {
  if (!feed || typeof signature !== 'string' || !/^[0-9a-f]{128}$/.test(signature)) return false;
  return verify(null, signingBytes(feed), publicKey, Buffer.from(signature, 'hex'));
}

export async function mirrorSignature(feed, request = fetch, publicKey = signingKey) {
  const options = () => ({ redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(8000) });
  try {
    const r = await request(origin + 'stable.json', options());
    if (!r.ok || Number(r.headers.get('content-length')) > 65536) return '';
    const { signature } = await r.json();
    if (!confirmMirror(feed, signature, publicKey)) return '';
    for (const asset of feed.assets) {
      const response = await request(origin + asset.name, { ...options(), method: 'HEAD' });
      if (!response.ok || Number(response.headers.get('content-length')) !== asset.size) return '';
    }
    return signature;
  } catch {
    return '';
  }
}
