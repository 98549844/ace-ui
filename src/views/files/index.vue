<template>
  <div class="files-page">
    <n-grid :cols="24" :x-gap="12">
      <!-- 左：当前用户的目录树（进入页面时后端自动建 users.user_account 目录） -->
      <n-gi :span="6">
        <n-card size="small" :segmented="{ content: true, footer: 'soft' }">
          <template #header>
            <n-text strong>{{ rootLabel }}</n-text>
          </template>
          <template #header-extra>
            <n-button quaternary circle size="tiny" :loading="treeLoading" @click="reloadTree">
              <template #icon>
                <n-icon :component="RefreshOutline" />
              </template>
            </n-button>
          </template>

          <div
            class="tree-wrap"
            @contextmenu.prevent="openRootContextMenu"
            @dragover.prevent
            @drop.prevent="handleRootDrop"
          >
            <!-- 根目录为空时不画树，直接给个空状态 -->
            <n-empty v-if="!treeData.length" description="empty" size="small">
              <template #icon>
                <n-icon :component="FolderOpenOutline" />
              </template>
              <template #extra>
                <n-button size="tiny" secondary @click="openForm('mkdir')">新建文件夹</n-button>
              </template>
            </n-empty>
            <n-tree
              v-else
              block-line
              selectable
              :data="treeData"
              :expanded-keys="expandedKeys"
              :selected-keys="selectedKeys"
              :render-prefix="renderTreeIcon"
              :node-props="treeNodeProps"
              :on-load="handleLoadChildren"
              @update:expanded-keys="handleExpandedKeys"
              @update:selected-keys="handleSelectedKeys"
            />
          </div>

          <template #footer>
            <n-space align="center" :size="6">
              <n-text depth="3" style="font-size: 12px">{{ mountName }} · {{ rootPath }}</n-text>
              <n-tag v-if="clipboard" size="tiny" :bordered="false" type="warning">
                {{ clipboard.mode === 'cut' ? '已剪切' : '已复制' }} {{ clipboard.paths.length }}
              </n-tag>
            </n-space>
          </template>
        </n-card>
      </n-gi>

      <!-- 右：目录内容 / 文件内容 -->
      <n-gi :span="18">
        <n-card size="small">
          <template #header>
            <n-space align="center" :size="8" :wrap="false">
              <n-icon :component="FolderOpenOutline" />
              <n-breadcrumb>
                <n-breadcrumb-item v-for="(crumb, index) in crumbs" :key="crumb.path">
                  <n-text
                    :strong="index === crumbs.length - 1"
                    :depth="index === crumbs.length - 1 ? undefined : 3"
                    style="cursor: pointer"
                    @click="index === crumbs.length - 1 ? undefined : loadDirectory(crumb.path)"
                  >
                    {{ crumb.label }}
                  </n-text>
                </n-breadcrumb-item>
              </n-breadcrumb>
              <n-text v-if="multiMode" depth="3" style="font-size: 12px">
                已选 {{ selectedPaths.length }} 项
              </n-text>
            </n-space>
          </template>
          <template #header-extra>
            <n-text v-if="multiMode" depth="3" style="font-size: 12px">
              已选 {{ selectedPaths.length }} 项
            </n-text>
          </template>

          <!-- 工具条单独一行：按钮多，塞在 card header 里会和面包屑重叠 -->
          <n-space class="files-toolbar" :size="8" :wrap="true" align="center">
            <n-checkbox v-model:checked="multiMode" size="small">多选</n-checkbox>
            <n-button v-if="multiMode" size="small" secondary :disabled="!items.length" @click="selectAll">
              全选
            </n-button>
            <n-button
              size="small"
              secondary
              type="error"
              :disabled="!selectedPaths.length"
              @click="confirmDelete(selectedPaths)"
            >
              删除
            </n-button>
            <n-button size="small" secondary :disabled="!rootReady" @click="openForm('mkdir')">新建文件夹</n-button>
            <n-button size="small" secondary :disabled="!rootReady" @click="openForm('file')">新建文件</n-button>
            <n-button size="small" secondary :disabled="!selectedPaths.length" @click="downloadSelection">
              下载
            </n-button>
            <n-upload :show-file-list="false" :custom-request="handleUpload" :disabled="!rootReady">
              <n-button size="small" type="primary" secondary>上传</n-button>
            </n-upload>
            <n-button size="small" quaternary :loading="listLoading" @click="loadDirectory(currentPath)">
              刷新
            </n-button>
          </n-space>

          <n-spin :show="listLoading">
            <!-- 打开的文件：图片预览 / 文本编辑 / 不支持的类型 -->
            <template v-if="opened">
              <n-space align="center" :size="8" style="margin-bottom: 8px" :wrap="false">
                <n-button size="tiny" quaternary @click="closeOpened">
                  <template #icon>
                    <n-icon :component="ArrowBackOutline" />
                  </template>
                  返回
                </n-button>
                <n-icon :component="DocumentOutline" />
                <n-text strong>{{ opened.fileName }}</n-text>
                <n-text depth="3" style="font-size: 12px">{{ formatSize(opened.size) }}</n-text>
                <n-space :size="8" style="margin-left: auto" :wrap="false">
                  <n-button size="tiny" secondary @click="downloadOne(opened)">下载</n-button>
                </n-space>
              </n-space>

              <!-- 图片：直接用 n-image -->
              <div v-if="openedKind === 'image'" class="viewer-image">
                <n-image :src="imageUrl" object-fit="contain" />
              </div>

              <!-- 文本：编辑在独立的大窗口里(占页面 95%)，这里只提示 -->
              <n-alert v-else-if="openedKind === 'text'" type="info" :bordered="false">
                <n-space align="center" :size="12">
                  <n-text>「{{ opened.fileName }}」已在编辑器窗口打开</n-text>
                  <n-button size="tiny" secondary @click="editorVisible = true">重新打开编辑器</n-button>
                </n-space>
              </n-alert>

              <!-- 其它类型 -->
              <n-alert v-else type="info" :bordered="false">
                该文件类型不支持预览/编辑，可用「下载」拿到原文件，或右键查看属性。
              </n-alert>
            </template>

            <!-- 目录内容：list item 一行一个 -->
            <template v-else>
              <n-empty v-if="!items.length" description="empty" size="small">
                <template #icon>
                  <n-icon :component="DocumentOutline" />
                </template>
                <template #extra>
                  <n-space :size="8">
                    <n-button size="tiny" secondary @click="openForm('file')">新建文件</n-button>
                    <n-button size="tiny" secondary @click="openForm('mkdir')">新建文件夹</n-button>
                  </n-space>
                </template>
              </n-empty>

              <n-list v-else hoverable clickable>
                <n-list-item v-for="item in items" :key="item.remotePath">
                  <div
                    class="entry-row"
                    :class="{ 'is-cut': isCut(item), 'is-active': activePath === item.remotePath }"
                    draggable="true"
                    @click="handleRowClick(item)"
                    @dblclick="handleRowDblClick(item)"
                    @contextmenu.prevent.stop="openEntryContextMenu($event, item)"
                    @dragstart="handleDragStart($event, item)"
                    @dragend="dragging = null"
                  >
                    <n-checkbox
                      v-if="multiMode"
                      :checked="selectedPaths.includes(item.remotePath)"
                      @update:checked="(checked: boolean) => toggleSelect(item, checked)"
                      @click.stop
                    />
                    <n-icon :size="18" :component="item.directory ? FolderOutline : fileIcon(item)" />
                    <n-text
                      class="entry-name"
                      :type="item.directory ? 'primary' : undefined"
                      @dblclick.stop="openForm('rename', item)"
                    >
                      {{ item.fileName }}
                    </n-text>
                    <n-text v-if="item.symbolicLink" depth="3" style="font-size: 12px">(link)</n-text>
                    <n-text depth="3" style="margin-left: auto; font-size: 12px">
                      {{ item.directory ? '-' : formatSize(item.size) }}
                    </n-text>
                    <n-text depth="3" style="font-size: 12px; width: 132px; text-align: right">
                      {{ formatTime(item.lastModifiedEpochSecond) }}
                    </n-text>
                  </div>
                </n-list-item>
              </n-list>
            </template>
          </n-spin>
        </n-card>
      </n-gi>
    </n-grid>

    <!-- 右键菜单：树节点和内容行共用一套，位置交给 n-dropdown 的 manual + x/y -->
    <n-dropdown
      trigger="manual"
      placement="bottom-start"
      :show="contextMenu.show"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :options="contextOptions"
      @select="handleContextSelect"
      @clickoutside="contextMenu.show = false"
    >
      <span class="ctx-anchor" />
    </n-dropdown>

    <!-- 新建文件夹 / 新建文件 / 重命名 共用一个表单弹窗 -->
    <n-modal
      v-model:show="formVisible"
      preset="card"
      :title="formTitle"
      style="width: 420px"
      @after-leave="formValue = ''"
    >
      <n-input
        v-model:value="formValue"
        :placeholder="formMode === 'rename' ? '新名称' : '名称'"
        @keyup.enter="submitForm"
      />
      <template #footer>
        <n-space justify="end">
          <n-button @click="formVisible = false">取消</n-button>
          <n-button type="primary" :loading="formSubmitting" @click="submitForm">确定</n-button>
        </n-space>
      </template>
    </n-modal>

    <!-- 文件编辑：整页 95% 的大窗口，CKEditor 占满剩余空间 -->
    <n-modal
      v-model:show="editorVisible"
      preset="card"
      class="files-editor-modal"
      :bordered="false"
      :mask-closable="false"
      :closable="false"
      :close-on-esc="false"
      :title="opened ? `${opened.fileName} · ${formatSize(opened.size)}` : '编辑文件'"
      style="width: 95vw; height: 93vh"
    >
      <template #header-extra>
        <n-space align="center" :size="8" :wrap="false">
          <n-radio-group v-model:value="editorMode" size="small">
            <n-radio-button value="rich">富文本</n-radio-button>
            <n-radio-button value="source">源码</n-radio-button>
          </n-radio-group>
          <n-button size="small" secondary :disabled="!dirty" @click="resetEditing">撤销修改</n-button>
          <n-button
            size="small"
            type="primary"
            :loading="saving"
            :disabled="!dirty || previewTruncated"
            @click="saveEditing"
          >
            保存
          </n-button>
          <n-button size="small" quaternary @click="closeEditor">关闭</n-button>
        </n-space>
      </template>

      <div class="files-editor-body">
        <n-alert v-if="previewTruncated" type="warning" :bordered="false" style="margin-bottom: 8px">
          文件较大，只载入了前 {{ formatSize(editLimit) }}，为避免截断内容这里只读展示。
        </n-alert>
        <Ckeditor
          v-if="editorMode === 'rich'"
          v-model="richValue"
          :editor="ClassicEditor"
          :config="ckConfig"
          :disabled="previewTruncated"
          class="viewer-ck"
        />
        <n-input
          v-else
          v-model:value="textContent"
          type="textarea"
          :autosize="false"
          :readonly="previewTruncated"
          placeholder="空文件"
          class="viewer-text"
        />
      </div>
    </n-modal>

    <!-- 属性 / show info -->
    <n-modal v-model:show="infoVisible" preset="card" title="属性" style="width: 520px">
      <n-descriptions v-if="infoEntry" :column="1" label-placement="left" bordered size="small">
        <n-descriptions-item label="名称">{{ infoEntry.fileName }}</n-descriptions-item>
        <n-descriptions-item label="路径">{{ infoEntry.remotePath }}</n-descriptions-item>
        <n-descriptions-item label="类型">{{ infoEntry.directory ? '目录' : '文件' }}</n-descriptions-item>
        <n-descriptions-item v-if="!infoEntry.directory" label="大小">
          {{ formatSize(infoEntry.size) }} ({{ infoEntry.size }} bytes)
        </n-descriptions-item>
        <n-descriptions-item label="修改时间">
          {{ formatTime(infoEntry.lastModifiedEpochSecond) }}
        </n-descriptions-item>
        <n-descriptions-item label="权限">{{ infoEntry.permissions || '-' }}</n-descriptions-item>
        <n-descriptions-item v-if="infoEntry.linkTarget" label="链接目标">
          {{ infoEntry.linkTarget }}
        </n-descriptions-item>
        <n-descriptions-item label="挂载点">{{ mountName }}</n-descriptions-item>
      </n-descriptions>
    </n-modal>
  </div>
</template>

<script lang="ts" setup>
  import { computed, h, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
  import { NIcon, useDialog, useMessage } from 'naive-ui';
  import type { TreeOption } from 'naive-ui';
  import { Ckeditor } from '@ckeditor/ckeditor5-vue';
  import {
    Alignment,
    Autoformat,
    BlockQuote,
    Bold,
    ClassicEditor,
    CodeBlock,
    Essentials,
    Font,
    Heading,
    Highlight,
    HorizontalLine,
    Indent,
    Italic,
    Link,
    List,
    Paragraph,
    PasteFromOffice,
    RemoveFormat,
    Strikethrough,
    Table,
    TableToolbar,
    Underline,
    Undo,
  } from 'ckeditor5';
  import 'ckeditor5/ckeditor5.css';
  import {
    ArrowBackOutline,
    CreateOutline,
    DocumentOutline,
    FolderOpenOutline,
    FolderOutline,
    ImageOutline,
    RefreshOutline,
  } from '@vicons/ionicons5';
  import * as netFiles from '@/api/netFiles';
  import type { SftpFileItem } from '@/api/netFiles';

  /** 一次最多列多少条（SFTP 没有服务端分页，后端是列举后切片） */
  const PAGE_SIZE = 500;

  /** 文本编辑一次最多读多少字节，超过就只读展示，避免保存时把文件截断 */
  const editLimit = 2 * 1024 * 1024;

  const TEXT_EXTENSIONS = [
    'txt', 'log', 'md', 'markdown', 'json', 'xml', 'yml', 'yaml', 'properties', 'ini', 'conf',
    'csv', 'tsv', 'html', 'htm', 'css', 'less', 'scss', 'js', 'ts', 'vue', 'java', 'sql',
    'sh', 'bat', 'ps1', 'gitignore', 'env',
  ];

  const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'svg', 'ico'];

  type FormMode = 'mkdir' | 'file' | 'rename';

  const message = useMessage();
  const dialog = useDialog();

  /* ---------- 基础状态 ---------- */
  const mountName = ref('');
  const account = ref('');
  const rootPath = ref('/');
  const rootReady = ref(false);
  const uploading = ref(false);

  /* ---------- 左：目录树 ---------- */
  const treeData = ref<TreeOption[]>([]);
  const treeLoading = ref(false);
  const expandedKeys = ref<string[]>([]);
  const selectedKeys = ref<string[]>([]);

  /* ---------- 右：目录内容 ---------- */
  const currentPath = ref('/');
  /** 面包屑：rootPath 为第一段，之后逐级可点 */
  const crumbs = computed(() => {
    const root = rootPath.value || '/';
    const rel = currentPath.value.startsWith(root) ? currentPath.value.slice(root.length) : '';
    const list: { label: string; path: string }[] = [
      { label: `Home: ${account.value || 'user'}`, path: root },
    ];
    let acc = root.replace(/\/$/, '');
    for (const seg of rel.split('/').filter(Boolean)) {
      acc = `${acc}/${seg}`;
      list.push({ label: seg, path: acc });
    }
    return list;
  });
  const items = ref<SftpFileItem[]>([]);
  const listLoading = ref(false);
  const activePath = ref('');

  /* ---------- 多选 ---------- */
  const multiMode = ref(false);
  const selectedPaths = ref<string[]>([]);

  /* ---------- 剪贴板 / 拖拽 ---------- */
  const clipboard = ref<{ mode: 'copy' | 'cut'; paths: string[] } | null>(null);
  const dragging = ref<string[] | null>(null);

  /* ---------- 打开的文件 ---------- */
  const opened = ref<SftpFileItem | null>(null);
  const openedKind = ref<'text' | 'image' | 'other'>('other');
  const textContent = ref('');
  const textOriginal = ref('');
  const previewTruncated = ref(false);
  const imageUrl = ref('');
  const saving = ref(false);
  /** 编辑大窗口（占页面 95%），双击文件内容区里的文件时打开 */
  const editorVisible = ref(false);

  /* ---------- 文本编辑器：富文本(CKEditor 5) / 源码 ---------- */
  const editorMode = ref<'rich' | 'source'>('rich');
  const richValue = ref('');
  /** 由代码回填 richValue 时不要反过来改写 textContent */
  let syncingRich = false;
  /** 原文件是否以换行结尾，保存时保持一致，避免"没改也变成脏" */
  const hadTrailingNewline = ref(false);

  /** CKEditor 5 配置：开源插件集(GPL)，工具栏对标官方的 feature-rich demo(去掉需要付费/上传适配器的功能) */
  const ckConfig = {
    licenseKey: 'GPL',
    plugins: [
      Essentials,
      Undo,
      Paragraph,
      Bold,
      Italic,
      Underline,
      Strikethrough,
      Highlight,
      Font,
      Heading,
      Link,
      List,
      Indent,
      Alignment,
      BlockQuote,
      CodeBlock,
      HorizontalLine,
      RemoveFormat,
      Autoformat,
      PasteFromOffice,
      Table,
      TableToolbar,
    ],
    toolbar: {
      // 不折叠成 ⋮ 菜单，窄屏时横向滚动，功能一眼可见
      shouldNotGroupWhenFull: true,
      items: [
        'undo',
        'redo',
        '|',
        'heading',
        '|',
        'fontFamily',
        'fontSize',
        '|',
        'bold',
        'italic',
        'underline',
        'strikethrough',
        'highlight',
        'fontColor',
        'fontBackgroundColor',
        '|',
        'alignment',
        '|',
        'bulletedList',
        'numberedList',
        'outdent',
        'indent',
        '|',
        'link',
        'blockQuote',
        'codeBlock',
        'insertTable',
        'horizontalLine',
        '|',
        'removeFormat',
      ],
    },
    table: {
      contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells'],
    },
  };

  /* ---------- 右键菜单 ---------- */
  const contextMenu = reactive({
    show: false,
    x: 0,
    y: 0,
    /** null 表示在树的空白处点的，操作对象是根目录 */
    target: null as SftpFileItem | null,
    /** 该菜单实际作用的目录（target 是目录就是它自己，是文件就是父目录） */
    dirPath: '/',
  });

  /* ---------- 表单弹窗 ---------- */
  const formVisible = ref(false);
  const formMode = ref<FormMode>('mkdir');
  const formValue = ref('');
  const formSubmitting = ref(false);
  const renameTarget = ref<SftpFileItem | null>(null);

  /* ---------- 属性弹窗 ---------- */
  const infoVisible = ref(false);
  const infoEntry = ref<SftpFileItem | null>(null);

  const rootLabel = computed(() => `Home: ${account.value || 'user'}`);

  const dirty = computed(
    () => normalizeText(textContent.value) !== normalizeText(textOriginal.value)
  );

  const formTitle = computed(() => {
    if (formMode.value === 'mkdir') return '新建文件夹';
    if (formMode.value === 'file') return '新建文件';
    return '重命名';
  });

  /* ============================================================
   *  工具
   * ============================================================ */

  function formatSize(size: number) {
    if (!size) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let value = size;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index += 1;
    }
    return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
  }

  function formatTime(epochSecond: number) {
    if (!epochSecond) return '-';
    const date = new Date(epochSecond * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function parentOf(path: string) {
    const index = path.lastIndexOf('/');
    return index <= 0 ? '/' : path.slice(0, index);
  }

  function joinPath(dir: string, name: string) {
    return `${dir === '/' ? '' : dir}/${name}`;
  }

  function extensionOf(item: SftpFileItem) {
    return (item.extension || '').replace('.', '').toLowerCase();
  }

  function isTextFile(item: SftpFileItem) {
    return TEXT_EXTENSIONS.includes(extensionOf(item));
  }

  /** 换行统一成 \n，并去掉结尾多余空行，用于"是否改过"的比较 */
  function normalizeText(text: string) {
    return text.replace(/\r\n/g, '\n').replace(/\n+$/, '');
  }

  /** 纯文本 → Quill 认的 HTML：一行一个 <p>，空行用 <br> 占位 */
  function textToHtml(text: string) {
    const escape = (line: string) =>
      line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return text
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => `<p>${escape(line) || '<br>'}</p>`)
      .join('');
  }

  /** Quill 的 HTML → 纯文本：每个块元素算一行，<br> 算换行 */
  function htmlToText(html: string) {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    holder.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    holder
      .querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,div')
      .forEach((block) => block.append('\n'));
    return (holder.textContent ?? '').replace(/\n+$/, '');
  }

  /** html 文件保留 HTML 源码，其它文本文件要还原成纯文本 */
  function serializeRich(html: string) {
    const target = opened.value;
    const ext = target ? extensionOf(target) : '';
    return ext === 'html' || ext === 'htm' ? html : htmlToText(html);
  }

  /** 把 textContent 灌进 Quill（打开文件、撤销修改、从源码切回富文本时用） */
  async function syncRichFromText() {
    const target = opened.value;
    const ext = target ? extensionOf(target) : '';
    const isHtml = ext === 'html' || ext === 'htm';
    syncingRich = true;
    richValue.value = isHtml ? textContent.value : textToHtml(textContent.value);
    await nextTick();
    syncingRich = false;
  }

  watch(richValue, (html) => {
    if (syncingRich || openedKind.value !== 'text' || editorMode.value !== 'rich') return;
    textContent.value = serializeRich(html);
  });

  watch(editorMode, (mode) => {
    if (mode === 'rich' && openedKind.value === 'text') void syncRichFromText();
  });

  function isImageFile(item: SftpFileItem) {
    return IMAGE_EXTENSIONS.includes(extensionOf(item));
  }

  function fileIcon(item: SftpFileItem) {
    return isImageFile(item) ? ImageOutline : DocumentOutline;
  }

  function isCut(item: SftpFileItem) {
    return clipboard.value?.mode === 'cut' && clipboard.value.paths.includes(item.remotePath);
  }

  /** 文件夹排前面，同类按名字排（后端已经排过，这里再兜一层，树和列表表现一致） */
  function sortEntries(list: SftpFileItem[]) {
    return [...list].sort((a, b) => {
      if (a.directory !== b.directory) return a.directory ? -1 : 1;
      return a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' });
    });
  }

  /* ============================================================
   *  目录树
   * ============================================================ */

  function toTreeNode(item: SftpFileItem): TreeOption {
    return {
      key: item.remotePath,
      label: item.fileName,
      isLeaf: !item.directory,
      raw: item,
    } as TreeOption;
  }

  function renderTreeIcon({ option }: { option: TreeOption }) {
    const raw = (option as TreeOption & { raw?: SftpFileItem }).raw;
    const isDir = raw ? raw.directory : !option.isLeaf;
    return h(NIcon, { size: 16 }, { default: () => h(isDir ? FolderOutline : DocumentOutline) });
  }

  /**
   * 把右键和拖放直接绑到树节点元素上（naive 的 node-props 会合并到节点根元素）。
   * 比在外层容器上用 event.target.closest 猜节点可靠：这里能直接拿到 option/raw。
   */
  function treeNodeProps({ option }: { option: TreeOption }) {
    const raw = (option as TreeOption & { raw?: SftpFileItem }).raw;
    return {
      onContextmenu: (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!raw) return;
        showContextMenu(event, raw, raw.directory ? raw.remotePath : parentOf(raw.remotePath));
      },
      onDragover: (event: DragEvent) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        void dropInto(raw && raw.directory ? raw.remotePath : null);
      },
      onDblclick: (event: MouseEvent) => {
        event.stopPropagation();
        if (!raw) return;
        if (raw.directory) {
          openEntry(raw);
          void expandNode(raw.remotePath);
        } else {
          // 树里双击文件 = 重命名
          openForm('rename', raw);
        }
      },
    };
  }

  async function fetchChildren(path: string): Promise<TreeOption[]> {
    const page = await netFiles.listFiles({
      mount: mountName.value || undefined,
      path,
      pageSize: PAGE_SIZE,
    });
    return sortEntries(page.items ?? []).map(toTreeNode);
  }

  async function handleLoadChildren(node: TreeOption) {
    node.children = await fetchChildren(String(node.key));
  }

  function handleExpandedKeys(keys: string[]) {
    expandedKeys.value = keys;
  }

  function handleSelectedKeys(keys: string[]) {
    selectedKeys.value = keys;
    const key = String(keys[0] ?? '');
    if (!key) return;
    const item = findItemInTree(key);
    if (item) {
      if (item.directory) {
        openEntry(item);
        // 选中目录时顺手展开，树里就能看到它的子项（双击/单击行为一致）
        void expandNode(item.remotePath);
      } else {
        // 文件只做选中；双击=重命名(见 treeNodeProps)，打开走内容区/右键
        activePath.value = item.remotePath;
      }
    } else if (key === rootPath.value) {
      void loadDirectory(rootPath.value);
    } else {
      void loadDirectory(key);
      void expandNode(key);
    }
  }
  function findItemInTree(key: string): SftpFileItem | null {
    const walk = (nodes: TreeOption[]): SftpFileItem | null => {
      for (const node of nodes) {
        const raw = (node as TreeOption & { raw?: SftpFileItem }).raw;
        if (String(node.key) === key && raw) return raw;
        if (node.children) {
          const found = walk(node.children as TreeOption[]);
          if (found) return found;
        }
      }
      return null;
    };
    return walk(treeData.value);
  }

  function findTreeNode(key: string): TreeOption | null {
    const walk = (nodes: TreeOption[]): TreeOption | null => {
      for (const node of nodes) {
        if (String(node.key) === key) return node;
        if (node.children) {
          const found = walk(node.children as TreeOption[]);
          if (found) return found;
        }
      }
      return null;
    };
    return walk(treeData.value);
  }

  /** 重新列根目录的子项，替换整棵树 */
  async function reloadTree() {
    if (!rootReady.value) return;
    treeLoading.value = true;
    try {
      treeData.value = await fetchChildren(rootPath.value);
    } finally {
      treeLoading.value = false;
    }
  }

  /** 重新列某个目录的子项；节点不存在或还没展开过就整棵树重列，保证新建/删除一定可见 */
  async function refreshTreeNode(dirPath: string) {
    if (dirPath === rootPath.value || !rootReady.value) {
      await reloadTree();
      return;
    }
    const node = findTreeNode(dirPath);
    if (!node || !node.children) {
      await reloadTree();
      return;
    }
    node.children = await fetchChildren(dirPath);
  }

  /** 展开某个节点（没有子项就现拉一次），配合"点目录同时进目录"使用 */
  async function expandNode(dirPath: string) {
    if (!expandedKeys.value.includes(dirPath)) {
      expandedKeys.value = [...expandedKeys.value, dirPath];
    }
    const node = findTreeNode(dirPath);
    if (node && !node.children) {
      try {
        node.children = await fetchChildren(dirPath);
      } catch {
        /* 展开失败不影响右侧内容 */
      }
    }
  }

  /* ============================================================
   *  右侧列表 / 预览
   * ============================================================ */

  async function loadDirectory(path: string) {
    currentPath.value = path || rootPath.value;
    activePath.value = '';
    listLoading.value = true;
    try {
      const page = await netFiles.listFiles({
        mount: mountName.value || undefined,
        path: currentPath.value,
        pageSize: PAGE_SIZE,
      });
      items.value = sortEntries(page.items ?? []);
      if (page.hasMore) {
        message.warning(`该目录文件较多，只列出前 ${items.value.length} 项`);
      }
    } catch (error) {
      message.error((error as Error).message || '读取目录失败');
    } finally {
      listLoading.value = false;
    }
  }

  /** 点目录 → 右侧列子项；点文件 → 右侧预览 */
  function openEntry(item: SftpFileItem) {
    if (item.directory) {
      closeOpened();
      void loadDirectory(item.remotePath);
      return;
    }
    activePath.value = item.remotePath;
    void openFile(item);
  }

  async function openFile(item: SftpFileItem) {
    opened.value = item;
    previewTruncated.value = false;
    textContent.value = '';
    textOriginal.value = '';
    releaseImageUrl();

    if (isImageFile(item)) {
      openedKind.value = 'image';
      try {
        imageUrl.value = await netFiles.fetchBlobUrl({
          mount: mountName.value || undefined,
          path: item.remotePath,
        });
      } catch (error) {
        message.error((error as Error).message || '图片加载失败');
      }
      return;
    }

    if (!isTextFile(item)) {
      openedKind.value = 'other';
      return;
    }

    openedKind.value = 'text';
    listLoading.value = true;
    try {
      const result = await netFiles.previewFile({
        mount: mountName.value || undefined,
        path: item.remotePath,
        maxBytes: editLimit,
      });
      textContent.value = result.text ?? '';
      textOriginal.value = textContent.value;
      hadTrailingNewline.value = /\n$/.test(textContent.value);
      previewTruncated.value = !!result.truncated;
      editorMode.value = 'rich';
      await syncRichFromText();
      // 文本文件统一在大窗口里编辑（占页面 95%）
      editorVisible.value = true;
    } catch (error) {
      openedKind.value = 'other';
      message.error((error as Error).message || '读取文件失败');
    } finally {
      listLoading.value = false;
    }
  }

  function releaseImageUrl() {
    if (imageUrl.value) {
      URL.revokeObjectURL(imageUrl.value);
      imageUrl.value = '';
    }
  }

  function closeOpened() {
    if (dirty.value) {
      dialog.warning({
        title: '有未保存的修改',
        content: '关闭会丢掉当前编辑内容，确定吗？',
        positiveText: '关闭',
        negativeText: '继续编辑',
        onPositiveClick: () => doCloseOpened(),
      });
      return;
    }
    doCloseOpened();
  }

  function doCloseOpened() {
    editorVisible.value = false;
    opened.value = null;
    openedKind.value = 'other';
    textContent.value = '';
    textOriginal.value = '';
    previewTruncated.value = false;
    releaseImageUrl();
  }

  function resetEditing() {
    textContent.value = textOriginal.value;
    void syncRichFromText();
  }

  async function saveEditing() {
    const target = opened.value;
    if (!target || !dirty.value || previewTruncated.value) return;
    saving.value = true;
    try {
      // 富文本编辑纯文本时会把结尾换行带出来，按原文件的口径还回去
      const body = normalizeText(textContent.value);
      const content = hadTrailingNewline.value ? `${body}\n` : body;
      await netFiles.saveText({
        mount: mountName.value || undefined,
        path: target.remotePath,
        content,
      });
      textContent.value = content;
      textOriginal.value = content;
      message.success('已保存');
      await loadDirectory(currentPath.value);
    } catch (error) {
      message.error((error as Error).message || '保存失败');
    } finally {
      saving.value = false;
    }
  }

  /* ============================================================
   *  选择
   * ============================================================ */

  function handleRowClick(item: SftpFileItem) {
    activePath.value = item.remotePath;
    if (!multiMode.value) return;
    toggleSelect(item, !selectedPaths.value.includes(item.remotePath));
  }

  function handleRowDblClick(item: SftpFileItem) {
    // 双击"文件名"是重命名（模板里用 .stop 拦住了冒泡）
    // 双击行：目录 → 进去；文本文件 → 打开 95% 的大编辑器；其它 → 右卡预览（图片等）
    openEntry(item);
  }

  /** 关掉编辑大窗口（有未保存修改先问一句） */
  function closeEditor() {
    if (dirty.value) {
      dialog.warning({
        title: '有未保存的修改',
        content: '关闭会丢掉当前编辑内容，确定吗？',
        positiveText: '关闭',
        negativeText: '继续编辑',
        onPositiveClick: () => {
          editorVisible.value = false;
          doCloseOpened();
        },
      });
      return;
    }
    editorVisible.value = false;
    doCloseOpened();
  }

  function toggleSelect(item: SftpFileItem, checked: boolean) {
    const set = new Set(selectedPaths.value);
    if (checked) set.add(item.remotePath);
    else set.delete(item.remotePath);
    selectedPaths.value = [...set];
  }

  function selectAll() {
    selectedPaths.value = items.value.map((item) => item.remotePath);
  }

  /* ============================================================
   *  右键菜单
   * ============================================================ */

  function showContextMenu(event: MouseEvent, target: SftpFileItem | null, dirPath: string) {
    contextMenu.x = event.clientX;
    contextMenu.y = event.clientY;
    contextMenu.target = target;
    contextMenu.dirPath = dirPath;
    contextMenu.show = true;
  }

  /** 在树区域空白处右键：操作对象是根目录 */
  function openRootContextMenu(event: MouseEvent) {
    showContextMenu(event, null, rootPath.value);
  }

  /** 在内容行右键：菜单作用对象是这一行 */
  function openEntryContextMenu(event: MouseEvent, item: SftpFileItem) {
    if (multiMode.value && !selectedPaths.value.includes(item.remotePath)) {
      activePath.value = item.remotePath;
    }
    showContextMenu(event, item, item.directory ? item.remotePath : currentPath.value);
  }

  const contextOptions = computed(() => {
    const target = contextMenu.target;
    return [
      {
        label: '新建',
        key: 'new',
        icon: () => h(NIcon, null, { default: () => h(CreateOutline) }),
        children: [
          { label: '新建文件夹', key: 'mkdir' },
          { label: '新建文件', key: 'newfile' },
        ],
      },
      {
        label: clipboard.value ? `粘贴 (${clipboard.value.paths.length})` : '粘贴',
        key: 'paste',
        disabled: !clipboard.value,
      },
      { type: 'divider', key: 'd1' },
      { label: '打开', key: 'open', disabled: !target },
      { label: '下载', key: 'download', disabled: !target },
      { type: 'divider', key: 'd2' },
      { label: '重命名', key: 'rename', disabled: !target },
      { label: '剪切', key: 'cut', disabled: !target },
      { label: '复制', key: 'copy', disabled: !target },
      { label: '删除', key: 'delete', disabled: !target },
      { type: 'divider', key: 'd3' },
      { label: '属性 (show info)', key: 'info', disabled: !target },
    ];
  });

  async function handleContextSelect(key: string) {
    contextMenu.show = false;
    const target = contextMenu.target;
    const dir = contextMenu.dirPath;

    if (key === 'mkdir') {
      openForm('mkdir', null, dir);
      return;
    }
    if (key === 'newfile') {
      openForm('file', null, dir);
      return;
    }
    if (key === 'paste') {
      await pasteInto(dir);
      return;
    }
    if (!target) return;

    switch (key) {
      case 'open':
        openEntry(target);
        break;
      case 'download':
        await downloadOne(target);
        break;
      case 'rename':
        openForm('rename', target);
        break;
      case 'cut':
        clipboard.value = { mode: 'cut', paths: targetPaths(target) };
        message.info(`已剪切 ${clipboard.value.paths.length} 项`);
        break;
      case 'copy':
        clipboard.value = { mode: 'copy', paths: targetPaths(target) };
        message.info(`已复制 ${clipboard.value.paths.length} 项`);
        break;
      case 'delete':
        confirmDelete(targetPaths(target));
        break;
      case 'info':
        await showInfo(target);
        break;
      default:
        break;
    }
  }

  /** 右键某个条目时，如果它已在多选里就批量作用于整组，否则只作用于它自己 */
  function targetPaths(target: SftpFileItem) {
    if (multiMode.value && selectedPaths.value.includes(target.remotePath)) {
      return [...selectedPaths.value];
    }
    return [target.remotePath];
  }

  async function pasteInto(dir: string) {
    const board = clipboard.value;
    if (!board) return;
    try {
      const result =
        board.mode === 'copy'
          ? await netFiles.copyItems({
              mount: mountName.value || undefined,
              sources: board.paths,
              targetDir: dir,
            })
          : await netFiles.moveItems({
              mount: mountName.value || undefined,
              sources: board.paths,
              targetDir: dir,
            });
      const done = result.copied ?? result.moved ?? 0;
      if (result.failed?.length) {
        message.warning(`${done} 项成功，${result.failed.length} 项失败：${result.failed[0].message}`);
      } else {
        message.success(`${board.mode === 'copy' ? '已粘贴' : '已移动'} ${done} 项`);
      }
      if (board.mode === 'cut') clipboard.value = null;
      await refreshAfterChange(dir);
      await refreshAfterChange(currentPath.value);
    } catch (error) {
      message.error((error as Error).message || '粘贴失败');
    }
  }

  /* ============================================================
   *  拖拽：把内容行拖到树上的目录 = 剪切 + 粘贴
   * ============================================================ */

  function handleDragStart(event: DragEvent, item: SftpFileItem) {
    const paths =
      multiMode.value && selectedPaths.value.includes(item.remotePath)
        ? [...selectedPaths.value]
        : [item.remotePath];
    dragging.value = paths;
    event.dataTransfer?.setData('text/plain', paths.join('\n'));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  /** 拖到树的空白处 = 移动到根目录 */
  function handleRootDrop() {
    void dropInto(rootPath.value);
  }

  async function dropInto(dir: string | null) {
    const paths = dragging.value;
    if (!paths?.length) return;
    if (!dir) {
      message.warning('只能拖到文件夹上');
      dragging.value = null;
      return;
    }
    if (paths.every((path) => parentOf(path) === dir)) {
      dragging.value = null;
      return;
    }
    try {
      const result = await netFiles.moveItems({
        mount: mountName.value || undefined,
        sources: paths,
        targetDir: dir,
      });
      const done = result.moved ?? 0;
      if (result.failed?.length) {
        message.warning(`${done} 项成功，${result.failed.length} 项失败：${result.failed[0].message}`);
      } else {
        message.success(`已移动 ${done} 项到 ${dir}`);
      }
      await refreshAfterChange(dir);
      await refreshAfterChange(currentPath.value);
    } catch (error) {
      message.error((error as Error).message || '移动失败');
    } finally {
      dragging.value = null;
    }
  }

  /* ============================================================
   *  删除 / 下载 / 属性
   * ============================================================ */

  function confirmDelete(paths: string[]) {
    if (!paths.length) return;
    const label = paths.length === 1 ? paths[0].split('/').pop() : `${paths.length} 项`;
    dialog.warning({
      title: '删除确认',
      content: `确定删除 ${label} 吗？目录会连同子项一起删除。`,
      positiveText: '删除',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          const result = await netFiles.deletePaths({
            mount: mountName.value || undefined,
            paths,
          });
          if (result.failed?.length) {
            message.error(`${result.failed.length} 项删除失败：${result.failed[0].message}`);
          } else {
            message.success(`已删除 ${result.deleted} 项`);
          }
          if (opened.value && paths.includes(opened.value.remotePath)) doCloseOpened();
          selectedPaths.value = selectedPaths.value.filter((path) => !paths.includes(path));
          await refreshAfterChange(parentOf(paths[0]));
          await refreshAfterChange(currentPath.value);
        } catch (error) {
          message.error((error as Error).message || '删除失败');
        }
      },
    });
  }

  async function downloadOne(item: SftpFileItem) {
    try {
      const name = item.directory
        ? await netFiles.downloadZip({
            mount: mountName.value || undefined,
            paths: [item.remotePath],
          })
        : await netFiles.downloadFile({
            mount: mountName.value || undefined,
            path: item.remotePath,
          });
      message.success(`已下载 ${name}`);
    } catch (error) {
      message.error((error as Error).message || '下载失败');
    }
  }

  async function downloadSelection() {
    const paths = [...selectedPaths.value];
    if (!paths.length) {
      message.warning('请先勾选要下载的条目');
      return;
    }
    // 单个文件走 /download(带 Range)，其余(目录/多选)走 /downloadZip
    if (paths.length === 1) {
      const item = items.value.find((i) => i.remotePath === paths[0]);
      if (item && !item.directory) {
        await downloadOne(item);
        return;
      }
    }
    try {
      const name = await netFiles.downloadZip({
        mount: mountName.value || undefined,
        paths,
      });
      message.success(`已打包下载 ${name}`);
    } catch (error) {
      message.error((error as Error).message || '打包下载失败');
    }
  }

  async function showInfo(item: SftpFileItem) {
    try {
      infoEntry.value = await netFiles.statPath({
        mount: mountName.value || undefined,
        path: item.remotePath,
      });
      infoVisible.value = true;
    } catch (error) {
      message.error((error as Error).message || '读取属性失败');
    }
  }

  /* ============================================================
   *  变更后刷新
   * ============================================================ */

  async function refreshAfterChange(dir: string) {
    if (dir === currentPath.value) {
      await loadDirectory(currentPath.value);
    }
    await refreshTreeNode(dir);
    // 改名的场景：原路径的父目录也要刷新
    if (dir !== currentPath.value && parentOf(dir) === currentPath.value) {
      await loadDirectory(currentPath.value);
    }
  }

  /* ============================================================
   *  表单：新建文件夹 / 新建文件 / 重命名
   * ============================================================ */

  let formDir = '/';

  function openForm(mode: FormMode, target?: SftpFileItem | null, dir?: string) {
    if (mode === 'rename') {
      if (!target) return;
      renameTarget.value = target;
      formValue.value = target.fileName;
    } else {
      renameTarget.value = null;
      formValue.value = '';
      formDir = dir || currentPath.value;
    }
    formMode.value = mode;
    formVisible.value = true;
  }

  async function submitForm() {
    const name = formValue.value.trim();
    if (!name) {
      message.warning('请输入名称');
      return;
    }
    if (name.includes('/') || name.includes('\\')) {
      message.warning('名称里不能带 / 或 \\');
      return;
    }
    formSubmitting.value = true;
    try {
      if (formMode.value === 'mkdir') {
        const path = joinPath(formDir, name);
        await netFiles.makeDirectory({ mount: mountName.value || undefined, path });
        message.success('已创建文件夹');
      } else if (formMode.value === 'file') {
        const path = joinPath(formDir, name);
        await netFiles.createFile({ mount: mountName.value || undefined, path, content: '' });
        message.success('已创建文件');
      } else {
        const target = renameTarget.value;
        if (!target) return;
        const to = joinPath(parentOf(target.remotePath), name);
        if (to !== target.remotePath) {
          await netFiles.renamePath({
            mount: mountName.value || undefined,
            from: target.remotePath,
            to,
          });
          message.success('已重命名');
          if (opened.value?.remotePath === target.remotePath) doCloseOpened();
          await refreshTreeNode(parentOf(target.remotePath));
        }
      }
      formVisible.value = false;
      const dir = formMode.value === 'rename' && renameTarget.value
        ? parentOf(renameTarget.value.remotePath)
        : formDir;
      await refreshAfterChange(dir);
      if (dir !== currentPath.value) await loadDirectory(currentPath.value);
    } catch (error) {
      message.error((error as Error).message || '操作失败');
    } finally {
      formSubmitting.value = false;
    }
  }

  /* ============================================================
   *  上传
   * ============================================================ */

  async function handleUpload(options: {
    file: { file?: File | null; name?: string };
    onFinish: () => void;
    onError: () => void;
  }) {
    const file = options.file.file;
    if (!file) {
      options.onError();
      return;
    }
    uploading.value = true;
    try {
      await netFiles.uploadFile(file, {
        mount: mountName.value || undefined,
        path: currentPath.value,
      });
      message.success(`${file.name} 已上传`);
      options.onFinish();
      await refreshAfterChange(currentPath.value);
    } catch (error) {
      message.error((error as Error).message || '上传失败');
      options.onError();
    } finally {
      uploading.value = false;
    }
  }

  /* ============================================================
   *  键盘快捷键（Ctrl+C/X/V、Delete、F2）
   * ============================================================ */

  function isTypingTarget(event: KeyboardEvent) {
    const el = event.target as HTMLElement | null;
    if (!el) return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || el.isContentEditable;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (isTypingTarget(event)) return;
    const paths = selectedPaths.value.length
      ? [...selectedPaths.value]
      : activePath.value
        ? [activePath.value]
        : [];
    const ctrl = event.ctrlKey || event.metaKey;

    if (ctrl && event.key.toLowerCase() === 'c' && paths.length) {
      clipboard.value = { mode: 'copy', paths };
      event.preventDefault();
      message.info(`已复制 ${paths.length} 项`);
      return;
    }
    if (ctrl && event.key.toLowerCase() === 'x' && paths.length) {
      clipboard.value = { mode: 'cut', paths };
      event.preventDefault();
      message.info(`已剪切 ${paths.length} 项`);
      return;
    }
    if (ctrl && event.key.toLowerCase() === 'v' && clipboard.value) {
      event.preventDefault();
      void pasteInto(currentPath.value);
      return;
    }
    if (event.key === 'Delete' && paths.length) {
      event.preventDefault();
      confirmDelete(paths);
      return;
    }
    if (event.key === 'F2' && paths.length === 1) {
      event.preventDefault();
      const item = items.value.find((i) => i.remotePath === paths[0]);
      if (item) openForm('rename', item);
    }
  }

  /* ============================================================
   *  初始化
   * ============================================================ */

  async function loadRoot() {
    treeLoading.value = true;
    try {
      const root = await netFiles.getCurrentUser();
      mountName.value = root.mount;
      account.value = root.account;
      rootPath.value = root.path;
      currentPath.value = root.path;
      rootReady.value = true;
      selectedKeys.value = [];
      await reloadTree();
      await loadDirectory(root.path);
    } catch (error) {
      message.error((error as Error).message || '初始化失败');
    } finally {
      treeLoading.value = false;
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', handleKeydown);
    void loadRoot();
  });

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown);
    releaseImageUrl();
  });
</script>

<style lang="less" scoped>
  /* 只做布局, 颜色一律交给 naive 的主题变量（暗色下自动跟随） */
  .files-page {
    .n-card {
      height: 100%;
    }

    :deep(.n-card__content) {
      max-height: calc(100vh - 260px);
      overflow: auto;
    }

    .ctx-anchor {
      position: fixed;
      top: 0;
      left: 0;
      width: 1px;
      height: 1px;
      pointer-events: none;
    }

    .entry-row {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      cursor: default;
      user-select: none;

      &.is-active {
        background-color: var(--n-item-color-active, rgba(128, 128, 128, 0.12));
      }

      &.is-cut {
        opacity: 0.5;
      }

      .entry-name {
        cursor: pointer;
      }
    }

    .viewer-text {
      font-family: var(--n-font-family-mono, monospace);
      font-size: 13px;
    }

    .files-toolbar {
      margin-bottom: 8px;
    }

    .viewer-image {
      display: flex;
      justify-content: center;
      padding: 8px 0;
    }
  }
</style>

<style lang="less">
  /* 编辑大窗口：占页面 95%，CKEditor 撑满剩余高度（modal 内容被 teleport 到 body，只能写全局） */
  .files-editor-modal {
    display: flex;
    flex-direction: column;

    /* naive 的 fade-in-scale-up 入场动画偶发卡在 enter-from(opacity:0 / scale .5)，
       这个窗口是靠尺寸看内容的，直接把它钉成最终态，避免整页看不见 */
    &:is(.fade-in-scale-up-transition-enter-from, .fade-in-scale-up-transition-enter-active) {
      opacity: 1 !important;
      transform: none !important;
    }

    /* 退场同理：卡住时至少不可见、不可点，别做一层透明遮罩挡住页面 */
    &:is(
        .fade-in-scale-up-transition-leave-from,
        .fade-in-scale-up-transition-leave-active,
        .fade-in-scale-up-transition-leave-to
      ) {
      opacity: 0 !important;
      transform: none !important;
      pointer-events: none !important;
    }

    /* naive 的 preset=card modal 结构是 .n-card > .n-card-content，不是 .n-card__content */
    .n-card-content {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
    }
  }

  .files-editor-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;

    .ck.ck-editor {
      display: flex;
      flex: 1;
      flex-direction: column;
      width: 100%;
      min-height: 0;
    }

    .ck.ck-editor__main {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
    }

    .ck-editor__editable_inline {
      min-height: 100%;
      max-height: none;
    }

    .viewer-text {
      flex: 1;
      min-height: 0;
      font-family: var(--n-font-family-mono, monospace);
      font-size: 13px;
    }

    .viewer-text .n-input__textarea,
    .viewer-text .n-input__textarea-el {
      height: 100%;
    }
  }
</style>

<style lang="less">
  /* CKEditor 5 的结构性样式只挂在 .viewer-ck 下 */
  .viewer-ck .ck-editor__editable_inline {
    min-height: 340px;
    max-height: 60vh;
    overflow-y: auto;
  }

  .viewer-ck .ck.ck-editor {
    width: 100%;
  }

  .viewer-ck .ck.ck-toolbar {
    border-radius: 3px 3px 0 0;
  }

  .viewer-ck .ck.ck-editor__main > .ck-editor__editable {
    border-radius: 0 0 3px 3px;
  }
</style>

