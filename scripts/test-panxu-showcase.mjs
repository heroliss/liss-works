import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

// Load the real Astro data modules without adding a test-only dependency.
const resolver = registerHooks({ resolve(specifier, context, nextResolve) {
  try { return nextResolve(specifier, context); }
  catch (error) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return nextResolve(specifier + '.ts', context);
    throw error;
  }
} });
const { PANXU_SHOT, PANXU_SWEEP_MS, panxuLayers, panxuPoints, panxuSteps } = await import('../src/data/panxu-showcase.ts');
const { getProject } = await import('../src/data/projects.ts');
const { alignInitialChapter } = await import('../src/scripts/initial-chapter.ts');
const { getStoryMedia } = await import('../src/data/story-media.ts');
const { default: story, panxuChapters } = await import('../src/data/stories/panxu.ts');
resolver.deregister();

const site = path.resolve(import.meta.dirname, '..');
const checks = [];
function check(name, action) { action(); checks.push(name); }
const inside = ([l, t, r, b], [L, T, R, B]) => l >= L && t >= T && r <= R && b <= B;
const overlap = ([l, t, r, b], [L, T, R, B]) => l < R && L < r && t < B && T < b;

check('every step shows a published screenshot of 盘序 at the export size', () => {
  const project = getProject('panxu');
  assert.deepEqual(panxuSteps.map(step => step.id), ['scan', 'sort', 'explain', 'clean']);
  for (const step of panxuSteps) {
    const image = project.gallery.find(item => item.src.endsWith(`/${step.shot}.webp`));
    assert.ok(image, `${step.shot} is in the gallery`);
    assert.deepEqual([image.width, image.height], [PANXU_SHOT.width, PANXU_SHOT.height], step.shot);
    for (const name of [`${step.shot}.webp`, `${step.shot}-1600.webp`]) assert.ok(fs.existsSync(path.join(site, 'public/media/panxu', name)), name);
  }
});

check('each PanXu topic shows the matching screen, including the new resume instructions', () => {
  const shots = getStoryMedia(getProject('panxu'));
  assert.equal(shots.length, story.sections.length);
  const contents = Object.fromEntries(story.sections.map(({ id }, i) => [id, shots[i].image?.src.split('/').pop()]));
  assert.deepEqual(contents, {
    'panxu-score': '03-score-basis.webp',
    'panxu-duplicates': '14-local-preview.webp',
    'panxu-resume': '11-reference-coverage.webp',
    'panxu-safety': '04-cleanup-confirm.webp',
    'panxu-history': '10-operation-history.webp',
    'panxu-performance': '15-performance.webp',
    'panxu-tasks': '16-task-detail.webp',
    'panxu-meter': '17-desktop-meter.webp',
    'panxu-model': '12-model-options.webp',
    'panxu-ai': '13-review-sample.webp',
  });
  assert.match(JSON.stringify(story.sections), /记住查重进度/);
  assert.match(JSON.stringify(story.sections), /列表预览」选「自动显示图片/);
  const duplicates = story.sections.find(section => section.id === 'panxu-duplicates').paragraphs.join(' ');
  assert.match(duplicates, /图片和其他内容.*PDF 首页.*按页宽/);
  assert.match(duplicates, /64 MiB.*GIF 和 PDF.*32 MiB/);
  assert.match(duplicates, /仅手动.*清空预览缓存/);
  assert.match(duplicates, /字节数.*BLAKE2b.*复制指纹/);
  assert.match(duplicates, /本页辅助选择.*预览规则勾选.*改留这份.*跨盘组.*撤回批选.*手动调整/);
  assert.match(story.origin.paragraphs.join(' '), /占用图.*大小排行.*本层文件/);
  const resume = story.sections.find(section => section.id === 'panxu-resume').paragraphs.join(' ');
  assert.match(resume, /按规则跳过.*相对路径.*Unity.*16 MiB.*128 MiB/);
  assert.match(resume, /首轮.*补查列表.*按跳过原因筛选.*排除范围/);
  assert.match(duplicates, /含普通位置.*工程中的副本.*备份/);
  assert.match(resume, /同样大小.*一起核对.*分步比对.*只选文件夹时不分步/);
  assert.match(resume, /继续比对.*预计读取量.*全部剩余候选.*深入比对.*确认.*暂停/);
  assert.match(resume, /工程引用.*含普通位置.*加快工程引用检查.*两份小文本/);
  const paragraphs = id => story.sections.find(section => section.id === id).paragraphs.join(' ');
  assert.ok(panxuChapters.some(c => c.href === '#panxu-performance'));
  assert.match(paragraphs('panxu-performance'), /CPU.*GPU.*AI 解读.*确认发送.*持续空闲.*本次允许.*盘序自身.*撤回.*不会关闭程序.*整机净变化/);
  assert.match(paragraphs('panxu-tasks'), /直接子进程.*请求关闭.*当前用户.*至少 8 秒.*另行勾选风险.*强制结束.*未保存.*不会自动附加.*AI 不能/);
  assert.ok(getProject('panxu').usage.some(item => item.code === '.\\PanXu.exe --monitor'));
  const meter = paragraphs('panxu-meter');
  assert.match(meter, /圆环.*胶囊.*面板.*贴边条.*放大预览.*17 项.*温度.*横线/);
  assert.match(meter, /任务栏通知区.*1 至 4 项.*短线段.*隐藏图标区.*点 × 默认收起到托盘.*自动释放主界面.*保留现场.*退出盘序/);
  assert.doesNotMatch(JSON.stringify([getProject('panxu').usage, story.sections]), /轻量模式/);
  for (const id of ['panxu-performance', 'panxu-tasks', 'panxu-meter']) {
    const name = contents[id].replace(/\.webp$/, '');
    for (const suffix of ['', '-320', '-640', '-960', '-1600']) {
      assert.ok(fs.existsSync(path.join(site, 'public/media/panxu', name + suffix + '.webp')), name + suffix);
    }
  }
  assert.match(paragraphs('panxu-score'), /保留.*新文件.*检测到变化/);
  assert.match(story.origin.paragraphs.join(' '), /占用变化.*重扫相同位置.*增加.*减少.*读不全/);
  assert.match(story.origin.paragraphs.join(' '), /跳过原因.*卷系统信息.*普通隐藏文件.*管理员.*错误码/);
  assert.match(paragraphs('panxu-ai'), /AI 已配置.*现在检测.*启动时自动检测模型连接.*不附文件名.*AI 已连通/);
  assert.match(paragraphs('panxu-safety'), /文件数.*子目录数.*复查整个目录树.*深层.*保留这个目录.*最后一次检查/);
  assert.match(paragraphs('panxu-history'), /8\.4 MB.*同盘回收站.*整盘可用空间没有变化/);
  assert.match(paragraphs('panxu-history'), /默认只记本次运行.*本机加密保存.*目录相对名称.*单个文件名.*30 天.*清除/);
  assert.match(paragraphs('panxu-history'), /清理期间的可用空间.*读数不完整.*停止处理.*仍然生效/);
  assert.match(paragraphs('panxu-history'), /找回这批文件.*原位置和删除时间.*Windows 回收站.*未匹配.*永久删除/);
  const usage = getProject('panxu').usage.map(item => item.body).join(' ');
  assert.match(usage, /演练环境.*封面\.png.*8\.4 MB.*工程引用/);
  assert.match(usage, /阶段预览.*暂停刷新.*立即更新并重启.*只重启盘序/);
  assert.match(usage, /免安装版如提示路径过长.*完全退出.*整个 PanXu 文件夹/);
  assert.match(usage, /左上角版本号.*下次计划.*3 到 8 秒.*5 分钟.*12 小时.*限流/);
  assert.match(usage, /窗口会保留.*重试并重启.*仅下载并校验.*旧版/);
  assert.doesNotMatch(JSON.stringify(story.sections), /关闭「图片缩略图」|升级后会保留「仅手动」/);
});

for (const [scenario, top, expected] of [
  ['collapsed', -650, 1], ['below viewport', 1000, 1], ['visible', 116, 0],
  ['back_forward', -650, 0], ['reload', -650, 0], ['wheel', -650, 0],
  ['hashchange', -650, 0], ['disposed', -650, 0], ['second hash', -650, 0],
]) {
  const scrolls = [];
  const page = Object.assign(new EventTarget(), {
    innerHeight: 760, location: { hash: '#panxu' },
    performance: { getEntriesByType: () => [{ type: ['back_forward', 'reload'].includes(scenario) ? scenario : 'navigate' }] },
    document: { getElementById: id => id === 'panxu' && {
      isConnected: true, matches: selector => selector === '.home-chapter',
      getBoundingClientRect: () => ({ top }), scrollIntoView: opts => scrolls.push(opts),
    } },
    requestAnimationFrame: callback => callback(),
  });
  const controller = new AbortController();
  alignInitialChapter(Promise.resolve(), controller.signal, page);
  if (scenario === 'disposed') controller.abort();
  if (scenario === 'second hash') page.location.hash = '#elsewhere';
  if (scenario === 'wheel' || scenario === 'hashchange') page.dispatchEvent(new Event(scenario));
  await Promise.resolve();
  assert.deepEqual(scrolls, expected ? [{ behavior: 'instant', block: 'start' }] : [], scenario);
}
checks.push('direct chapter links, restored navigation and manual scroll');

check('panels are cut from inside the screenshot and do not cover each other within a step', () => {
  assert.equal(new Set(panxuLayers.map(layer => layer.id)).size, panxuLayers.length, 'ids are unique');
  for (const layer of panxuLayers) {
    const [l, t, r, b] = layer.rect;
    assert.ok(l < r && t < b && inside(layer.rect, [0, 0, PANXU_SHOT.width, PANXU_SHOT.height]), layer.id);
    assert.ok(layer.depth > 0 && layer.depth <= 120 && layer.delay >= 0, layer.id);
    if (layer.marker) assert.ok(inside(layer.marker.rect, layer.rect), `${layer.id}: the ring stays on its panel`);
    for (const other of panxuLayers) if (other !== layer && other.step === layer.step) assert.ok(!overlap(layer.rect, other.rect), `${layer.id} / ${other.id}`);
  }
});

check('every explanation point has the panels it describes, and every panel is explained', () => {
  for (const step of panxuSteps) {
    const points = panxuPoints.filter(point => point.step === step.id);
    assert.ok(points.length >= 2 && points.length <= 4, `${step.id}: two to four points`);
    for (const point of points) assert.ok(panxuLayers.some(layer => layer.step === step.id && layer.group === point.group), point.group);
  }
  for (const layer of panxuLayers) assert.ok(panxuPoints.some(point => point.step === layer.step && point.group === layer.group), layer.id);
});

check('the panels of 一键体检 rise as the scan line passes their middle, top to bottom', () => {
  const scanLayers = panxuLayers.filter(layer => layer.step === 'scan');
  assert.equal(scanLayers.length, 6);
  const impact = scanLayers.filter(layer => layer.group === 'scan-impact');
  assert.equal(impact.length, 3);
  scanLayers.forEach((layer, index) => {
    const middle = (layer.rect[1] + layer.rect[3]) / 2;
    assert.equal(layer.delay, Math.round(middle / PANXU_SHOT.height * PANXU_SWEEP_MS), layer.id);
    if (index) assert.ok(layer.delay >= scanLayers[index - 1].delay, `${layer.id} rises in vertical sweep order`);
  });
});

check('the four views follow one sandbox run and separate bin space from released space', () => {
  const [scan, duplicates, basis, clean] = panxuSteps;
  assert.deepEqual(panxuSteps.map(step => step.shot), ['01-checkup-plan', '07-duplicate-files', '03-score-basis', '05-cleanup-result']);
  assert.equal(scan.figure, '95 项');
  assert.match(scan.figureNote, /演练中已选 24 项，约 5\.2 GB/);
  assert.equal(duplicates.figure, '7 组');
  assert.match(duplicates.figureNote, /16 个候选文件/);
  assert.match(panxuPoints.find(point => point.group === 'sort-references').label, /2 \/ 3/);
  assert.equal(basis.figure, '205 MB');
  assert.equal(clean.figure, '4.5 GB');
  assert.match(panxuPoints.find(point => point.group === 'clean-bin').label, /760 MB/);
  assert.match(panxuPoints.find(point => point.group === 'clean-left').label, /71 项/);
  assert.doesNotMatch(JSON.stringify([getProject('panxu'), panxuSteps, panxuPoints]), /63 项规则|136\.1 GB|Windows 更新下载缓存/);
});

check('all gallery images have real, full-size lossless exports and all advertised widths', () => {
  const gallery = getProject('panxu').gallery;
  const provenance = JSON.parse(fs.readFileSync(path.join(site, 'media-provenance.json'), 'utf8'));
  const captures = provenance.images.filter(image => image.repo === 'panxu');
  assert.equal(gallery.length, captures.length);
  for (const image of gallery) {
    const capture = captures.find(item => item.full.path === 'site/public' + image.src);
    assert.ok(capture?.full.lossless && !capture.upscaled && !capture.crop, image.src);
    assert.deepEqual([capture.source_width, capture.source_height], [image.width, image.height]);
    for (const candidate of image.srcset.split(', ')) {
      const [src, width] = candidate.split(' ');
      assert.ok(fs.existsSync(path.join(site, 'public', src)), src);
      assert.ok(parseInt(width, 10) <= image.width);
    }
  }
});

check('the stylesheet keeps 3D parents free of flattening properties and Z<=0 pointer traps', () => {
  const css = fs.readFileSync(path.join(site, 'src/styles/panxu-showcase.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const parent of ['.px-float', '.px-window', '.px-screen']) {
    for (const rule of css.matchAll(new RegExp(`(?:^|\\})\\s*\\${parent}\\s*\\{([^}]*)\\}`, 'g'))) {
      assert.doesNotMatch(rule[1], /(?:^|;)\s*(?:opacity|filter|overflow|mask|clip-path)\s*:/, `${parent} must stay 3D`);
    }
  }
  for (const passThrough of ['.px-scene', '.px-window', '.px-screen', '.px-base']) {
    const match = css.match(new RegExp(`(?:^|\\})\\s*\\${passThrough}\\s*\\{([^}]*)\\}`));
    assert.ok(match && /pointer-events\s*:\s*none/.test(match[1]), `${passThrough} must not swallow Z<=0 layer pointer events`);
  }
  assert.match(css, /\.px-layer\[data-on\]\s*\{[^}]*pointer-events\s*:\s*auto/, 'active layers must receive pointer events');
});

console.log(`panxu showcase: ${checks.length} checks passed`);
