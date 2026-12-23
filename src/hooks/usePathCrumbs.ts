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
  const headCrumb = computed(() => collapsed.value.head);
  const tailCrumbs = computed(() => collapsed.value.tail);
  const hiddenCrumbs = computed(() => collapsed.value.hidden);
  const hiddenCrumbOptions = computed(() => hiddenCrumbs.value.map((crumb) => ({ key: crumb.path, label: crumb.label })));

  function isCurrentCrumb(crumb: { path: string }) {
    return crumb.path === crumbs.value[crumbs.value.length - 1]?.path;
  }

  /** 先用完整路径量一遍，放不下就一段一段从中间收，收到刚好放得下为止 */
  async function measurePath() {
    if (measuring) return;
    const el = pathRef.value;
    if (!el) return;
    measuring = true;
    try {
      const total = crumbs.value.length;
      tailCount.value = total;
      await nextTick();
      let keep = total;
      while (keep > 1) {
        const target = pathRef.value;
        if (!target) break;
        // 还有 1px 的取整误差，留 2px 余量
        if (target.scrollWidth <= target.clientWidth + 2) break;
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
        if (growTarget.scrollWidth > growTarget.clientWidth + 2) {
          tailCount.value = keep;
          break;
        }
        keep += 1;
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
