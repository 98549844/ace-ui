<template>
  <!-- 弹窗/按钮还原 Bootstrap3，走 naive 的组件主题变量，不再用 !important 覆盖组件内部样式 -->
  <n-config-provider :theme-overrides="aceDialogTheme">
    <div class="ace-gallery">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)">Gallery</a>
        <small>
          <i class="ace-fa icon-angle">&#xf101;</i>
          responsive photo gallery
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

        <ace-dropzone
  v-model:file-list="fileList"
  multiple
  :accept="accept"
  :max-file-size="maxFileSize"
  :custom-request="customUpload"
  :on-remove="handleRemove"
  title="Drop files"
/>
      </n-collapse-item>
    </n-collapse>

    <div class="gallery-filter">
      <!-- ADMIN 的 owner 多选：决定"看谁/删谁"，默认值是自己；Delete All 也只作用于选中的这些账号 -->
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

      <n-button class="btn-select" size="small" @click="toggleSelectMode">
        {{ selectMode ? 'Cancel' : 'Select' }}
      </n-button>
      <n-button
        v-if="selectMode"
        class="btn-delete-selected"
        type="error"
        size="small"
        :disabled="!selectedKeys.length"
        @click="confirmDeleteSelected()"
      >
        Delete selected ({{ selectedKeys.length }})
      </n-button>
    </div>

    <div class="gallery-body">
      <!-- 旧页 colorbox 有左右箭头/键盘切换；naive 的 ImageGroup 原生就带箭嘴和 ←→ 键，
           所以整面图墙放进一个 group，点任意缩略图即可前后浏览 -->
      <!-- v-model:current 让工具栏里的下载按钮知道"现在预览的是哪一张" -->
      <n-image-group
        v-model:current="previewIndex"
        :show-toolbar="true"
        :render-toolbar="renderPreviewToolbar"
      >
        <ul class="ace-thumbnails">
          <li
            v-for="img in images"
            :key="`${img.owner}/${img.name}`"
            :class="[img.owner, { picked: selectMode && isSelected(img) }]"
          >
            <div class="thumb" @click="onThumbClick(img)">
              <!-- 尺寸交给栅格：宽度撑满单元格，正方形裁切，具体一行几张见 .ace-thumbnails -->
              <n-image
                :src="thumbSrc(img)"
                :preview-src="previewUrl(img)"
                :preview-disabled="selectMode"
                width="100%"
                height="100%"
                object-fit="cover"
                class="thumb-image"
              />
              <!-- 多选态：勾选而不是打开大图 -->
              <label v-if="selectMode" class="pick" @click.stop>
                <n-checkbox :checked="isSelected(img)" @update:checked="(v: boolean) => setSelected(img, v)" />
              </label>
              <div v-if="!selectMode" class="tools">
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

      <!-- 空态分两种：加载失败(可重试) vs 真的没有图 -->
      <div v-if="!images.length && !loading" class="gallery-empty">
        <template v-if="loadFailed">
          图片列表加载失败。
          <n-button text type="primary" @click="reload">Retry</n-button>
        </template>
        <template v-else>No photos yet.</template>
      </div>

      <div ref="sentinel" class="load-sentinel">
        <n-spin v-if="loading" size="small" />
      </div>
    </div>

    </div>
  </n-config-provider>
</template>

<script lang="ts" setup>
  import { computed, h, onBeforeUnmount, onMounted, ref, type Component, type VNode } from 'vue';
  import {
    NButton,
    NCheckbox,
    NCollapse,
    NCollapseItem,
    NConfigProvider,
    NIcon,
    NImage,
    NImageGroup,
    NInput,
    NInputGroup,
    NSelect,
    NSpin,
    useDialog,
    useMessage,
  } from 'naive-ui';
  import { useUser } from '@/store/modules/user';
  import {
    deleteAllGalleryImages,
    deleteGalleryImage,
    deleteGalleryImages,
    getGalleryImages,
    getGalleryOwners,
    getGalleryThumbs,
    searchGalleryOwners,
    rotateGalleryImage,
    uploadGalleryImage,
    type GalleryItem,
  } from '@/api/gallery';
  import { triggerDownload } from '@/utils/domUtils';
  import { aceDialogTheme } from '@/theme/ace';
  import AceDropzone from '@/components/AceDropzone/index.vue';
  import { useDropUpload } from '@/hooks/useDropUpload';

  defineOptions({ name: 'GalleryPage' });

  const userStore = useUser();
  const message = useMessage();
  const dialog = useDialog();
  const isAdmin = computed(() => userStore.isAdmin);
  const myAccount = computed(() => userStore.getUserInfo?.userAccount || '');
  const token = computed(() => userStore.getToken);

  /** 旧页 Dropzone 的 acceptedFiles */
  const accept = '.jpg,.gif,.png,.jpeg';

  /**
   * 单张图片大小上限（MB）。要改上传大小，三处一起改：
   * 1) 这里（前端先拦，给出明确提示）；
   * 2) ace-ui/nginx.conf 的 client_max_body_size（默认 1m，传大图会变 413）；
   * 3) 后端 multipart（application-*.yml 里目前是 -1 = 不限制）。
   */
  const MAX_UPLOAD_MB = 200;
  const maxFileSize = MAX_UPLOAD_MB * 1024 * 1024;

  const images = ref<GalleryItem[]>([]);
  /** 输入框里的内容；/ 回车或点 Search 才生效 */
  const keyword = ref('');
  /** 已生效的搜索关键字（走后端 userAccount like，切换后才重新拉列表） */
  const appliedKeyword = ref('');
  /**
   * ADMIN 的 owner 多选。draft = 下拉里勾选的（还没生效），applied = 按 Enter / 失焦后真正查询的范围；
   * 默认值是自己（打开页面只看自己的图），清空则等于"全部账号"。
   */
  const ownerDraft = ref<string[]>([]);
  const appliedOwners = ref<string[]>([]);
  /**
   * ADMIN 的 owner 多选下拉：首屏只取后端给的 100 个账号（DB 最近更新的 100 个 ∪ SFTP 目录 ∪ 自己），
   * 不在首屏里的账号靠打字搜索时才查库，查到的结果放到下拉最前面。
   */
  const ownerOptions = ref<{ label: string; value: string }[]>([]);
  const ownerRemoteOptions = ref<{ label: string; value: string }[]>([]);

  /** 下拉实际选项：远程搜索命中的在前（去重），首屏的在后 */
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
  const loading = ref(false);
  const page = ref(0);
  const hasMore = ref(true);
  /** 本次列表请求是否失败（区分"真的没有图"和"加载失败"） */
  const loadFailed = ref(false);

  /** 排序：默认按修改时间倒序；同秒上传的图靠后端补 name 次序键，翻页不会重复 */
  const sort = ref<'time' | 'name' | 'size' | 'sizeAsc'>('time');
  const sortOptions = [
    { label: 'Newest first', value: 'time' },
    { label: 'By name', value: 'name' },
    { label: 'Largest first', value: 'size' },
    { label: 'Smallest first', value: 'sizeAsc' },
  ];

  /** 多选删除（图墙单选/批量）：key = owner/name */
  const selectMode = ref(false);
  const selectedKeys = ref<string[]>([]);

  function keyOf(img: GalleryItem) {
    return `${img.owner}/${img.name}`;
  }

  const selectedImages = computed(() =>
    images.value.filter((img) => selectedKeys.value.includes(keyOf(img)))
  );
  const selectedOwners = computed(() => [...new Set(selectedImages.value.map((img) => img.owner))]);

  function isSelected(img: GalleryItem) {
    return selectedKeys.value.includes(keyOf(img));
  }

  function setSelected(img: GalleryItem, checked: boolean) {
    const key = keyOf(img);
    if (checked) {
      if (!selectedKeys.value.includes(key)) selectedKeys.value = [...selectedKeys.value, key];
    } else {
      selectedKeys.value = selectedKeys.value.filter((one) => one !== key);
    }
  }

  /** 多选态下点缩略图 = 勾选/取消，而不是打开大图 */
  function onThumbClick(img: GalleryItem) {
    if (!selectMode.value) return;
    setSelected(img, !isSelected(img));
  }

  function toggleSelectMode() {
    selectMode.value = !selectMode.value;
    if (!selectMode.value) selectedKeys.value = [];
  }

  /**
   * 查询范围：有搜索词时按搜索词（不叠加 owner，否则搜谁都只剩选中的账号）；
   * 否则按已生效的 owner 多选；多选清空 = 不过滤（ADMIN 看全部账号）。
   * 普通用户后端会强制降级成自己，这里不额外处理。
   */
  const effectiveOwners = computed<string[] | undefined>(() => {
    if (appliedKeyword.value) return undefined;
    return appliedOwners.value.length ? appliedOwners.value : undefined;
  });

  /**
   * 图墙用缩略图（SFTP 的 <owner>/gallery/thumbs，500px），点开大图才拉原图。
   * v= 用来破缓存：旋转后文件名不变，只改内容。
   * 缩略图用 thumbModified：rotate 时缩略图先转好立刻返回，原图还在后台转，
   * 两者时间戳不同，混用会导致缩略图 URL 不变而命中缓存。
   */
  function urlOf(img: GalleryItem, thumb: boolean) {
    const query = new URLSearchParams({
      name: img.name,
      owner: img.owner,
      token: token.value || '',
      v: String((thumb ? img.thumbModified ?? img.lastModified : img.lastModified) ?? ''),
    });
    if (thumb) query.set('thumb', 'true');
    return `/api/gallery/image?${query.toString()}`;
  }

  function imageUrl(img: GalleryItem) {
    return urlOf(img, true);
  }
  /**
   * 批量缩略图：一次请求拿回整页（30 张）的图片，替代原来每张图一个 /api/gallery/image。
   * key = owner/name，value 是 data URI，直接给 <n-image src> 用，浏览器不会再发图片请求。
   */
  const thumbs = ref<Record<string, string>>({});
  /** 批量接口整体失败时才回退成"每张一个 URL"，否则图墙会整页空白 */
  const thumbBatchFailed = ref(false);
  /** 透明占位：批量结果还没回来时给 n-image，占位本身不会发网络请求 */
  const BLANK_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  /** 批次序号：筛选/翻页期间可能有多批在飞，旧的结果回来不能覆盖新的 */
  let thumbRequestSeq = 0;

  function thumbKey(img: GalleryItem) {
    return `${img.owner}/${img.name}`;
  }

  function thumbSrc(img: GalleryItem) {
    return thumbs.value[thumbKey(img)] || (thumbBatchFailed.value ? imageUrl(img) : BLANK_IMAGE);
  }

  /** 取本批里还没有缩略图的那些（翻页时前几页已在 map 里，不重复拉） */
  async function loadThumbs(items: GalleryItem[]) {
    const missing = items.filter((img) => !thumbs.value[thumbKey(img)]);
    if (!missing.length) return;
    const seq = ++thumbRequestSeq;
    try {
      const batch = await getGalleryThumbs(missing.map((img) => thumbKey(img)));
      if (seq !== thumbRequestSeq) return;
      // 后端只回读成功的项，读不到的保持占位，下次刷新还会再试
      thumbs.value = { ...thumbs.value, ...batch };
      thumbBatchFailed.value = false;
    } catch {
      if (seq === thumbRequestSeq) thumbBatchFailed.value = true;
    }
  }

  function previewUrl(img: GalleryItem) {
    return urlOf(img, false);
  }

  function downloadUrl(img: GalleryItem) {
    const query = new URLSearchParams({ name: img.name, owner: img.owner, token: token.value || '' });
    return `/api/gallery/download?${query.toString()}`;
  }

  /* ============================ 预览工具栏 ============================ */

  /** 当前预览的索引(由 n-image-group 的 v-model:current 维护) */
  const previewIndex = ref(0);
  const previewedImage = computed<GalleryItem | undefined>(() => images.value[previewIndex.value]);

  /** 直接触发浏览器下载(后端 /api/gallery/download 回 Content-Disposition: attachment, 文件名由它决定) */
  function downloadCurrent() {
    const current = previewedImage.value;
    if (current) triggerDownload(downloadUrl(current));
  }

  /**
   * 图标一律用 naive 自己提供的那个(nodes.download: 同一个 base-icon + Download svg + tooltip),
   * 不重绘。只把它的 onClick 换成"真下载" —— naive 默认是把 preview-src 在新标签打开。
   * 用 h 重建而不是 cloneVNode: cloneVNode 会 mergeProps, 两个 onClick 都会触发(既下载又开新标签)。
   */
  function withClick(node: VNode, handler: () => void): VNode {
    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      handler();
    };
    // showToolbarTooltip 关闭时 naive 直接返回 Icon vnode(带 props.onClick); 开启时返回 Tooltip vnode(trigger slot)
    const slots = node.children as { trigger?: () => VNode | VNode[] } | null;
    if (slots && typeof slots === 'object' && typeof slots.trigger === 'function') {
      const originalTrigger = slots.trigger;
      return h(node.type as never, node.props, {
        ...slots,
        trigger: () => {
          const inner = originalTrigger();
          const list = Array.isArray(inner) ? inner : [inner];
          // 必须透传 children(图标 svg 在 slot 里), 否则重建出来是个空壳, 图标直接消失
          return list.map((item) => h(item.type as Component, { ...item.props, onClick }, item.children as never));
        },
      });
    }
    return h(node.type as Component, { ...node.props, onClick }, node.children as never);
  }

  /** 工具栏顺序与节点全部沿用 naive 原生, 仅 download 换点击行为 */
  function renderPreviewToolbar({ nodes }: { nodes: Record<string, VNode> }) {
    return [
      nodes.prev,
      nodes.next,
      nodes.rotateCounterclockwise,
      nodes.rotateClockwise,
      nodes.resizeToOriginalSize,
      nodes.zoomOut,
      nodes.zoomIn,
      withClick(nodes.download, downloadCurrent),
      nodes.close,
    ];
  }

  async function loadPage(reset = false) {
    // 未读数保护：滚动加载进行中时，重置（上传/旋转后）仍要放行，否则页面停在旧数据
    if (!reset && loading.value) return;
    loading.value = true;
    try {
      const next = reset ? 1 : page.value + 1;
      const data = await getGalleryImages(
        next,
        30,
        effectiveOwners.value,
        appliedKeyword.value || undefined,
        sort.value
      );
      const items = data?.items || [];
      page.value = next;
      if (reset) {
        images.value = items;
        // 筛选/排序变了，之前那批缩略图对不上新列表了，整块清掉重新取
        thumbs.value = {};
        thumbBatchFailed.value = false;
        thumbRequestSeq++;
      } else {
        // 追加时按 owner/name 去重：翻页期间有人上传/删除会让同一张图跨页出现两次，
        // 重复 key 会让 Vue 渲染错位（还会闪一下）
        const seen = new Set(images.value.map((img) => keyOf(img)));
        images.value = [...images.value, ...items.filter((img) => !seen.has(keyOf(img)))];
      }
      // 选中的图可能已被删/被过滤掉，清掉不再存在的 key
      const alive = new Set(images.value.map((img) => keyOf(img)));
      selectedKeys.value = selectedKeys.value.filter((key) => alive.has(key));
      // SFTP 侧没法做服务端分页，后端会给出命中范围的总数，用它判断还有没有下一页
      hasMore.value = images.value.length < (data?.total ?? 0);
      loadFailed.value = false;
      // 一次批量把本页缩略图取回来（不 await：不挡住列表渲染，占位/图片回来会各自更新）
      void loadThumbs(items);
    } catch {
      // 拦截器已经提示过；这里只记录"这次是失败的"，用于空态显示 Retry
      loadFailed.value = true;
    } finally {
      loading.value = false;
    }
  }

  /** 条件/排序变化后从头拉一遍 */
  function reload() {
    return loadPage(true);
  }

  /**
   * Search 才生效：后端按 userAccount like 模糊找账号，再列出这些账号的图。
   * 清空输入（clearable 的 ×）等于取消搜索，回到 owner 多选的正常范围。
   */
  function applySearch() {
    appliedKeyword.value = keyword.value.trim();
    loadPage(true);
  }

  /**
   * owner 多选按 Enter / 失焦 / 关闭下拉才生效（避免一边勾一边刷列表）。
   * 勾选没变化就不重复请求（Enter 后下拉还会再触发一次关闭事件）。
   */
  function applyOwners() {
    const next = [...ownerDraft.value];
    const same =
      next.length === appliedOwners.value.length &&
      next.every((value, index) => value === appliedOwners.value[index]);
    if (same) return;
    appliedOwners.value = next;
    // 选了 owner 就不再叠加旧搜索词，否则两者冲突看起来像"没生效"
    if (next.length && keyword.value.trim()) {
      keyword.value = '';
      appliedKeyword.value = '';
    }
    loadPage(true);
  }

  /** ADMIN 的 owner 多选下拉：首屏只列最近更新的 100 个账号 + SFTP 目录，默认勾自己 */
  async function loadOwners() {
    if (!isAdmin.value) return;
    try {
      const list = await getGalleryOwners();
      // 有图的账号显示张数，没图的只显示账号名
      ownerOptions.value = (list || []).map((item) => ({
        label: item.count > 0 ? `${item.owner} (${item.count})` : item.owner,
        value: item.owner,
      }));
    } catch {
      // 拦截器已提示；下拉留空即可
    }
  }

  /**
   * 下拉打字搜索：本地首屏里已经有命中就不查库（避免每敲一个字都打数据库）；
   * 本地没有命中才查 userAccount like，结果放到下拉最前面。
   */
  let ownerSearchTimer: ReturnType<typeof setTimeout> | undefined;
  function onOwnerSearch(query: string) {
    const kw = (query || '').trim();
    if (ownerSearchTimer) clearTimeout(ownerSearchTimer);
    if (!kw) {
      ownerRemoteOptions.value = [];
      return;
    }
    const lower = kw.toLowerCase();
    const localHit = ownerOptions.value.some((option) =>
      option.value.toLowerCase().includes(lower)
    );
    if (localHit) {
      ownerRemoteOptions.value = [];
      return;
    }
    ownerSearchTimer = setTimeout(async () => {
      try {
        const list = await searchGalleryOwners(kw);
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

  /**
   * 上传：一张图一个 uuid 作为 SFTP 文件名（与旧 Dropzone 一致），超限拦截、一批传完只刷一次列表、
   * 上传列表里删一项就连带删服务端文件 —— 这些和 media 页一模一样，统一在 useDropUpload 里。
   */
  const dropUpload = useDropUpload({
    maxBytes: maxFileSize,
    limitText: `单张 ${MAX_UPLOAD_MB}MB`,
    upload: (file, fileName, onPercent) => uploadGalleryImage(file, fileName, onPercent),
    owner: () => myAccount.value,
    reload: () => Promise.all([loadPage(true), loadOwners()]),
    removeRemote: ({ name, owner }) => deleteGalleryImage(name, owner),
  });
  const { fileList, customUpload, handleRemove } = dropUpload;

  /**
   * 旋转。后端（方案 A）：缩略图同步转好立刻返回，原图排队后台转。
   * 同一张图连续点时，新的旋转追加到该图队列末尾，pending 就是队列里还有几次。
   */
  async function rotate(img: GalleryItem, direction: 'left' | 'right') {
    try {
      const rotated = await rotateGalleryImage(img.name, direction, img.owner);
      // 旋转文件名不变，就地替换回来刷新 v=（缩略图看 thumbModified，原图看 lastModified）
      const idx = images.value.findIndex(
        (item) => item.name === img.name && item.owner === img.owner
      );
      if (idx >= 0 && rotated) {
        images.value[idx] = rotated;
        // 缩略图内容变了但文件名没变，批量缓存里那张 data URI 已过期，丢掉重新取
        const key = thumbKey(rotated);
        if (thumbs.value[key]) {
          const next = { ...thumbs.value };
          delete next[key];
          thumbs.value = next;
        }
        void loadThumbs([rotated]);
      } else {
        await loadPage(true);
      }
      if (rotated?.pending && rotated.pending > 1) {
        message.info('appended rotation and processing, please wait !');
      }
    } catch {
      // 旧页旋转失败提示「图片处理中... 请稍后再试」，全局拦截器已经弹过错误，这里不再叠加
    }
  }

  async function remove(img: GalleryItem) {
    try {
      await deleteGalleryImage(img.name, img.owner);
      images.value = images.value.filter((item) => keyOf(item) !== keyOf(img));
      selectedKeys.value = selectedKeys.value.filter((key) => key !== keyOf(img));
      // 下拉里的张数要跟着变，否则 Delete All/owner 计数会显示旧数字
      await loadOwners();
    } catch {
      // 拦截器已提示原因；图墙保持原样，不要凭前端就把图"假装删掉"
    }
  }

  /** 批量删除前的确认（选中项通常跨 owner，正文里列出账号让人看清删的是谁的图） */
  function confirmDeleteSelected() {
    dialog.warning({
      title: 'Delete selected photos.',
      content: () =>
        h('div', { class: 'ace-dialog-body' }, [
          h('div', `Are you sure delete ${selectedKeys.value.length} selected photo(s) ?`),
          h('div', { class: 'ace-dialog-owner' }, `owner: ${selectedOwners.value.join(', ') || '-'}`),
        ]),
      positiveText: 'OK',
      negativeText: 'Cancel',
      onPositiveClick: doDeleteSelected,
    });
  }

  /** 批量删除：一次请求带上所有 name（后端逐个删，幂等） */
  async function doDeleteSelected() {
    const targets = selectedImages.value;
    if (!targets.length) return;
    // 图墙可能跨多个 owner（ADMIN 全量视图），按 owner 分组各发一次批量删除
    const byOwner = new Map<string, string[]>();
    for (const img of targets) {
      const list = byOwner.get(img.owner) || [];
      list.push(img.name);
      byOwner.set(img.owner, list);
    }
    for (const [owner, names] of byOwner) {
      await deleteGalleryImages(names, owner);
    }
    const removed = new Set(targets.map((img) => keyOf(img)));
    images.value = images.value.filter((img) => !removed.has(keyOf(img)));
    selectedKeys.value = [];
    message.success(`已删除 ${removed.size} 张`);
    await loadOwners();
  }

  function confirmDeleteAll() {
    // 下拉里刚改完 owner 可能还没 Enter/失焦, 先把草稿落成 appliedOwners,
    // 否则会拿上一次的 owner 弹确认框、甚至删错账号
    applyOwners();
    // 一个 owner 都没选就点 Delete All = 想清空整个图库, 危险且不可恢复, 直接拦住
    if (isAdmin.value && !deleteAllTargets.value.length) {
      message.warning('Select at least one owner before Delete All');
      return;
    }
    dialog.warning({
      title: 'Delete ALL photos.',
      content: () =>
        h('div', { class: 'ace-dialog-body' }, [
          h('div', 'Are you sure delete ALL photos ?'),
          // ADMIN 清空的是"当前选中的账号"，普通用户永远是自己
          h('div', { class: 'ace-dialog-owner' }, `owner: ${deleteAllTarget.value}`),
        ]),
      positiveText: 'OK',
      negativeText: 'Cancel',
      // 返回 Promise：naive 会自己给 OK 按钮上 loading，并等删完再关闭
      onPositiveClick: doDeleteAll,
    });
  }

  async function doDeleteAll() {
    // 只清空选中账号各自的 gallery 目录；普通用户后端只认自己
    const targets = isAdmin.value ? deleteAllTargets.value : [myAccount.value];
    for (const target of targets) {
      await deleteAllGalleryImages(target);
    }
    dropUpload.reset();
    selectedKeys.value = [];
    await loadPage(true);
    await loadOwners();
    // 被清空的账号可能不在下拉里了（张数归零），选中的值仍保留
  }

  // 瀑布流：滚到底自动加载下一页（旧页是 window scroll + appendImages）
  let observer: IntersectionObserver | null = null;
  const sentinel = ref<HTMLElement | null>(null);

  onMounted(async () => {
    // 默认只看自己的图：下拉默认值 = currentUser（普通用户后端也只会给这个账号）
    if (myAccount.value) {
      ownerDraft.value = [myAccount.value];
      appliedOwners.value = [myAccount.value];
    }
    await Promise.all([loadPage(true), loadOwners()]);
    observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore.value && !loading.value) {
          loadPage();
        }
      },
      // 提前一屏左右就开始取下一页：等真的滚到最底部才发请求，用户会先看到一段空白再等
      { rootMargin: '0px 0px 600px 0px' }
    );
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


    /* 旧页 .dz-message 实测：24px/#393939、行高 32px */

    .gallery-filter {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 20px;
      margin: 15px 0;

      /* ADMIN 的 owner 多选：与搜索框同一行、同一高度 */
      .filter-owner {
        width: 260px;
        min-width: 220px;
      }

      .filter-search {
        width: 25%;
        min-width: 240px;
      }

      .filter-sort {
        width: 150px;
      }

      /* 多选模式与批量删除按钮靠右，和其他控件同一行 */
      .btn-select {
        margin-left: auto;
      }
    }

    /* 空态：真的没图 / 加载失败（后者带 Retry） */
    .gallery-empty {
      padding: 40px 0;
      font-size: 14px;
      color: #888;
      text-align: center;
    }

    .gallery-body {
      margin: 0;
    }

    /*
     * 图墙分两套尺寸，断点 767px（和项目里旧 Bootstrap 的 md 断点一致）：
     *
     * 电脑端(>767px)：沿用原先 config —— 每张固定 250px 的正方形，一行能放多少放多少，
     *   显示器够大就让图片保持原来的大小，不再拉伸成 4 大格。
     *
     * 手机端(<=767px)：自适应 2~4 列。关键在 minmax 里的 max()：
     *   - 下限 (100% - 36px) / 4 —— 即"最多 4 列"的占位宽度，把列数卡在 4；
     *   - 下限 150px —— 最小可辨识尺寸，保证 320px 的老手机上也是 2 列，不会退成 1 列。
     *   36px = 4 列时 3 个 gap 的总宽（gap 12px）。
     *   实测：320~480px -> 2 列，480~700px -> 3 列，700px 以上 -> 4 列。
     */
    .ace-thumbnails {
      display: grid;
      grid-template-columns: repeat(auto-fill, 250px);
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;

      @media (max-width: 767px) {
        grid-template-columns: repeat(
          auto-fill,
          minmax(max(150px, calc((100% - 36px) / 4)), 1fr)
        );
      }

      li {
        position: relative;
        min-width: 0;
        margin: 0;
        border: 1px solid #ddd;
        background-color: #fff;
        line-height: 0;
      }

      /* 正方形裁切：高度跟着列宽走，行高自然对齐 */
      .thumb {
        position: relative;
        overflow: hidden;
        aspect-ratio: 1 / 1;
      }

      .thumb-image {
        display: block;
        width: 100%;
        height: 100%;

        /* n-image 内部那层 img 才是真正撑满的元素 */
        :deep(img) {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }

      /*
       * 操作条：默认收起，指着照片（hover）或键盘聚焦到里面时才浮出来。
       * 用 flex + nowrap 保证 4 个图标永远一行；窄屏(2 列 ~150px)也放得下，
       * 靠 space-evenly 自动分配间距，不靠 margin 硬撑（margin 叠起来会把第 4 个挤到下一行）。
       * 收起时同时 pointer-events: none，避免透明条挡住点击图片打开大图。
       */

      /* 多选态的勾选框：左上角，始终可点（不吃 .tools 的 pointer-events 规则） */
      .pick {
        position: absolute;
        top: 6px;
        left: 6px;
        display: inline-flex;
        padding: 2px;
        background-color: rgb(255 255 255 / 85%);
        border-radius: 3px;
        line-height: 1;
      }

      /* 选中：与 naive-ui primary 同色的描边，一眼能看出选了哪几张 */
      li.picked {
        outline: 2px solid #2d8cf0;
        outline-offset: -2px;
      }

      .tools {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        display: flex;
        flex-flow: row nowrap;
        align-items: center;
        justify-content: space-evenly;
        padding: 6px 2px;
        background-color: rgb(0 0 0 / 40%);
        line-height: 1;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.15s;
      }

      li:hover .tools,
      li:focus-within .tools {
        opacity: 1;
        pointer-events: auto;
      }

      .tools a {
        display: inline-flex;
        flex: 0 0 auto;
        align-items: center;
        justify-content: center;

        /* 触屏上图标小、间距近，撑开点击区但不再影响布局（flex 里宽度固定为图标尺寸） */
        padding: 4px;
        margin: 0;
        color: #fff;
        line-height: 1;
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



      .ace-thumbnails li {
        background-color: var(--ace-surface);
        border-color: var(--ace-border);
      }
    }
  }
</style>

<!-- 删除确认框：n-modal teleport 到 body，拿不到组件的 scoped 属性，只能写成非 scoped 规则 -->