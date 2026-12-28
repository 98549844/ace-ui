import { computed, h, ref, watch, type Ref } from 'vue';
import { NIcon, useDialog, useMessage, type ImageRenderToolbarProps } from 'naive-ui';
import { DownloadOutline, TrashOutline } from '@vicons/ionicons5';
import * as netFiles from '@/api/netFiles';
import type { SftpFileItem } from '@/api/netFiles';

export interface ImagePreviewOptions {
  /** 当前挂载点（请求票据时带） */
  mount: () => string | undefined;
  /** 当前目录条目：预览组取其中所有图片 */
  items: Ref<SftpFileItem[]>;
  isImage: (item: SftpFileItem) => boolean;
  /** 删除后把它从多选里摘掉 */
  selectedPaths: Ref<string[]>;
  /** 删掉的正好是正在编辑的文件时，通知页面关掉编辑器 */
  onDeleted?: (item: SftpFileItem) => void;
  /** 删除成功后刷新当前目录 */
  afterDelete?: () => Promise<void>;
}

/**
 * Files 页的图片全屏预览（n-image-preview）：同目录图片成组、‹ › 首尾相接、
 * 工具栏在 naive 九个内置按钮里补一个「删除（移入回收站）」。
 */
export function useImagePreview(options: ImagePreviewOptions) {
  const { mount, items, isImage, selectedPaths, onDeleted, afterDelete } = options;
  const message = useMessage();
  const dialog = useDialog();

  const previewShow = ref(false);
  const previewSrc = ref('');
  /** 图还没 ready: 页面用它盖一层深灰底 + loading.gif, 避免切图瞬间露出上一张 */
  const previewLoading = ref(false);
  /** 原图地址（工具栏「下载」用，预览显示可能用后端重编码的大图） */
  const previewOriginalSrc = ref('');
  /** 同一目录里的图片：工具栏 ‹ › 在它们之间切，不用关掉再点下一张 */
  const previewList = ref<SftpFileItem[]>([]);
  const previewIndex = ref(0);
  /** 切图时上一次的票据请求可能慢回来，序号对不上就丢掉，避免显示错图 */
  let previewReqId = 0;

  /** 超过这个大小的图才走「后端重编码的预览图」，小图直接用原图（保住 PNG 透明 / GIF 动效） */
  const LARGE_IMAGE_BYTES = 2 * 1024 * 1024;

  const previewCurrent = computed(() => previewList.value[previewIndex.value] || null);

  /** 探测一个图片地址能否真的被浏览器画出来（大图原图在某些机器上 onerror 不触发但也不绘制） */
  function canLoad(url: string) {
    return new Promise<boolean>((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve(true);
      probe.onerror = () => resolve(false);
      probe.src = url;
    });
  }

  async function loadPreviewSrc() {
    const item = previewCurrent.value;
    if (!item) {
      previewSrc.value = '';
      previewOriginalSrc.value = '';
      previewLoading.value = false;
      return;
    }
    const seq = ++previewReqId;
    // 切图/重开的第一步就把上一张清掉: 新图没 ready 前不能让人看到旧图
    previewSrc.value = '';
    previewLoading.value = true;
    try {
      // 票据直连: 大图由浏览器流式加载, 不整块进内存
      const original = await netFiles.signedFileUrl({
        mount: mount() || undefined,
        path: item.remotePath,
      });
      if (seq !== previewReqId) return;
      previewOriginalSrc.value = original;

      // 手机原图(3000+ 边长、好几 MB) 直接当 <img> 时, 部分浏览器/显卡组合根本不绘制(整屏空白),
      // 用后端按最大边 1600 重编码过的 JPEG 更稳, 流量也小一个数量级
      if (item.size > LARGE_IMAGE_BYTES) {
        const reencoded = await netFiles
          .previewImageUrl({ mount: mount() || undefined, path: item.remotePath })
          .catch(() => '');
        if (seq !== previewReqId) return;
        if (reencoded && (await canLoad(reencoded))) {
          if (seq !== previewReqId) return;
          previewSrc.value = reencoded;
          previewLoading.value = false;
          return;
        }
      }

      // 走原图时也要等它真的能画出来(命中缓存则立即返回), 不然预览器拿到 src 也还是空
      if (!(await canLoad(original))) {
        if (seq !== previewReqId) return;
        previewLoading.value = false;
        message.error('这张图片无法预览，可点工具栏「下载原图」');
        return;
      }
      if (seq !== previewReqId) return;
      previewSrc.value = original;
      previewLoading.value = false;
    } catch (error) {
      if (seq !== previewReqId) return;
      previewLoading.value = false;
      message.error((error as Error).message || '图片加载失败');
    }
  }

  /** 关掉预览就清干净: 下次重新打开第一张不会闪出上次那张 */
  watch(previewShow, (show) => {
    if (show) return;
    previewReqId++;
    previewSrc.value = '';
    previewOriginalSrc.value = '';
    previewLoading.value = false;
  });

  /** 点图片 / 双击图片 / 右侧「全屏预览」都走这里 */
  function openPreview(item: SftpFileItem) {
    const images = items.value.filter((it) => !it.directory && isImage(it));
    if (!images.length) return;
    const index = images.findIndex((it) => it.remotePath === item.remotePath);
    previewList.value = images;
    previewIndex.value = index < 0 ? 0 : index;
    previewShow.value = true;
    void loadPreviewSrc();
  }

  /** ‹ › 首尾相接（和列表/树的键盘导航同一个习惯） */
  function previewStep(delta: number) {
    const total = previewList.value.length;
    if (!total) return;
    previewIndex.value = (previewIndex.value + delta + total) % total;
    void loadPreviewSrc();
  }

  /** 工具栏里的删除（内置 9 个按钮没有删除，这里补一个；走回收站，可还原） */
  function deleteFromPreview() {
    const item = previewCurrent.value;
    if (!item) return;
    dialog.warning({
      title: '移入回收站',
      content: `「${item.fileName}」将移入回收站，可在回收站里还原。`,
      positiveText: '移入回收站',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          const result = await netFiles.deletePaths({
            mount: mount() || undefined,
            paths: [item.remotePath],
            permanent: false,
          });
          if (result.failed?.length) {
            message.error(result.failed[0].message || '删除失败');
            return;
          }
          message.success('已移入回收站');
          // 预览组里去掉这一张：还有图就停在当前位（或退到上一张），没了就关掉预览器
          const rest = previewList.value.filter((it) => it.remotePath !== item.remotePath);
          previewList.value = rest;
          selectedPaths.value = selectedPaths.value.filter((path) => path !== item.remotePath);
          if (!rest.length) {
            previewShow.value = false;
            previewSrc.value = '';
            previewLoading.value = false;
          } else {
            previewIndex.value = Math.min(previewIndex.value, rest.length - 1);
            void loadPreviewSrc();
          }
          onDeleted?.(item);
          await afterDelete?.();
        } catch (error) {
          message.error((error as Error).message || '删除失败');
        }
      },
    });
  }

  /** 下载原图（预览显示的可能是后端重编码的大图，这里始终给原始文件） */
  function downloadOriginal() {
    const item = previewCurrent.value;
    const url = previewOriginalSrc.value;
    if (!item || !url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = item.fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  /** 内置节点照原顺序摆，只在 download 前面插一个删除，download 换成「下载原图」 */
  function renderPreviewToolbar({ nodes }: ImageRenderToolbarProps) {
    const remove = () =>
      h(
        NIcon,
        {
          size: 20,
          title: '删除（移入回收站）',
          style: 'cursor: pointer; margin: 0 6px; color: var(--n-toolbar-icon-color);',
          onClick: deleteFromPreview,
        },
        { default: () => h(TrashOutline) }
      );
    const download = () =>
      h(
        NIcon,
        {
          size: 20,
          title: '下载原图',
          style: 'cursor: pointer; margin: 0 6px; color: var(--n-toolbar-icon-color);',
          onClick: downloadOriginal,
        },
        { default: () => h(DownloadOutline) }
      );
    return [
      nodes.prev,
      nodes.next,
      nodes.rotateCounterclockwise,
      nodes.rotateClockwise,
      nodes.resizeToOriginalSize,
      nodes.zoomOut,
      nodes.zoomIn,
      remove(),
      download(),
      nodes.close,
    ];
  }

  return {
    previewShow,
    previewSrc,
    previewLoading,
    previewList,
    previewIndex,
    previewCurrent,
    openPreview,
    previewStep,
    deleteFromPreview,
    renderPreviewToolbar,
  };
}
