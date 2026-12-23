import { computed, h, ref, type Ref } from 'vue';
import { NIcon, useDialog, useMessage, type ImageRenderToolbarProps } from 'naive-ui';
import { TrashOutline } from '@vicons/ionicons5';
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
  /** 同一目录里的图片：工具栏 ‹ › 在它们之间切，不用关掉再点下一张 */
  const previewList = ref<SftpFileItem[]>([]);
  const previewIndex = ref(0);
  /** 切图时上一次的票据请求可能慢回来，序号对不上就丢掉，避免显示错图 */
  let previewReqId = 0;

  const previewCurrent = computed(() => previewList.value[previewIndex.value] || null);

  async function loadPreviewSrc() {
    const item = previewCurrent.value;
    if (!item) {
      previewSrc.value = '';
      return;
    }
    const seq = ++previewReqId;
    try {
      // 票据直连: 大图由浏览器流式加载, 不整块进内存
      const url = await netFiles.signedFileUrl({
        mount: mount() || undefined,
        path: item.remotePath,
      });
      if (seq !== previewReqId) return;
      previewSrc.value = url;
    } catch (error) {
      if (seq !== previewReqId) return;
      message.error((error as Error).message || '图片加载失败');
    }
  }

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

  /** 内置节点照原顺序摆，只在 download 前面插一个删除 */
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
    return [
      nodes.prev,
      nodes.next,
      nodes.rotateCounterclockwise,
      nodes.rotateClockwise,
      nodes.resizeToOriginalSize,
      nodes.zoomOut,
      nodes.zoomIn,
      remove(),
      nodes.download,
      nodes.close,
    ];
  }

  return {
    previewShow,
    previewSrc,
    previewList,
    previewIndex,
    previewCurrent,
    openPreview,
    previewStep,
    deleteFromPreview,
    renderPreviewToolbar,
  };
}
