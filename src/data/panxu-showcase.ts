/**
 * Rectangles are 2x capture pixels from a single sandbox run, with a simulated AI provider.
 * Keep the panels in sync with the uncut originals in media-additions.json.
 */
export const PANXU_SHOT = { width: 2640, height: 1720 } as const;
/** How long the scan line takes from the top of the window to the bottom (CSS reads it as --sweep). */
export const PANXU_SWEEP_MS = 2000;

export type PanxuStepId = 'scan' | 'sort' | 'explain' | 'clean';
export type PanxuTone = 'accent' | 'safe' | 'review' | 'info';
/** [left, top, right, bottom] in screenshot pixels. */
export type PanxuRect = [number, number, number, number];

export interface PanxuStep {
  id: PanxuStepId;
  label: string;
  /** Screenshot (file stem in public/media/panxu) the window shows during this step. */
  shot: string;
  figure: string;
  figureNote: string;
  title: string;
  body: string;
}

export interface PanxuPoint {
  /** Links the explanation to the panels it describes. */
  group: string;
  step: PanxuStepId;
  label: string;
  note: string;
  tone: PanxuTone;
  /** Where the note floats over the window while its panels are pointed at, in screenshot pixels: a
   *  horizontal span, and the top edge (or the bottom edge, for a note above its panel). */
  callout: { x: [number, number]; top?: number; bottom?: number };
}

export interface PanxuLayer {
  id: string;
  step: PanxuStepId;
  group: string;
  rect: PanxuRect;
  /** How far the panel rises out of the window, in CSS pixels. */
  depth: number;
  /** When it rises, in ms after the window has changed. */
  delay: number;
  /** A short label pinned inside the panel's empty top-right corner. */
  chip?: string;
  /** A ring around part of the panel (in screenshot pixels), with its own label above. */
  marker?: { rect: PanxuRect; chip: string };
}

export const panxuSteps: PanxuStep[] = [
  { id: 'scan', label: '体检结果', shot: '01-checkup-plan', figure: '95 项', figureNote: '演练中已选 24 项，约 5.2 GB',
    title: '先看这次会改动什么',
    body: '选好磁盘做一次体检。盘序把占用空间的项目列出来，分别标出哪些已选中、哪些需要你判断、哪些只供了解。' },
  { id: 'sort', label: '重复文件', shot: '07-duplicate-files', figure: '7 组', figureNote: '16 个候选文件已全部比对',
    title: '内容相同，两份可能都要留',
    body: '下载了两次的文件可以核对后再选。工程里的图片、代码或组件，即使内容完全相同，也可能有程序从不同路径分别读取。' },
  { id: 'explain', label: '勾选依据', shot: '03-score-basis', figure: '205 MB', figureNote: '用户临时文件 · 建议清理度 10 分',
    title: '这一项为什么被勾选？',
    body: '打开一项，先看处理方式和命中的规则，再到原位置核对。分数只是建议，有疑问就取消勾选。' },
  { id: 'clean', label: '清理结果', shot: '05-cleanup-result', figure: '4.5 GB', figureNote: '本次演练直接释放的空间',
    title: '为什么选了 5.2 GB，释放得更少？',
    body: '确认清单后，盘序处理了选中的 24 项。移入回收站的文件仍然占用磁盘，所以结果会把两笔空间分开算。' },
];

export const panxuPoints: PanxuPoint[] = [
  { step: 'scan', group: 'scan-impact', callout: { x: [583, 1745], top: 886 }, label: '先看预计释放',
    note: '预计直接释放 4.5 GB，另有 760 MB 移到回收站。这次没有系统设置变更。', tone: 'safe' },
  { step: 'scan', group: 'scan-coverage', callout: { x: [614, 1800], top: 1110 }, label: '再看检查范围',
    note: '本次统计了 371 个文件。内容比对已完成，工程引用还有一处需要核对。', tone: 'info' },
  { step: 'scan', group: 'scan-filters', callout: { x: [815, 2000], bottom: 1028 }, label: '筛出已选项',
    note: '95 项中已选 24 项。切换筛选会保留勾选，别漏看藏在筛选条件外的项目。', tone: 'accent' },
  { step: 'scan', group: 'scan-confirm', callout: { x: [1240, 2460], bottom: 1484 }, label: '执行前还有一次确认',
    note: '可以展开完整清单，逐项核对哪些永久删除，哪些移入回收站。', tone: 'review' },

  { step: 'sort', group: 'sort-compare', callout: { x: [580, 1770], top: 709 }, label: '内容比对已完成',
    note: '文件大小相同只表示值得比较。逐一校验内容后，这次确认了 7 组副本。', tone: 'safe' },
  { step: 'sort', group: 'sort-size', callout: { x: [567, 1770], top: 837 }, label: '副本占用 12.5 MB',
    note: '按每组保留一份估算。跨盘备份和工程素材可能仍需保留。', tone: 'accent' },
  { step: 'sort', group: 'sort-references', callout: { x: [1330, 2480], top: 837 }, label: '工程引用查完 2 / 3 处',
    note: '有一处跳过了工具管理的位置。展开查看原因，再决定是否保留。', tone: 'review' },
  { step: 'sort', group: 'sort-paths', callout: { x: [622, 1770], bottom: 1078 }, label: '先核对路径',
    note: '这两张截图分别在桌面和图片目录。两份都还没选中。', tone: 'info' },

  { step: 'explain', group: 'explain-rule', callout: { x: [615, 1800], top: 833 }, label: '规则会保留近期文件',
    note: '普通临时文件至少保留 24 小时，日志至少保留 7 天。这里选中的内容会永久删除。', tone: 'review' },
  { step: 'explain', group: 'explain-basis', callout: { x: [637, 1835], top: 1102 }, label: '得分达到勾选门槛',
    note: '这次门槛是 7 分。用户临时文件得了 10 分，符合本轮勾选条件。', tone: 'safe' },
  { step: 'explain', group: 'explain-where', callout: { x: [1230, 2470], bottom: 1000 }, label: '打开位置核实',
    note: '如果在临时目录里放过自己的资料，先打开看看，再决定是否清理。', tone: 'info' },

  { step: 'clean', group: 'clean-free', callout: { x: [532, 1730], top: 866 }, label: '已释放 4.5 GB',
    note: '23 项永久清理已完成。这些内容无法通过回收站还原。', tone: 'safe' },
  { step: 'clean', group: 'clean-bin', callout: { x: [1315, 2490], top: 866 }, label: '回收站还有 760 MB',
    note: '另 1 项仍在回收站。清空之前，先核对有没有要还原的文件。', tone: 'review' },
  { step: 'clean', group: 'clean-left', callout: { x: [563, 1790], bottom: 1160 }, label: '其余 71 项仍可查看',
    note: '58 项需要判断，13 项说明占用。当前没有新的勾选。', tone: 'info' },
];

const swept = (top: number, bottom: number) => Math.round((top + bottom) / 2 / PANXU_SHOT.height * PANXU_SWEEP_MS);
// Separate the release estimate, recycle bin and free space columns while explaining them together.
const impactCols: Array<[number, number]> = [[505, 1254], [1255, 1856], [1857, 2571]];

export const panxuLayers: PanxuLayer[] = [
  ...impactCols.map(([left, right], index): PanxuLayer => ({
    id: `scan-impact-${index + 1}`, step: 'scan', group: 'scan-impact', rect: [left, 573, right, 827],
    depth: [62, 41, 24][index], delay: swept(573, 827),
  })),
  { id: 'scan-coverage', step: 'scan', group: 'scan-coverage', rect: [505, 843, 2571, 1064], depth: 32, delay: swept(843, 1064) },
  { id: 'scan-filters', step: 'scan', group: 'scan-filters', rect: [505, 1088, 2571, 1156], depth: 26, delay: swept(1088, 1156) },
  { id: 'scan-action', step: 'scan', group: 'scan-confirm', rect: [505, 1570, 2571, 1688], depth: 40, delay: swept(1570, 1688),
    marker: { rect: [2220, 1592, 2541, 1666], chip: '核对这 24 项' } },

  { id: 'sort-compare', step: 'sort', group: 'sort-compare', rect: [505, 489, 2571, 651], depth: 44, delay: 0, chip: '已比对 16 / 16 个' },
  { id: 'sort-size', step: 'sort', group: 'sort-size', rect: [507, 651, 1537, 776], depth: 31, delay: 120 },
  { id: 'sort-refs', step: 'sort', group: 'sort-references', rect: [1538, 651, 2569, 776], depth: 56, delay: 220 },
  { id: 'sort-files', step: 'sort', group: 'sort-paths', rect: [505, 1141, 2571, 1434], depth: 40, delay: 340 },

  { id: 'explain-rule', step: 'explain', group: 'explain-rule', rect: [507, 566, 2569, 804], depth: 32, delay: 0 },
  { id: 'explain-basis', step: 'explain', group: 'explain-basis', rect: [631, 822, 2521, 1036], depth: 62, delay: 160, chip: '勾选依据' },
  { id: 'explain-where', step: 'explain', group: 'explain-where', rect: [619, 1052, 2533, 1182], depth: 37, delay: 300 },

  { id: 'clean-free', step: 'clean', group: 'clean-free', rect: [539, 616, 1528, 797], depth: 61, delay: 0, chip: '直接释放' },
  { id: 'clean-bin', step: 'clean', group: 'clean-bin', rect: [1548, 616, 2537, 797], depth: 42, delay: 140, chip: '仍占空间' },
  { id: 'clean-left', step: 'clean', group: 'clean-left', rect: [505, 1232, 2571, 1300], depth: 24, delay: 280 },
];
