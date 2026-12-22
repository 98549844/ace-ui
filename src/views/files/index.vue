<template>
  <div class="files-page">
    <n-grid :cols="24" :x-gap="12">
      <!-- 左: 当前用户的目录树（后端首次访问时自动建 users.user_account 目录） -->
      <n-gi :span="5">
        <n-card size="small" :segmented="{ content: true, footer: 'soft' }">
          <template #header>
            <n-text strong>{{ rootLabel }}</n-text>
          </template>
          <template #header-extra>
            <n-button quaternary circle size="tiny" :loading="treeLoading" @click="reloadRoot">
              <template #icon>
                <n-icon :component="RefreshOutline" />
              </template>
            </n-button>
          </template>

          <n-tree
            block-line
            selectable
            :data="treeData"
            :expanded-keys="expandedKeys"
            :selected-keys="selectedKeys"
            :on-load="handleLoadChildren"
            @update:expanded-keys="handleExpandedKeys"
            @update:selected-keys="handleSelectedKeys"
          />

          <template #footer>
            <n-text depth="3" style="font-size: 12px">{{ mountName }} · {{ rootPath }}</n-text>
          </template>
        </n-card>
      </n-gi>

      <!-- 右: 目录子项 / 文件内容 -->
      <n-gi :span="19">
        <n-card size="small">
          <template #header>
            <n-space align="center" :size="8">
              <n-icon :component="FolderOpenOutline" />
              <n-text strong>{{ currentPath }}</n-text>
            </n-space>
          </template>
          <template #header-extra>
            <n-space :size="8">
              <n-upload
                :show-file-list="false"
                :custom-request="handleUpload"
                :disabled="!rootReady"
              >
                <n-button size="small" type="primary" secondary>上传</n-button>
              </n-upload>
              <n-button size="small" secondary :disabled="!rootReady" @click="openMkdir">新建文件夹</n-button>
              <n-button size="small" quaternary :loading="listLoading" @click="loadDirectory(currentPath)">
                刷新
              </n-button>
            </n-space>
          </template>

          <n-spin :show="listLoading">
            <!-- 文件: 内容按 list item 逐行展示 -->
            <template v-if="selectedFile">
              <n-alert v-if="previewText === null" type="info" :bordered="false">
                该文件类型不支持文本预览，可用「下载」拿到原文件。
              </n-alert>
              <template v-else>
                <n-alert v-if="previewTruncated" type="info" :bordered="false" style="margin-bottom: 8px">
                  仅显示前 {{ previewBytes }} 字节（文件共 {{ formatSize(selectedFile.size) }}）
                </n-alert>
                <n-empty v-if="!previewLines.length" description="空文件" />
                <n-list v-else hoverable>
                  <n-list-item v-for="(line, index) in previewLines" :key="index">
                    <n-text code>{{ line || ' ' }}</n-text>
                  </n-list-item>
                </n-list>
              </template>
            </template>

            <!-- 目录: 子项按 list item 展示 -->
            <template v-else>
              <n-empty v-if="!items.length" description="空目录" />
              <n-list v-else hoverable>
                <n-list-item v-for="item in items" :key="item.remotePath">
                  <n-space align="center" :size="10" :wrap="false">
                    <n-icon :component="item.directory ? FolderOutline : DocumentOutline" />
                    <n-button text type="primary" @click="openEntry(item)">{{ item.fileName }}</n-button>
                    <n-text v-if="item.symbolicLink" depth="3">(link)</n-text>
                    <n-text depth="3" style="margin-left: auto">{{ item.directory ? '-' : formatSize(item.size) }}</n-text>
                    <n-text depth="3">{{ formatTime(item.lastModifiedEpochSecond) }}</n-text>
                    <n-dropdown
                      trigger="click"
                      :options="entryActions(item)"
                      @select="(key: string) => handleEntryAction(key, item)"
                    >
                      <n-button quaternary circle size="tiny">
                        <template #icon>
                          <n-icon :component="EllipsisHorizontalOutline" />
                        </template>
                      </n-button>
                    </n-dropdown>
                  </n-space>
                </n-list-item>
              </n-list>
            </template>
          </n-spin>
        </n-card>
      </n-gi>
    </n-grid>

    <!-- 新建文件夹 / 重命名: 复用同一个 n-modal 表单 -->
    <n-modal
      v-model:show="formVisible"
      preset="card"
      :title="formMode === 'mkdir' ? '新建文件夹' : '重命名'"
      style="width: 420px"
    >
      <n-input v-model:value="formValue" placeholder="请输入名称" @keyup.enter="submitForm" />
      <template #footer>
        <n-space justify="end">
          <n-button @click="formVisible = false">取消</n-button>
          <n-button type="primary" :loading="formSubmitting" @click="submitForm">确定</n-button>
        </n-space>
      </template>
    </n-modal>
  </div>
</template>

<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';
  import { useDialog, useMessage } from 'naive-ui';
  import type { TreeOption } from 'naive-ui';
  import {
    DocumentOutline,
    EllipsisHorizontalOutline,
    FolderOpenOutline,
    FolderOutline,
    RefreshOutline,
  } from '@vicons/ionicons5';
  import * as netFiles from '@/api/netFiles';
  import type { SftpFileItem } from '@/api/netFiles';

  /** 子目录一次最多列多少条（SFTP 没有服务端分页，后端是列举后切片） */
  const PAGE_SIZE = 500;

  /** 文本预览最多读多少字节，和后端 /preview 的默认值保持一致 */
  const previewBytes = 8192;

  /** 能直接当文本预览的扩展名，其余一律提示下载 */
  const TEXT_EXTENSIONS = [
    'txt', 'log', 'md', 'markdown', 'json', 'xml', 'yml', 'yaml', 'properties', 'ini', 'conf',
    'csv', 'tsv', 'html', 'htm', 'css', 'js', 'ts', 'java', 'sql', 'sh', 'bat', 'ps1', 'gitignore',
  ];

  const message = useMessage();
  const dialog = useDialog();

  const mountName = ref('');
  const account = ref('');
  const rootPath = ref('/');
  const rootReady = ref(false);

  const treeData = ref<TreeOption[]>([]);
  const treeLoading = ref(false);
  const expandedKeys = ref<string[]>([]);
  const selectedKeys = ref<string[]>([]);

  const currentPath = ref('/');
  const items = ref<SftpFileItem[]>([]);
  const listLoading = ref(false);

  const selectedFile = ref<SftpFileItem | null>(null);
  /** null 表示不是文本文件（不预览） */
  const previewText = ref<string | null>(null);
  const previewTruncated = ref(false);

  const formVisible = ref(false);
  const formMode = ref<'mkdir' | 'rename'>('mkdir');
  const formValue = ref('');
  const formSubmitting = ref(false);
  const renameTarget = ref<SftpFileItem | null>(null);

  /** 左卡片标题：旧页是 [garlam]'s directories，现在统一成 garlam root directories */
  const rootLabel = computed(() => `${account.value || 'user'} root directories`);

  const previewLines = computed(() =>
    (previewText.value ?? '').split(/\r?\n/).slice(0, 400)
  );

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

  function toTreeNode(item: SftpFileItem): TreeOption {
    return {
      key: item.remotePath,
      label: item.fileName,
      // 目录先不展开：isLeaf=false 且没有 children，n-tree 会在展开时回调 on-load
      isLeaf: !item.directory,
      raw: item,
    } as TreeOption;
  }

  /** 拉某个目录的子项，转成树节点 */
  async function fetchChildren(path: string): Promise<TreeOption[]> {
    const page = await netFiles.listFiles({
      mount: mountName.value || undefined,
      path,
      pageSize: PAGE_SIZE,
    });
    return (page.items ?? []).map(toTreeNode);
  }

  /** n-tree 的异步加载：展开节点时才去列目录 */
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
    if (key === currentPath.value && !selectedFile.value) return;
    const item = findItem(key);
    if (item) {
      openEntry(item);
    } else if (key !== rootPath.value) {
      // 树里只放了子项，找不到就当作目录路径处理
      loadDirectory(key);
    }
  }

  /** 从树数据里找出某个 key 对应的原始条目 */
  function findItem(key: string): SftpFileItem | null {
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

  /** 点目录 → 右侧列子项；点文件 → 右侧预览内容 */
  function openEntry(item: SftpFileItem) {
    if (item.directory) {
      selectedFile.value = null;
      previewText.value = null;
      previewTruncated.value = false;
      loadDirectory(item.remotePath);
      return;
    }
    selectedFile.value = item;
    currentPath.value = parentOf(item.remotePath);
    void loadPreview(item);
  }

  async function loadDirectory(path: string) {
    currentPath.value = path || rootPath.value;
    listLoading.value = true;
    try {
      const page = await netFiles.listFiles({
        mount: mountName.value || undefined,
        path: currentPath.value,
        pageSize: PAGE_SIZE,
      });
      items.value = page.items ?? [];
      if (page.hasMore) {
        message.warning(`该目录文件较多，只列出前 ${items.value.length} 项`);
      }
    } finally {
      listLoading.value = false;
    }
  }

  function isTextFile(item: SftpFileItem) {
    const ext = (item.extension || '').replace('.', '').toLowerCase();
    return TEXT_EXTENSIONS.includes(ext);
  }

  async function loadPreview(item: SftpFileItem) {
    if (!isTextFile(item)) {
      previewText.value = null;
      previewTruncated.value = false;
      return;
    }
    listLoading.value = true;
    try {
      const result = await netFiles.previewFile({
        mount: mountName.value || undefined,
        path: item.remotePath,
        maxBytes: previewBytes,
      });
      previewText.value = result.text ?? '';
      previewTruncated.value = !!result.truncated;
    } catch {
      previewText.value = null;
    } finally {
      listLoading.value = false;
    }
  }

  /** 进入页面：先拿当前用户的根目录（后端会顺手建好），再列它的子项 */
  async function loadRoot() {
    treeLoading.value = true;
    try {
      const root = await netFiles.getCurrentUser();
      mountName.value = root.mount;
      account.value = root.account;
      rootPath.value = root.path;
      rootReady.value = true;
      currentPath.value = root.path;
      await reloadRoot();
      await loadDirectory(root.path);
    } finally {
      treeLoading.value = false;
    }
  }

  /** 重新列根目录的子项，替换整棵树 */
  async function reloadRoot() {
    if (!rootReady.value) return;
    treeLoading.value = true;
    try {
      treeData.value = await fetchChildren(rootPath.value);
      expandedKeys.value = expandedKeys.value.filter((key) => key !== rootPath.value);
    } finally {
      treeLoading.value = false;
    }
  }

  function entryActions(item: SftpFileItem) {
    const actions = [{ label: '下载', key: 'download', disabled: item.directory }];
    return [
      ...actions,
      { label: '重命名', key: 'rename' },
      { label: '删除', key: 'delete' },
    ];
  }

  function handleEntryAction(key: string, item: SftpFileItem) {
    if (key === 'download') {
      void download(item);
    } else if (key === 'rename') {
      renameTarget.value = item;
      formMode.value = 'rename';
      formValue.value = item.fileName;
      formVisible.value = true;
    } else if (key === 'delete') {
      confirmDelete(item);
    }
  }

  async function download(item: SftpFileItem) {
    try {
      const name = await netFiles.downloadFile({
        mount: mountName.value || undefined,
        path: item.remotePath,
      });
      message.success(`已下载 ${name}`);
    } catch (error) {
      message.error((error as Error).message || '下载失败');
    }
  }

  function confirmDelete(item: SftpFileItem) {
    dialog.warning({
      title: '删除确认',
      content: item.directory
        ? `目录 ${item.fileName} 会连同子项一起删除，确定吗？`
        : `确定删除文件 ${item.fileName} 吗？`,
      positiveText: '删除',
      negativeText: '取消',
      onPositiveClick: async () => {
        await removeEntry(item);
      },
    });
  }

  async function removeEntry(item: SftpFileItem) {
    try {
      const result = await netFiles.deletePaths({
        mount: mountName.value || undefined,
        paths: [item.remotePath],
      });
      if (result.failed?.length) {
        message.error(result.failed[0].message || '删除失败');
        return;
      }
      message.success('已删除');
      await refreshAfterChange(item.remotePath);
    } catch (error) {
      message.error((error as Error).message || '删除失败');
    }
  }

  /** 变更后刷新：目录变了要重列，树节点变了要重拉父级 */
  async function refreshAfterChange(path: string) {
    if (selectedFile.value?.remotePath === path) {
      selectedFile.value = null;
      previewText.value = null;
    }
    await loadDirectory(currentPath.value === path ? parentOf(path) : currentPath.value);
    await refreshTreeNode(parentOf(path));
  }

  /** 只重拉某个已加载过的树节点，避免整棵树闪一下 */
  async function refreshTreeNode(dirPath: string) {
    if (dirPath === rootPath.value) {
      await reloadRoot();
      return;
    }
    const node = findNode(dirPath);
    if (node) {
      node.children = await fetchChildren(dirPath);
    }
  }

  function findNode(key: string): TreeOption | null {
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

  function openMkdir() {
    formMode.value = 'mkdir';
    formValue.value = '';
    formVisible.value = true;
  }

  async function submitForm() {
    const name = formValue.value.trim();
    if (!name) {
      message.warning('请输入名称');
      return;
    }
    if (name.includes('/')) {
      message.warning('名称里不能带 /');
      return;
    }
    formSubmitting.value = true;
    try {
      if (formMode.value === 'mkdir') {
        const dir = `${currentPath.value === '/' ? '' : currentPath.value}/${name}`;
        await netFiles.makeDirectory({ mount: mountName.value || undefined, path: dir });
        message.success('已创建');
        formVisible.value = false;
        await loadDirectory(currentPath.value);
        await refreshTreeNode(currentPath.value);
      } else {
        const target = renameTarget.value;
        if (!target) return;
        const to = `${parentOf(target.remotePath) === '/' ? '' : parentOf(target.remotePath)}/${name}`;
        await netFiles.renamePath({ mount: mountName.value || undefined, from: target.remotePath, to });
        message.success('已重命名');
        formVisible.value = false;
        await loadDirectory(currentPath.value);
        await refreshTreeNode(parentOf(target.remotePath));
      }
    } catch (error) {
      message.error((error as Error).message || '操作失败');
    } finally {
      formSubmitting.value = false;
    }
  }

  /** n-upload 的自定义上传：一个文件一个请求，走 /upload 的 multipart */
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
    try {
      await netFiles.uploadFile(file, {
        mount: mountName.value || undefined,
        path: currentPath.value,
      });
      message.success(`${file.name} 已上传`);
      options.onFinish();
      await loadDirectory(currentPath.value);
      await refreshTreeNode(currentPath.value);
    } catch (error) {
      message.error((error as Error).message || '上传失败');
      options.onError();
    }
  }

  onMounted(() => {
    void loadRoot();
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
  }
</style>
