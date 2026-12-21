<template>
  <n-config-provider :theme-overrides="aceDialogTheme">
    <div class="ace-media">
      <div class="page-header">
        <h1>
          <a href="javascript:void(0)">Media</a>
          <small>
            <i class="ace-fa icon-double-angle">&#xf101;</i>
            Upload &amp;&amp; List Ace media playground
          </small>
        </h1>
      </div>

      <div class="media-row">
        <div class="media-col-7">
          <!-- 旧页 panel-group 折叠面板；折叠交互交给 n-collapse，面板外观按 Ace 补样式 -->
          <n-collapse class="media-collapse" :default-expanded-names="[]" arrow-placement="left">
            <n-collapse-item name="mediaUpload">
              <template #arrow="{ collapsed }">
                <n-icon :size="18" color="#478fca">
                  <i class="ace-fa">{{ collapsed ? '&#xf105;' : '&#xf107;' }}</i>
                </n-icon>
              </template>
              <template #header>
                <span class="collapse-title">
                  <strong>Media dropzone:</strong>
                  <small>Drag &amp; drop media upload with screenshot preview</small>
                </span>
              </template>

              <n-upload
                v-model:file-list="fileList"
                multiple
                :accept="accept"
                :custom-request="customUpload"
                :on-remove="handleRemove"
                class="media-upload"
              >
                <n-upload-dragger>
                  <div class="dz-message">
                    <span class="dz-drop">
                      <n-icon :size="36" color="#dd5a43"><i class="ace-fa">&#xf0da;</i></n-icon>
                      Drop media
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
        </div>
      </div>

      <div class="media-row">
        <div class="media-col-12">
          <ul class="ace-thumbnails clearfix">
            <li v-for="video in videos" :key="video.fileName">
              <a href="javascript:void(0)" class="play" @click="play(video)">
                <img width="300" height="300" alt="300x300" :src="posterUrl(video)" />
              </a>
              <div class="tools tools-bottom">
                <a
                  v-if="video.status === 'uploaded'"
                  href="javascript:void(0)"
                  title="fragment"
                  :class="{ disabled: fragmenting === video.fileName }"
                  @click="fragment(video)"
                >
                  <n-icon :size="18" color="#9585bf"><i class="ace-fa">&#xf021;</i></n-icon>
                </a>
                <a href="javascript:void(0)" title="delete" @click="confirmDelete(video)">
                  <n-icon :size="18" color="#d15b47"><i class="ace-fa">&#xf00d;</i></n-icon>
                </a>
              </div>
              <label class="text-info">&nbsp;&nbsp;&nbsp;{{ video.owner }}</label>
            </li>
          </ul>
        </div>
      </div>

      <!-- 旧页 bootbox 确认框：标题栏 + 正文 + Cancel/OK 两个 Bootstrap 按钮 -->
      <n-modal
        v-model:show="showDelete"
        preset="card"
        class="ace-dialog"
        style="width: 430px"
        title="Delete video."
      >
        <div class="ace-dialog-body">Are you sure delete this video ?</div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button :disabled="deleting" @click="showDelete = false">Cancel</n-button>
            <n-button type="primary" :loading="deleting" @click="doDelete">OK</n-button>
          </div>
        </template>
      </n-modal>

      <!-- 旧页 loadingVideo() 的 "Media Streaming processing ..." 弹窗 -->
      <n-modal
        v-model:show="loading"
        preset="card"
        class="ace-dialog"
        style="width: 380px"
        title="Media Streaming processing ..."
        :closable="false"
        :mask-closable="false"
      >
        <div class="ace-dialog-loading">
          <n-spin size="small" />
        </div>
      </n-modal>
    </div>
  </n-config-provider>
</template>

<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import {
    NButton,
    NCollapse,
    NCollapseItem,
    NConfigProvider,
    NIcon,
    NModal,
    NSpin,
    NUpload,
    NUploadDragger,
    type UploadFileInfo,
  } from 'naive-ui';
  import { useUser } from '@/store/modules/user';
  import {
    deleteMedia,
    fragmentMedia,
    getMediaList,
    mediaDefaultUrl,
    mediaThumbnailUrl,
    uploadMedia,
    type MediaItem,
  } from '@/api/media';

  defineOptions({ name: 'MediaPage' });

  const router = useRouter();
  const userStore = useUser();
  const token = computed(() => userStore.getToken);

  /** 旧页 acceptedFiles：视频后缀 */
  const accept =
    '.wmv,.asf,.asx,.rm,.rmvb,.mpg,.mpeg,.mpe,.3gp,.mov,.mp4,.m4v,.avi,.dat,.mkv,.flv,.vob';

  const videos = ref<MediaItem[]>([]);
  const fileList = ref<UploadFileInfo[]>([]);
  const loading = ref(false);
  const fragmenting = ref('');
  const showDelete = ref(false);
  const deleting = ref(false);
  const pending = ref<MediaItem | null>(null);

  /** 与 gallery 保持同一套 Bootstrap3 弹窗外观 */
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

  /** status=uploaded 时旧页统一用 default.jpg 占位，切片完成后才用真实 thumbnail */
  function posterUrl(video: MediaItem) {
    return video.status === 'uploaded'
      ? mediaDefaultUrl(token.value)
      : mediaThumbnailUrl(video.fileName, token.value);
  }

  async function loadList() {
    loading.value = true;
    try {
      videos.value = (await getMediaList()) || [];
    } finally {
      loading.value = false;
    }
  }

  /** n-upload 的自定义上传：一个视频一个 uuid，与旧 Dropzone 的 sending 事件一致 */
  const uploadedUuids = new Map<string, string>();

  async function customUpload({ file, onFinish, onError }: any) {
    const uuid = crypto.randomUUID().replace(/-/g, '');
    try {
      await uploadMedia(file.file as File, uuid);
    } catch {
      onError();
      return;
    }
    uploadedUuids.set(file.id, uuid);
    // 旧页 Dropzone success 后重新拉 getThumbnail
    await loadList();
    onFinish({ file });
  }

  /** 旧页 removedfile：上传列表里删一条，连带删服务端视频 */
  async function handleRemove({ file }: { file: UploadFileInfo }) {
    const uuid = uploadedUuids.get(file.id);
    fileList.value = fileList.value.filter((item) => item.id !== file.id);
    if (uuid) {
      uploadedUuids.delete(file.id);
      try {
        await deleteMedia(uuid);
        await loadList();
      } catch {
        // 拦截器已提示
      }
    }
    return true;
  }

  function play(video: MediaItem) {
    router.push({ path: '/media/play', query: { playId: video.fileName } });
  }

  /** 旧页 .videoFragment：FFmpeg 切片，完成后把该行换成真实缩略图并允许播放 */
  async function fragment(video: MediaItem) {
    if (fragmenting.value) return;
    fragmenting.value = video.fileName;
    try {
      await fragmentMedia(video.fileName);
      await loadList();
    } catch {
      // 旧页这里直接跳 500.html，迁移版交给全局拦截器提示
    } finally {
      fragmenting.value = '';
    }
  }

  function confirmDelete(video: MediaItem) {
    pending.value = video;
    showDelete.value = true;
  }

  async function doDelete() {
    if (!pending.value) return;
    deleting.value = true;
    try {
      await deleteMedia(pending.value.fileName);
      videos.value = videos.value.filter((item) => item.fileName !== pending.value?.fileName);
      showDelete.value = false;
    } finally {
      deleting.value = false;
    }
  }

  onMounted(loadList);
</script>

<style lang="less" scoped>
  /* 照旧 Ace 的 page-header + panel + ace-thumbnails（数值取自 8088/ace/media.html 的 computed style） */
  .ace-media {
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

        .icon-double-angle {
          margin-right: 4px;
          font-style: normal;
          font-size: 14px;
          color: #8089a0;
        }
      }
    }

    /* 旧页 Bootstrap 栅格：面板 col-sm-7，图墙 col-xs-12 */
    .media-row {
      display: flex;
      flex-wrap: wrap;
      margin: 0 -12px;
    }

    .media-col-7 {
      flex: 0 0 58.3333%;
      max-width: 58.3333%;
      padding: 0 12px;
    }

    .media-col-12 {
      flex: 0 0 100%;
      max-width: 100%;
      padding: 0 12px;
    }

    @media (max-width: 767px) {
      .media-col-7 {
        flex: 0 0 100%;
        max-width: 100%;
      }
    }

    /* Ace panel 外观：1px #cdd8e3 边框、灰头 #f5f5f5，n-collapse 只提供折叠能力 */
    .media-collapse {
      margin-bottom: 20px;

      :deep(.n-collapse-item) {
        border: 1px solid #cdd8e3;
        border-radius: 0;
      }

      /* 与 Gallery 页一致：44px 头、15px 标题，便于点击 */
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

      :deep(.n-collapse-item__arrow) {
        color: #478fca;
        font-size: 18px;
      }

      .collapse-title {
        font-size: 15px;
        color: #478fca;

        strong {
          font-weight: 700;
        }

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

    .media-upload {
      display: block;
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

    /* 旧页 ace-thumbnails：li margin 2px + 2px #333 边框；tools-bottom 28px 高，hover 从 bottom:-30px 滑上来 */
    .ace-thumbnails {
      display: flex;
      flex-wrap: wrap;
      margin: 0;
      padding: 0;
      list-style: none;

      > li {
        position: relative;
        overflow: hidden;
        margin: 2px;
        border: 2px solid #333;
        background-color: #fff;
        line-height: 0;
      }

      > li > a {
        display: block;
        position: relative;
      }

      img {
        display: block;
      }

      .tools {
        position: absolute;
        left: 0;
        right: 0;
        height: 28px;
        text-align: center;
        background-color: rgb(0 0 0 / 55%);
        transition: all 0.2s ease;
      }

      .tools-bottom {
        top: auto;
        bottom: -30px;
      }

      > li:hover .tools-bottom {
        bottom: 0;
      }

      .tools a {
        display: inline-block;
        padding: 0 4px;
        color: #fff;
        font-size: 18px;
        font-weight: 400;
        text-decoration: none;
      }

      .tools a:hover {
        color: #c9e2ea;
      }

      .tools a.disabled {
        opacity: 0.5;
        pointer-events: none;
      }

      label {
        display: block;
        padding: 2px 0 4px;
        font-size: 13px;
        font-weight: 400;
        color: #3a87ad;
        line-height: 1.4;
      }
    }

    /* 暗色: 折叠面板/拖拽区的浅灰底与深灰文字 */
    body.ace-dark & {
      .page-header {
        border-bottom-color: var(--ace-border);

        h1 small,
        h1 .icon-double-angle {
          color: var(--ace-text-weak);
        }
      }

      .media-collapse {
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

      .media-upload {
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

      .ace-thumbnails > li {
        background-color: var(--ace-surface);
      }
    }
  }
</style>

<!-- 弹窗 teleport 到 body，拿不到 scoped 属性，只能写成非 scoped 规则 -->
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

  .ace-dialog-loading {
    display: flex;
    justify-content: center;
    padding: 6px 0;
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
