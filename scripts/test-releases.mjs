import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { panxuFeed, confirmMirror, mirrorSignature } from './panxu-feed.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { atLeastDisplayedVersion, checkPanxuFile, verifyPanxuFeed } from '../src/lib/panxu-feed.ts';
import { projects } from '../src/data/projects.ts';
import { createReleaseResolver, formatReleaseSize, latestReleaseUrl, packageUrl, parseLatestRelease } from '../src/lib/github-release.ts';

function projectDownload(repository) {
  const config = projects.find((project) => project.download?.repository === repository)?.download;
  assert.ok(config, `The real project configuration must include ${repository}`);
  return config;
}
const outpost = projectDownload('heroliss/Outpost');
const opengl = projectDownload('heroliss/LearnOpengl');
const aoe = projectDownload('heroliss/aoe4-flow');
const panxu = projectDownload('heroliss/panxu');

function asset(config = outpost, name = 'Outpost-Windows-x64.zip', size = 80_438_371, version = 'v2026.10.24', extra = {}) {
  return { name, state: 'uploaded', size, browser_download_url: `https://github.com/${config.repository}/releases/download/${encodeURIComponent(version)}/${encodeURIComponent(name)}`, ...extra };
}
function payload(assets = [asset()], extra = {}) {
  return { draft: false, prerelease: false, tag_name: 'v2026.10.24', assets, ...extra };
}
function response(value, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => value };
}
function memoryStorage() {
  const values = new Map();
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('latest formal release determines the direct URL, version and size together', () => {
  const release = parseLatestRelease(payload(), outpost);
  assert.equal(release.version, 'v2026.10.24');
  assert.equal(release.sizeLabel, '76.7 MiB');
  assert.equal(release.size, 80_438_371);
  assert.equal(release.url, asset().browser_download_url);
  assert.equal(release.releaseUrl, 'https://github.com/heroliss/Outpost/releases/tag/v2026.10.24');
  const next = parseLatestRelease(payload([asset(outpost, 'Outpost-Windows-x64.zip', 104_857_600, 'v2027.1')], { tag_name: 'v2027.1' }), outpost);
  assert.equal(next.version, 'v2027.1');
  assert.equal(next.sizeLabel, '100 MiB');
  assert.match(next.url, /v2027\.1\//);
});

test('project patterns support both stable and versioned Windows filenames', () => {
  for (const [config, names] of [
    [outpost, ['Outpost-Windows-x64.zip', 'Outpost-2027.1-Windows-x64.zip', 'Outpost-v2027.1-win-x64.zip']],
    [opengl, ['LearnOpenGL-win-x64.zip', 'LearnOpenGL-2026.10.24-win-x64.zip', 'LearnOpenGL-v2027.1-windows-x64.zip']],
    [aoe, ['AoE4-Flow-v3.3.0-Windows-x64.zip', 'AoE4-Flow-v4.0.0-Windows-x64.zip']],
  ]) for (const name of names) assert.ok(parseLatestRelease(payload([asset(config, name)]), config), name);
});

test('restored desktop projects follow versioned formal packages with version and size together', () => {
  for (const [repository, stem] of [
    ['heroliss/qt-labs', 'Liss-QtLabs'],
    ['heroliss/text-lab', 'Liss-TextLab'],
    ['heroliss/systems-lab', 'SystemsLab'],
    ['heroliss/nex', 'Liss-NEX'],
    ['heroliss/liss-blocks', 'Liss-Blocks'],
    ['heroliss/panxu', 'PanXu'],
  ]) {
    const config = projectDownload(repository);
    for (const [version, size] of [['v1.0.0', 52_000_001], ['v2.4.0', 61_000_003]]) {
      const name = `${stem}-${version.slice(1)}-win-x64.zip`;
      const release = parseLatestRelease(payload([asset(config, name, size, version)], { tag_name: version }), config);
      assert.ok(release, name);
      assert.equal(release.version, version);
      assert.equal(release.size, size);
      assert.equal(release.url, asset(config, name, size, version).browser_download_url);
      for (const invalid of [`${name}.sha256`, `${stem}-2.4.0-linux-x64.zip`, `${stem}-2.4.0-win-arm64.zip`]) {
        assert.equal(parseLatestRelease(payload([asset(config, invalid, size, version)], { tag_name: version }), config), null, invalid);
      }
    }
  }
});

test('PanXu selects a unique installer and portable package from the same formal release', () => {
  const tag_name = 'v3.1.0';
  const upload = (name, version = tag_name) => asset(panxu, name, 19 * 1024 ** 2, version);
  const zip = upload('PanXu-3.1.0-win-x64.zip');
  const setup = upload('PanXu-3.1.0-setup-x64.exe');
  const parse = (...assets) => parseLatestRelease(payload(assets, { tag_name }), panxu);
  const release = parse(setup, upload('PanXu-3.1.0-SHA256SUMS.txt'), zip);
  assert.equal(release.url, zip.browser_download_url);
  assert.equal(release.installer.url, setup.browser_download_url);
  assert.equal(release.installer.sizeLabel, '19 MiB');
  assert.equal(release.releaseUrl, 'https://github.com/heroliss/panxu/releases/tag/v3.1.0');
  assert.equal(parse(setup), null);
  assert.equal(parse(upload('PanXu-3.0.0-win-x64.zip'), setup), null);
  for (const retired of ['PanXu-win-x64.zip', 'PanXu-v3.1.0-win-x64.zip', 'PanXu-3.1.0-Windows-x64.zip']) {
    assert.equal(parse(upload(retired), setup), null);
    assert.equal(parse(zip, upload(retired), setup).url, zip.browser_download_url);
  }
  assert.equal(parse(zip, upload('PanXu-v3.1.0-setup-x64.exe')).installer, undefined);
  assert.equal(parseLatestRelease(payload([zip, setup], { tag_name, prerelease: true }), panxu), null);
  for (const other of [
    [], [setup, setup], [upload('PanXu-3.0.0-setup-x64.exe')],
    [upload(setup.name, 'v3.0.0')], [upload('PanXu-3.1.0-setup-arm64.exe')],
    [{ ...setup, state: 'new' }], [{ ...setup, size: 0 }],
    [{ ...setup, browser_download_url: setup.browser_download_url.replace('heroliss', 'other') }],
  ]) {
    const portable = parse(zip, ...other);
    assert.equal(portable.url, zip.browser_download_url);
    assert.equal(portable.installer, undefined);
  }
  for (const installerPattern of ['setup', '^[$']) assert.equal(latestReleaseUrl({ ...panxu, installerPattern }), '');
});

test('both PanXu links share one fetch and are checked again when read from storage', async () => {
  const storage = memoryStorage();
  const zip = asset(panxu, 'PanXu-2026.10.24-win-x64.zip');
  const setup = asset(panxu, 'PanXu-2026.10.24-setup-x64.exe');
  let calls = 0;
  let now = 100;
  const resolve = createReleaseResolver({ storage, now: () => now, fetch: async () => {
    calls++;
    return response(now === 100 ? payload([zip, setup]) : payload([asset(panxu, 'PanXu-4.1.0-win-x64.zip', 5000, 'v4.1.0')], { tag_name: 'v4.1.0' }));
  } });
  const [a, b] = await Promise.all([resolve(panxu), resolve(panxu)]);
  assert.deepEqual(a, b);
  assert.equal(a.installer.url, setup.browser_download_url);
  assert.deepEqual(a, await resolve(panxu));
  assert.equal(calls, 1);
  const [key, value] = [...storage.values][0];
  const entry = JSON.parse(value);
  entry.release.installer.url = setup.browser_download_url.replace('github.com', 'example.invalid');
  storage.setItem(key, JSON.stringify(entry));
  assert.equal((await resolve(panxu)).installer, undefined);
  now += 600_000;
  const next = await resolve(panxu);
  assert.equal(next.version, 'v4.1.0');
  assert.equal(next.installer, undefined);
  assert.equal(calls, 2);
});

test('drafts, prereleases and incomplete release metadata are rejected', () => {
  for (const extra of [{ draft: true }, { prerelease: true }, { draft: undefined }, { prerelease: undefined }, { tag_name: '' }, { tag_name: '\nmalformed' }]) {
    assert.equal(parseLatestRelease(payload(undefined, extra), outpost), null);
  }
});

test('checksums, source archives, non-Windows builds and pending uploads are excluded', () => {
  const names = ['Outpost-Windows-x64.zip.sha256', 'Source-code.zip', 'Outpost-linux-x64.zip', 'Outpost-WebGL.zip'];
  const invalid = names.map((name) => asset(outpost, name));
  invalid.push(asset(outpost, undefined, undefined, undefined, { state: 'new' }));
  const good = asset();
  assert.equal(parseLatestRelease(payload([...invalid, good]), outpost)?.url, good.browser_download_url);
  assert.equal(parseLatestRelease(payload(invalid), outpost), null);
});

test('empty, fractional and invalid asset sizes are rejected', () => {
  for (const size of [0, -1, 0.5, NaN, Infinity, '80438371', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(parseLatestRelease(payload([asset(outpost, undefined, size)]), outpost), null);
  }
});

test('multiple matching Windows packages are treated as ambiguous', () => {
  assert.equal(parseLatestRelease(payload([asset(), asset(outpost, 'Outpost-2027.1-Windows-x64.zip')]), outpost), null);
});

test('direct downloads must belong to the exact repository, release tag and filename', () => {
  const good = asset();
  for (const url of [
    good.browser_download_url.replace('https:', 'http:'),
    good.browser_download_url.replace('github.com', 'github.com.evil.test'),
    good.browser_download_url.replace('github.com', 'github.com@evil.test'),
    good.browser_download_url.replace('/Outpost/', '/OtherRepo/'),
    good.browser_download_url.replace('/v2026.10.24/', '/v2025/'),
    `${good.browser_download_url}?redirect=https://evil.test`,
    `${good.browser_download_url}#fragment`,
    good.browser_download_url.replace('Outpost-Windows-x64.zip', 'different.zip'),
  ]) assert.equal(parseLatestRelease(payload([{ ...good, browser_download_url: url }]), outpost), null, url);
});

test('invalid repository identifiers and unanchored or broken filename patterns are rejected', () => {
  for (const config of [
    { ...outpost, repository: 'heroliss/Outpost/extra' },
    { ...outpost, repository: '../Outpost' },
    { ...outpost, repository: 'https://github.com/heroliss/Outpost' },
    { ...outpost, assetPattern: '.*zip' },
    { ...outpost, assetPattern: '^[$' },
  ]) {
    assert.equal(parseLatestRelease(payload(), config), null);
    assert.equal(latestReleaseUrl(config), '');
  }
  assert.equal(latestReleaseUrl(outpost), 'https://github.com/heroliss/Outpost/releases/latest');
});

test('size labels cover small downloads and GiB without locale-specific separators', () => {
  assert.equal(formatReleaseSize(1), '1 B');
  assert.equal(formatReleaseSize(1536), '1.5 KiB');
  assert.equal(formatReleaseSize(1024 ** 3), '1 GiB');
  assert.equal(formatReleaseSize(0), '');
});

test('the anonymous API request omits credentials and accepts GitHub JSON', async () => {
  let captured;
  const resolve = createReleaseResolver({ storage: null, fetch: async (...args) => { captured = args; return response(payload()); } });
  assert.ok(await resolve(outpost));
  assert.equal(captured[0], 'https://api.github.com/repos/heroliss/Outpost/releases/latest');
  assert.equal(captured[1].credentials, 'omit');
  assert.equal(captured[1].headers.Accept, 'application/vnd.github+json');
  assert.equal(captured[1].headers['X-GitHub-Api-Version'], '2026-03-10');
  assert.ok(captured[1].signal instanceof AbortSignal);
});

test('network, 429, 404, bad JSON and missing Windows assets return null for the UI fallback', async () => {
  for (const fetch of [
    async () => { throw new Error('offline'); },
    async () => response({}, 429),
    async () => response({}, 404),
    async () => ({ ok: true, json: async () => { throw new Error('invalid JSON'); } }),
    async () => response(payload([])),
  ]) {
    const resolve = createReleaseResolver({ storage: null, fetch });
    assert.equal(await resolve(outpost), null);
  }
});

test('a stalled request times out even when the fetch implementation ignores cancellation', async () => {
  let signal;
  const resolve = createReleaseResolver({ storage: null, timeoutMs: 10, fetch: async (_url, options) => {
    signal = options.signal;
    return new Promise(() => {});
  } });
  assert.equal(await resolve(outpost), null);
  assert.equal(signal.aborted, true);
});

test('same repository and pattern share an in-flight request', async () => {
  let calls = 0;
  let finish;
  const resolve = createReleaseResolver({ storage: null, fetch: async () => { calls++; return new Promise((done) => { finish = done; }); } });
  const first = resolve(outpost);
  const second = resolve({ ...outpost, repository: 'HEROLISS/OUTPOST' });
  assert.equal(calls, 1);
  finish(response(payload()));
  assert.deepEqual(await first, await second);
});

test('consumer cancellation does not abort another control sharing the request', async () => {
  let finish;
  let requestSignal;
  const resolve = createReleaseResolver({ storage: null, fetch: async (_url, options) => {
    requestSignal = options.signal;
    return new Promise((done) => { finish = done; });
  } });
  const controller = new AbortController();
  const cancelled = resolve(outpost, { signal: controller.signal });
  const surviving = resolve(outpost);
  controller.abort();
  assert.equal(await cancelled, null);
  assert.equal(requestSignal.aborted, false);
  finish(response(payload()));
  assert.ok(await surviving);
});

test('successful results are cached for ten minutes, then new version and size are fetched', async () => {
  const storage = memoryStorage();
  let time = 1_000_000;
  let calls = 0;
  const fetch = async () => {
    calls++;
    return response(calls === 1 ? payload() : payload([asset(outpost, 'Outpost-Windows-x64.zip', 104_857_600, 'v2027.1')], { tag_name: 'v2027.1' }));
  };
  const resolve = createReleaseResolver({ storage, now: () => time, fetch });
  assert.equal((await resolve(outpost)).version, 'v2026.10.24');
  time += 599_999;
  assert.equal((await resolve(outpost)).version, 'v2026.10.24');
  assert.equal(calls, 1);
  time += 1;
  assert.equal((await resolve(outpost)).version, 'v2027.1');
  assert.equal((await resolve(outpost)).sizeLabel, '100 MiB');
  assert.equal(calls, 2);
});

test('expired cache is never presented as latest when the refresh fails', async () => {
  const storage = memoryStorage();
  const initial = createReleaseResolver({ storage, now: () => 1000, fetch: async () => response(payload()) });
  await initial(outpost);
  const offline = createReleaseResolver({ storage, now: () => 601_000, fetch: async () => response({}, 429) });
  assert.equal(await offline(outpost), null);
});

test('malformed, future-dated or malicious cached URLs are ignored and refreshed', async () => {
  for (const mutate of [
    () => '{bad json',
    (entry) => JSON.stringify({ ...entry, schema: 999 }),
    (entry) => JSON.stringify({ ...entry, repository: 'attacker/other' }),
    (entry) => JSON.stringify({ ...entry, savedAt: 10_000 }),
    (entry) => JSON.stringify({ ...entry, release: { ...entry.release, url: 'javascript:alert(1)' } }),
    (entry) => JSON.stringify({ ...entry, release: { ...entry.release, url: entry.release.url.replace('/Outpost/', '/other/') } }),
    (entry) => JSON.stringify({ ...entry, release: { ...entry.release, size: -1 } }),
  ]) {
    const storage = memoryStorage();
    await createReleaseResolver({ storage, now: () => 1000, fetch: async () => response(payload()) })(outpost);
    const [key, value] = [...storage.values][0];
    storage.setItem(key, mutate(JSON.parse(value)));
    let calls = 0;
    const resolve = createReleaseResolver({ storage, now: () => 1000, fetch: async () => { calls++; return response(payload()); } });
    assert.ok(await resolve(outpost));
    assert.equal(calls, 1);
  }
});

test('storage read/write failures do not affect a valid download', async () => {
  const storage = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } };
  const resolve = createReleaseResolver({ storage, fetch: async () => response(payload()) });
  assert.ok(await resolve(outpost));
});

test('failed requests are not cached and can recover on the next attempt', async () => {
  const storage = memoryStorage();
  let calls = 0;
  const resolve = createReleaseResolver({ storage, fetch: async () => response(payload(), ++calls === 1 ? 429 : 200) });
  assert.equal(await resolve(outpost), null);
  assert.equal(storage.values.size, 0);
  assert.ok(await resolve(outpost));
  assert.equal(calls, 2);
});

// Optional acceptance against separately retained public API captures; ordinary
// tests remain entirely self-contained and never depend on the network or captures.
const fixtureFlag = process.argv.indexOf('--fixtures');
if (fixtureFlag !== -1) {
  const directory = process.argv[fixtureFlag + 1];
  assert.ok(directory, '--fixtures requires the directory containing the API captures');
  for (const config of [outpost, opengl, aoe]) {
    const repositoryName = config.repository.split('/')[1];
    test(`actual project configuration parses captured ${repositoryName} latest release`, async () => {
      const captured = JSON.parse(await readFile(join(directory, `${repositoryName}-latest.json`), 'utf8'));
      const resolved = parseLatestRelease(captured, config);
      assert.ok(resolved);
      const matching = captured.assets.filter((item) => item.state === 'uploaded' && new RegExp(config.assetPattern, 'i').test(item.name));
      assert.equal(matching.length, 1);
      assert.equal(resolved.url, matching[0].browser_download_url);
      assert.equal(resolved.version, captured.tag_name);
      assert.equal(resolved.size, matching[0].size);
      assert.ok(resolved.sizeLabel);
    });
  }
}


function panxuLatest() {
  return payload(['setup-x64.exe', 'win-x64.zip'].map(suffix =>
    asset(panxu, 'PanXu-3.0.5-' + suffix, 16384, 'v3.0.5', { digest: 'sha256:' + 'a'.repeat(64), uploader: 'omit' })),
    { tag_name: 'v3.0.5', published_at: '2026-11-01T12:00:00Z', body: '修复 👋\n- 新内容', author: 'omit' });
}

test('the PanXu snapshot is small and refuses incomplete or non-official pairs', () => {
  const now = Date.parse('2026-11-01T13:00:00Z');
  const feed = panxuFeed(panxuLatest(), now);
  assert.equal(feed.assets.length, 2);
  assert.ok(!JSON.stringify(feed).includes('omit'));
  assert.equal(feed.generated_at, Math.floor(now / 1000));
  for (const edit of [p => {p.draft = true;}, p => {p.prerelease = true;}, p => {p.tag_name = 'v3.0.5-test';},
    p => {p.assets.pop();}, p => p.assets.push(p.assets[0]), p => {p.assets[0].digest = '';},
    p => {p.assets[0].size = 0;}, p => {p.assets[1].browser_download_url = 'https://other.invalid/file.zip';}]) {
    const p = panxuLatest();
    edit(p);
    assert.equal(panxuFeed(p, now), null);
  }
});

test('R2 activation requires an Ed25519 signature over the GitHub pair and both matching HEAD sizes', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const feed = panxuFeed(panxuLatest(), Date.parse('2026-11-01T13:00:00Z'));
  const { generated_at, ...fields } = feed;
  const keys = [...new Set([...Object.keys(fields), ...Object.keys(fields.assets[0])])].sort();
  const signature = sign(null, Buffer.from('PanXu stable v1\n' + JSON.stringify(fields, keys)), privateKey).toString('hex');
  assert.ok(confirmMirror(feed, signature, publicKey));
  assert.equal(confirmMirror({ ...feed, body: 'changed' }, signature, publicKey), false);
  assert.equal(confirmMirror(feed, signature), false);
  let calls = 0, wrongLength = false;
  const request = async (url, options) => {
    calls++;
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.match(url, /^https:\/\/panxu-dl\.lumaliss\.com\//);
    if (!options.method) return Response.json({signature});
    assert.equal(options.method, 'HEAD');
    return new Response(null, {headers: {'content-length': wrongLength ? '12' : '16384'}});
  };
  assert.equal(await mirrorSignature(feed, request, publicKey), signature);
  assert.equal(calls, 3);
  wrongLength = true;
  assert.equal(await mirrorSignature(feed, request, publicKey), '');
  assert.equal(await mirrorSignature(feed, async () => { throw Error(); }, publicKey), '');
});

async function signedFixture() {
  return JSON.parse(await readFile(new URL('./fixtures/panxu-signed-v1.json', import.meta.url), 'utf8'));
}

test('the official signing key validates both packages with the same bytes as the desktop app', async () => {
  const feed = await signedFixture();
  const now = feed.generated_at * 1000;
  assert.ok(confirmMirror(feed, feed.signature));
  assert.deepEqual((await verifyPanxuFeed(feed, now)).assets, feed.assets);
  for (const change of [
    f => { f.signature = '1'.repeat(128); }, f => { f.body += '!'; }, f => { f.schema = 2; },
    f => { f.draft = true; }, f => { f.prerelease = true; }, f => { f.repository = 'owner/wrong'; },
    f => { f.assets[0].digest = 'sha256:' + 'a'.repeat(64); }, f => { f.assets[1].size++; },
    f => { f.assets[0].browser_download_url = 'https://example.com/other'; },
    f => { f.assets.push(f.assets[1]); }, f => { f.assets.pop(); }, f => { delete f.signature; },
  ]) {
    const copy = structuredClone(feed);
    change(copy);
    assert.equal(await verifyPanxuFeed(copy, now), null);
  }
});

test('only verified pairs activate the mirror and the file picker, with no trust from cache', async () => {
  const feed = await signedFixture();
  const now = feed.generated_at * 1000;
  const calls = [], storage = memoryStorage();
  const path = '/liss-works/updates/panxu/stable.json';
  const resolver = createReleaseResolver({ panxuFeed: path, storage, now: () => now,
    fetch: async (url, options) => {
      calls.push(url);
      if (url !== path) return response(panxuLatest());
      assert.equal(options.mode, 'same-origin');
      return response(feed);
    } });
  const signed = await resolver(panxu);
  assert.deepEqual(calls, [path]);
  assert.equal(packageUrl(signed, true), 'https://panxu-dl.lumaliss.com/' + feed.assets[0].name);
  assert.equal(packageUrl(signed), 'https://panxu-dl.lumaliss.com/' + feed.assets[1].name);
  assert.deepEqual(signed.verifiedPackages, feed.assets);
  assert.doesNotMatch([...storage.values.values()].join(''), /verifiedPackages|digest|signature|"cloud"/);
  const github = 'https://api.github.com/repos/heroliss/panxu/releases/latest';
  const signature = feed.signature;
  feed.signature = '1'.repeat(128);
  const fallback = await resolver(panxu);
  assert.equal(calls.at(-1), github);
  assert.equal(fallback.verifiedPackages, undefined);
  assert.equal(packageUrl(fallback), fallback.url);
  delete feed.signature;
  const plain = await resolver(panxu);
  assert.equal(packageUrl(plain), signed.url);
  assert.equal(plain.verifiedPackages, undefined);
  assert.equal(calls.at(-1), path);
  feed.signature = signature;
  feed.generated_at -= 49 * 3600;
  assert.equal((await resolver(panxu)).verifiedPackages, undefined);
  assert.equal(calls.at(-1), github);
});

test('a fresh site timestamp cannot roll the PanXu page back below its built-in release', () => {
  for (const candidate of ['v1.99.1', 'v2.5.70', 'v2.6.0', 'v2.6.4-beta']) {
    assert.equal(atLeastDisplayedVersion(candidate, 'v2.6.1'), false);
  }
  for (const candidate of ['v2.6.1', 'v2.10.0', 'v12.0.0']) {
    assert.equal(atLeastDisplayedVersion(candidate, 'v2.6.1'), true);
  }
  assert.equal(atLeastDisplayedVersion('v2.6.0', 'Windows x64'), true);
});

test('the browser checks the selected bytes, including renamed downloads, and never reads a wrong size', async () => {
  const hex = createHash('sha256').update('test').digest('hex');
  const assets = panxuLatest().assets.map(a => ({ ...a, size: 4, digest: 'sha256:' + hex }));
  for (const type of ['exe', 'zip']) {
    assert.deepEqual(await checkPanxuFile(new File(['test'], '盘序 (1).' + type.toUpperCase()), assets),
      { status: 'match', type, hex });
    assert.equal((await checkPanxuFile(new File(['tess'], 'panxu.' + type), assets)).status, 'digest');
  }
  let reads = 0;
  const stub = { name: 'a.zip', size: 5, arrayBuffer() { reads++; throw Error('locked'); } };
  assert.equal((await checkPanxuFile(stub, assets)).status, 'size');
  assert.equal((await checkPanxuFile({ ...stub, name: 'private.txt', size: 4 }, assets)).status, 'type');
  assert.equal(reads, 0);
  assert.equal((await checkPanxuFile({ ...stub, size: 4 }, assets)).status, 'unreadable');
  assert.equal(reads, 1);
});
