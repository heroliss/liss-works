import { checkPanxuFile } from '../lib/panxu-feed';
import type { ResolvedRelease } from '../lib/github-release';

export function setupPanxuCheck(entry: HTMLElement, release: ResolvedRelease | null) {
  const panel = entry.querySelector<HTMLDetailsElement>('[data-file-check]');
  if (!panel) return;
  const showFromLink = () => {
    if (location.hash === '#' + panel.id) panel.open = true;
  };
  window.addEventListener('hashchange', showFromLink);
  showFromLink();
  const intro = panel.querySelector<HTMLElement>('[data-check-intro]')!;
  const assets = release?.verifiedPackages;
  if (!assets || !release) {
    intro.textContent = '暂时无法验证版本清单。请刷新页面或使用新版浏览器，也可在 GitHub 发布页找到 SHA256SUMS.txt 手动核对。';
    return;
  }
  const version = release.version;
  const choose = panel.querySelector<HTMLButtonElement>('[data-check-choose]')!;
  const input = panel.querySelector<HTMLInputElement>('input[type=file]')!;
  const status = panel.querySelector<HTMLElement>('[role=status]')!;
  const title = panel.querySelector<HTMLElement>('[data-check-result]')!;
  const reason = panel.querySelector<HTMLElement>('[data-check-reason]')!;
  const hash = panel.querySelector<HTMLElement>('[data-check-hash]')!;
  intro.textContent = `选择 ${version} 安装包或原始 ZIP。文件只在浏览器里核对，不会上传、解压或运行。`;
  choose.hidden = false;
  choose.onclick = () => {
    delete status.dataset.state;
    title.textContent = reason.textContent = hash.textContent = '';
    input.click();
  };
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file || choose.disabled) return;
    input.value = '';
    choose.disabled = true;
    status.dataset.state = 'checking';
    title.textContent = '正在核对文件…';
    reason.textContent = hash.textContent = '';
    const result = await checkPanxuFile(file, assets);
    if (result.status === 'match') {
      status.dataset.state = 'match';
      title.textContent = `与 ${version} ${result.type === 'exe' ? '安装版' : '免安装版'}一致`;
      reason.textContent = '清单签名有效，文件大小和 SHA-256 相符。';
      hash.textContent = result.hex;
    } else {
      status.dataset.state = 'error';
      title.textContent = result.status === 'digest' || result.status === 'size' ? `与 ${version} 不一致` : '未能核对';
      reason.textContent = {
        type: '请选择安装程序 EXE 或未解压的 ZIP 文件。',
        size: '文件大小不符。请先不要运行，确认版本和下载进度，或从本页重新下载。',
        digest: 'SHA-256 不符。请勿运行此文件，核对版本和来源后重新下载。',
        unreadable: '无法读取或计算摘要。请确认下载已完成，文件仍可访问。',
      }[result.status];
    }
    choose.textContent = '核对另一个文件';
    choose.disabled = false;
  };
}
