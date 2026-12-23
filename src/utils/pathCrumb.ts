/**
 * 路径面包屑的折叠计算（纯逻辑，不碰 DOM）：路径比可用宽度长时收成
 * 「首段 … 末尾 N 段」，中间那几段进「…」下拉。
 *
 * 抽成纯函数是为了能单测——真正决定的只有「保留几段」这个数字，
 * 数字由 hooks/usePathCrumbs 里按实际宽度量出来。
 */

export interface Crumb {
  label: string;
  path: string;
}

export interface CollapsedCrumbs {
  /** 首段；完全放得下时为 null（此时全部在 tail 里） */
  head: Crumb | null;
  /** 被收进「…」的中间段 */
  hidden: Crumb[];
  /** 末尾可见的段，至少一段（当前目录一定显示） */
  tail: Crumb[];
}

/**
 * @param crumbs 完整面包屑（第一段是挂载点）
 * @param tailCount 末尾保留几段；>= crumbs.length 表示完全放得下
 */
export function collapseCrumbs(crumbs: Crumb[], tailCount: number): CollapsedCrumbs {
  const total = crumbs.length;
  if (tailCount >= total) return { head: null, hidden: [], tail: crumbs.slice() };
  const keep = Math.min(Math.max(tailCount, 1), total);
  const tail = crumbs.slice(total - keep);
  const hidden = crumbs.slice(1, total - tail.length);
  // 末尾段已经含首段（只剩一两段可显示）时不再单独给首段，免得「garlam … garlam」
  const head = tail[0] && tail[0].path === crumbs[0].path ? null : (crumbs[0] ?? null);
  return { head, hidden, tail };
}
