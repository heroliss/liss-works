import { atLeastDisplayedVersion } from '../lib/panxu-feed';
import { setupPanxuCheck } from './panxu-file-check';
import { packageUrl, resolveLatestRelease } from '../lib/github-release';

document.querySelectorAll<HTMLElement>('[data-release-download]').forEach(async entry => {
  const link = entry.querySelector<HTMLAnchorElement>('[data-release-link]');
  const label = entry.querySelector<HTMLElement>('[data-release-label]');
  const metadata = entry.querySelector<HTMLElement>('[data-release-meta]');
  if (!link || !label || !metadata) return;
  const compact = entry.dataset.compact === 'true';
  const installerPattern = entry.dataset.installerPattern;
  const hasSnapshot = entry.dataset.hasSnapshot === 'true';
  entry.setAttribute('aria-busy', 'true');
  try {
    const release = await resolveLatestRelease({
      repository: entry.dataset.repository ?? '',
      assetPattern: entry.dataset.assetPattern ?? '',
      installerPattern,
    });
    if (release && entry.dataset.repository === 'heroliss/panxu' && installerPattern
        && !atLeastDisplayedVersion(release.version, metadata.textContent?.trim() ?? '')) {
      setupPanxuCheck(entry, null);
      return;
    }
    setupPanxuCheck(entry, release);
    if (release) {
      link.href = packageUrl(release);
      link.removeAttribute('target');
      if (installerPattern) {
        const installer = entry.querySelector<HTMLAnchorElement>('[data-installer-link]')!;
        const setupSize = entry.querySelector<HTMLElement>('[data-installer-size]')!;
        const zipSize = entry.querySelector<HTMLElement>('[data-portable-size]')!;
        const notes = entry.querySelector<HTMLAnchorElement>('[data-release-notes]')!;
        // Refresh both choices together. A ZIP-only release must retire the previous setup link.
        installer.hidden = !release.installer;
        if (release.installer) installer.href = packageUrl(release, true);
        else installer.removeAttribute('href');
        setupSize.textContent = release.installer ? `EXE · ${release.installer.sizeLabel}` : '';
        link.classList.toggle('secondary', Boolean(release.installer));
        label.textContent = '下载免安装版';
        zipSize.textContent = `ZIP · ${release.sizeLabel}`;
        notes.href = release.releaseUrl;
        if (entry.dataset.repository === 'heroliss/panxu') notes.textContent = release.cloud ? 'GitHub 备用下载与校验' : '发布说明与校验';
        metadata.textContent = release.version;
        entry.dataset.state = 'resolved';
        return;
      }
      const assetName = decodeURIComponent(release.url.split('/').pop() ?? '');
      label.textContent = compact ? `下载 ${release.version}` : `下载 Windows 版 · ${release.version}`;
      metadata.textContent = !compact && assetName
        ? `${assetName} · ${release.sizeLabel}`
        : `${release.version} · ${release.sizeLabel}`;
      link.setAttribute('aria-label', `直接下载 ${assetName || 'Windows 版'}（${release.version}，${release.sizeLabel}）`);
      entry.dataset.state = 'resolved';
      return;
    }
  } catch {
    // Keep the pre-resolved direct download snapshot or fallback link intact.
  } finally {
    entry.setAttribute('aria-busy', 'false');
  }
  // Never downgrade a verified build-time direct .zip link when GitHub's anonymous API is rate-limited.
  if (hasSnapshot) return;
  link.target = '_blank';
  label.textContent = '查看最新版本';
  if (!installerPattern) metadata.textContent = '前往 GitHub 下载';
  entry.dataset.state = 'fallback';
});

// Zero-network sync on /projects/: if a detail page already cached a newer version in localStorage
// (matching github-release.ts), reflect fresh, validated versions on library badges.
const statusBadges = Array.from(document.querySelectorAll<HTMLElement>('[data-release-status]'));
if (statusBadges.length) {
  try {
    const now = Date.now();
    const maxAgeMs = 10 * 60 * 1000;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith('liss:github-release:v1:')) continue;
      const parsed = JSON.parse(localStorage.getItem(key) ?? '{}');
      if (parsed?.schema !== 1 || typeof parsed?.savedAt !== 'number' || !Number.isFinite(parsed.savedAt)) continue;
      if (parsed.savedAt < 0 || parsed.savedAt > now || now - parsed.savedAt >= maxAgeMs) continue;
      const repo = String(parsed?.repository ?? '').toLowerCase();
      const version = typeof parsed?.release?.version === 'string' ? parsed.release.version.trim() : '';
      if (!repo || !version || version.length > 80 || /[\u0000-\u001f\u007f]/.test(version)) continue;
      for (const badge of statusBadges) {
        if ((badge.dataset.repository ?? '').toLowerCase() === repo) {
          const base = (badge.dataset.baseStatus ?? '').trim();
          badge.textContent = base ? `${base} · ${version}` : version;
        }
      }
    }
  } catch {
    // Storage access is optional.
  }
}
