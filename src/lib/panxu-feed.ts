/** Public key pinned independently of both the downloaded file and the mirror. */
export const PANXU_PUBLIC_KEY = '8717536da97c38e365edb9da2c73ce17384c49ef23b4fda9078eb23c3e96e30e';

export interface PanxuAsset {
  name: string;
  size: number;
  digest: string;
  browser_download_url: string;
  state: 'uploaded';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Only public, immutable package coordinates from a successful latest-release query. */
export function panxuFeed(payload: unknown, now = Date.now()) {
  const repository = 'heroliss/panxu';
  if (!isRecord(payload) || payload.draft !== false || payload.prerelease !== false || !Array.isArray(payload.assets)) return null;
  const { tag_name, published_at } = payload;
  if (typeof tag_name !== 'string' || !/^v[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$/.test(tag_name)
      || typeof published_at !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(published_at)
      || !Number.isFinite(Date.parse(published_at)) || Date.parse(published_at) > now + 300_000) return null;
  const assets: PanxuAsset[] = [];
  for (const suffix of ['setup-x64.exe', 'win-x64.zip']) {
    const name = `PanXu-${tag_name.slice(1)}-${suffix}`;
    const matches = payload.assets.filter(asset => asset?.name === name);
    if (matches.length !== 1) return null;
    const { size, digest, browser_download_url, state } = matches[0];
    if (typeof size !== 'number' || state !== 'uploaded' || !Number.isSafeInteger(size) || size < 1 || size > 256 * 1024 ** 2
        || typeof digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(digest)
        || browser_download_url !== `https://github.com/${repository}/releases/download/${tag_name}/${name}`) return null;
    assets.push({ name, size, digest, browser_download_url, state });
  }
  // Keep the timestamp of this fetch, never re-date an old or partial snapshot.
  return { schema: 1 as const, repository, generated_at: Math.floor(now / 1000), draft: false, prerelease: false,
    tag_name, published_at, body: typeof payload.body === 'string' ? Array.from(payload.body).slice(0, 4096).join('') : '', assets };
}

type PanxuFeed = NonNullable<ReturnType<typeof panxuFeed>>;

/** Match panxu.updater.stable_bytes. The site's refresh time is not part of the release. */
export function signingBytes(feed: PanxuFeed & { signature?: string }) {
  const { generated_at, signature, ...fields } = feed;
  const canonical = JSON.stringify(fields, (_name, value) => {
    if (value && !Array.isArray(value) && typeof value === 'object')
      return Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]]));
    return value;
  });
  return new TextEncoder().encode('PanXu stable v1\n' + canonical);
}

function bytes(hex: string) {
  return Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16));
}

/** Verify only a complete release. Return a new, canonical object, never the raw response. */
export async function verifyPanxuFeed(input: unknown, now = Date.now()): Promise<PanxuFeed | null> {
  if (!isRecord(input) || input.repository !== 'heroliss/panxu' || input.schema !== 1
      || !Array.isArray(input.assets) || input.assets.length !== 2
      || typeof input.signature !== 'string' || !/^[0-9a-f]{128}$/.test(input.signature)) return null;
  const feed = panxuFeed(input, now);
  if (!feed) return null;
  try {
    const key = await crypto.subtle.importKey('raw', bytes(PANXU_PUBLIC_KEY), 'Ed25519', false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, bytes(input.signature), signingBytes(feed)) ? feed : null;
  } catch {
    // No Web Crypto or Ed25519 support. Never label an unverified file or mirror as verified.
    return null;
  }
}

/** A signed older release can be replayed with a refreshed site timestamp. */
export function atLeastDisplayedVersion(candidate: string, displayed: string) {
  const version = /^v\d{1,6}\.\d{1,6}\.\d{1,6}$/;
  if (!version.test(displayed)) return true; // No numbered build-time snapshot.
  if (!version.test(candidate)) return false;
  const a = candidate.slice(1).split('.').map(Number);
  const b = displayed.slice(1).split('.').map(Number);
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

/** Work only on a user-selected file in memory. Do not read mismatched types or lengths. */
export async function checkPanxuFile(file: File, assets: readonly PanxuAsset[]) {
  const type = /\.(exe|zip)$/i.exec(file.name)?.[1].toLowerCase();
  if (!type) return { status: 'type' } as const;
  const asset = assets.find(item => item.name.endsWith('.' + type));
  if (!asset || file.size !== asset.size || file.size < 1 || file.size > 256 * 1024 ** 2)
    return { status: 'size' } as const;
  try {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength !== asset.size) return { status: 'size' } as const;
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    if ('sha256:' + hex !== asset.digest) return { status: 'digest' } as const;
    return { status: 'match', type, hex } as const;
  } catch {
    return { status: 'unreadable' } as const;
  }
}
