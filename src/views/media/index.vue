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

          <ace-dropzone
  v-model:file-list="fileList"
  multiple
  :accept="accept"
  :max-file-size="maxFileSize"
  :custom-request="customUpload"
  :on-remove="handleRemove"
  title="Drop media"
/>
        </n-collapse-item>
      </n-collapse>

      <!-- 与 Gallery 同一套筛选：owner 多选/账号搜索仅 ADMIN；排序所有人可用 -->
      <div class="media-filter">
        <template v-if="isAdmin">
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
        </template>

        <n-select v-model:value="sort" class="filter-sort" :options="sortOptions" @update:value="reload" />

        <!-- 一键切片当前列表里所有"未切片"的视频；串行跑，别把 CPU 打满 -->
        <n-button class="btn-fragment-all" size="small" :disabled="!uploadedVideos.length || fragmenting.length > 0" @click="fragmentAll">
          Fragment all ({{ uploadedVideos.length }})
        </n-button>
      </div>

      <div class="media-row">
        <div class="media-col-12">
          <ul class="ace-thumbnails clearfix">
            <li v-for="video in videos" :key="`${video.owner}/${video.name}`">
              <a href="javascript:void(0)" class="play" @click="play(video)">
                <img alt="thumbnail" :src="thumbUrl(video)" />
              </a>
              <!-- 切片中的遮罩只盖住这一个格子，页面其他地方照常可用 -->
              <div v-if="isFragmenting(video)" class="fragment-overlay">
                <n-spin size="small" />
                <span>Processing…</span>
              </div>
              <div class="tools tools-bottom">
                <!-- 只在"后端确认还没切片"时露出切片 icon：已切片(本地 HLS 还在)就隐藏,
                     换环境/缓存丢了后端会重新判成未切片, icon 自然又出现 -->
                <a
                  v-if="canFragment(video)"
                  href="javascript:void(0)"
                  title="fragment"
                  :class="{ disabled: isFragmenting(video) }"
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

          <div v-if="!videos.length && !loading" class="media-empty">
            <template v-if="loadFailed">
              Media list failed to load.
              <n-button text type="primary" @click="reload">Retry</n-button>
            </template>
            <template v-else>No videos yet.</template>
          </div>

          <div ref="sentinel" class="load-sentinel">
            <n-spin v-if="loading" size="small" />
          </div>
        </div>
      </div>

    </div>
  </n-config-provider>
</template>

<script lang="ts" setup>
  import { computed, h, onBeforeUnmount, onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import {
    NButton,
    NCollapse,
    NCollapseItem,
    NConfigProvider,
    NIcon,
    NInput,
    NInputGroup,
    NSelect,
    NSpin,
    useDialog,
    useMessage,
  } from 'naive-ui';
  import { useUser } from '@/store/modules/user';
  import {
    deleteAllMedia,
    deleteMedia,
    fragmentMedia,
    getMediaOwners,
    getMediaVideos,
    mediaPlaylistUrl,
    mediaThumbnailUrl,
    mediaUuid,
    searchMediaOwners,
    uploadMedia,
    type MediaItem,
  } from '@/api/media';
  import { aceDialogTheme } from '@/theme/ace';
  import AceDropzone from '@/components/AceDropzone/index.vue';
  import { useDropUpload } from '@/hooks/useDropUpload';

  defineOptions({ name: 'MediaPage' });

  const router = useRouter();
  const userStore = useUser();
  const message = useMessage();
  const dialog = useDialog();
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
  const loading = ref(false);
  const page = ref(0);
  const hasMore = ref(true);
  const fragmenting = ref<string[]>([]);
  const pending = ref<MediaItem | null>(null);
  /** 本次列表请求是否失败（空态分"没视频"和"加载失败"） */
  const loadFailed = ref(false);
  /** 正在向后端核对切片状态（进页面 / 刷新 / 换筛选）：核对期间一律不露出切片 icon */
  const checkingFragments = ref(false);

  /** 排序：同秒上传的视频靠后端补 name 次序键，翻页不会重复/漏 */
  const sort = ref<'time' | 'name' | 'size' | 'sizeAsc'>('time');
  const sortOptions = [
    { label: 'Newest first', value: 'time' },
    { label: 'By name', value: 'name' },
    { label: 'Largest first', value: 'size' },
    { label: 'Smallest first', value: 'sizeAsc' },
  ];

  /** 当前列表里还没切片的视频（"Fragment all" 的作用对象） */
  const uploadedVideos = computed(() => videos.value.filter((video) => video.status !== 'fragment'));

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

  /** 切片中的视频（owner/name），支持多个视频同时切片：后端按 uuid 分段加锁，不同视频本来就并行 */
  function fragmentKey(video: MediaItem) {
    return `${video.owner}/${video.name}`;
  }

  function isFragmenting(video: MediaItem) {
    return fragmenting.value.includes(fragmentKey(video));
  }

  /**
   * 该不该显示切片 icon：只有"核对已完成且后端明确说未切片"才显示。
   * 核对中、状态未知(接口没给 status)、已切片(本地 HLS 还在) 一律隐藏。
   */
  function canFragment(video: MediaItem) {
    return !checkingFragments.value && video.status === 'uploaded';
  }

  /** 缩略图：后端没有 thumbs 时会自己退回 default.jpg，未切片也显示占位图 */
  function thumbUrl(video: MediaItem) {
    // 带 v=lastModified 打破浏览器缓存：切片完成后缩略图从 default.jpg 换成真实封面，
    // URL 不变的话浏览器会继续用缓存里的占位图（后端还有 Cache-Control: max-age=300）
    return mediaThumbnailUrl(video.name, video.owner, token.value, video.lastModified);
  }

  async function loadPage(reset = false) {
    if (!reset && loading.value) return;
    loading.value = true;
    // 重置列表 = 重新核对每个视频的切片状态, 核对期间切片 icon 全部收起
    if (reset) checkingFragments.value = true;
    try {
      const next = reset ? 1 : page.value + 1;
      const data = await getMediaVideos(
        next,
        30,
        effectiveOwners.value,
        appliedKeyword.value || undefined,
        sort.value
      );
      const items = data?.items || [];
      page.value = next;
      if (reset) {
        videos.value = items;
      } else {
        // 追加去重：翻页期间上传/删除会让同一条视频跨页出现两次（Vue 重复 key）
        const seen = new Set(videos.value.map((video) => fragmentKey(video)));
        videos.value = [...videos.value, ...items.filter((video) => !seen.has(fragmentKey(video)))];
      }
      hasMore.value = videos.value.length < (data?.total ?? 0);
      loadFailed.value = false;
    } catch {
      // 拦截器已提示；空态据此显示 Retry
      loadFailed.value = true;
    } finally {
      loading.value = false;
      checkingFragments.value = false;
    }
  }

  function reload() {
    return loadPage(true);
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


  /** 上传：一个视频一个 uuid 作为 SFTP 文件名，与 gallery 共用 useDropUpload */
  const dropUpload = useDropUpload({
    maxBytes: maxFileSize,
    limitText: `单个视频 ${MAX_UPLOAD_MB}MB`,
    upload: (file, fileName, onPercent) => uploadMedia(file, fileName, onPercent),
    owner: () => myAccount.value,
    reload: () => Promise.all([loadPage(true), loadOwners()]),
    removeRemote: ({ name, owner }) => deleteMedia(name, owner),
  });
  const { fileList, customUpload, handleRemove } = dropUpload;

  /**
   * 播放：列表里的 status 只是进页面那一眼的结果，页面一直开着时切片可能被清掉（换环境/清缓存），
   * 所以点播放时向后端实探一次清单，探不到就提示刷新 + 重新切片，不自动重核也不自动重切。
   */
  async function play(video: MediaItem) {
    const url = mediaPlaylistUrl(video.owner, mediaUuid(video.fileName), token.value);
    let ready = false;
    try {
      const res = await fetch(url, { credentials: 'include' });
      ready = res.ok;
    } catch {
      ready = false;
    }
    if (!ready) {
      // Refresh = 重新拉一遍列表(切片状态是后端实时算的, 刷新后 icon 就会回到该显示的样子)；OK 只关掉
      const inst = dialog.info({
        title: 'Slices not found',
        content: () =>
          h(
            'div',
            { class: 'ace-dialog-body' },
            'This video has no slice cache now (it may be lost after switching environment). Refresh the page and click Fragment to slice it again.'
          ),
        action: () =>
          h('div', { style: 'display:flex;gap:12px;justify-content:flex-end;width:100%' }, [
            h(
              NButton,
              {
                type: 'success',
                size: 'medium',
                onClick: () => {
                  inst?.destroy();
                  reload();
                },
              },
              { default: () => 'Refresh' }
            ),
            h(
              NButton,
              { size: 'medium', onClick: () => inst?.destroy() },
              { default: () => 'OK' }
            ),
          ]),
      });
      return;
    }
    router.push({
      path: '/media/play',
      query: { playId: video.fileName, owner: video.owner },
    });
  }

  /** 旧页 .videoFragment：FFmpeg 切片，完成后换成真实缩略图并允许播放 */
  async function fragment(video: MediaItem, force = false) {
    // 只挡"同一个视频重复点"，别的视频可以同时切片：后端按 uuid 分段加锁，不同视频本来就并行
    const key = fragmentKey(video);
    if (fragmenting.value.includes(key)) return;
    fragmenting.value = [...fragmenting.value, key];
    try {
      const updated = await fragmentMedia(video.name, video.owner, force);
      const idx = videos.value.findIndex(
        (item) => item.name === video.name && item.owner === video.owner
      );
      if (idx >= 0 && updated) {
        // 就地替换；lastModified 换成新时间，thumbUrl 里的 v 变了才会重新拉缩略图
        videos.value[idx] = { ...updated, lastModified: Date.now() };
      } else {
        await loadPage(true);
      }
      await loadOwners();
      message.success(`「${video.name}」${force ? '重新切片' : '切片'}完成`);
    } catch (err: any) {
      message.error(`Fragment failed: ${err?.message || 'unknown error'}`, { duration: 6000 });
    } finally {
      fragmenting.value = fragmenting.value.filter((item) => item !== key);
    }
  }

  /**
   * 一键切片当前列表里所有未切片视频。
   * 串行：后端虽然按 uuid 分段锁能并行，但每个转码都是 CPU 密集，一起上会把机器拖死。
   */
  async function fragmentAll() {
    const queue = [...uploadedVideos.value];
    if (!queue.length) return;
    let ok = 0;
    let failed = 0;
    for (const video of queue) {
      try {
        await fragment(video);
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    if (failed) {
      message.warning(`切片完成 ${ok} 个，失败 ${failed} 个（详见日志）`);
    } else {
      message.success(`已切片 ${ok} 个视频`);
    }
  }

  function confirmDelete(video: MediaItem) {
    pending.value = video;
    dialog.warning({
      title: 'Delete video.',
      content: () => h('div', { class: 'ace-dialog-body' }, 'Are you sure delete this video ?'),
      positiveText: 'OK',
      negativeText: 'Cancel',
      // 返回 Promise：naive 自己上 loading，删成功才关
      onPositiveClick: doDelete,
    });
  }

  async function doDelete() {
    const target = pending.value;
    if (!target) return;
    await deleteMedia(target.name, target.owner);
    videos.value = videos.value.filter((item) => !(item.name === target.name && item.owner === target.owner));
    pending.value = null;
    await loadOwners();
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
    dialog.warning({
      title: 'Delete ALL videos.',
      content: () =>
        h('div', { class: 'ace-dialog-body' }, [
          h('div', 'Are you sure delete ALL videos ?'),
          h('div', { class: 'ace-dialog-owner' }, `owner: ${deleteAllTarget.value}`),
        ]),
      positiveText: 'OK',
      negativeText: 'Cancel',
      onPositiveClick: doDeleteAll,
    });
  }

  async function doDeleteAll() {
    const targets = isAdmin.value ? deleteAllTargets.value : [myAccount.value];
    for (const target of targets) {
      await deleteAllMedia(target);
    }
    dropUpload.reset();
    await loadPage(true);
    await loadOwners();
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
      /* Delete All 是 float:right(旧页 pull-right)，这里必须 clear，
         否则浮动的按钮会压在折叠面板头上，看起来像按钮长在 dropzone 里面 */
      clear: both;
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


    /* 旧页 .dz-message 实测：24px/#393939、行高 32px */

    /* 与 Gallery 同款筛选区：owner 多选与搜索框同一行、同一高度 */
    .media-filter {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 20px;
      margin: 15px 0;

      .filter-owner {
        width: 260px;
        min-width: 220px;
      }

      .filter-search {
        width: 25%;
        min-width: 260px;
      }

      .filter-sort {
        width: 150px;
      }

      /* "Fragment all" 靠右，与 gallery 的 Delete selected 同一位置逻辑 */
      .btn-fragment-all {
        margin-left: auto;
      }
    }

    /* 空态：真的没视频 / 加载失败（后者带 Retry） */
    .media-empty {
      padding: 40px 0;
      font-size: 14px;
      color: #888;
      text-align: center;
    }

    /*
     * 图墙分两套尺寸，断点 767px（和项目里旧 Bootstrap 的 md 断点一致）：
     *
     * 电脑端(>767px)：沿用原先 config —— 每张固定 300px 的正方形，一行放得下多少放多少，
     *   不随窗口把图拉大，和旧页 <img width=300 height=300> 的观感一致。
     *
     * 手机端(<=767px)：与 Gallery 同一套自适应规则，一行 2~4 张：
     *   320~480px -> 2 列，480~700px -> 3 列，700px 以上 -> 4 列。
     */
    .ace-thumbnails {
      display: grid;
      grid-template-columns: repeat(auto-fill, 300px);
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;

      @media (max-width: 767px) {
        grid-template-columns: repeat(
          auto-fill,
          minmax(max(150px, calc((100% - 36px) / 4)), 1fr)
        );
      }

      > li {
        position: relative;
        min-width: 0;
        overflow: hidden;
        margin: 0;
        border: 2px solid #333;
        background-color: #fff;
        line-height: 0;
      }

      > li > a {
        display: block;
        position: relative;
      }

      /* 缩略图撑满格子并保持正方形裁切，竖屏视频也不会把行拉高 */
      img {
        display: block;
        width: 100%;
        height: auto;
        aspect-ratio: 1 / 1;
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

      /* 切片中的单格遮罩：只压住这一张，其它视频照常可点、可播、可切片 */
      .fragment-overlay {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;

        /* 只盖住缩略图区(正方形，尺寸随格子走)，下面的 owner 标签不被涂黑 */
        aspect-ratio: 1 / 1;
        z-index: 5;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background-color: rgb(0 0 0 / 45%);
        color: #fff;
        font-size: 12px;
        line-height: 1.2;
        cursor: progress;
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



      .ace-thumbnails > li {
        background-color: var(--ace-surface);
        border-color: var(--ace-border);
      }
    }
  }
</style>

<!-- 弹窗 teleport 到 body，拿不到 scoped 属性，只能写成非 scoped 规则 -->