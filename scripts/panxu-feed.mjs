import { createPublicKey, verify } from 'node:crypto';

const signingKey = createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519',
  x: Buffer.from('8717536da97c38e365edb9da2c73ce17384c49ef23b4fda9078eb23c3e96e30e', 'hex').toString('base64url') } });
const origin = 'https://panxu-dl.lumaliss.com/';

/** Only public, immutable package coordinates from a successful latest-release query. */
export function panxuFeed(payload, now = Date.now()) {
  const repository = 'heroliss/panxu';
  if (payload?.draft !== false || payload.prerelease !== false || !Array.isArray(payload.assets)) return null;
  const { tag_name, published_at } = payload;
  if (typeof tag_name !== 'string' || !/^v[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$/.test(tag_name)
      || typeof published_at !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(published_at)
      || !Number.isFinite(Date.parse(published_at)) || Date.parse(published_at) > now + 300_000) return null;
  const assets = [];
  for (const suffix of ['setup-x64.exe', 'win-x64.zip']) {
    const name = `PanXu-${tag_name.slice(1)}-${suffix}`;
    const matches = payload.assets.filter(asset => asset?.name === name);
    if (matches.length !== 1) return null;
    const { size, digest, browser_download_url, state } = matches[0];
    if (state !== 'uploaded' || !Number.isSafeInteger(size) || size < 1 || size > 256 * 1024 ** 2
        || typeof digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(digest)
        || browser_download_url !== `https://github.com/${repository}/releases/download/${tag_name}/${name}`) return null;
    assets.push({ name, size, digest, browser_download_url, state });
  }
  // Keep the timestamp of this fetch, never re-date an old or partial snapshot.
  return { schema: 1, repository, generated_at: Math.floor(now / 1000), draft: false, prerelease: false,
    tag_name, published_at, body: typeof payload.body === 'string' ? Array.from(payload.body).slice(0, 4096).join('') : '', assets };
}

/** Verify the signature against GitHub's exact metadata, never against URLs supplied by the mirror. */
export function confirmMirror(feed, signature, publicKey = signingKey) {
  if (!feed || typeof signature !== 'string' || !/^[0-9a-f]{128}$/.test(signature)) return false;
  const { generated_at, signature: previous, ...fields } = feed;
  const canonical = JSON.stringify(fields, (_name, value) => {
    if (value && !Array.isArray(value) && typeof value === 'object')
      return Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]]));
    return value;
  });
  return verify(null, Buffer.from('PanXu stable v1\n' + canonical), publicKey, Buffer.from(signature, 'hex'));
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
