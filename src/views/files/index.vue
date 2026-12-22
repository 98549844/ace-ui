<template>
  <div class="files-page">
    <!-- 左：目录树 / 中：拖拽分隔条（调节左右比例） / 右：目录内容 -->
    <div ref="layoutEl" class="files-layout">
      <div class="files-pane files-pane--tree" :style="{ width: `${leftWidth}px` }">
        <n-card size="small" :segmented="{ content: true, footer: 'soft' }">
          <template #header>
            <n-text strong>{{ rootLabel }}</n-text>
          </template>
          <template #header-extra>
            <n-button quaternary circle size="tiny" :loading="treeLoading" title="刷新左侧树和右侧列表" @click="refreshAll">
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
            <!-- 首次加载：先占位，避免先闪 empty 图标 -->
            <div v-if="treeLoading && !treeData.length" class="files-placeholder">
              <n-spin size="small" />
            </div>
            <!-- 根目录为空时不画树，直接给个空状态 -->
            <n-empty v-else-if="!treeData.length" description="empty" size="small">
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
      </div>

      <!-- 拖拽分隔条：左右拖动调节树的宽度 -->
      <div
        class="files-splitter"
        :class="{ 'is-active': splitting }"
        title="拖动调节左右宽度"
        @pointerdown="startSplit"
        @mousedown="startSplit"
      >
        <span class="files-splitter__grip" />
      </div>

      <!-- 右：目录内容 / 文件内容 -->
      <div class="files-pane files-pane--main">
        <n-card size="small">
          <template #header>
            <n-space align="center" :size="8" :wrap="false">
              <n-icon :component="FolderOpenOutline" />
              <!-- 路径紧凑显示: garlam/IdeaProjects/application 这种, 不要 "Home: a / b / c" 的空格;
                   太长时按主流做法折中间: 首段 + … + 末尾若干段, 宽度变了实时重算 -->
              <span ref="pathRef" class="files-path" :title="currentPath">
                <template v-if="headCrumb">
                  <span class="files-path-seg" @click="loadDirectory(headCrumb.path)">
                    {{ headCrumb.label }}
                  </span>
                  <span class="files-path-sep">/</span>
                  <n-dropdown
                    v-if="hiddenCrumbs.length"
                    trigger="hover"
                    :options="hiddenCrumbOptions"
                    @select="(key: string) => loadDirectory(key)"
                  >
                    <span class="files-path-seg files-path-more">…</span>
                  </n-dropdown>
                  <span class="files-path-sep">/</span>
                </template>
                <template v-for="(crumb, index) in tailCrumbs" :key="crumb.path">
                  <span v-if="index > 0" class="files-path-sep">/</span>
                  <span
                    class="files-path-seg"
                    :class="{ 'is-current': isCurrentCrumb(crumb) }"
                    @click="isCurrentCrumb(crumb) ? undefined : loadDirectory(crumb.path)"
                  >
                    {{ crumb.label }}
                  </span>
                </template>
              </span>
              <n-text v-if="selectedPaths.length > 1" depth="3" style="font-size: 12px">
                已选 {{ selectedPaths.length }} 项
              </n-text>
            </n-space>
          </template>
          <template #header-extra>
            <n-space align="center" :size="8" :wrap="false">
              <n-text v-if="selectedPaths.length > 1" depth="3" style="font-size: 12px">
                已选 {{ selectedPaths.length }} 项
              </n-text>
              <!-- 视图模式：列表 / 网格 -->
              <n-dropdown trigger="click" :options="viewOptions" @select="handleViewSelect">
                <n-button size="tiny" secondary>
                  <template #icon>
                    <n-icon :component="viewMode === 'grid' ? GridOutline : ListOutline" />
                  </template>
                  {{ viewMode === 'grid' ? '网格' : '列表' }}
                </n-button>
              </n-dropdown>
              <!-- 排序：字段 + 升降序 -->
              <n-dropdown trigger="click" :options="sortOptions" @select="handleSortSelect">
                <n-button size="tiny" secondary>
                  <template #icon>
                    <n-icon :component="sortAsc ? ArrowUpOutline : ArrowDownOutline" />
                  </template>
                  {{ SORT_LABELS[sortKey] }}
                </n-button>
              </n-dropdown>
            </n-space>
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
              <template #icon>
                <n-icon :component="CloudDownloadOutline" />
              </template>
              下载
            </n-button>
            <n-button size="small" type="primary" secondary :disabled="!rootReady" @click="openUpload">
              <template #icon>
                <n-icon :component="CloudUploadOutline" />
              </template>
              上传
            </n-button>
            <n-button size="small" quaternary :loading="listLoading" @click="refreshAll">刷新</n-button>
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
              <!-- 首次加载：先给个占位，不要先闪一下 empty 图标再变成文件列表 -->
              <div v-if="listLoading && !items.length && !listLoaded" class="files-placeholder">
                <n-spin size="small" />
                <n-text depth="3" style="font-size: 12px">正在读取目录…</n-text>
              </div>

              <n-empty v-else-if="!items.length" description="empty" size="small">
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

              <n-list v-else-if="viewMode === 'list'" hoverable clickable>
                <n-list-item v-for="item in items" :key="item.remotePath">
                  <div
                    class="entry-row"
                    :class="{
                      'is-cut': isCut(item),
                      'is-active': activePath === item.remotePath,
                      'is-selected': selectedPaths.includes(item.remotePath),
                    }"
                    :data-path="item.remotePath"
                    :data-dir="item.directory ? '1' : '0'"
                    draggable="true"
                    @pointerdown="startPointerDrag($event, item, 'list')"
                    @mousedown="startPointerDrag($event, item, 'list')"
                    @click="handleRowClick(item, $event)"
                    @dblclick="handleRowDblClick(item)"
                    @contextmenu.prevent.stop="openEntryContextMenu($event, item)"
                    @dragstart="handleDragStart($event, item)"
                    @dragend="dragging = null"
                    @dragover="handleRowDragOver($event, item)"
                    @drop="handleRowDrop($event, item)"
                  >
                    <n-checkbox
                      v-if="multiMode"
                      :checked="selectedPaths.includes(item.remotePath)"
                      @update:checked="(checked: boolean) => toggleSelect(item, checked)"
                      @click.stop
                    />
                    <n-icon :size="18" :component="item.directory ? FolderOutline : fileIcon(item)" />
                    <!-- 双击文件名不再拦截: 统一交给行的 dblclick, 目录→进入, 文件→打开 -->
                    <n-text class="entry-name" :type="item.directory ? 'primary' : undefined">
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

              <!-- 网格视图：图标 + 文件名，交互与列表一致（点选/双击/右键/拖拽） -->
              <div v-else class="files-grid">
                <div
                  v-for="item in items"
                  :key="item.remotePath"
                  class="grid-item"
                  :class="{
                    'is-cut': isCut(item),
                    'is-active': activePath === item.remotePath,
                    'is-selected': selectedPaths.includes(item.remotePath),
                  }"
                  :data-path="item.remotePath"
                  :data-dir="item.directory ? '1' : '0'"
                  :title="item.fileName"
                  draggable="true"
                  @pointerdown="startPointerDrag($event, item, 'list')"
                  @mousedown="startPointerDrag($event, item, 'list')"
                  @click="handleRowClick(item, $event)"
                  @dblclick="handleRowDblClick(item)"
                  @contextmenu.prevent.stop="openEntryContextMenu($event, item)"
                  @dragstart="handleDragStart($event, item)"
                  @dragend="dragging = null"
                  @dragover="handleRowDragOver($event, item)"
                  @drop="handleRowDrop($event, item)"
                >
                  <n-checkbox
                    v-if="multiMode"
                    class="grid-check"
                    :checked="selectedPaths.includes(item.remotePath)"
                    @update:checked="(checked: boolean) => toggleSelect(item, checked)"
                    @click.stop
                  />
                  <n-icon
                    :size="40"
                    :component="item.directory ? FolderOutline : fileIcon(item)"
                    :color="item.directory ? '#5b9bd5' : undefined"
                  />
                  <n-text class="grid-name" :type="item.directory ? 'primary' : undefined">
                    {{ item.fileName }}
                  </n-text>
                  <n-text depth="3" class="grid-meta">
                    {{ item.directory ? '-' : formatSize(item.size) }}
                  </n-text>
                </div>
              </div>
            </template>
          </n-spin>
        </n-card>
      </div>
    </div>

    <!-- 上传弹窗：Dropzone 拖拽区（对齐 Gallery 那套）+ 逐文件进度，大文件自动切片 -->
    <n-modal
      v-model:show="uploadVisible"
      preset="card"
      class="files-upload-modal"
      style="width: 620px"
      title="上传文件"
    >
      <n-upload
        v-model:file-list="uploadFiles"
        multiple
        :custom-request="customUpload"
        class="files-upload"
      >
        <n-upload-dragger>
          <div class="files-dz">
            <!-- 图标按设计稿复刻：蓝色实心云 + 白色向上箭头，左侧带红色箭嘴 -->
            <div class="files-dz-icon">
              <svg class="files-dz-cloud" viewBox="0 0 640 512" aria-hidden="true">
                <path
                  fill="#4a8fd0"
                  d="M144 480C64.5 480 0 415.5 0 336c0-62.8 40.2-116.2 96.2-135.9c-.1-2.7-.2-5.4-.2-8.1c0-88.4 71.6-160 160-160c59.3 0 111 32.2 138.7 80.2C409.9 102 428.3 96 448 96c53 0 96 43 96 96c0 12.2-2.3 23.8-6.4 34.6C596 238.4 640 290.1 640 352c0 70.7-57.3 128-128 128H144zm79-217c-9.4 9.4-9.4 24.6 0 33.9s24.6 9.4 33.9 0l39-39V392c0 13.3 10.7 24 24 24s24-10.7 24-24V257.9l39 39c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9l-80-80c-9.4-9.4-24.6-9.4-33.9 0l-80 80z"
                />
              </svg>
            </div>
            <div class="files-dz-title">
              <svg class="files-dz-arrow" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M6.4 3.6 19.8 12 6.4 20.4Z"
                  fill="#e05a52"
                  stroke="#ffffff"
                  stroke-width="2.6"
                  stroke-linejoin="round"
                />
              </svg>
              <span>拖拽文件到这里，或点击选择</span>
            </div>
            <div class="files-dz-tip">
              可一次选多个文件 · 单个超过 {{ Math.round(SINGLE_UPLOAD_LIMIT / 1024 / 1024) }}MB 自动按
              {{ CHUNK_SIZE / 1024 / 1024 }}MB 切片上传
            </div>
          </div>
        </n-upload-dragger>
      </n-upload>

      <template #footer>
        <n-space align="center" justify="space-between" :wrap="false">
          <n-text depth="3" style="font-size: 12px">目标目录：{{ currentPath }}{{ mountName ? `（${mountName}）` : '' }}</n-text>
          <n-button size="small" @click="uploadVisible = false">关闭</n-button>
        </n-space>
      </template>
    </n-modal>

    <!-- 指针拖拽时的浮动提示（原生 DnD 在 naive 树里会被内部 preventDefault 吃掉） -->
    <div
      v-if="pointerDrag"
      class="files-drag-ghost"
      :style="{ left: `${pointerDrag.x + 14}px`, top: `${pointerDrag.y + 10}px` }"
    >
      移动 {{ pointerDrag.paths.length }} 项
    </div>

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
      :style="editorModalStyle"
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

        <!-- 拖拽改变窗口大小：左上角缩小、右下角放大（naive 的 modal 不支持 resizable，自己挂两个把手） -->
        <div
          class="files-resize-handle is-tl"
          title="拖拽调整窗口大小"
          @pointerdown="startResize($event, 'tl')"
        />
        <div
          class="files-resize-handle is-br"
          title="拖拽调整窗口大小"
          @pointerdown="startResize($event, 'br')"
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
  import type { UploadCustomRequestOptions, UploadFileInfo } from 'naive-ui';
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
    CloudDownloadOutline,
    CloudUploadOutline,
    CreateOutline,
    DocumentOutline,
    FolderOpenOutline,
    FolderOutline,
    ImageOutline,
    RefreshOutline,
    ArrowDownOutline,
    ArrowUpOutline,
    CheckmarkOutline,
    GridOutline,
    ListOutline,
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
      { label: account.value || 'user', path: root },
    ];
    let acc = root.replace(/\/$/, '');
    for (const seg of rel.split('/').filter(Boolean)) {
      acc = `${acc}/${seg}`;
      list.push({ label: seg, path: acc });
    }
    return list;
  });
  /* ---------- 路径折叠（太长时 首段 + … + 末尾几段，随宽度实时重算） ---------- */

  const pathRef = ref<HTMLElement | null>(null);
  /** 末尾保留几段；= crumbs.length 表示完全放得下 */
  const tailCount = ref(99);
  let measuringPath = false;

  const headCrumb = computed(() =>
    tailCount.value < crumbs.value.length ? crumbs.value[0] : null
  );
  const tailCrumbs = computed(() => {
    const total = crumbs.value.length;
    const keep = Math.min(Math.max(tailCount.value, 1), total);
    return crumbs.value.slice(total - keep);
  });
  const hiddenCrumbs = computed(() => {
    if (tailCount.value >= crumbs.value.length) return [];
    return crumbs.value.slice(1, crumbs.value.length - tailCrumbs.value.length);
  });
  const hiddenCrumbOptions = computed(() =>
    hiddenCrumbs.value.map((crumb) => ({ key: crumb.path, label: crumb.label }))
  );

  function isCurrentCrumb(crumb: { path: string }) {
    return crumb.path === crumbs.value[crumbs.value.length - 1]?.path;
  }

  /** 先用完整路径量一遍，放不下就一段一段从中间收，收到刚好放得下为止 */
  async function measurePath() {
    if (measuringPath) return;
    const el = pathRef.value;
    if (!el) return;
    measuringPath = true;
    try {
      const total = crumbs.value.length;
      tailCount.value = total;
      await nextTick();
      let keep = total;
      while (keep > 1) {
        const target = pathRef.value;
        if (!target) break;
        // 还有 1px 的取整误差，留 2px 余量
        if (target.scrollWidth <= target.clientWidth + 2) break;
        keep -= 1;
        tailCount.value = keep;
        await nextTick();
      }
      // 反过来再试：宽度有富余就把能塞下的段补回来（避免缩窄过程中量早了少显示）
      while (keep < total) {
        tailCount.value = keep + 1;
        await nextTick();
        const growTarget = pathRef.value;
        if (!growTarget) break;
        if (growTarget.scrollWidth > growTarget.clientWidth + 2) {
          tailCount.value = keep;
          break;
        }
        keep += 1;
      }
    } finally {
      measuringPath = false;
    }
  }

  let pathObserver: ResizeObserver | null = null;
  let pathResizeTimer: number | null = null;

  const items = ref<SftpFileItem[]>([]);
  const listLoading = ref(false);
  /** 当前目录是否已经成功加载过一次（false 时不要显示 empty，先显示占位） */
  const listLoaded = ref(false);
  const activePath = ref('');

  /* ---------- 多选 ---------- */
  const multiMode = ref(false);
  const selectedPaths = ref<string[]>([]);
  /** 最近一次点击落在哪一栏：决定 Ctrl+C/X 与右键批量操作作用在树的选中集合还是列表的选中集合 */
  const activePanel = ref<'tree' | 'list'>('list');
  /** shift 连选的锚点 */
  const lastAnchorPath = ref('');
  /** 树节点这次点击是否带修饰键（naive 的 selected-keys 回调拿不到事件，只能在 node-props 里记一笔） */
  let treeSelectModifier = false;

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
  /** 编辑大窗口（默认占页面 95%，可拖拽左上/右下角改变大小） */
  const editorVisible = ref(false);
  /** 尺寸与偏移（naive 的 modal 靠 margin:auto 在 flex 里居中，所以不能用 margin 改位置，用 left/top 相对偏移） */
  const editorBox = reactive({ w: 0, h: 0, dx: 0, dy: 0 });
  const editorModalStyle = computed(() => ({
    width: `${editorBox.w}px`,
    height: `${editorBox.h}px`,
    left: `${editorBox.dx}px`,
    top: `${editorBox.dy}px`,
  }));

  /** 每次打开都回到默认尺寸（屏幕 90%，上下左右居中），避免上次拖过的怪尺寸留到下一个文件 */
  function resetEditorBox() {
    editorBox.w = Math.round(window.innerWidth * 0.9);
    editorBox.h = Math.round(window.innerHeight * 0.9);
    editorBox.dx = 0;
    editorBox.dy = 0;
  }

  /**
   * 拖拽把手：br 只改宽高；tl 改宽高之外还要把窗口往鼠标方向平移，
   * 否则 flex 居中会让左上角"跑"得比鼠标慢一半。
   */
  function startResize(event: PointerEvent, corner: 'tl' | 'br') {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const startW = editorBox.w;
    const startH = editorBox.h;
    const startDx = editorBox.dx;
    const startDy = editorBox.dy;
    const minW = 520;
    const minH = 380;
    const maxW = window.innerWidth - 16;
    const maxH = window.innerHeight - 16;

    const onMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      if (corner === 'br') {
        editorBox.w = Math.min(maxW, Math.max(minW, startW + deltaX));
        editorBox.h = Math.min(maxH, Math.max(minH, startH + deltaY));
        return;
      }
      const w = Math.min(maxW, Math.max(minW, startW - deltaX));
      const h = Math.min(maxH, Math.max(minH, startH - deltaY));
      editorBox.w = w;
      editorBox.h = h;
      // 居中容器里宽度每少一半，左边缘就往右挪一半；left 是相对居中位置的位移，于是只需补差值的一半
      editorBox.dx = startDx + (startW - w) / 2;
      editorBox.dy = startDy + (startH - h) / 2;
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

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

  /* ---------- 视图模式 / 排序 ---------- */

  type ViewMode = 'list' | 'grid';
  type SortKey = 'name' | 'size' | 'modified' | 'type';

  const SORT_LABELS: Record<SortKey, string> = {
    name: '名称',
    size: '大小',
    modified: '时间',
    type: '类型',
  };

  const VIEW_KEY = 'ace-files-view';
  const SORT_KEY = 'ace-files-sort';

  function readStoredView(): ViewMode {
    const raw = localStorage.getItem(VIEW_KEY);
    return raw === 'grid' ? 'grid' : 'list';
  }

  function readStoredSort(): { key: SortKey; asc: boolean } {
    try {
      const raw = localStorage.getItem(SORT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { key?: SortKey; asc?: boolean };
        const key = parsed.key && parsed.key in SORT_LABELS ? parsed.key : 'name';
        return { key, asc: parsed.asc !== false };
      }
    } catch (e) {
      /* 坏数据就当没存过 */
    }
    return { key: 'name', asc: true };
  }

  const viewMode = ref<ViewMode>(readStoredView());
  const storedSort = readStoredSort();
  const sortKey = ref<SortKey>(storedSort.key);
  const sortAsc = ref<boolean>(storedSort.asc);

  const viewOptions = computed(() => {
    // 注意: 不要给 option 传 props, 会把 naive 内部挂的 onClick 覆盖掉, 点不动
    const mark = (active: boolean) =>
      active ? () => h(NIcon, { component: CheckmarkOutline }) : () => h(NIcon, { component: GridOutline, style: 'opacity:0' });
    return [
      { key: 'list', label: '列表', icon: mark(viewMode.value === 'list') },
      { key: 'grid', label: '网格', icon: mark(viewMode.value === 'grid') },
    ];
  });

  const sortOptions = computed(() => {
    const check = (key: SortKey) => () =>
      sortKey.value === key ? h(NIcon, { component: CheckmarkOutline }) : null;
    return [
      { key: 'name', label: '名称', icon: check('name') },
      { key: 'size', label: '大小', icon: check('size') },
      { key: 'type', label: '类型', icon: check('type') },
      { key: 'modified', label: '修改时间', icon: check('modified') },
      { type: 'divider', key: 'd1' },
      { key: 'asc', label: '升序', icon: () => (sortAsc.value ? h(NIcon, { component: CheckmarkOutline }) : null) },
      { key: 'desc', label: '降序', icon: () => (sortAsc.value ? null : h(NIcon, { component: CheckmarkOutline })) },
    ];
  });

  function handleViewSelect(key: string) {
    viewMode.value = key === 'grid' ? 'grid' : 'list';
    localStorage.setItem(VIEW_KEY, viewMode.value);
  }

  function handleSortSelect(key: string) {
    if (key === 'asc') sortAsc.value = true;
    else if (key === 'desc') sortAsc.value = false;
    else if (key in SORT_LABELS) sortKey.value = key as SortKey;
    localStorage.setItem(SORT_KEY, JSON.stringify({ key: sortKey.value, asc: sortAsc.value }));
    applySort();
  }

  /** 排序比较：文件夹永远在前，同一组内按当前字段 + 升降序比较 */
  function compareEntry(a: SftpFileItem, b: SftpFileItem) {
    if (a.directory !== b.directory) return a.directory ? -1 : 1;
    let result = 0;
    switch (sortKey.value) {
      case 'size':
        result = (a.size ?? 0) - (b.size ?? 0);
        break;
      case 'modified':
        result = (a.lastModifiedEpochSecond ?? 0) - (b.lastModifiedEpochSecond ?? 0);
        break;
      case 'type':
        result =
          (a.extension || '').localeCompare(b.extension || '', undefined, { sensitivity: 'base' }) ||
          a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' });
        break;
      default:
        result = a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' });
    }
    if (result === 0) {
      // 同值时用名字兜底，保证顺序稳定
      result = a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' });
    }
    return sortAsc.value ? result : -result;
  }

  /** 文件夹排前面，同类按当前排序规则排（树和列表表现一致） */
  function sortEntries(list: SftpFileItem[]) {
    return [...list].sort(compareEntry);
  }

  /** 原地重排当前列表（改排序条件后不用重新请求） */
  function applySort() {
    if (!items.value.length) return;
    items.value = sortEntries(items.value);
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
      draggable: true,
      'data-path': raw?.remotePath ?? '',
      title: raw?.fileName ?? '',
      onPointerdown: (event: PointerEvent) => {
        if (!raw) return;
        startPointerDrag(event, raw, 'tree');
      },
      onMousedown: (event: MouseEvent) => {
        if (!raw) return;
        startPointerDrag(event, raw, 'tree');
      },
      onDragstart: (event: DragEvent) => {
        if (!raw) return;
        activePanel.value = 'tree';
        // 拖的是选中集合里的一员 → 整组一起移动
        const sel = selectionPaths();
        const paths = sel.includes(raw.remotePath) ? sel : [raw.remotePath];
        dragging.value = paths;
        event.dataTransfer?.setData('text/plain', paths.join('\n'));
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
      },
      onDragend: () => {
        dragging.value = null;
      },
      /**
       * Ctrl/Cmd 多选自己实现（capture 阶段先截住，naive 的默认单选就不会覆盖集合）。
       * 用 naive 的 multiple 属性会让它自己改 selected-keys，跟"点目录就进目录"的逻辑打架。
       */
      onClickCapture: (event: MouseEvent) => {
        if (Date.now() < suppressClickUntil) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (!raw) return;
        const ctrl = event.ctrlKey || event.metaKey;
        const shift = event.shiftKey;
        if (!ctrl && !shift) {
          treeSelectModifier = false;
          lastTreeAnchor.value = raw.remotePath;
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        activePanel.value = 'tree';
        const key = raw.remotePath;

        // Shift：从锚点到当前节点整段选中（按树当前可见顺序）
        if (shift && lastTreeAnchor.value) {
          const flat = flattenVisibleKeys();
          const from = flat.indexOf(lastTreeAnchor.value);
          const to = flat.indexOf(key);
          if (from >= 0 && to >= 0) {
            const [a, b] = from < to ? [from, to] : [to, from];
            selectedKeys.value = flat.slice(a, b + 1);
            if (!raw.directory) activePath.value = key;
            return;
          }
        }

        const has = selectedKeys.value.includes(key);
        selectedKeys.value = has
          ? selectedKeys.value.filter((k) => k !== key)
          : [...selectedKeys.value, key];
        lastTreeAnchor.value = key;
        if (!raw.directory) activePath.value = key;
      },
      onContextmenu: (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!raw) return;
        activePanel.value = 'tree';
        // 右键点在没被选中的节点上 → 先把它变成唯一选中项
        if (!selectedKeys.value.includes(raw.remotePath)) selectedKeys.value = [raw.remotePath];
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

  /** 树的 shift 连选锚点 */
  const lastTreeAnchor = ref('');
  /** 树当前可见节点（按展开状态拍平），shift 连选按这个顺序取区间 */
  function flattenVisibleKeys(): string[] {
    const out: string[] = [];
    const walk = (nodes: TreeOption[]) => {
      for (const node of nodes) {
        out.push(String(node.key));
        if (node.children && expandedKeys.value.includes(String(node.key))) {
          walk(node.children as TreeOption[]);
        }
      }
    };
    walk(treeData.value);
    return out;
  }

  function handleSelectedKeys(keys: string[]) {
    selectedKeys.value = keys;
    activePanel.value = 'tree';
    // Ctrl/Shift 多选或选了多个：只更新选中集合，不跳目录（否则每点一个就跳走）
    const modifierOnly = treeSelectModifier;
    treeSelectModifier = false;
    if (modifierOnly || keys.length !== 1) return;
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
    const nextPath = path || rootPath.value;
    // 换目录时先把上一目录的内容清掉、标记成"未加载"，避免短暂显示旧数据/空态
    if (nextPath !== currentPath.value) {
      items.value = [];
      listLoaded.value = false;
    }
    currentPath.value = nextPath;
    activePath.value = '';
    listLoading.value = true;
    try {
      const page = await netFiles.listFiles({
        mount: mountName.value || undefined,
        path: currentPath.value,
        pageSize: PAGE_SIZE,
      });
      items.value = sortEntries(page.items ?? []);
      listLoaded.value = true;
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
      // 文本文件统一在大窗口里编辑（默认占页面 95%，可拖拽角落改变大小）
      resetEditorBox();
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

  function handleRowClick(item: SftpFileItem, event?: MouseEvent) {
    // 刚做完指针拖拽：这次 click 是拖拽的尾巴，不能说成是“选中/进入目录”
    if (Date.now() < suppressClickUntil) {
      event?.preventDefault();
      event?.stopPropagation();
      return;
    }
    activePanel.value = 'list';
    activePath.value = item.remotePath;
    const ctrl = !!(event?.ctrlKey || event?.metaKey);
    const shift = !!event?.shiftKey;

    // Ctrl/Cmd+点击：加选/减选（不需要先勾"多选"）
    if (ctrl) {
      toggleSelect(item, !selectedPaths.value.includes(item.remotePath));
      return;
    }

    // Shift+点击：从锚点到当前项整段选中
    if (shift && lastAnchorPath.value) {
      const from = items.value.findIndex((i) => i.remotePath === lastAnchorPath.value);
      const to = items.value.findIndex((i) => i.remotePath === item.remotePath);
      if (from >= 0 && to >= 0) {
        const [a, b] = from < to ? [from, to] : [to, from];
        selectedPaths.value = items.value.slice(a, b + 1).map((i) => i.remotePath);
        return;
      }
    }

    lastAnchorPath.value = item.remotePath;
    // 勾了"多选"时保持原来的复选框语义：再点一下取消
    if (multiMode.value) {
      toggleSelect(item, !selectedPaths.value.includes(item.remotePath));
      return;
    }
    selectedPaths.value = [item.remotePath];
  }

  function handleRowDblClick(item: SftpFileItem) {
    // 双击行(含文件名)统一打开: 目录 → 进去; 文本文件 → 95% 大编辑器; 图片 → 预览; 其它 → 提示下载
    // 重命名不再占用双击, 走右键菜单 / F2 / 左树双击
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

  /** 在内容行右键：菜单作用对象是这一行（已多选则整组生效） */
  function openEntryContextMenu(event: MouseEvent, item: SftpFileItem) {
    activePanel.value = 'list';
    if (!selectedPaths.value.includes(item.remotePath)) {
      selectedPaths.value = [item.remotePath];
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

  /** 当前生效的选中集合：看最近操作的是树还是列表 */
  function selectionPaths(): string[] {
    if (activePanel.value === 'tree') {
      return selectedKeys.value.filter((key) => key !== rootPath.value);
    }
    return [...selectedPaths.value];
  }

  /** 右键某个条目时，如果它已在选中集合里就批量作用于整组，否则只作用于它自己 */
  function targetPaths(target: SftpFileItem) {
    const sel = selectionPaths();
    if (sel.length > 1 && sel.includes(target.remotePath)) return sel;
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
   *  左右分栏：拖动中间的分隔条调整树的宽度（宽度记在 localStorage）
   * ============================================================ */

  const LAYOUT_WIDTH_KEY = 'ace-files-left-width';
  const layoutEl = ref<HTMLElement | null>(null);
  const leftWidth = ref<number>(readLeftWidth());
  const splitting = ref(false);

  function readLeftWidth() {
    const saved = Number(localStorage.getItem(LAYOUT_WIDTH_KEY));
    if (saved >= 180) return saved;
    const guess = Math.round(window.innerWidth * 0.24);
    return Math.min(Math.max(guess, 220), 360);
  }

  function clampLeftWidth(width: number) {
    const total = layoutEl.value?.clientWidth ?? window.innerWidth;
    const min = 160;
    // 右边至少留 360，避免列表被挤到没地方
    const max = Math.max(min + 80, total - 360);
    return Math.min(Math.max(width, min), max);
  }

  /**
   * pointerdown 是主路径，同时挂 mouse 事件兜底（个别环境/自动化只派发 mouse）。
   * pointerdown 之后浏览器还会补一个 mousedown，用 shouldIgnoreGesture 去重。
   */
  let lastGesture: { kind: 'pointer' | 'mouse'; at: number } = { kind: 'mouse', at: 0 };

  function shouldIgnoreGesture(event: MouseEvent | PointerEvent) {
    const kind = event.type === 'pointerdown' ? 'pointer' : 'mouse';
    if (kind === 'mouse' && lastGesture.kind === 'pointer' && performance.now() - lastGesture.at < 500) {
      return true;
    }
    lastGesture = { kind, at: performance.now() };
    return false;
  }

  function bindDragTracking(
    event: MouseEvent | PointerEvent,
    onMove: (moveEvent: MouseEvent | PointerEvent) => void,
    onUp: (upEvent: MouseEvent | PointerEvent) => void,
  ) {
    const pointerMode = event.type === 'pointerdown';
    const moveType = pointerMode ? 'pointermove' : 'mousemove';
    const upType = pointerMode ? 'pointerup' : 'mouseup';
    const move = (moveEvent: Event) => onMove(moveEvent as MouseEvent);
    const up = (upEvent: Event) => {
      window.removeEventListener(moveType, move);
      window.removeEventListener(upType, up);
      onUp(upEvent as MouseEvent);
    };
    window.addEventListener(moveType, move);
    window.addEventListener(upType, up);
  }

  function startSplit(event: PointerEvent | MouseEvent) {
    if (event.button !== 0) return;
    if (shouldIgnoreGesture(event)) return;
    event.preventDefault();
    splitting.value = true;
    const startX = event.clientX;
    const startWidth = leftWidth.value;
    bindDragTracking(
      event,
      (moveEvent) => {
        leftWidth.value = clampLeftWidth(startWidth + (moveEvent.clientX - startX));
      },
      () => {
        splitting.value = false;
        localStorage.setItem(LAYOUT_WIDTH_KEY, String(Math.round(leftWidth.value)));
      },
    );
  }

  window.addEventListener('resize', () => {
    leftWidth.value = clampLeftWidth(leftWidth.value);
  });

  /* ============================================================
   *  指针拖拽（树 / 列表都用）：cursor 跟随 + 落到文件夹上 = 移动
   *  原生 HTML5 DnD 在 naive 树节点上被组件内部的 preventDefault 拦掉，
   *  所以这里用 pointerdown/move/up 自己做一套，鼠标和触控板都能用。
   * ============================================================ */

  const pointerDrag = ref<{ paths: string[]; x: number; y: number } | null>(null);
  let dropHoverEl: HTMLElement | null = null;
  let suppressClickUntil = 0;

  function clearDropHover() {
    dropHoverEl?.classList.remove('is-drop-hover');
    dropHoverEl = null;
  }

  /** 从坐标找到可放置的目录：树节点 / 内容行 / 树空白(根) / 列表空白(当前目录) */
  function dropTargetAt(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    if (!el) return null;
    const nodeEl = el.closest('.n-tree-node') as HTMLElement | null;
    if (nodeEl) {
      const path = nodeEl.dataset.path;
      if (!path) return null;
      const found = findItemInTree(path);
      return found?.directory ? path : null;
    }
    const rowEl = el.closest('.entry-row') as HTMLElement | null;
    if (rowEl) {
      const path = rowEl.dataset.path;
      return path && rowEl.dataset.dir === '1' ? path : null;
    }
    if (el.closest('.tree-wrap')) return rootPath.value;
    if (el.closest('.files-pane--main')) return currentPath.value;
    return null;
  }

  function updateDropHover(x: number, y: number) {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const host = (el?.closest('.n-tree-node, .entry-row') ?? null) as HTMLElement | null;
    const next = dropTargetAt(x, y) ? host : null;
    if (next === dropHoverEl) return;
    clearDropHover();
    dropHoverEl = next;
    dropHoverEl?.classList.add('is-drop-hover');
  }

  function startPointerDrag(event: PointerEvent | MouseEvent, raw: SftpFileItem, panel: 'tree' | 'list') {
    if (event.button !== 0) return;
    if (shouldIgnoreGesture(event)) return;
    // 复选框、按钮上的按下不算拖拽
    if ((event.target as HTMLElement | null)?.closest('.n-checkbox, button')) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let started = false;

    bindDragTracking(
      event,
      (moveEvent) => {
        if (!started) {
          if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 5) return;
          started = true;
          activePanel.value = panel;
          const sel =
            panel === 'tree'
              ? selectedKeys.value.filter((key) => key !== rootPath.value)
              : [...selectedPaths.value];
          const paths = sel.includes(raw.remotePath) ? sel : [raw.remotePath];
          pointerDrag.value = { paths, x: moveEvent.clientX, y: moveEvent.clientY };
        } else if (pointerDrag.value) {
          pointerDrag.value.x = moveEvent.clientX;
          pointerDrag.value.y = moveEvent.clientY;
        }
        updateDropHover(moveEvent.clientX, moveEvent.clientY);
      },
      (upEvent) => {
        clearDropHover();
        if (!started) return;
        // 拖拽结束后紧跟的那次 click 要吃掉，否则会触发“进入目录 / 选中”
        suppressClickUntil = Date.now() + 400;
        const drag = pointerDrag.value;
        pointerDrag.value = null;
        if (!drag?.paths.length) return;
        const target = dropTargetAt(upEvent.clientX, upEvent.clientY);
        if (!target) {
          message.warning('只能拖到文件夹上');
          return;
        }
        dragging.value = drag.paths;
        void dropInto(target);
      },
    );
  }

  /* ============================================================
   *  拖拽：把内容行拖到树上的目录 = 剪切 + 粘贴
   * ============================================================ */

  function handleDragStart(event: DragEvent, item: SftpFileItem) {
    const paths = selectedPaths.value.includes(item.remotePath)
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

  /** 内容区里把行拖到某个文件夹行上 = 移动到那个文件夹 */
  function handleRowDragOver(event: DragEvent, item: SftpFileItem) {
    if (!item.directory) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  function handleRowDrop(event: DragEvent, item: SftpFileItem) {
    if (!item.directory) return;
    event.preventDefault();
    event.stopPropagation();
    void dropInto(item.remotePath);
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
    // 不能把文件夹拖进它自己或它的子目录
    if (paths.some((path) => dir === path || dir.startsWith(`${path}/`))) {
      message.warning('不能把文件夹移动到它自己或它的子目录里');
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

  /** 刷新按钮：左边树 + 右边当前目录一起刷（之前只有左边刷） */
  async function refreshAll() {
    if (!rootReady.value) return;
    await Promise.all([reloadTree(), loadDirectory(currentPath.value)]);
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
   *  上传：Dropzone 弹窗 + 多文件 + 大文件切片（走 /uploadChunk + /finishUpload）
   * ============================================================ */

  /** 一片多大：4MB 在 SFTP/HTTP 上都比较稳，太大容易在弱网里整片重传 */
  const CHUNK_SIZE = 4 * 1024 * 1024;
  /** 小于这个尺寸直接一次传，省掉切片的 3 次往返 */
  const SINGLE_UPLOAD_LIMIT = 8 * 1024 * 1024;

  const uploadVisible = ref(false);
  const uploadFiles = ref<UploadFileInfo[]>([]);
  /** 正在切片中的上传：弹窗关掉时要 abort 掉远端临时文件 */
  const pendingChunks = new Map<string, { path: string; fileName: string }>();
  let uploadClosing = false;

  function openUpload() {
    uploadClosing = false;
    uploadVisible.value = true;
  }

  function newUploadId() {
    return `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  async function customUpload(options: UploadCustomRequestOptions) {
    const raw = options.file.file;
    if (!raw) {
      options.onError();
      return;
    }
    const dir = currentPath.value;
    const mount = mountName.value || undefined;
    let chunkUploadId = '';
    try {
      if (raw.size <= SINGLE_UPLOAD_LIMIT) {
        options.onProgress({ percent: 40 });
        await netFiles.uploadFile(raw, { mount, path: dir });
        options.onProgress({ percent: 100 });
      } else {
        const uploadId = newUploadId();
        chunkUploadId = uploadId;
        pendingChunks.set(uploadId, { path: dir, fileName: raw.name });
        const total = Math.ceil(raw.size / CHUNK_SIZE);
        let sent = 0;
        for (let index = 0; index < total; index += 1) {
          if (uploadClosing) throw new Error('上传已取消');
          const start = index * CHUNK_SIZE;
          const blob = raw.slice(start, Math.min(raw.size, start + CHUNK_SIZE));
          await netFiles.uploadChunk({
            mount,
            path: dir,
            fileName: raw.name,
            uploadId,
            index,
            chunk: blob,
            onProgress: (loaded) => {
              const percent = Math.min(99, Math.floor(((sent + loaded) / raw.size) * 100));
              options.onProgress({ percent });
            },
          });
          sent += blob.size;
        }
        await netFiles.finishUpload({ mount, path: dir, fileName: raw.name, uploadId, size: raw.size });
        pendingChunks.delete(uploadId);
        options.onProgress({ percent: 100 });
      }
      message.success(`${raw.name} 已上传`);
      options.onFinish();
      await refreshAfterChange(dir);
    } catch (error) {
      // 切片失败/被取消: 把远端临时文件删掉, 免得留一堆 .uploading-*
      if (chunkUploadId) {
        pendingChunks.delete(chunkUploadId);
        // alova 的 Method 是懒执行的：必须 await / send，`void method` 根本不会发请求
        await netFiles.abortUpload({ mount, path: dir, fileName: raw.name, uploadId: chunkUploadId }).catch(() => undefined);
      }
      message.error((error as Error).message || '上传失败');
      options.onError();
    }
  }

  /** 关弹窗：把还在切片的上传 abort 掉，避免远端留一堆 .uploading-* 临时文件 */
  watch(uploadVisible, (visible) => {
    if (visible) return;
    uploadClosing = true;
    const mount = mountName.value || undefined;
    for (const [uploadId, info] of pendingChunks) {
      // 同上：Method 懒执行，这里显式 send 出去；真正兜底的是 customUpload 的 catch
      void netFiles.abortUpload({ mount, path: info.path, fileName: info.fileName, uploadId }).send().catch(() => undefined);
    }
    pendingChunks.clear();
    uploadFiles.value = [];
  });

  /* ============================================================
   *  键盘快捷键（Ctrl+C/X/V、Delete、F2）
   * ============================================================ */

  function isTypingTarget(event: KeyboardEvent) {
    const el = event.target as HTMLElement | null;
    // window/document 上没有 tagName（合成事件 target 可能是 window），这里要挡一下
    if (!el || typeof el.tagName !== 'string') return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || el.isContentEditable;
  }

  function handleKeydown(event: KeyboardEvent) {
    // Esc 退出编辑：未保存过就先弹确认（对话框打开时不再二次触发，交给对话框自己处理 Esc）
    if (event.key === 'Escape' && editorVisible.value) {
      event.preventDefault();
      if (!document.querySelector('.n-dialog')) closeEditor();
      return;
    }
    if (isTypingTarget(event)) return;
    const sel = selectionPaths();
    const paths = sel.length ? sel : activePath.value ? [activePath.value] : [];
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
      // 树上选中的是目录 → 粘到那个目录；否则粘到当前浏览目录
      let dir = currentPath.value;
      if (activePanel.value === 'tree' && selectedKeys.value.length === 1) {
        const node = selectedKeys.value[0];
        const item = findItemInTree(node);
        if (item?.directory) dir = node;
      }
      void pasteInto(dir);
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
    // 一进页面就进入"加载中"：否则在拿到 root 之前右侧会先闪一下 empty 图标
    treeLoading.value = true;
    listLoading.value = true;
    listLoaded.value = false;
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
      listLoading.value = false;
    }
  }

  onMounted(() => {
    // capture: CKEditor 可能会把 Esc 吞掉, 先在自己这一层拿到
    window.addEventListener('keydown', handleKeydown, true);
    void loadRoot();

    // 路径太长就折中间：跟随卡片 header 宽度实时重算
    const headerEl = pathRef.value?.closest('.n-card-header') as HTMLElement | null;
    if (headerEl && typeof ResizeObserver !== 'undefined') {
      pathObserver = new ResizeObserver(() => {
        // 拖分隔条 / 缩窗口会连发很多次，等布局稳定再量
        if (pathResizeTimer !== null) window.clearTimeout(pathResizeTimer);
        pathResizeTimer = window.setTimeout(() => {
          pathResizeTimer = null;
          void measurePath();
        }, 120);
      });
      pathObserver.observe(headerEl);
    }
    void measurePath();
  });

  // 目录变了（段数变化）也要重新量一次
  watch(crumbs, () => {
    void measurePath();
  });

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown, true);
    pathObserver?.disconnect();
    pathObserver = null;
    if (pathResizeTimer !== null) window.clearTimeout(pathResizeTimer);
    releaseImageUrl();
  });
</script>

<style lang="less" scoped>
  /* 只做布局, 颜色一律交给 naive 的主题变量（暗色下自动跟随） */
  .files-page {
    .n-card {
      height: 100%;
    }

    /* 左右分栏：不再是 n-grid 的固定 6/18，宽度由中间那条分隔条决定 */
    .files-layout {
      display: flex;
      align-items: stretch;
      width: 100%;
      /* 撑满可视区（卡片头 + 内容 + 页脚都在里面，内容区自己滚动） */
      height: calc(100vh - 140px);
      min-height: 420px;
    }

    .files-pane {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;

      > .n-card {
        flex: 1 1 auto;
        min-height: 0;
        height: 100%;
      }

      /* naive 的 preset=card 结构是 .n-card-content（单个下划线），内容区自己滚 */
      :deep(.n-card-content) {
        overflow: auto;
      }
    }

    .files-pane--tree {
      flex: 0 0 auto;
    }

    .files-pane--main {
      flex: 1 1 0;

      /* 选中/激活底色铺满整行：n-list-item 自带 20px 左右内边距会留白边，
         改成把内边距挪到 .entry-row 上，行的背景就能通到卡片两边 */
      :deep(.n-list-item) {
        padding: 0;
      }

      /* 网格视图：主流文件管理器的卡片式浏览 */
    .files-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 6px;
      padding: 4px 2px;
    }

    .grid-item {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 12px 8px 8px;
      border-radius: 6px;
      cursor: default;
      user-select: none;
      min-width: 0;

      &:hover {
        background-color: var(--n-merged-color-hover, rgba(128, 128, 128, 0.12));
      }

      &.is-active {
        background-color: var(--n-item-color-active, rgba(128, 128, 128, 0.12));
      }

      &.is-selected {
        background-color: var(--n-merged-color-hover, rgba(64, 128, 255, 0.12));
      }

      &.is-cut {
        opacity: 0.5;
      }

      &.is-drop-hover {
        background-color: rgba(64, 128, 255, 0.16);
        outline: 1px dashed rgba(64, 128, 255, 0.75);
        outline-offset: -1px;
      }

      .grid-check {
        position: absolute;
        top: 4px;
        left: 4px;
      }

      .grid-name {
        max-width: 100%;
        font-size: 12px;
        line-height: 16px;
        text-align: center;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .grid-meta {
        font-size: 11px;
        line-height: 14px;
      }
    }

    /* 首次加载占位（代替一闪而过的 empty 图标） */
    .files-placeholder {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 40px 0;
      min-height: 160px;
    }

    /* 文件路径：段与段之间只留一个斜杠，贴近真实路径写法 */
    .files-path {
      display: inline-flex;
      align-items: center;
      flex: 0 1 auto;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
      font-size: 14px;
      white-space: nowrap;
    }

    /* n-space 的每一项默认不收缩，路径就压不下去 */
    :deep(.n-card-header .n-space-item) {
      min-width: 0;
    }

    /* 只剩最后一段仍放不下时（超长目录名），自己打省略号 */
    .files-path-seg.is-current {
      flex: 0 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* 折叠后中间那个「…」，hover 弹出被折起来的层级 */
    .files-path-more {
      padding: 0 2px;
      border-radius: 3px;

      &:hover {
        background-color: var(--n-merged-color-hover, rgba(128, 128, 128, 0.12));
      }
    }

    .files-path-sep {
      margin: 0 1px;
      color: var(--n-text-color-3, #999);
    }

    .files-path-seg {
      color: var(--n-text-color-3, #999);
      cursor: pointer;

      &:hover {
        color: var(--n-text-color, #333);
      }

      &.is-current {
        font-weight: 600;
        color: var(--n-text-color, #333);
        cursor: default;
      }
    }

    .entry-row {
        box-sizing: border-box;
        padding: 12px 20px;
      }
    }

    .files-splitter {
      position: relative;
      flex: 0 0 12px;
      cursor: col-resize;
      touch-action: none;

      &::before {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        left: 50%;
        width: 2px;
        transform: translateX(-50%);
        border-radius: 2px;
        background: var(--n-border-color, rgba(128, 128, 128, 0.3));
        opacity: 0.6;
        transition:
          width 0.12s,
          opacity 0.12s,
          background-color 0.12s;
      }

      &:hover::before,
      &.is-active::before {
        width: 4px;
        opacity: 1;
        background: rgba(168, 168, 168, 0.9);
      }
    }

    /* 树里的文件名不换行：宽度不够就省略号，拖宽了自然还原全名（title 里也有全名） */
    .tree-wrap {
      :deep(.n-tree-node) {
        min-width: 0;
        overflow: hidden;
      }

      :deep(.n-tree-node-content) {
        min-width: 0;
        overflow: hidden;
      }

      :deep(.n-tree-node-content__text) {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      :deep(.n-tree-node-content__prefix) {
        flex: 0 0 auto;
      }
    }

    /* 拖拽经过的可放置文件夹 */
    :deep(.n-tree-node.is-drop-hover .n-tree-node-content),
    .entry-row.is-drop-hover {
      background-color: rgba(64, 128, 255, 0.16);
      outline: 1px dashed rgba(64, 128, 255, 0.75);
      outline-offset: -1px;
    }

    :deep(.n-card__content) {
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

      /* 多选中的行：整行铺色，不再画描边（描边会像留了一圈白边） */
      &.is-selected {
        background-color: var(--n-merged-color-hover, rgba(64, 128, 255, 0.12));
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
  /* 上传弹窗：modal 被 teleport 到 body，样式只能写全局 */
  .files-upload-modal {
    .files-upload {
      .n-upload-dragger {
        padding: 8px;
      }
    }

    /* Dropzone 内容：图标 + 文案，纵向居中排列 */
    .files-dz {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: 8px 0;

      .files-dz-icon {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 2px;
      }

      .files-dz-arrow {
        width: 16px;
        height: 16px;
        flex: none;
      }

      .files-dz-cloud {
        width: 54px;
        height: 44px;
        flex: none;
      }

      .files-dz-title {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 15px;
        line-height: 20px;
        color: var(--n-text-color, #333);
      }

      .files-dz-tip {
        font-size: 12px;
        color: var(--n-text-color-3, #999);
      }
    }
  }

  /* 指针拖拽时跟着光标的浮动标签 */
  .files-drag-ghost {
    position: fixed;
    z-index: 3000;
    padding: 2px 10px;
    border-radius: 10px;
    font-size: 12px;
    line-height: 18px;
    color: #fff;
    background-color: rgba(70, 70, 70, 0.92);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
    pointer-events: none;
    user-select: none;
  }

  /* 编辑大窗口：占页面 95%，CKEditor 撑满剩余高度（modal 内容被 teleport 到 body，只能写全局） */
  .files-editor-modal {
    position: relative; /* 缩放手把直接贴卡片边框定位 */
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
      /* 不能 hidden：角落的缩放手把要能贴到卡片边框外面一点 */
      overflow: visible;
    }
  }

  .files-editor-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  /* 左上 / 右下的缩放手把：贴在卡片边框的两个角上，三角形里几条细斜线 */
  .files-resize-handle {
    position: absolute;
    z-index: 20;
    width: 13px;
    height: 13px;
    cursor: nwse-resize;
    touch-action: none;
    color: var(--n-text-color-3, #909399);

    &::after {
      content: '';
      position: absolute;
      inset: 0;
      /* 斜线细一点，13px 里挤三条会糊成一团 */
      background-image: repeating-linear-gradient(
        -45deg,
        currentColor 0,
        currentColor 1px,
        transparent 1px,
        transparent 4px
      );
      opacity: 0.55;
      transition: opacity 0.15s;
    }

    &:hover::after {
      opacity: 1;
    }

    &.is-tl {
      top: 0;
      left: 0;

      &::after {
        clip-path: polygon(0 0, 100% 0, 0 100%);
      }
    }

    &.is-br {
      right: 0;
      bottom: 0;

      &::after {
        clip-path: polygon(100% 0, 100% 100%, 0 100%);
      }
    }
  }

  /* 编辑区内部（CKEditor / 源码 textarea 撑满 + 可滚动） */
  .files-editor-body {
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

