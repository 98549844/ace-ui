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

        <n-upload
          v-model:file-list="fileList"
          multiple
          :accept="accept"
          :max-file-size="maxFileSize"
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
        @click="showBatchDelete = true"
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
                :src="imageUrl(img)"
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

    <!-- 旧页 bootbox 确认框：标题栏 + 正文 + Cancel/OK 两个 Bootstrap 按钮 -->
    <n-modal
      v-model:show="showDeleteAll"
      preset="card"
      class="ace-dialog"
      style="width: 430px"
      title="Delete ALL photos."
    >
      <div class="ace-dialog-body">
        <div>Are you sure delete ALL photos ?</div>
        <!-- ADMIN 清空的是"当前选中的账号"，普通用户永远是自己 -->
        <div class="ace-dialog-owner">owner: {{ deleteAllTarget }}</div>
      </div>
      <template #footer>
        <div class="ace-dialog-actions">
          <n-button :disabled="deletingAll" @click="showDeleteAll = false">Cancel</n-button>
          <n-button type="primary" :loading="deletingAll" @click="doDeleteAll">OK</n-button>
        </div>
      </template>
    </n-modal>
      <n-modal
        v-model:show="showBatchDelete"
        preset="card"
        class="ace-dialog"
        style="width: 430px"
        title="Delete selected photos."
      >
        <div class="ace-dialog-body">
          <div>Are you sure delete {{ selectedKeys.length }} selected photo(s) ?</div>
          <div class="ace-dialog-owner">owner: {{ selectedOwners.join(', ') || '-' }}</div>
        </div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button :disabled="deletingSelected" @click="showBatchDelete = false">Cancel</n-button>
            <n-button type="primary" :loading="deletingSelected" @click="doDeleteSelected">OK</n-button>
          </div>
        </template>
      </n-modal>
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
    deleteAllGalleryImages,
    deleteGalleryImage,
    deleteGalleryImages,
    getGalleryImages,
    getGalleryOwners,
    searchGalleryOwners,
    rotateGalleryImage,
    uploadGalleryImage,
    type GalleryItem,
  } from '@/api/gallery';
  import { randomHexId } from '@/utils/secureContext';
  import { triggerDownload } from '@/utils/domUtils';

  defineOptions({ name: 'GalleryPage' });

  const userStore = useUser();
  const message = useMessage();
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
  const fileList = ref<UploadFileInfo[]>([]);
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
  const showDeleteAll = ref(false);
  const deletingAll = ref(false);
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
  const showBatchDelete = ref(false);
  const deletingSelected = ref(false);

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
    return `/naive/gallery/image?${query.toString()}`;
  }

  function imageUrl(img: GalleryItem) {
    return urlOf(img, true);
  }

  function previewUrl(img: GalleryItem) {
    return urlOf(img, false);
  }

  function downloadUrl(img: GalleryItem) {
    const query = new URLSearchParams({ name: img.name, owner: img.owner, token: token.value || '' });
    return `/naive/gallery/download?${query.toString()}`;
  }

  /* ============================ 预览工具栏 ============================ */

  /** 当前预览的索引(由 n-image-group 的 v-model:current 维护) */
  const previewIndex = ref(0);
  const previewedImage = computed<GalleryItem | undefined>(() => images.value[previewIndex.value]);

  /** 直接触发浏览器下载(后端 /naive/gallery/download 回 Content-Disposition: attachment, 文件名由它决定) */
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

  /** n-upload 的自定义上传：一张图一个 uuid（同时作为 SFTP 文件名），与旧 Dropzone 一致 */
  const uploadedNames = new Map<string, { name: string; owner: string }>();

  /** 失败原因要能看懂：把字节数换成 MB */
  function sizeText(bytes?: number) {
    if (!bytes) return '';
    return bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1)}MB`
      : `${Math.max(1, Math.round(bytes / 1024))}KB`;
  }

  /** 正在上传的文件数：一批传完（归零）才刷新列表，避免 20 张图触发 40 次全量扫 SFTP */
  let uploadsInFlight = 0;

  async function customUpload({ file, onProgress, onFinish, onError }: any) {
    const raw = file.file as File;
    // 超限先在本页拦掉, 直接告诉用户"哪张、多大、上限多少", 不要只留一个红字
    if (raw && raw.size > maxFileSize) {
      message.error(
        `「${raw.name}」${sizeText(raw.size)}，超过单张 ${MAX_UPLOAD_MB}MB 上限`,
        { duration: 6000 }
      );
      onError();
      return;
    }
    // 生成文件名放在 try 里: 这一步以前用 crypto.randomUUID(), 手机通过 http://<局域网IP>
    // 打开时是非安全上下文, 该函数是 undefined -> 抛 TypeError -> n-upload 既没有 onFinish
    // 也没有 onError, 表现成"进度永远停在 0、不报错、刷新没有文件". 现在改用 randomId() 兜底,
    // 且异常也会走下面的 catch 给出提示.
    uploadsInFlight += 1;
    try {
      const uuid = randomHexId();
      // 上传只落到自己的 gallery 目录，ADMIN 也一样（不提供"替别人上传"入口）
      // onProgress 走 XHR 的 upload.onprogress：n-upload 才能显示百分比而不是永远转圈
      const names = await uploadGalleryImage(raw, uuid, (percent) => onProgress({ percent }));
      const name = names?.[0];
      if (name) {
        uploadedNames.set(file.id, { name, owner: myAccount.value });
      }
      onFinish({ file });
    } catch (err: any) {
      // 拦截器已把 413/502 等翻译成人话了, 这里补上"哪张图", 不然只看到列变红
      const reason = err?.message || '上传失败';
      message.error(`「${raw?.name || '文件'}」${sizeText(raw?.size)} 上传失败：${reason}`, {
        duration: 6000,
      });
      onError();
    } finally {
      uploadsInFlight -= 1;
      if (uploadsInFlight === 0) {
        // 一批传完只刷一次列表 + owner 计数
        await Promise.all([loadPage(true), loadOwners()]);
      }
    }
  }

  /** 旧页 Dropzone 的 removedfile：删掉上传列表里的一张，连带删掉服务端图片 */
  async function handleRemove({ file }: { file: UploadFileInfo }) {
    const uploaded = uploadedNames.get(file.id);
    fileList.value = fileList.value.filter((item) => item.id !== file.id);
    if (uploaded) {
      uploadedNames.delete(file.id);
      try {
        await deleteGalleryImage(uploaded.name, uploaded.owner);
        await loadPage(true);
      } catch {
        // 拦截器已提示，图墙保持原样
      }
    }
    return true;
  }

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

  /** 批量删除：一次请求带上所有 name（后端逐个删，幂等） */
  async function doDeleteSelected() {
    const targets = selectedImages.value;
    if (!targets.length) {
      showBatchDelete.value = false;
      return;
    }
    deletingSelected.value = true;
    try {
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
      showBatchDelete.value = false;
      message.success(`已删除 ${removed.size} 张`);
      await loadOwners();
    } catch {
      // 拦截器已提示；保留列表，用户可重试
    } finally {
      deletingSelected.value = false;
    }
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
    showDeleteAll.value = true;
  }

  async function doDeleteAll() {
    deletingAll.value = true;
    try {
      // 只清空选中账号各自的 gallery 目录；普通用户后端只认自己
      const targets = isAdmin.value ? deleteAllTargets.value : [myAccount.value];
      for (const target of targets) {
        await deleteAllGalleryImages(target);
      }
      showDeleteAll.value = false;
      uploadedNames.clear();
      fileList.value = [];
      selectedKeys.value = [];
      await loadPage(true);
      await loadOwners();
      // 被清空的账号可能不在下拉里了（张数归零），选中的值仍保留
    } finally {
      deletingAll.value = false;
    }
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

  /* 确认框第二行：说明这次清空的是哪个账号 */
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
