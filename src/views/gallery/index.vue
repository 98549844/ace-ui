<template>
  <!-- 弹窗/按钮还原 Bootstrap3，走 naive 的组件主题变量，不再用 !important 覆盖组件内部样式 -->
  <n-config-provider :theme-overrides="aceDialogTheme">
    <div class="ace-gallery">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)">Gallery</a>
        <small>
          <i class="ace-fa icon-angle">&#xf101;</i>
          responsive photo gallery using colorbox
        </small>
      </h1>
    </div>

    <!-- 旧页 pull-right 的 btn-app 删除全部按钮 -->
    <n-button class="btn-delete-all" type="error" size="small" @click="confirmDeleteAll">
      <template #icon>
        <n-icon :size="20"><i class="ace-fa">&#xf014;</i></n-icon>
      </template>
      Delete All
    </n-button>

    <!-- 旧页 panel-group 折叠面板；折叠交互交给 n-collapse，面板外观按 Ace 补样式 -->
    <n-collapse class="gallery-collapse" :default-expanded-names="[]" arrow-placement="left">
      <n-collapse-item name="dropzone">
        <template #arrow="{ collapsed }">
          <n-icon :size="18" color="#478fca">
            <i class="ace-fa">{{ collapsed ? '&#xf105;' : '&#xf107;' }}</i>
          </n-icon>
        </template>
        <template #header>
          <span class="collapse-title">
            Dropzone:
            <small>Drag &amp; drop file upload with image preview</small>
          </span>
        </template>

        <n-upload
          v-model:file-list="fileList"
          multiple
          :accept="accept"
          :max-file-size="30 * 1024 * 1024"
          :custom-request="customUpload"
          :on-remove="handleRemove"
          class="gallery-upload"
        >
          <n-upload-dragger>
            <div class="dz-message">
              <span class="dz-drop">
                <n-icon :size="36" color="#dd5a43"><i class="ace-fa">&#xf0da;</i></n-icon>
                Drop files
              </span>
              to upload
              <span class="dz-hint">(or click)</span>
              <br />
              <n-icon class="dz-cloud" :size="72" color="#478fca"><i class="ace-fa">&#xf0ee;</i></n-icon>
            </div>
          </n-upload-dragger>
        </n-upload>
      </n-collapse-item>
    </n-collapse>

    <!-- 旧页仅 ADMIN 可见：搜索框 + View All 开关（搜索功能旧版本就未完成，保留原样） -->
    <div v-if="isAdmin" class="gallery-filter">
      <n-input-group class="filter-search">
        <n-input v-model:value="keyword" placeholder="search 功能未完成" />
        <n-button>
          <template #icon>
            <n-icon :size="14"><i class="ace-fa">&#xf002;</i></n-icon>
          </template>
          Search
        </n-button>
      </n-input-group>

      <div class="filter-view-all">
        <label class="text-info">View All</label>
        <n-switch v-model:value="viewAll" size="small" />
      </div>
    </div>

    <div class="gallery-body">
      <!-- 旧页 colorbox 有左右箭头/键盘切换；naive 的 ImageGroup 原生就带箭嘴和 ←→ 键，
           所以整面图墙放进一个 group，点任意缩略图即可前后浏览 -->
      <n-image-group :show-toolbar="true">
        <ul class="ace-thumbnails">
          <li v-for="img in displayedImages" :key="img.fileName" :class="img.owner">
            <div class="thumb">
              <n-image
                :src="imageUrl(img)"
                :width="250"
                :height="250"
                object-fit="cover"
                class="thumb-image"
              />
              <div class="tools">
                <a href="javascript:void(0)" title="rotate left" @click="rotate(img, 'left')">
                  <n-icon :size="15"><i class="ace-fa">&#xf0e2;</i></n-icon>
                </a>
                <a href="javascript:void(0)" title="rotate right" @click="rotate(img, 'right')">
                  <n-icon :size="15"><i class="ace-fa">&#xf01e;</i></n-icon>
                </a>
                <a :href="downloadUrl(img)" title="download">
                  <n-icon :size="15" color="#69aa46"><i class="ace-fa">&#xf019;</i></n-icon>
                </a>
                <a href="javascript:void(0)" title="delete" @click="remove(img)">
                  <n-icon :size="15" color="#d15b47"><i class="ace-fa">&#xf00d;</i></n-icon>
                </a>
              </div>
            </div>
            <label class="text-info">&nbsp;&nbsp;&nbsp;{{ img.owner }}</label>
          </li>
        </ul>
      </n-image-group>

      <div ref="sentinel" class="load-sentinel">
        <n-spin v-if="loading" size="small" />
      </div>
    </div>

    <!-- 旧页 bootbox 确认框：标题栏 + 正文 + Cancel/OK 两个 Bootstrap 按钮 -->
    <n-modal
      v-model:show="showDeleteAll"
      preset="card"
      class="ace-dialog"
      style="width: 430px"
      title="Delete ALL photos."
    >
      <div class="ace-dialog-body">Are you sure delete ALL photos ?</div>
      <template #footer>
        <div class="ace-dialog-actions">
          <n-button :disabled="deletingAll" @click="showDeleteAll = false">Cancel</n-button>
          <n-button type="primary" :loading="deletingAll" @click="doDeleteAll">OK</n-button>
        </div>
      </template>
    </n-modal>
    </div>
  </n-config-provider>
</template>

<script lang="ts" setup>
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
  import {
    NButton,
    NCollapse,
    NCollapseItem,
    NConfigProvider,
    NIcon,
    NImage,
    NImageGroup,
    NInput,
    NInputGroup,
    NModal,
    NSpin,
    NSwitch,
    NUpload,
    NUploadDragger,
    type UploadFileInfo,
  } from 'naive-ui';
  import { useUser } from '@/store/modules/user';
  import {
    deleteAllGalleryImages,
    deleteGalleryImage,
    getGalleryImages,
    rotateGalleryImage,
    uploadGalleryImage,
    type GalleryItem,
  } from '@/api/gallery';

  defineOptions({ name: 'GalleryPage' });

  const userStore = useUser();
  const isAdmin = computed(() => userStore.isAdmin);
  const myAccount = computed(() => userStore.getUserInfo?.userAccount || '');
  const token = computed(() => userStore.getToken);

  /** 旧页 Dropzone 的 acceptedFiles */
  const accept = '.jpg,.gif,.png,.jpeg';

  const images = ref<GalleryItem[]>([]);
  const fileList = ref<UploadFileInfo[]>([]);
  const keyword = ref('');
  const viewAll = ref(true);
  const loading = ref(false);
  const page = ref(0);
  const hasMore = ref(true);
  const showDeleteAll = ref(false);
  const deletingAll = ref(false);

  /**
   * 弹窗还原 Bootstrap3：圆角 4px、标题 16px/700 #333、默认按钮白底 1px #ccc、
   * 主按钮 #3276b1 底 + #285e8e 边。与 Calendar 页保持同一套主题变量做法。
   */
  const aceDialogTheme = {
    Card: {
      borderRadius: '4px',
      borderColor: '#e5e5e5',
      titleTextColor: '#333',
      titleFontWeight: '700',
      titleFontSizeSmall: '16px',
      titleFontSizeMedium: '16px',
      titleFontSizeLarge: '16px',
      titleFontSizeHuge: '16px',
    },
    Button: {
      borderRadiusMedium: '4px',
      color: '#fff',
      colorHover: '#f5f5f5',
      colorPressed: '#ebebeb',
      border: '1px solid #ccc',
      borderHover: '1px solid #adadad',
      borderPressed: '1px solid #adadad',
      textColor: '#333',
      textColorHover: '#333',
      textColorPressed: '#333',
      textColorFocus: '#333',
      colorPrimary: '#3276b1',
      colorHoverPrimary: '#2a6496',
      colorPressedPrimary: '#285e8e',
      borderPrimary: '1px solid #285e8e',
      borderHoverPrimary: '1px solid #285e8e',
      borderPressedPrimary: '1px solid #285e8e',
      textColorPrimary: '#fff',
      textColorHoverPrimary: '#fff',
      textColorPressedPrimary: '#fff',
    },
  };

  /** View All 关掉时只看自己的图，等价旧页 displayView() 给 li 打 owner class 再 hide */
  const displayedImages = computed(() =>
    viewAll.value ? images.value : images.value.filter((img) => img.owner === myAccount.value)
  );

  function imageUrl(img: GalleryItem) {
    return `/naive/gallery/image/${img.fileName}${img.ext}?token=${token.value}`;
  }

  function downloadUrl(img: GalleryItem) {
    return `/naive/gallery/download/${img.fileName}?token=${token.value}`;
  }

  async function loadPage(reset = false) {
    // 未读数保护：滚动加载进行中时，重置（上传/旋转后）仍要放行，否则页面停在旧数据
    if (!reset && loading.value) return;
    loading.value = true;
    try {
      const next = reset ? 1 : page.value + 1;
      const data = (await getGalleryImages(next)) || [];
      page.value = next;
      images.value = reset ? data : [...images.value, ...data];
      // 后端 pageSize=30，取不满一页说明到底了
      hasMore.value = data.length >= 30;
    } finally {
      loading.value = false;
    }
  }

  /** n-upload 的自定义上传：一张图一个 uuid，与旧 Dropzone 的 sending 事件一致 */
  const uploadedUuids = new Map<string, string>();

  async function customUpload({ file, onFinish, onError }: any) {
    const uuid = crypto.randomUUID().replace(/-/g, '');
    try {
      await uploadGalleryImage(file.file as File, uuid);
    } catch {
      onError();
      return;
    }
    uploadedUuids.set(file.id, uuid);
    // 旧页 Dropzone 上传成功后会立刻 loadImages()；刷新放在回调之前，
    // 避免 onFinish 内部异常把图墙刷新一起吞掉
    await loadPage(true);
    onFinish({ file });
  }

  /** 旧页 Dropzone 的 removedfile：删掉上传列表里的一张，连带删掉服务端图片 */
  async function handleRemove({ file }: { file: UploadFileInfo }) {
    const uuid = uploadedUuids.get(file.id);
    fileList.value = fileList.value.filter((item) => item.id !== file.id);
    if (uuid) {
      uploadedUuids.delete(file.id);
      try {
        await deleteGalleryImage(uuid);
        await loadPage(true);
      } catch {
        // 拦截器已提示，图墙保持原样
      }
    }
    return true;
  }

  async function rotate(img: GalleryItem, direction: 'left' | 'right') {
    try {
      const rotated = await rotateGalleryImage(img.fileName, direction);
      // 旋转后后端换了 fileName，直接就地替换，避免整页重载
      const idx = images.value.findIndex((item) => item.fileName === img.fileName);
      if (idx >= 0 && rotated) {
        images.value[idx] = rotated;
      } else {
        await loadPage(true);
      }
    } catch {
      // 旧页旋转失败提示「图片处理中... 请稍后再试」，全局拦截器已经弹过错误，这里不再叠加
    }
  }

  async function remove(img: GalleryItem) {
    await deleteGalleryImage(img.fileName);
    images.value = images.value.filter((item) => item.fileName !== img.fileName);
  }

  function confirmDeleteAll() {
    showDeleteAll.value = true;
  }

  async function doDeleteAll() {
    deletingAll.value = true;
    try {
      await deleteAllGalleryImages();
      images.value = [];
      fileList.value = [];
      uploadedUuids.clear();
      showDeleteAll.value = false;
    } finally {
      deletingAll.value = false;
    }
  }

  // 瀑布流：滚到底自动加载下一页（旧页是 window scroll + appendImages）
  let observer: IntersectionObserver | null = null;
  const sentinel = ref<HTMLElement | null>(null);

  onMounted(async () => {
    await loadPage(true);
    observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasMore.value && !loading.value) {
        loadPage();
      }
    });
    if (sentinel.value) observer.observe(sentinel.value);
  });

  onBeforeUnmount(() => {
    observer?.disconnect();
  });
</script>

<style lang="less" scoped>
  /* 照旧 Ace 的 page-header + panel + ace-thumbnails */
  .ace-gallery {
    .page-header {
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e3e9ee;

      h1 {
        margin: 0;
        font-size: 24px;
        font-weight: 100;
        color: #2679b5;

        a {
          color: #2679b5;
        }

        small {
          margin-left: 6px;
          font-size: 14px;
          color: #8089a0;
        }

        .icon-angle {
          margin-right: 4px;
          font-style: normal;
          color: #808695;
        }
      }
    }

    .btn-delete-all {
      float: right;
      margin-bottom: 10px;
      background-color: #d15b47;
      border-color: #b74635;
    }

    /* Ace panel 外观（实测旧页）：1px #cdd8e3 边框、灰头 #f5f5f5，n-collapse 只提供折叠能力 */
    .gallery-collapse {
      clear: both;
      margin-bottom: 20px;

      :deep(.n-collapse-item) {
        border: 1px solid #cdd8e3;
        border-radius: 0;
      }

      /* 用户要求折叠头这行文字/图标放大，便于点击（旧页 13px / 34px 高，这里放大一档） */
      :deep(.n-collapse-item__header) {
        min-height: 44px;
        padding: 0 12px;
        background-color: #f5f5f5;
        background-image: none;
        border-radius: 3px 3px 0 0;
      }

      :deep(.n-collapse-item__header-main) {
        font-size: 15px;
        font-weight: 400;
        line-height: 15px;
        color: #478fca;
      }

      /* 旧页是 fa-angle-right / fa-angle-down 的 chevron，不是 naive 默认三角 */
      :deep(.n-collapse-item__arrow) {
        color: #478fca;
        font-size: 18px;
      }

      .collapse-title {
        font-size: 15px;
        color: #478fca;

        small {
          margin-left: 4px;
          font-size: 11px;
          color: #777;
        }
      }

      :deep(.n-collapse-item__content-inner) {
        padding: 15px;
      }
    }

    .gallery-upload {
      display: block;

      /* 旧页 .well 的 margin: 0 0 20px */
      margin-bottom: 20px;

      :deep(.n-upload-trigger) {
        display: block;
      }

      /* 旧页 .dropzone.well：20px 内边距、#f5f5f5 底、1px #e3e3e3 实线、10px 圆角、最小 150px */
      :deep(.n-upload-dragger) {
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        min-height: 150px;
        padding: 20px;
        background-color: #f5f5f5;
        border: 1px solid #e3e3e3;
        border-radius: 10px;
      }
    }

    /* 旧页 .dz-message 实测：24px/#393939、行高 32px */
    .dz-message {
      font-size: 24px;
      line-height: 32px;
      color: #393939;
      text-align: center;

      .dz-drop {
        font-size: 36px;
        font-weight: 700;
        color: #555;
      }

      .dz-hint {
        font-size: 19.2px;
        color: #777;
      }

      .dz-cloud {
        margin-top: 4px;
      }
    }

    .gallery-filter {
      display: flex;
      align-items: center;
      gap: 20px;
      margin: 15px 0;

      .filter-search {
        width: 25%;
        min-width: 260px;
      }

      .filter-view-all {
        display: flex;
        align-items: center;
        gap: 8px;

        .text-info {
          color: #3a87ad;
          font-size: 13px;
        }
      }
    }

    .gallery-body {
      margin: 0 -12px;
    }

    .ace-thumbnails {
      display: flex;
      flex-wrap: wrap;
      margin: 0;
      padding: 0;
      list-style: none;

      li {
        position: relative;
        margin: 12px;
        border: 1px solid #ddd;
        background-color: #fff;
        line-height: 0;
      }

      .thumb {
        position: relative;
        overflow: hidden;
      }

      .thumb-image {
        display: block;
      }

      /* 旧页 tools 悬浮在缩略图底部，默认半透明黑底 */
      .tools {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        padding: 6px 0;
        background-color: rgb(0 0 0 / 40%);
        text-align: center;
        line-height: 1;
        opacity: 0;
        transition: opacity 0.15s;
      }

      li:hover .tools {
        opacity: 1;
      }

      .tools a {
        display: inline-block;
        margin: 0 8px;
        color: #fff;
        text-decoration: none;
      }

      label {
        display: block;
        padding: 2px 0 4px;
        font-size: 12px;
        font-weight: 400;
        color: #3a87ad;
        line-height: 1.4;
      }
    }

    .load-sentinel {
      height: 40px;
      text-align: center;
    }

    /* 暗色: 折叠面板/拖拽区/缩略图卡的浅灰底与深灰文字 */
    body.ace-dark & {
      .page-header {
        border-bottom-color: var(--ace-border);

        h1 small,
        h1 .icon-angle {
          color: var(--ace-text-weak);
        }
      }

      .gallery-collapse {
        :deep(.n-collapse-item) {
          border-color: var(--ace-border);
        }

        :deep(.n-collapse-item__header) {
          background-color: var(--ace-head-bg);
        }

        .collapse-title small {
          color: var(--ace-text-weak);
        }
      }

      .gallery-upload {
        :deep(.n-upload-dragger) {
          background-color: var(--ace-head-bg);
          border-color: var(--ace-border);
        }
      }

      .dz-message {
        color: var(--ace-text);

        .dz-drop,
        .dz-hint {
          color: var(--ace-text-weak);
        }
      }

      .ace-thumbnails li {
        background-color: var(--ace-surface);
        border-color: var(--ace-border);
      }
    }
  }
</style>

<!-- 删除确认框：n-modal teleport 到 body，拿不到组件的 scoped 属性，只能写成非 scoped 规则 -->
<style lang="less">
  .ace-dialog {
    .n-card-header {
      padding: 15px 20px;
      border-bottom: 1px solid #e5e5e5;
    }

    .n-card__content {
      padding: 20px;
    }

    .n-card__footer {
      padding: 15px 20px;
      border-top: 1px solid #e5e5e5;
    }
  }

  .ace-dialog-body {
    font-size: 14px;
    color: #333;
  }

  .ace-dialog-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }

  /* 暗色: 弹窗卡片分隔线与正文色 */
  body.ace-dark .ace-dialog {
    .n-card-header {
      border-bottom-color: var(--ace-border);
    }

    .n-card__footer {
      border-top-color: var(--ace-border);
    }
  }

  body.ace-dark .ace-dialog-body {
    color: var(--ace-text);
  }
</style>
