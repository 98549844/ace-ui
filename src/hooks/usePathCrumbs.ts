import { computed, nextTick, onMounted, onUnmounted, ref, watch, type ComputedRef } from 'vue';
import { collapseCrumbs, type Crumb } from '@/utils/pathCrumb';

export type { Crumb };

/**
 * 文件管理页顶部的路径面包屑：路径太长时收成「首段 … 末尾几段」，随卡片宽度实时重算。
 *
 * 这套测量逻辑（先按完整路径量、放不下逐段从中间收、再反向补回能塞下的段）和 files 页的业务
 * 无关，只是 DOM 测量，抽出来免得页面里再混进 60 行布局代码。
 */
export function usePathCrumbs(crumbs: ComputedRef<Crumb[]>) {
  /** 面包屑容器（模板里 ref="pathRef"） */
  const pathRef = ref<HTMLElement | null>(null);
  /** 末尾保留几段；= crumbs.length 表示完全放得下 */
  const tailCount = ref(99);
  let measuring = false;
  let observer: ResizeObserver | null = null;
  let resizeTimer: number | null = null;

  const collapsed = computed(() => collapseCrumbs(crumbs.value, tailCount.value));
  /** 连「首段 + … + 当前段」都塞不下时，把首段和省略号也去掉，只留当前段（自己打省略号） */
  const onlyCurrent = ref(false);
  const headCrumb = computed(() => (onlyCurrent.value ? null : collapsed.value.head));
  const tailCrumbs = computed(() => collapsed.value.tail);
  const hiddenCrumbs = computed(() => (onlyCurrent.value ? [] : collapsed.value.hidden));
  const hiddenCrumbOptions = computed(() => hiddenCrumbs.value.map((crumb) => ({ key: crumb.path, label: crumb.label })));

  function isCurrentCrumb(crumb: { path: string }) {
    return crumb.path === crumbs.value[crumbs.value.length - 1]?.path;
  }

  /** 宽度小到这个程度时量不出有意义的结果（挤成 0 宽 / 折叠过渡帧），先不做折叠 */
  const MIN_MEASURABLE_WIDTH = 40;

  /**
   * 面包屑真实内容宽度。
   * 不能用 scrollWidth：`.files-path` 是 inline-flex + overflow:hidden，Chrome 在这种情况下
   * 报的 scrollWidth 就等于 clientWidth，折叠判断会永远以为放得下、最后变成硬裁切；
   * 这里按子项自身宽度累加（被 ellipsis 压缩的当前段用 scrollWidth 取回原始文本宽度）。
   */
  function contentWidth(el: HTMLElement) {
    return Array.from(el.children).reduce((sum, kid) => {
      const child = kid as HTMLElement;
      const style = getComputedStyle(child);
      const own = Math.max(child.offsetWidth, child.scrollWidth);
      return sum + own + (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0);
    }, 0);
  }

  /** 先用完整路径量一遍，放不下就一段一段从中间收，收到刚好放得下为止 */
  async function measurePath() {
    if (measuring) return;
    const el = pathRef.value;
    if (!el) return;
    const total0 = crumbs.value.length;
    // 折到只剩当前段都没空间时（侧栏收起/卡片极窄），干脆不做折叠，交给当前段的 ellipsis
    if (el.clientWidth < MIN_MEASURABLE_WIDTH) {
      tailCount.value = total0;
      onlyCurrent.value = false;
      return;
    }
    measuring = true;
    try {
      const total = crumbs.value.length;
      onlyCurrent.value = false;
      tailCount.value = total;
      await nextTick();
      let keep = total;
      while (keep > 1) {
        const target = pathRef.value;
        if (!target) break;
        // 还有 1px 的取整误差，留 2px 余量
        if (contentWidth(target) <= target.clientWidth + 2) break;
        keep -= 1;
        tailCount.value = keep;
        await nextTick();
      }
      // 反过来再试：宽度有富余就把能塞下的段补回来（避免缩窄过程中量早了少显示）
      while (keep < total) {
        tailCount.value = keep + 1;
        await nextTick();
        const growTarget = pathRef.value;
        if (!growTarget) break;
        if (contentWidth(growTarget) > growTarget.clientWidth + 2) {
          tailCount.value = keep;
          break;
        }
        keep += 1;
      }
      // 收到只剩当前段还是放不下（首段 + 省略号本身就占了宽度）：连首段一起去掉
      const finalTarget = pathRef.value;
      if (finalTarget && keep === 1 && total > 1 && contentWidth(finalTarget) > finalTarget.clientWidth + 2) {
        onlyCurrent.value = true;
        await nextTick();
      }
    } finally {
      measuring = false;
    }
  }

  onMounted(() => {
    // 跟随卡片 header 宽度重算：拖分隔条 / 缩窗口会连发很多次，等布局稳定再量
    const headerEl = pathRef.value?.closest('.n-card-header') as HTMLElement | null;
    if (headerEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          resizeTimer = null;
          void measurePath();
        }, 120);
      });
      observer.observe(headerEl);
    }
    void measurePath();
  });

  // 目录变了（段数变化）也要重新量一次
  watch(crumbs, () => {
    void measurePath();
  });

  onUnmounted(() => {
    observer?.disconnect();
    observer = null;
    if (resizeTimer !== null) window.clearTimeout(resizeTimer);
  });

  return { pathRef, tailCount, headCrumb, tailCrumbs, hiddenCrumbs, hiddenCrumbOptions, isCurrentCrumb, measurePath };
}
