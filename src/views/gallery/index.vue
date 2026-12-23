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

    <!-- 旧页仅 ADMIN 可见：搜索框 + owner 多选（旧版本搜索未完成，本轮补齐） -->
    <div v-if="isAdmin" class="gallery-filter">
      <!-- ADMIN 的 owner 多选：决定"看谁/删谁"，默认值是自己；Delete All 也只作用于选中的这些账号 -->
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

    <div class="gallery-body">
      <!-- 旧页 colorbox 有左右箭头/键盘切换；naive 的 ImageGroup 原生就带箭嘴和 ←→ 键，
           所以整面图墙放进一个 group，点任意缩略图即可前后浏览 -->
      <n-image-group :show-toolbar="true">
        <ul class="ace-thumbnails">
          <li v-for="img in images" :key="`${img.owner}/${img.name}`" :class="img.owner">
            <div class="thumb">
              <n-image
                :src="imageUrl(img)"
                :preview-src="previewUrl(img)"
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
    getGalleryImages,
    getGalleryOwners,
    searchGalleryOwners,
    rotateGalleryImage,
    uploadGalleryImage,
    type GalleryItem,
  } from '@/api/gallery';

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

  async function loadPage(reset = false) {
    // 未读数保护：滚动加载进行中时，重置（上传/旋转后）仍要放行，否则页面停在旧数据
    if (!reset && loading.value) return;
    loading.value = true;
    try {
      const next = reset ? 1 : page.value + 1;
      const data = await getGalleryImages(next, 30, effectiveOwners.value, appliedKeyword.value || undefined);
      const items = data?.items || [];
      page.value = next;
      images.value = reset ? items : [...images.value, ...items];
      // SFTP 侧没法做服务端分页，后端会给出命中范围的总数，用它判断还有没有下一页
      hasMore.value = images.value.length < (data?.total ?? 0);
    } finally {
      loading.value = false;
    }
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

  async function customUpload({ file, onFinish, onError }: any) {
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
    const uuid = crypto.randomUUID().replace(/-/g, '');
    try {
      // 上传只落到自己的 gallery 目录，ADMIN 也一样（不提供"替别人上传"入口）
      const names = await uploadGalleryImage(raw, uuid);
      const name = names?.[0];
      if (name) {
        uploadedNames.set(file.id, { name, owner: myAccount.value });
      }
    } catch (err: any) {
      // 拦截器已把 413/502 等翻译成人话了, 这里补上"哪张图", 不然只看到列变红
      const reason = err?.message || '上传失败';
      message.error(`「${raw?.name || '文件'}」${sizeText(raw?.size)} 上传失败：${reason}`, {
        duration: 6000,
      });
      onError();
      return;
    }
    // 旧页 Dropzone 上传成功后会立刻 loadImages()；刷新放在回调之前，
    // 避免 onFinish 内部异常把图墙刷新一起吞掉
    await loadPage(true);
    await loadOwners();
    onFinish({ file });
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
    await deleteGalleryImage(img.name, img.owner);
    images.value = images.value.filter(
      (item) => !(item.name === img.name && item.owner === img.owner)
    );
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
      align-items: center;
      gap: 20px;
      margin: 15px 0;

      /* ADMIN 的 owner 多选：与搜索框同一行、同一高度 */
      .filter-owner {
        width: 260px;
        min-width: 220px;
      }

      .filter-search {
        width: 25%;
        min-width: 260px;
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
