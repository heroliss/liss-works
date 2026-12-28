import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { mirrorSignature, panxuFeed } from './panxu-feed.mjs';
import { projects } from '../src/data/projects.ts';
import { parseLatestRelease } from '../src/lib/github-release.ts';

const siteDir = path.resolve(import.meta.dirname, '..');
const outputPath = path.join(siteDir, 'src/data/release-snapshots.json');

let existing = {};
if (fs.existsSync(outputPath)) {
  try {
    existing = JSON.parse(fs.readFileSync(outputPath, 'utf8')).releases ?? {};
  } catch {
    existing = {};
  }
}

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || (() => {
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
})();

const configs = projects
  .filter(p => Boolean(p.download) && (!process.argv.includes('--panxu-only') || p.download.repository === 'heroliss/panxu'))
  .map(p => p.download);

const releases = { ...existing };
let updated = 0;
const feedPath = path.join(siteDir, 'public/updates/panxu/stable.json');

for (const config of configs) {
  const key = config.repository.toLowerCase();
  try {
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2026-03-10',
      'User-Agent': 'liss-works-release-snapshot',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`https://api.github.com/repos/${config.repository}/releases/latest`, { headers });
    if (!response.ok) {
      console.warn(`[refresh-releases] HTTP ${response.status} for ${config.repository}; keeping existing snapshot if present.`);
      continue;
    }
    const payload = await response.json();
    const parsed = parseLatestRelease(payload, config);
    if (parsed) {
      if (key === 'heroliss/panxu') {
        const feed = panxuFeed(payload);
        if (feed) {
          const signature = await mirrorSignature(feed);
          if (signature) {
            feed.signature = signature;
            parsed.cloud = true;
          } else {
            console.warn('[panxu] Signed mirror unavailable or not yet in sync. Keeping official GitHub links.');
          }
          fs.mkdirSync(path.dirname(feedPath), { recursive: true });
          fs.writeFileSync(feedPath, JSON.stringify(feed) + '\n', 'utf8');
          console.log(`[panxu] Published metadata for ${feed.tag_name}`);
        } else {
          console.warn('[panxu] No complete verified pair. Leaving the stable feed unchanged.');
        }
      }
      releases[key] = parsed;
      updated++;
    } else {
      console.warn(`[refresh-releases] No matching single asset in ${config.repository}; keeping existing snapshot if present.`);
    }
  } catch (err) {
    console.warn(`[refresh-releases] Network error for ${config.repository}: ${err.message}`);
  }
}

const ordered = Object.fromEntries(Object.entries(releases).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(outputPath, JSON.stringify({ releases: ordered }, null, 2) + '\n', 'utf8');
console.log(`release snapshots: ${updated}/${configs.length} fetched, ${Object.keys(ordered).length} total stored`);
