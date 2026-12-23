<template>
  <!-- 弹窗/按钮还原 Bootstrap3，走 naive 的组件主题变量 -->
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

      <!-- 旧页 pull-right 的 btn-app 删除全部按钮 -->
      <n-button class="btn-delete-all" type="error" size="small" @click="confirmDeleteAll">
        <template #icon>
          <n-icon :size="20"><i class="ace-fa">&#xf014;</i></n-icon>
        </template>
        Delete All
      </n-button>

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
            :max-file-size="maxFileSize"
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

      <!-- 与 Gallery 同一套筛选：仅 ADMIN 可见的 owner 多选 + 按账号搜索 -->
      <div v-if="isAdmin" class="media-filter">
        <n-select
          v-model:value="ownerDraft"
          class="filter-owner"
          multiple
          filterable
          clearable
          :max-tag-count="2"
          placeholder="All owners"
          :options="ownerSelectOptions"
          @search="onOwnerSearch"
          @keyup.enter="applyOwners()"
          @blur="applyOwners()"
          @update:show="(show: boolean) => !show && applyOwners()"
        />

        <n-input-group class="filter-search">
          <n-input
            v-model:value="keyword"
            clearable
            placeholder="search user account"
            @keyup.enter="applySearch"
            @clear="applySearch"
          />
          <n-button @click="applySearch">
            <template #icon>
              <n-icon :size="14"><i class="ace-fa">&#xf002;</i></n-icon>
            </template>
            Search
          </n-button>
        </n-input-group>
      </div>

      <div class="media-row">
        <div class="media-col-12">
          <ul class="ace-thumbnails clearfix">
            <li v-for="video in videos" :key="`${video.owner}/${video.name}`">
              <a href="javascript:void(0)" class="play" @click="play(video)">
                <img width="300" height="300" alt="300x300" :src="thumbUrl(video)" />
              </a>
              <div class="tools tools-bottom">
                <a
                  v-if="video.status === 'uploaded'"
                  href="javascript:void(0)"
                  title="fragment"
                  :class="{ disabled: fragmenting === video.name }"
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

          <div ref="sentinel" class="load-sentinel">
            <n-spin v-if="loading" size="small" />
          </div>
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

      <n-modal
        v-model:show="showDeleteAll"
        preset="card"
        class="ace-dialog"
        style="width: 430px"
        title="Delete ALL videos."
      >
        <div class="ace-dialog-body">
          <div>Are you sure delete ALL videos ?</div>
          <div class="ace-dialog-owner">owner: {{ deleteAllTarget }}</div>
        </div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button :disabled="deletingAll" @click="showDeleteAll = false">Cancel</n-button>
            <n-button type="primary" :loading="deletingAll" @click="doDeleteAll">OK</n-button>
          </div>
        </template>
      </n-modal>

      <!-- 旧页 loadingVideo() 的 "Media Streaming processing ..." 弹窗 -->
      <n-modal
        v-model:show="fragmentingModal"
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
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import {
    NButton,
    NCollapse,
    NCollapseItem,
    NConfigProvider,
    NIcon,
    NInput,
    NInputGroup,
    NModal,
    NSelect,
    NSpin,
    NUpload,
    NUploadDragger,
    useMessage,
    type UploadFileInfo,
  } from 'naive-ui';
  import { useUser } from '@/store/modules/user';
  import {
    deleteAllMedia,
    deleteMedia,
    fragmentMedia,
    getMediaOwners,
    getMediaVideos,
    mediaThumbnailUrl,
    searchMediaOwners,
    uploadMedia,
    type MediaItem,
  } from '@/api/media';

  defineOptions({ name: 'MediaPage' });

  const router = useRouter();
  const userStore = useUser();
  const message = useMessage();
  const isAdmin = computed(() => userStore.isAdmin);
  const myAccount = computed(() => userStore.getUserInfo?.userAccount || '');
  const token = computed(() => userStore.getToken);

  /** 旧页 acceptedFiles：视频后缀 */
  const accept =
    '.wmv,.asf,.asx,.rm,.rmvb,.mpg,.mpeg,.mpe,.3gp,.mov,.mp4,.m4v,.avi,.dat,.mkv,.flv,.vob';

  /**
   * 单个视频大小上限（MB）。要改上传大小，三处一起改：
   * 1) 这里（前端先拦，给出明确提示）；
   * 2) ace-ui/nginx.conf 的 client_max_body_size（默认 1m，传大视频会变 413，改完要重建 ace-ui）；
   * 3) 后端 multipart（application-*.yml 里目前是 -1 = 不限制）。
   */
  const MAX_UPLOAD_MB = 200;
  const maxFileSize = MAX_UPLOAD_MB * 1024 * 1024;

  const videos = ref<MediaItem[]>([]);
  const fileList = ref<UploadFileInfo[]>([]);
  const loading = ref(false);
  const page = ref(0);
  const hasMore = ref(true);
  const fragmenting = ref('');
  const fragmentingModal = ref(false);
  const showDelete = ref(false);
  const deleting = ref(false);
  const pending = ref<MediaItem | null>(null);
  const showDeleteAll = ref(false);
  const deletingAll = ref(false);

  /** 输入框里的内容；回车或点 Search 才生效 */
  const keyword = ref('');
  const appliedKeyword = ref('');
  /** ADMIN 的 owner 多选：draft = 下拉勾选，applied = Enter/失焦后真正查询的范围，默认自己 */
  const ownerDraft = ref<string[]>([]);
  const appliedOwners = ref<string[]>([]);
  const ownerOptions = ref<{ label: string; value: string }[]>([]);
  const ownerRemoteOptions = ref<{ label: string; value: string }[]>([]);

  const ownerSelectOptions = computed(() => {
    const seen = new Set<string>();
    const merged: { label: string; value: string }[] = [];
    for (const option of [...ownerRemoteOptions.value, ...ownerOptions.value]) {
      if (seen.has(option.value)) continue;
      seen.add(option.value);
      merged.push(option);
    }
    return merged;
  });

  /** 有搜索词时按搜索词查（不叠加 owner），否则按已生效的 owner 多选 */
  const effectiveOwners = computed<string[] | undefined>(() => {
    if (appliedKeyword.value) return undefined;
    return appliedOwners.value.length ? appliedOwners.value : undefined;
  });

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

  /** 缩略图：后端没有 thumbs 时会自己退回 default.jpg，未切片也显示占位图 */
  function thumbUrl(video: MediaItem) {
    return mediaThumbnailUrl(video.name, video.owner, token.value);
  }

  async function loadPage(reset = false) {
    if (!reset && loading.value) return;
    loading.value = true;
    try {
      const next = reset ? 1 : page.value + 1;
      const data = await getMediaVideos(next, 30, effectiveOwners.value, appliedKeyword.value || undefined);
      const items = data?.items || [];
      page.value = next;
      videos.value = reset ? items : [...videos.value, ...items];
      hasMore.value = videos.value.length < (data?.total ?? 0);
    } finally {
      loading.value = false;
    }
  }

  function applySearch() {
    appliedKeyword.value = keyword.value.trim();
    loadPage(true);
  }

  function applyOwners() {
    const next = [...ownerDraft.value];
    const same =
      next.length === appliedOwners.value.length &&
      next.every((value, index) => value === appliedOwners.value[index]);
    if (same) return;
    appliedOwners.value = next;
    if (next.length && keyword.value.trim()) {
      keyword.value = '';
      appliedKeyword.value = '';
    }
    loadPage(true);
  }

  async function loadOwners() {
    if (!isAdmin.value) return;
    try {
      const list = await getMediaOwners();
      ownerOptions.value = (list || []).map((item) => ({
        label: item.count > 0 ? `${item.owner} (${item.count})` : item.owner,
        value: item.owner,
      }));
    } catch {
      // 拦截器已提示；下拉留空即可
    }
  }

  let ownerSearchTimer: ReturnType<typeof setTimeout> | undefined;
  function onOwnerSearch(query: string) {
    const kw = (query || '').trim();
    if (ownerSearchTimer) clearTimeout(ownerSearchTimer);
    if (!kw) {
      ownerRemoteOptions.value = [];
      return;
    }
    const lower = kw.toLowerCase();
    const localHit = ownerOptions.value.some((option) => option.value.toLowerCase().includes(lower));
    if (localHit) {
      ownerRemoteOptions.value = [];
      return;
    }
    ownerSearchTimer = setTimeout(async () => {
      try {
        const list = await searchMediaOwners(kw);
        ownerRemoteOptions.value = (list || []).map((item) => ({
          label: item.count > 0 ? `${item.owner} (${item.count})` : item.owner,
          value: item.owner,
        }));
      } catch {
        ownerRemoteOptions.value = [];
      }
    }, 250);
  }

  /** Delete All 的作用对象：必须显式选中的账号，永远不会是"全部账号" */
  const deleteAllTargets = computed(() => appliedOwners.value);
  const deleteAllTarget = computed(() =>
    deleteAllTargets.value.length ? deleteAllTargets.value.join(', ') : '(none selected)'
  );

  /** 失败原因要能看懂：把字节数换成 MB */
  function sizeText(bytes?: number) {
    if (!bytes) return '';
    return bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1)}MB`
      : `${Math.max(1, Math.round(bytes / 1024))}KB`;
  }

  /** n-upload 的自定义上传：一个视频一个 uuid（同时作为 SFTP 文件名），与旧 Dropzone 一致 */
  const uploadedNames = new Map<string, { name: string; owner: string }>();

  async function customUpload({ file, onFinish, onError }: any) {
    const raw = file.file as File;
    if (raw && raw.size > maxFileSize) {
      message.error(`「${raw.name}」${sizeText(raw.size)}，超过单个视频 ${MAX_UPLOAD_MB}MB 上限`, {
        duration: 6000,
      });
      onError();
      return;
    }
    const uuid = crypto.randomUUID().replace(/-/g, '');
    try {
      // 上传只落到自己的 media 目录，ADMIN 也一样（不提供"替别人上传"入口）
      const names = await uploadMedia(raw, uuid);
      const name = names?.[0];
      if (name) {
        uploadedNames.set(file.id, { name, owner: myAccount.value });
      }
    } catch (err: any) {
      // 拦截器已把 413/502 等翻译成人话，这里补上"哪个文件、多大"
      const reason = err?.message || '上传失败';
      message.error(`「${raw?.name || '文件'}」${sizeText(raw?.size)} 上传失败：${reason}`, {
        duration: 6000,
      });
      onError();
      return;
    }
    await loadPage(true);
    await loadOwners();
    onFinish({ file });
  }

  /** 旧页 removedfile：上传列表里删一条，连带删服务端视频 */
  async function handleRemove({ file }: { file: UploadFileInfo }) {
    const uploaded = uploadedNames.get(file.id);
    fileList.value = fileList.value.filter((item) => item.id !== file.id);
    if (uploaded) {
      uploadedNames.delete(file.id);
      try {
        await deleteMedia(uploaded.name, uploaded.owner);
        await loadPage(true);
      } catch {
        // 拦截器已提示
      }
    }
    return true;
  }

  /** 播放：只有切片就绪(fragment)才能播；缓存丢了要重新点 Fragment */
  function play(video: MediaItem) {
    if (video.status !== 'fragment') {
      message.warning('This video is not fragmented yet, click Fragment first');
      return;
    }
    router.push({ path: '/media/play', query: { playId: video.fileName } });
  }

  /** 旧页 .videoFragment：FFmpeg 切片，完成后换成真实缩略图并允许播放 */
  async function fragment(video: MediaItem) {
    if (fragmenting.value) return;
    fragmenting.value = video.name;
    fragmentingModal.value = true;
    try {
      const updated = await fragmentMedia(video.name, video.owner);
      const idx = videos.value.findIndex(
        (item) => item.name === video.name && item.owner === video.owner
      );
      if (idx >= 0 && updated) {
        // 就地替换，thumbModified 变了才会重新拉缩略图（URL 里不带 v，浏览器缓存 5 分钟）
        videos.value[idx] = { ...updated, lastModified: Date.now() };
      } else {
        await loadPage(true);
      }
      await loadOwners();
    } catch (err: any) {
      message.error(`Fragment failed: ${err?.message || 'unknown error'}`, { duration: 6000 });
    } finally {
      fragmenting.value = '';
      fragmentingModal.value = false;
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
      await deleteMedia(pending.value.name, pending.value.owner);
      videos.value = videos.value.filter(
        (item) => !(item.name === pending.value?.name && item.owner === pending.value?.owner)
      );
      showDelete.value = false;
      await loadOwners();
    } finally {
      deleting.value = false;
    }
  }

  function confirmDeleteAll() {
    // 下拉刚被清空、还没失焦时就点 Delete All，applied 仍是旧值：先同步一次再判断，
    // 否则会出现"界面显示 All owners、确认框里却写着某个账号"的错位
    applyOwners();
    // 一个 owner 都没选就点 Delete All = 想清空整个视频库，危险且不可恢复，直接拦住
    if (isAdmin.value && !deleteAllTargets.value.length) {
      message.warning('Select at least one owner before Delete All');
      return;
    }
    showDeleteAll.value = true;
  }

  async function doDeleteAll() {
    deletingAll.value = true;
    try {
      const targets = isAdmin.value ? deleteAllTargets.value : [myAccount.value];
      for (const target of targets) {
        await deleteAllMedia(target);
      }
      showDeleteAll.value = false;
      uploadedNames.clear();
      fileList.value = [];
      await loadPage(true);
      await loadOwners();
    } finally {
      deletingAll.value = false;
    }
  }

  // 滚到底自动加载下一页（旧页是 window scroll + append）
  let observer: IntersectionObserver | null = null;
  const sentinel = ref<HTMLElement | null>(null);

  onMounted(async () => {
    // 默认只看自己的视频：下拉默认值 = currentUser
    if (myAccount.value) {
      ownerDraft.value = [myAccount.value];
      appliedOwners.value = [myAccount.value];
    }
    await Promise.all([loadPage(true), loadOwners()]);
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
  /* 照旧 Ace 的 page-header + panel + ace-thumbnails（数值取自旧 media.html） */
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

    .btn-delete-all {
      float: right;
      margin-bottom: 10px;
      background-color: #d15b47;
      border-color: #b74635;
    }

    /* 旧页 Bootstrap 栅格：面板 col-sm-7，图墙 col-xs-12 */
    .media-row {
      clear: both;
      display: flex;
      flex-wrap: wrap;
      margin: 0 -12px;
    }

    .media-col-12 {
      flex: 0 0 100%;
      max-width: 100%;
      padding: 0 12px;
    }

    /* Ace panel 外观：1px #cdd8e3 边框、灰头 #f5f5f5，n-collapse 只提供折叠能力 */
    .media-collapse {
      margin-bottom: 20px;

      :deep(.n-collapse-item) {
        border: 1px solid #cdd8e3;
        border-radius: 0;
      }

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

    /* 与 Gallery 同款筛选区：owner 多选与搜索框同一行、同一高度 */
    .media-filter {
      display: flex;
      align-items: center;
      gap: 20px;
      margin: 15px 0;

      .filter-owner {
        width: 260px;
        min-width: 220px;
      }

      .filter-search {
        width: 25%;
        min-width: 260px;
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

      /* 旧页 <img width=300 height=300>：统一裁成正方形格子，竖屏视频也不会把行拉高 */
      img {
        display: block;
        width: 300px;
        height: 300px;
        object-fit: cover;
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

    .load-sentinel {
      height: 40px;
      text-align: center;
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
        border-color: var(--ace-border);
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

  .ace-dialog-owner {
    margin-top: 6px;
    font-size: 12px;
    color: #888;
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
