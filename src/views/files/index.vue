<template>
  <div class="files-page">
    <!-- 左: 目录树 / 中: 拖拽分隔条（调节左右比例） / 右: 目录内容 -->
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
            @dragover.prevent="handleTreeAreaDragOver"
            @dragleave="handleTreeAreaDragLeave"
            @drop.prevent="handleTreeAreaDrop"
          >
            <!-- 首次加载: 先占位, 避免先闪 empty 图标 -->
            <div v-if="treeLoading && !treeData.length" class="files-placeholder files-placeholder--tree">
              <n-spin size="small" />
            </div>
            <!-- 根目录为空时不画树, 直接给个空状态 -->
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

      <!-- 拖拽分隔条: 左右拖动调节树的宽度 -->
      <div
        class="files-splitter"
        :class="{ 'is-active': splitting }"
        title="拖动调节左右宽度"
        @pointerdown="startSplit"
        @mousedown="startSplit"
      >
        <span class="files-splitter__grip" />
      </div>

      <!-- 右: 目录内容 / 文件内容 -->
      <div
        class="files-pane files-pane--main"
        :class="{ 'is-os-dragover': osDragOver }"
        @dragenter="onPaneDragEnter"
        @dragover="onPaneDragOver"
        @dragleave="onPaneDragLeave"
        @drop="onPaneDrop"
        @contextmenu.prevent="openBlankContextMenu"
      >
        <n-card size="small">
          <template #header>
            <n-space align="center" :size="8" :wrap="false">
              <n-icon :component="trashMode ? ArchiveOutline : FolderOpenOutline" />
              <!-- 路径紧凑显示: garlam/IdeaProjects/application 这种, 不要 "Home: a / b / c" 的空格;
                   太长时按主流做法折中间: 首段 + … + 末尾若干段, 宽度变了实时重算。
                   回收站当成一个虚拟目录, 面包屑显示 "用户 / 回收站", 点用户名回原目录；
                   全部分支都放在同一个 .files-path 里 —— 之前用 v-if/v-else 两个兄弟 span 时, 
                   在 n-space 插槽中来回切换后会残留两份 DOM, 路径就被画了两遍 -->
              <span ref="pathRef" class="files-path" :title="currentPath">
                <template v-if="trashMode">
                  <span class="files-path-seg" @click="closeTrash">
                    {{ account || 'user' }}
                  </span>
                  <span class="files-path-sep">/</span>
                  <span class="files-path-seg is-current">回收站</span>
                </template>
                <template v-else>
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
                    <!-- 只有真的折了中间段才再补一个斜杠, 否则会出现 "garlam / / gallery" -->
                    <span v-if="hiddenCrumbs.length" class="files-path-sep">/</span>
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
                </template>
              </span>
              <n-text v-if="trashMode" depth="3" style="font-size: 12px">
                共 {{ trashTotal }} 项{{ trashHasMore ? `（已加载 ${trashItems.length}）` : '' }}{{
                  trashSelected.length ? `, 已选 ${trashSelected.length}` : ''
                }}
              </n-text>
              <n-text v-else-if="selectedPaths.length > 1" depth="3" style="font-size: 12px">
                已选 {{ selectedPaths.length }} 项
              </n-text>
            </n-space>
          </template>
          <template #header-extra>
            <n-space align="center" :size="8" :wrap="false">
              <n-text v-if="!trashMode && selectedPaths.length > 1" depth="3" style="font-size: 12px">
                已选 {{ selectedPaths.length }} 项
              </n-text>
              <!-- 搜索: 目录里递归查后端(限 300 条); 回收站里只过滤已加载的条目, 不打接口 -->
              <n-input
                v-model:value="searchKeyword"
                size="tiny"
                clearable
                :placeholder="trashMode ? '搜索回收站…' : '搜索当前目录…'"
                style="width: 180px"
                @keydown.enter="trashMode ? undefined : runSearch()"
                @clear="clearSearch"
              >
                <template #prefix>
                  <n-icon :component="SearchOutline" />
                </template>
              </n-input>
              <!-- 视图模式: 只有列表 / 网格两种, 点一下直接切（以后到 3 种以上再改回下拉让人选） -->
              <n-button
                size="tiny"
                secondary
                :title="viewMode === 'grid' ? '切换到列表视图' : '切换到网格视图'"
                @click="toggleView"
              >
                <template #icon>
                  <n-icon :component="viewMode === 'grid' ? GridOutline : ListOutline" />
                </template>
                {{ viewMode === 'grid' ? '网格' : '列表' }}
              </n-button>
              <!-- 排序已挪到列表表头的三列(名称 / Size / Update date), 这里不再放排序下拉 -->
            </n-space>
          </template>

          <!-- 工具条单独一行: 按钮多, 塞在 card header 里会和面包屑重叠 -->
          <!-- 回收站视图: 原弹窗里的按钮全部搬到这一行, 另加"删除选中"(彻底删除) -->
          <n-space v-if="trashMode" class="files-toolbar" :size="8" :wrap="true" align="center">
            <n-button size="small" quaternary title="返回原目录" @click="closeTrash">
              <template #icon>
                <n-icon :component="ArrowBackOutline" />
              </template>
              返回
            </n-button>
            <n-button
              size="small"
              secondary
              :disabled="trashLoading || !trashItems.length"
              @click="toggleTrashSelectAll(!trashAllSelected)"
            >
              {{ trashAllSelected ? '取消全选' : '全选' }}
            </n-button>
            <n-button
              size="small"
              secondary
              :disabled="trashLoading || !trashSelected.length"
              @click="restoreSelected"
            >
              <template #icon>
                <n-icon :component="RefreshOutline" />
              </template>
              还原选中（{{ trashSelected.length }}）
            </n-button>
            <n-button
              size="small"
              secondary
              type="error"
              :disabled="trashLoading || !trashSelected.length"
              @click="removeSelectedTrash"
            >
              <template #icon>
                <n-icon :component="TrashOutline" />
              </template>
              删除选中（{{ trashSelected.length }}）
            </n-button>
            <n-button size="small" secondary :disabled="trashLoading || !trashItems.length" @click="restoreAll">
              全部还原
            </n-button>
            <n-button
              size="small"
              secondary
              type="error"
              :disabled="trashLoading || !trashTotal"
              @click="emptyAll"
            >
              清空回收站
            </n-button>
            <!-- 刷新: 背景保持透明(与工具条同色), loading 态靠图标自转, 不出现灰色禁用底 -->
            <n-button size="small" quaternary class="trash-refresh" title="刷新回收站" @click="loadTrash">
              <template #icon>
                <n-icon :component="RefreshOutline" :class="{ 'is-spinning': trashLoading }" />
              </template>
              刷新
            </n-button>
          </n-space>
          <n-space v-else class="files-toolbar" :size="8" :wrap="true" align="center">
            <n-button size="small" quaternary :disabled="!canGoUp" title="上一级" @click="goUp">
              <template #icon>
                <n-icon :component="ArrowUpOutline" />
              </template>
            </n-button>
            <n-checkbox v-model:checked="multiMode" size="small">多选</n-checkbox>
            <n-button v-if="multiMode" size="small" secondary :disabled="!items.length" @click="selectAll">
              全选
            </n-button>
            <!-- 剪切 / 复制 / 粘贴 / 重命名: 图标按钮, 与右键菜单同一套逻辑, 没有选中就禁用;
                 系统默认目录(gallery/media/documents)能复制但不能剪切、不能改名 -->
            <n-button
              size="small"
              quaternary
              :title="selectedAllProtected ? '系统默认目录不能剪切' : '剪切 (Ctrl+X)'"
              :disabled="!selectedPaths.length || selectedAllProtected"
              @click="toolbarToClipboard('cut')"
            >
              <template #icon>
                <n-icon :component="ScissorOutlined" />
              </template>
            </n-button>
            <n-button
              size="small"
              quaternary
              title="复制 (Ctrl+C)"
              :disabled="!selectedPaths.length"
              @click="toolbarToClipboard('copy')"
            >
              <template #icon>
                <n-icon :component="CopyOutlined" />
              </template>
            </n-button>
            <n-button
              size="small"
              quaternary
              :title="clipboard ? `粘贴 (Ctrl+V) ${clipboard.paths.length} 项` : '粘贴 (Ctrl+V)'"
              :disabled="!clipboard"
              @click="toolbarPaste"
            >
              <template #icon>
                <n-icon :component="SnippetsOutlined" />
              </template>
            </n-button>
            <n-button
              size="small"
              quaternary
              :title="selectedAllProtected ? '系统默认目录不能重命名' : '重命名'"
              :disabled="selectedPaths.length !== 1 || selectedAllProtected"
              @click="toolbarRename"
            >
              <template #icon>
                <n-icon :component="FontSizeOutlined" />
              </template>
            </n-button>
            <n-button
              size="small"
              secondary
              type="error"
              title="删除"
              :disabled="!selectedPaths.length"
              @click="confirmDelete(selectedPaths)"
            >
              <template #icon>
                <n-icon :component="TrashOutline" />
              </template>
            </n-button>
            <n-button size="small" secondary :disabled="!rootReady" title="新建文件夹" @click="openForm('mkdir')">
              <template #icon>
                <n-icon :component="FolderOutline" />
              </template>
              新建文件夹
            </n-button>
            <n-button size="small" secondary :disabled="!rootReady" title="新建文件" @click="openForm('file')">
              <template #icon>
                <n-icon :component="DocumentOutline" />
              </template>
              新建文件
            </n-button>
            <n-button size="small" secondary :disabled="!selectedPaths.length" @click="downloadSelection">
              <template #icon>
                <n-icon :component="CloudDownloadOutline" />
              </template>
              下载
            </n-button>
            <n-button size="small" type="primary" secondary :disabled="!rootReady" title="选择文件上传" @click="pickFilesToUpload">
              <template #icon>
                <n-icon :component="CloudUploadOutline" />
              </template>
              上传
            </n-button>
            <n-button size="small" quaternary title="回收站" @click="openTrash">
              <template #icon>
                <n-icon :component="ArchiveOutline" />
              </template>
              回收站
            </n-button>
            <!-- 刷新: 刷数据 + 表头复位(列顺序/排序回默认), 这是用户要的「一键回默认」 -->
            <n-button size="small" quaternary :loading="listLoading" @click="handleRefreshClick">刷新</n-button>
          </n-space>

          <n-spin :show="listLoading && listLoaded">
            <!-- 回收站: 当成工作区里的一个虚拟目录, 列表/勾选/还原/彻底删除都在这里 -->
            <template v-if="trashMode">
              <div class="files-trash-wrap">
                <!-- loading 用后端同一张 loading.gif；遮罩期间工具条按钮同时 disabled。
                     批量操作(还原/彻底删除)期间由外层灰纱负责提示, 这里不要再叠一层, 否则两个提示同屏 -->
                <div v-if="trashLoading && !busyLabel" class="files-loading-mask">
                  <img :src="loadingGif" class="files-loading-gif" alt="loading" />
                  <n-text depth="3" style="font-size: 12px">正在读取回收站…</n-text>
                </div>
                <div v-if="!trashViewItems.length" class="files-placeholder">
                  <n-empty :description="searchKeyword.trim() ? '没有匹配的条目' : '回收站是空的'" size="small" />
                </div>
                <template v-else>
                  <!-- 网格视图: 图标 + 名称 + 删除时间, 与目录网格用同一套 grid-item 外观 -->
                  <div v-if="viewMode === 'grid'" class="files-grid">
                    <div
                      v-for="item in trashViewItems"
                      :key="item.id"
                      class="grid-item trash-grid-item"
                      :class="{ 'is-selected': trashSelected.includes(item.id) }"
                      :title="`${item.name}\n${item.path}`"
                      @click="selectTrashRow(item.id, $event)"
                    >
                      <n-checkbox
                        class="grid-check"
                        :checked="trashSelected.includes(item.id)"
                        :disabled="trashLoading"
                        @update:checked="(checked: boolean) => toggleTrashSelect(item.id, checked)"
                        @click.stop
                      />
                      <n-icon
                        :size="44"
                        :component="item.directory ? Folder : fileIconByName(item.name).icon"
                        :color="item.directory ? dirColor(item.name) : fileIconByName(item.name).color"
                      />
                      <div class="grid-name" :title="item.name">{{ item.name }}</div>
                      <div class="grid-meta">{{ formatEpochSecond(item.deletedAt).slice(5) }}</div>
                    </div>
                  </div>
                  <template v-else>
                    <n-list hoverable>
                      <n-list-item v-for="item in trashViewItems" :key="item.id">
                        <div
                          class="entry-row trash-row"
                          :class="{ 'is-selected': trashSelected.includes(item.id) }"
                          @click="selectTrashRow(item.id, $event)"
                        >
                          <n-checkbox
                            :checked="trashSelected.includes(item.id)"
                            :disabled="trashLoading"
                            @update:checked="(checked: boolean) => toggleTrashSelect(item.id, checked)"
                            @click.stop
                          />
                          <n-icon
                            :size="18"
                            :component="item.directory ? Folder : fileIconByName(item.name).icon"
                            :color="item.directory ? dirColor(item.name) : fileIconByName(item.name).color"
                          />
                          <n-text class="entry-name" :title="item.name">{{ item.name }}</n-text>
                          <n-text depth="3" class="trash-path" :title="item.path">{{ item.path }}</n-text>
                          <n-text
                            depth="3"
                            class="trash-time"
                            :title="`删除于 ${formatEpochSecond(item.deletedAt)}`"
                          >
                            {{ formatEpochSecond(item.deletedAt).slice(5) }}
                          </n-text>
                          <n-button
                            size="small"
                            secondary
                            :disabled="trashLoading"
                            @click.stop="restoreOne(item)"
                          >
                            还原
                          </n-button>
                        </div>
                      </n-list-item>
                    </n-list>
                  </template>
                  <!-- 分页: 一次只取一页, 剩下的按需追加, 避免几千行一次渲染 -->
                  <div v-if="trashHasMore" class="files-trash-more">
                    <n-button
                      size="small"
                      quaternary
                      :loading="trashLoadingMore"
                      :disabled="trashLoading"
                      @click="loadMoreTrash"
                    >
                      加载更多（还有 {{ trashTotal - trashItems.length }} 项）
                    </n-button>
                  </div>
                </template>
              </div>
            </template>

            <!-- 打开的文件: 图片预览 / 文本编辑 / 不支持的类型 -->
            <template v-else-if="opened">
              <n-space align="center" :size="8" style="margin-bottom: 8px" :wrap="false">
                <n-button size="tiny" quaternary title="返回（Backspace）" @click="closeOpened">
                  <template #icon>
                    <n-icon :component="ArrowBackOutline" />
                  </template>
                  返回
                </n-button>
                <n-icon :component="DocumentOutline" />
                <n-text strong>{{ opened.fileName }}</n-text>
                <n-text depth="3" style="font-size: 12px">{{ formatBytes(opened.size) }}</n-text>
                <n-space :size="8" style="margin-left: auto" :wrap="false">
                  <n-button size="tiny" secondary @click="downloadOne(opened)">下载</n-button>
                </n-space>
              </n-space>

              <!-- 文本: 编辑在独立的大窗口里(占页面 95%), 这里只提示 -->
              <n-alert v-if="openedKind === 'text'" type="info" :bordered="false">
                <n-space align="center" :size="12">
                  <n-text>「{{ opened.fileName }}」已在编辑器窗口打开</n-text>
                  <n-button size="tiny" secondary @click="editorVisible = true">重新打开编辑器</n-button>
                </n-space>
              </n-alert>

              <!-- 其它类型 -->
              <n-alert v-else type="info" :bordered="false">
                该文件类型不支持预览/编辑, 可用「下载」拿到原文件, 或右键查看属性。
              </n-alert>
            </template>

            <!-- 目录内容: list item 一行一个 -->
            <template v-else>
              <!-- 搜索结果: 命中项来自当前目录及其子目录(后端递归, 限 300 条) -->
              <template v-if="searchActive">
                <n-space align="center" :size="8" style="margin-bottom: 8px" :wrap="false">
                  <n-icon :component="SearchOutline" />
                  <n-text style="font-size: 13px">
                    「{{ searchKeyword }}」在 {{ currentPath }} 下找到 {{ searchResults.length }} 项
                  </n-text>
                  <n-button size="tiny" quaternary style="margin-left: auto" @click="clearSearch">
                    退出搜索
                  </n-button>
                </n-space>
                <div v-if="searchLoading" class="files-placeholder">
                  <n-spin size="small" />
                </div>
                <n-empty v-else-if="!searchResults.length" description="没有匹配的文件" size="small" />
                <n-list v-else hoverable clickable>
                  <n-list-item v-for="hit in searchResults" :key="hit.remotePath">
                    <div
                      class="entry-row"
                      :class="{ 'is-selected': selectedPaths.includes(hit.remotePath) }"
                      :data-path="hit.remotePath"
                      :data-dir="hit.directory ? '1' : '0'"
                      @click="jumpToHit(hit)"
                      @contextmenu.prevent.stop="openEntryContextMenu($event, hit)"
                    >
                      <n-icon
                        :size="18"
                        :component="hit.directory ? Folder : fileIcon(hit)"
                        :color="hit.directory ? dirColor(hit.fileName) : fileIconColor(hit)"
                      />
                      <n-text
                        class="entry-name"
                        :title="hit.fileName"
                      >
                        {{ hit.fileName }}
                      </n-text>
                      <n-text depth="3" class="entry-hit-path">{{ parentOf(hit.remotePath) }}</n-text>
                      <n-text depth="3" style="font-size: 12px; width: 110px; text-align: right">
                        {{ hit.directory ? '-' : formatBytes(hit.size) }}
                      </n-text>
                    </div>
                  </n-list-item>
                </n-list>
              </template>

              <!-- 首次加载: 先给个占位, 不要先闪一下 empty 图标再变成文件列表 -->
              <div v-else-if="listLoading && !items.length && !listLoaded" class="files-placeholder files-placeholder--list">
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
                    <n-button size="tiny" secondary type="primary" @click="pickFilesToUpload">上传文件</n-button>
                  </n-space>
                </template>
              </n-empty>

              <template v-else-if="viewMode === 'list'">
                <!-- 列表状态栏(表头): 列与数据行按同一份 colOrder 渲染, 点列名切换排序。
                     列之间的 '|' 拖动调宽(相邻两列互换, 名称列吃剩余); 按住列名左右拖可以整列换位置 -->
                <div
                  ref="listHeadEl"
                  class="files-list-head"
                  :class="{ 'is-multi': multiMode }"
                  :style="[colVars, { paddingLeft: `${headPadLeft}px` }]"
                  @contextmenu="openHeadMenu($event)"
                >
                  <template v-for="(col, index) in colOrder" :key="col">
                    <span
                      v-if="index > 0"
                      class="col-resizer"
                      :title="`拖动调节 ${COL_LABEL[colOrder[index - 1]]} / ${COL_LABEL[col]} 列宽`"
                      @pointerdown="startColResize($event, index)"
                    />
                    <span
                      class="head-cell"
                      :class="[
                        `head-${col}`,
                        {
                          'is-sorted': sortKey === COL_SORT[col],
                          'is-dragging': draggingCol === col,
                          'is-offset': col === 'name' && index > 0,
                          'is-drop-before': dropIndex === index && draggingCol !== null && draggingCol !== col,
                          'is-drop-end':
                            dropIndex === colOrder.length &&
                            index === colOrder.length - 1 &&
                            draggingCol !== col,
                        },
                      ]"
                      :title="`点一下按${COL_LABEL[col]}排序; 按住左右拖动可以换列位置; 右键恢复默认`"
                      @click="onHeadClick(col)"
                      @pointerdown="startColDrag($event, col)"
                    >
                      {{ COL_LABEL[col] }}
                      <n-icon
                        v-if="sortKey === COL_SORT[col]"
                        :component="sortAsc ? ArrowUpOutline : ArrowDownOutline"
                      />
                    </span>
                  </template>
                </div>

                <n-list hoverable clickable :style="colVars">
                  <n-list-item v-for="item in items" :key="item.remotePath">
                  <div
                    class="entry-row"
                    :class="{
                      'is-cut': isCut(item),
                      'is-active': activePath === item.remotePath,
                      'is-selected': selectedPaths.includes(item.remotePath),
                      'is-os-drop': osDropDir === item.remotePath,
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
                    <!-- 单元格按 colOrder 渲染: 名称列带着自己的图标/链接, 换序后图标跟着名称走 -->
                    <template v-for="col in colOrder" :key="col">
                      <n-icon
                        v-if="col === 'name'"
                        :size="18"
                        :component="item.directory ? Folder : fileIcon(item)"
                        :color="item.directory ? dirColor(item.fileName) : fileIconColor(item)"
                      />
                      <!-- 双击文件名不再拦截: 统一交给行的 dblclick, 目录→进入, 文件→打开 -->
                      <n-text
                        v-if="col === 'name'"
                        class="entry-name"
                        :title="item.fileName"
                      >
                        {{ item.fileName }}
                      </n-text>
                      <n-text
                        v-if="col === 'name' && item.symbolicLink"
                        depth="3"
                        class="entry-link"
                      >(link)</n-text>
                      <!-- 类型列: 显示文件后缀(与表头 Type 列同宽), 目录统一 '-' -->
                      <n-text v-if="col === 'type'" depth="3" class="entry-type">
                        {{ item.directory ? '-' : extensionOf(item) || '-' }}
                      </n-text>
                      <n-text v-if="col === 'size'" depth="3" class="entry-size">
                        {{ item.directory ? '-' : formatBytes(item.size) }}
                      </n-text>
                      <n-text v-if="col === 'time'" depth="3" class="entry-time">
                        {{ formatEpochSecond(item.lastModifiedEpochSecond) }}
                      </n-text>
                    </template>
                  </div>
                </n-list-item>
                </n-list>
              </template>

              <!-- 网格视图: 图标 + 文件名, 交互与列表一致（点选/双击/右键/拖拽） -->
              <div v-else class="files-grid">
                <div
                  v-for="item in items"
                  :key="item.remotePath"
                  class="grid-item"
                  :class="{
                    'is-cut': isCut(item),
                    'is-active': activePath === item.remotePath,
                    'is-selected': selectedPaths.includes(item.remotePath),
                    'is-os-drop': osDropDir === item.remotePath,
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
                  <!-- 图片: 显示后端即时生成的缩略图; 还没换到票/生成失败就回落成文件图标 -->
                  <img
                    v-if="thumbUrls[item.remotePath]"
                    class="grid-thumb"
                    :src="thumbUrls[item.remotePath]"
                    loading="lazy"
                    decoding="async"
                    fetchpriority="low"
                    alt=""
                    @error="dropThumb(item.remotePath)"
                  />
                  <n-icon
                    v-else
                    :size="40"
                    :component="item.directory ? Folder : fileIcon(item)"
                    :color="item.directory ? dirColor(item.fileName) : fileIconColor(item)"
                  />
                  <n-text class="grid-name">
                    {{ item.fileName }}
                  </n-text>
                  <n-text v-if="!item.directory" depth="3" class="grid-meta">
                    {{ formatBytes(item.size) }}
                  </n-text>
                </div>
              </div>

              <!-- 分页兜底: 目录超过 500 项时给入口, 不要只弹个 warning 就完事 -->
              <div v-if="hasMore && !searchActive" class="files-load-more">
                <n-button size="small" secondary :loading="loadingMore" @click="loadMore">加载更多</n-button>
              </div>
            </template>
          </n-spin>
        </n-card>
      </div>
    </div>

    <!-- 上传不再有弹窗: 「上传」按钮直接弹系统文件选择框(multi select), 拖拽直接落到目标目录 -->

    <!-- 指针拖拽时的浮动提示（原生 DnD 在 naive 树里会被内部 preventDefault 吃掉） -->
    <div
      v-if="pointerDrag"
      class="files-drag-ghost"
      :style="{ left: `${pointerDrag.x + 14}px`, top: `${pointerDrag.y + 10}px` }"
    >
      移动 {{ pointerDrag.paths.length }} 项
    </div>

    <!-- 表头右键: 换过列顺序/列宽后回到默认 -->
    <n-dropdown
      trigger="manual"
      placement="bottom-start"
      :show="headMenu.show"
      :x="headMenu.x"
      :y="headMenu.y"
      :options="headMenuOptions"
      @select="handleHeadMenuSelect"
      @clickoutside="headMenu.show = false"
    >
      <span class="ctx-anchor" />
    </n-dropdown>

    <!-- 右键菜单: 树节点和内容行共用一套, 位置交给 n-dropdown 的 manual + x/y -->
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

    <!-- 文件编辑: 整页 95% 的大窗口, CKEditor 占满剩余空间 -->
    <n-modal
      v-model:show="editorVisible"
      preset="card"
      class="files-editor-modal"
      :bordered="false"
      :mask-closable="false"
      :closable="false"
      :close-on-esc="false"
      :title="opened ? `${opened.fileName} · ${formatBytes(opened.size)}` : '编辑文件'"
      :style="editorModalStyle"
    >
      <template #header-extra>
        <n-space align="center" :size="8" :wrap="false">
          <n-radio-group v-model:value="editorMode" size="small">
            <n-radio-button value="plain">纯文本</n-radio-button>
            <n-radio-button v-if="richCapable" value="rich">富文本</n-radio-button>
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
          文件较大, 只载入了前 {{ formatBytes(editLimit) }}, 为避免截断内容这里只读展示。
        </n-alert>
        <Ckeditor
          v-if="editorMode === 'rich' && richCapable"
          v-model="richValue"
          :editor="ClassicEditor"
          :config="ckConfig"
          :disabled="previewTruncated"
          class="viewer-ck"
        />
        <!-- 纯文本编辑器: 代码/配置/日志都用它, 保留缩进与行尾, 等宽字体;
             富文本(.md/.html)只是可选模式, 默认不进富文本, 否则一保存就会把缩进吃掉 -->
        <n-input
          v-else
          v-model:value="textContent"
          type="textarea"
          :autosize="false"
          :resizable="false"
          :readonly="previewTruncated"
          placeholder="空文件"
          class="viewer-text"
          spellcheck="false"
          @keydown.tab.prevent="insertIndent"
        />

        <!-- 拖拽改变窗口大小: 左上角缩小、右下角放大（naive 的 modal 不支持 resizable, 自己挂两个把手） -->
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

    <!-- PDF 预览: 双击 .pdf 弹这个大窗口, 内嵌浏览器自带 PDF 阅读器(iframe)。
         下载/关闭直接用阅读器自带工具条和窗口右上 ✕（Esc / 点遮罩也能关），
         这里不再重复放按钮 -->
    <n-modal
      v-model:show="pdfVisible"
      preset="card"
      class="files-pdf-modal"
      :bordered="false"
      :style="pdfModalStyle"
      :title="pdfItem ? `${pdfItem.fileName} · ${formatBytes(pdfItem.size)}` : 'PDF 预览'"
      @after-leave="closePdf"
    >
      <div class="files-pdf-body">
        <div v-if="pdfLoading || pdfError" class="files-pdf-placeholder">
          <n-spin v-if="pdfLoading" size="small" />
          <template v-else>
            <n-text depth="3">{{ pdfError }}</n-text>
            <n-button size="tiny" secondary @click="pdfItem && openPdf(pdfItem)">重试</n-button>
          </template>
        </div>
        <iframe
          v-show="!pdfLoading && !pdfError"
          :src="pdfUrl"
          class="files-pdf-frame"
          title="PDF 预览"
        />

        <!-- 与编辑器窗口同一套缩放把手: 左上角缩小、右下角放大（按住 header 可整体拖动） -->
        <div
          class="files-resize-handle is-tl"
          title="拖拽调整窗口大小"
          @pointerdown="startResize($event, 'tl', pdfBox)"
        />
        <div
          class="files-resize-handle is-br"
          title="拖拽调整窗口大小"
          @pointerdown="startResize($event, 'br', pdfBox)"
        />
      </div>
    </n-modal>

    <!-- 视频播放: 双击视频弹这个窗。与 Media 播放页同一套 hls.js + 原生 video:
         打开先问后端有没有切片, 有就播 HLS(秒开), 没有回退播原片直链(大文件要等缓冲)。
         下载/关闭交给 video 自带控制条 + 窗口右上 ✕ -->
    <n-modal
      v-model:show="videoVisible"
      preset="card"
      class="files-video-modal"
      :bordered="false"
      :style="videoModalStyle"
      :title="videoItem ? `${videoItem.fileName} · ${formatBytes(videoItem.size)}` : '视频播放'"
      @after-leave="closeVideo"
    >
      <div class="files-video-body">
        <div v-if="videoLoading || videoError" class="files-video-placeholder">
          <n-spin v-if="videoLoading" size="small" />
          <template v-else>
            <n-text depth="3">{{ videoError }}</n-text>
            <n-button size="tiny" secondary @click="videoItem && openVideo(videoItem)">重试</n-button>
          </template>
        </div>
        <video
          v-show="!videoError"
          ref="videoEl"
          class="files-video-el"
          controls
          autoplay
          playsinline
        />
        <div v-if="!videoLoading && !videoError" class="files-video-tip">
          {{ videoMode === 'hls' ? 'HLS 切片' : '原片直连（没有切片, 缓冲较慢）' }}
        </div>

        <!-- 与 PDF 预览窗同一套缩放把手 -->
        <div
          class="files-resize-handle is-tl"
          title="拖拽调整窗口大小"
          @pointerdown="startResize($event, 'tl', videoBox)"
        />
        <div
          class="files-resize-handle is-br"
          title="拖拽调整窗口大小"
          @pointerdown="startResize($event, 'br', videoBox)"
        />
      </div>
    </n-modal>


    <!-- 同名冲突: 覆盖 / 保留两者 / 跳过(以前 move/rename 是静默覆盖, 直接丢数据) -->
    <n-modal
      v-model:show="conflictVisible"
      preset="card"
      style="width: 460px"
      :title="conflictTitle"
      :mask-closable="false"
      :close-on-esc="false"
    >
      <n-space vertical :size="10">
        <n-text depth="3" style="font-size: 13px">
          目标目录里已经有同名的 {{ conflictItems.length }} 项, 要怎么处理？
        </n-text>
        <div class="conflict-list">
          <div v-for="item in conflictItems.slice(0, 6)" :key="item.target" class="conflict-item">
            <n-icon :component="DocumentOutline" />
            <span class="conflict-name">{{ item.name }}</span>
          </div>
          <n-text v-if="conflictItems.length > 6" depth="3" style="font-size: 12px">
            … 还有 {{ conflictItems.length - 6 }} 项
          </n-text>
        </div>
      </n-space>
      <template #footer>
        <n-space justify="space-between" align="center" :wrap="false">
          <n-text depth="3" style="font-size: 12px">「覆盖」会替换掉同名文件, 无法撤销</n-text>
          <n-space :size="8" :wrap="false">
            <n-button size="small" quaternary @click="chooseConflict('skip')">跳过</n-button>
            <n-button size="small" secondary type="primary" @click="chooseConflict('keepBoth')">
              保留两者
            </n-button>
            <n-button size="small" type="error" secondary @click="chooseConflict('overwrite')">
              覆盖
            </n-button>
          </n-space>
        </n-space>
      </template>
    </n-modal>

    <!-- 属性 / show info -->
    <n-modal v-model:show="infoVisible" preset="card" title="属性" style="width: 520px">
      <n-descriptions v-if="infoEntry" :column="1" label-placement="left" bordered size="small">
        <n-descriptions-item label="名称">{{ infoEntry.fileName }}</n-descriptions-item>
        <n-descriptions-item label="路径">{{ infoEntry.remotePath }}</n-descriptions-item>
        <n-descriptions-item label="类型">{{ infoEntry.directory ? '目录' : '文件' }}</n-descriptions-item>
        <n-descriptions-item v-if="!infoEntry.directory" label="大小">
          {{ formatBytes(infoEntry.size) }} ({{ infoEntry.size }} bytes)
        </n-descriptions-item>
        <n-descriptions-item label="修改时间">
          {{ formatEpochSecond(infoEntry.lastModifiedEpochSecond) }}
        </n-descriptions-item>
        <n-descriptions-item label="权限">{{ infoEntry.permissions || '-' }}</n-descriptions-item>
        <n-descriptions-item v-if="infoEntry.linkTarget" label="链接目标">
          {{ infoEntry.linkTarget }}
        </n-descriptions-item>
        <n-descriptions-item label="挂载点">{{ mountName }}</n-descriptions-item>
      </n-descriptions>
    </n-modal>

    <!--
      图片全屏预览: naive 的 n-image-preview 自带 上一张/下一张、左转/右转、原图尺寸、
      放大/缩小、下载、关闭 共 9 个工具栏按钮, 滚轮缩放 + 拖动 + 双击放大也都在组件里。
      它没有删除, 用 render-toolbar 把内置按钮原样摆回去、在下载前面插一个删除。
    -->
    <n-image-preview
      v-model:show="previewShow"
      :src="previewSrc"
      :on-prev="previewList.length > 1 ? () => previewStep(-1) : undefined"
      :on-next="previewList.length > 1 ? () => previewStep(1) : undefined"
      :render-toolbar="renderPreviewToolbar"
    />

    <!-- 预览切图 / 关闭后重开: 新图 ready 之前盖一层深灰底 + loading.gif, 不能露出上一张 -->
    <div v-if="previewShow && previewLoading" class="files-preview-loading">
      <img :src="loadingGif" class="files-preview-loading-gif" alt="loading" />
    </div>

    <!--
      批量操作进行中: 盖一层全页遮罩 + 顶部 indeterminate 进度条.
      遮罩挡住所有点击/右键(鼠标事件被它吃掉), 键盘快捷键在 handleKeydown 里一并挡,
      避免上一笔还在搬对象时又发起第二笔, 造成同名/半成品目录之类的未知状态.
    -->
    <div
      v-if="busyLabel"
      ref="busyMaskRef"
      class="files-busy-mask"
      tabindex="-1"
      :style="{ left: busyMaskLeft }"
      aria-busy="true"
    >
      <div class="files-busy-card">
        <div class="files-busy-bar"><span /></div>
        <n-text strong>{{ busyLabel }}</n-text>
        <n-text depth="3" style="font-size: 12px">请稍候, 完成前请不要重复操作</n-text>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed, h, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
  import type { Component } from 'vue';
  import { NIcon, useDialog, useMessage } from 'naive-ui';
  import type { DialogReactive, TreeOption } from 'naive-ui';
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
    ArchiveOutline,
    CloudDownloadOutline,
    CloudUploadOutline,
    CreateOutline,
    DocumentOutline,
    SearchOutline,
    TrashOutline,
    Folder,
    FolderOpenOutline,
    FolderOutline,
    RefreshOutline,
    ArrowDownOutline,
    ArrowUpOutline,
    GridOutline,
    ListOutline,
  } from '@vicons/ionicons5';
  // 文件图标按扩展名区分: 只用图标库里现成的 File* / 媒体图标, 不自绘
  import {
    AudioOutlined,
    CopyOutlined,
    FileExcelOutlined,
    FileGifOutlined,
    FileImageOutlined,
    FileJpgOutlined,
    FileMarkdownOutlined,
    FilePdfOutlined,
    FilePptOutlined,
    FileTextOutlined,
    FileUnknownOutlined,
    FileWordOutlined,
    FileZipOutlined,
    FontSizeOutlined,
    ScissorOutlined,
    SnippetsOutlined,
    VideoCameraOutlined,
  } from '@vicons/antd';
  import * as netFiles from '@/api/netFiles';
  import type { SftpFileItem, SftpPage } from '@/api/netFiles';
  // 视频播放与 Media 播放页同一套: hls.js + 原生 video(项目里没有 dplayer, 旧页的 DPlayer 已换掉)
  import Hls from 'hls.js';
  import { mediaFragmentStatus, mediaPlaylistUrl, mediaUuid } from '@/api/media';
  import { useUser } from '@/store/modules/user';
  import { formatBytes, formatEpochSecond } from '@/utils/format';
  import { usePathCrumbs } from '@/hooks/usePathCrumbs';
  import { useImagePreview } from '@/hooks/useImagePreview';
  // 与后端 static/assets/images/loading.gif 同一张图: dev 没有 /assets 代理、生产 /assets 归前端产物, 所以在前端留一份
  import loadingGif from '@/assets/images/loading.gif';

  /** 一次最多列多少条（SFTP 没有服务端分页, 后端是列举后切片） */
  const PAGE_SIZE = 500;

  /** 文本编辑一次最多读多少字节, 超过就只读展示, 避免保存时把文件截断 */
  const editLimit = 2 * 1024 * 1024;

  const TEXT_EXTENSIONS = [
    'txt', 'log', 'md', 'markdown', 'json', 'xml', 'yml', 'yaml', 'properties', 'ini', 'conf',
    'csv', 'tsv', 'html', 'htm', 'css', 'less', 'scss', 'js', 'ts', 'vue', 'java', 'sql',
    'sh', 'bat', 'ps1', 'gitignore', 'env',
  ];

  const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'svg', 'ico'];

  /** 可双击播放的视频后缀（与 Media 页 MediaSftpService.isVideo 保持同一批主流容器） */
  const VIDEO_EXTENSIONS = ['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v', 'flv', 'wmv', 'mpg', 'mpeg'];

  /**
   * 文件图标按扩展名区分（.pdf → PDF 图标、.docx → Word 图标…）。
   * 左树 / 列表 / 网格 / 回收站共用这一张表，避免几处各挑一套图标。
   * 颜色取各家品牌色的提亮版，暗色模式下也够对比；没有专门图标的落到通用文件图标。
   */
  type FileIconSpec = { icon: Component; color: string };

  const FILE_ICON_RULES: Array<{ exts: string[]; icon: Component; color: string }> = [
    { exts: ['pdf'], icon: FilePdfOutlined, color: '#e5484d' },
    { exts: ['doc', 'docx', 'rtf', 'odt', 'pages'], icon: FileWordOutlined, color: '#4b8bf4' },
    { exts: ['xls', 'xlsx', 'xlsm', 'csv', 'tsv', 'ods'], icon: FileExcelOutlined, color: '#2f9e5f' },
    { exts: ['ppt', 'pptx', 'odp', 'key'], icon: FilePptOutlined, color: '#e06c3a' },
    { exts: ['jpg', 'jpeg'], icon: FileJpgOutlined, color: '#a06bfa' },
    { exts: ['gif'], icon: FileGifOutlined, color: '#a06bfa' },
    { exts: ['png', 'bmp', 'webp', 'svg', 'ico', 'tif', 'tiff'], icon: FileImageOutlined, color: '#a06bfa' },
    { exts: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'], icon: FileZipOutlined, color: '#d4a017' },
    { exts: ['mp4', 'mov', 'avi', 'mkv', 'webm', 'flv', 'wmv', 'm4v'], icon: VideoCameraOutlined, color: '#22a7c0' },
    { exts: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'], icon: AudioOutlined, color: '#22a7c0' },
    { exts: ['md', 'markdown'], icon: FileMarkdownOutlined, color: '#8a94a6' },
    { exts: TEXT_EXTENSIONS, icon: FileTextOutlined, color: '#8a94a6' },
  ];

  /** 没有扩展名、或扩展名不认识的文件 */
  const DEFAULT_FILE_ICON: FileIconSpec = { icon: FileUnknownOutlined, color: '#8a94a6' };

  /** 按文件名选图标（目录不走这里，目录统一用实心 Folder） */
  function fileIconByName(name: string): FileIconSpec {
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
    const hit = ext ? FILE_ICON_RULES.find((rule) => rule.exts.includes(ext)) : undefined;
    return hit ? { icon: hit.icon, color: hit.color } : DEFAULT_FILE_ICON;
  }

  type FormMode = 'mkdir' | 'file' | 'rename';

  const message = useMessage();
  const dialog = useDialog();

  /* ---------- 基础状态 ---------- */
  const mountName = ref('');
  const account = ref('');
  const rootPath = ref('/');
  const rootReady = ref(false);

  /* ---------- 左: 目录树 ---------- */
  const treeData = ref<TreeOption[]>([]);
  const treeLoading = ref(false);
  const expandedKeys = ref<string[]>([]);
  const selectedKeys = ref<string[]>([]);

  /* ---------- 右: 目录内容 ---------- */
  const currentPath = ref('/');
  /** 面包屑: rootPath 为第一段, 之后逐级可点 */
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
    // 切换目录 / 切挂载的过渡帧里 rootPath 与 currentPath 可能不同步, 会算出重复段, 
    // 相邻同一 path 只保留一个（否则面包屑会出现两遍同样的路径）
    return list.filter((crumb, index) => index === 0 || crumb.path !== list[index - 1].path);
  });
  /* ---------- 路径折叠（DOM 测量细节在 hooks/usePathCrumbs） ---------- */
  const { pathRef, headCrumb, tailCrumbs, hiddenCrumbs, hiddenCrumbOptions, isCurrentCrumb, measurePath } =
    usePathCrumbs(crumbs);

  const items = ref<SftpFileItem[]>([]);
  const listLoading = ref(false);
  /** 当前目录是否已经成功加载过一次（false 时不要显示 empty, 先显示占位） */
  const listLoaded = ref(false);
  const activePath = ref('');

  /* ---------- 多选 ---------- */
  const multiMode = ref(false);
  const selectedPaths = ref<string[]>([]);
  /** 最近一次点击落在哪一栏: 决定 Ctrl+C/X 与右键批量操作作用在树的选中集合还是列表的选中集合 */
  const activePanel = ref<'tree' | 'list'>('list');
  /** shift 连选的锚点 */
  const lastAnchorPath = ref('');
  /** 树节点这次点击是否带修饰键（naive 的 selected-keys 回调拿不到事件, 只能在 node-props 里记一笔） */
  let treeSelectModifier = false;

  /* ---------- 剪贴板 / 拖拽 ---------- */
  const clipboard = ref<{ mode: 'copy' | 'cut'; paths: string[] } | null>(null);
  const dragging = ref<string[] | null>(null);

  /* ---------- 批量操作的全局忙状态 ----------
   * 删除/粘贴/移动/还原/彻底删除这类操作, 对象存储上要逐对象搬或删, 几百个就是几秒;
   * 期间若再点一次(或按键盘) 会并发发起第二笔, 可能出现同名抢占、半成品目录,
   * 所以统一用 withBusy 包起来: 整页盖遮罩 + 顶部进度条 + 吃掉键盘/右键. */
  const busyLabel = ref('');

  /* 遮罩改成 position: fixed 盖住整个右侧内容区(含顶部 header 与 tab 条), 只让出最左侧菜单栏;
   * 菜单栏宽度会随折叠变化, 每次进入 processing 时实测一次边栏右边界, 不用写死 200px。 */
  const busyMaskLeft = ref('0px');
  const busyMaskRef = ref<HTMLElement | null>(null);

  function measureBusyMaskLeft() {
    let left = 0;
    document.querySelectorAll('.layout-sider').forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.right > left) left = rect.right;
    });
    busyMaskLeft.value = `${Math.max(0, Math.floor(left) - 1)}px`;
  }

  async function withBusy<T>(label: string, task: () => Promise<T>): Promise<T> {
    measureBusyMaskLeft();
    busyLabel.value = label;
    // 进入 processing 之后屏幕上只留遮罩: 把已经打开/正在关闭的 dialog 全关掉
    // (naive 的 dialog 要等 onPositiveClick 的 promise resolve 才真正卸载, 于是"确认框 + 遮罩"会叠着),
    // 避免处理期间还有第二个确认框在背后等人点, 点出来的第二笔和第一笔撞车。
    // 放到 nextTick 里做, 不在 dialog 自己的点击调用栈里销毁它自身。
    void nextTick(() => {
      dialog.destroyAll();
      // 焦点收进遮罩: 否则焦点还停在下面那个按钮上, 按 Enter/空格会直接再点一次它
      busyMaskRef.value?.focus?.();
    });
    try {
      return await task();
    } finally {
      busyLabel.value = '';
    }
  }

  /* ---------- 打开的文件 ---------- */
  const opened = ref<SftpFileItem | null>(null);
  const openedKind = ref<'text' | 'other'>('other');
  const textContent = ref('');
  const textOriginal = ref('');
  /** 打开文件/列目录的请求序号: 慢响应回来时如果已经不是最新一次, 直接丢弃(否则会串内容) */
  let fileReqId = 0;
  let listReqId = 0;
  const previewTruncated = ref(false);
  const saving = ref(false);
  /** 编辑大窗口（默认占页面 95%, 可拖拽左上/右下角改变大小） */
  const editorVisible = ref(false);

  /* ---------- PDF 预览弹窗（双击 .pdf 打开, iframe 内嵌浏览器 PDF 阅读器） ---------- */
  const pdfVisible = ref(false);
  const pdfItem = ref<SftpFileItem | null>(null);
  const pdfUrl = ref('');
  const pdfLoading = ref(false);
  const pdfError = ref('');
  /** 与编辑器窗口同一套手感: 尺寸/偏移都是 px, 按住 header 拖、拖两个角缩放 */
  const pdfBox = reactive({ w: 0, h: 0, dx: 0, dy: 0 });  const pdfModalStyle = computed(() => ({
    width: `${pdfBox.w}px`,
    height: `${pdfBox.h}px`,
    left: `${pdfBox.dx}px`,
    top: `${pdfBox.dy}px`,
  }));
  /* ---------- 视频播放弹窗（双击视频打开: 有切片播切片, 没切片播原片） ---------- */
  const videoVisible = ref(false);
  const videoItem = ref<SftpFileItem | null>(null);
  const videoLoading = ref(false);
  const videoError = ref('');
  /** 当前播的是切片还是原片: 在窗口底部给一行小字, 起播慢时用户知道是为什么 */
  const videoMode = ref<'hls' | 'raw'>('raw');
  const videoEl = ref<HTMLVideoElement | null>(null);
  const videoBox = reactive({ w: 0, h: 0, dx: 0, dy: 0 });
  const videoModalStyle = computed(() => ({
    width: `${videoBox.w}px`,
    height: `${videoBox.h}px`,
    left: `${videoBox.dx}px`,
    top: `${videoBox.dy}px`,
  }));
  let videoHls: Hls | null = null;
  const userStore = useUser();

  /** 尺寸与偏移（naive 的 modal 靠 margin:auto 在 flex 里居中, 所以不能用 margin 改位置, 用 left/top 相对偏移） */
  const editorBox = reactive({ w: 0, h: 0, dx: 0, dy: 0 });
  const editorModalStyle = computed(() => ({
    width: `${editorBox.w}px`,
    height: `${editorBox.h}px`,
    left: `${editorBox.dx}px`,
    top: `${editorBox.dy}px`,
  }));

  /** 可拖动的弹窗盒: 尺寸 + 相对居中位置(left/top)的偏移 */
  type FloatingBox = { w: number; h: number; dx: number; dy: number };

  /** 按住 header 拖动整个弹窗: 改的是该弹窗自己的 box.dx/dy(窗口本身按 dx/dy 定位) */
  let modalDrag: { startX: number; startY: number; baseX: number; baseY: number; box: FloatingBox } | null =
    null;

  /** 弹窗 header 拖拽: 编辑器窗口和 PDF 预览窗共用这一套 */
  function onModalPointerDown(event: PointerEvent) {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const modal = target.closest('.files-editor-modal, .files-pdf-modal, .files-video-modal') as HTMLElement | null;
    if (!modal) return;
    const header = target.closest('.n-card-header');
    if (!header || !modal.contains(header)) return;
    // header 里的按钮/单选框/输入框照旧是点按, 不要把点击当成拖拽
    if (target.closest('button, input, textarea, .n-radio-group, .n-base-selection')) return;
    const box = modal.classList.contains('files-pdf-modal')
      ? pdfBox
      : modal.classList.contains('files-video-modal')
        ? videoBox
        : editorBox;
    modalDrag = {
      startX: event.clientX,
      startY: event.clientY,
      baseX: box.dx,
      baseY: box.dy,
      box,
    };
    document.body.classList.add('files-modal-dragging');
    document.addEventListener('pointermove', onModalPointerMove);
    document.addEventListener('pointerup', onModalPointerUp, { once: true });
    event.preventDefault();
  }

  function onModalPointerMove(event: PointerEvent) {
    if (!modalDrag) return;
    // 弹窗是 flex 居中 + translate, 往左拖时最多拖到贴边, 不让窗口跑丢
    const box = modalDrag.box;
    const maxShiftX = Math.max(0, (box.w / 2) - 40);
    const maxShiftY = Math.max(0, (box.h / 2) - 40);
    const shiftX = modalDrag.baseX + (event.clientX - modalDrag.startX);
    const shiftY = modalDrag.baseY + (event.clientY - modalDrag.startY);
    box.dx = Math.min(Math.max(shiftX, -maxShiftX), maxShiftX);
    box.dy = Math.min(Math.max(shiftY, -maxShiftY), maxShiftY);
  }

  function onModalPointerUp() {
    modalDrag = null;
    document.body.classList.remove('files-modal-dragging');
    document.removeEventListener('pointermove', onModalPointerMove);
  }

  /** 每次打开都回到默认尺寸（屏幕 90%, 上下左右居中）, 避免上次拖过的怪尺寸留到下一个文件 */
  function resetEditorBox() {
    editorBox.w = Math.round(window.innerWidth * 0.9);
    editorBox.h = Math.round(window.innerHeight * 0.9);
    editorBox.dx = 0;
    editorBox.dy = 0;
  }

  /** PDF 预览窗默认比编辑器略窄一点（页面够看, 还不至于糊住整个列表） */
  function resetPdfBox() {
    pdfBox.w = Math.round(window.innerWidth * 0.88);
    pdfBox.h = Math.round(window.innerHeight * 0.88);
    pdfBox.dx = 0;
    pdfBox.dy = 0;
  }

  /** 视频窗比 PDF 窗小一圈: 视频控制条在底部, 留点空间不压到列表 */
  function resetVideoBox() {
    videoBox.w = Math.round(window.innerWidth * 0.8);
    videoBox.h = Math.round(window.innerHeight * 0.8);
    videoBox.dx = 0;
    videoBox.dy = 0;
  }

  /**
   * 拖拽把手: br 只改宽高；tl 改宽高之外还要把窗口往鼠标方向平移,
   * 否则 flex 居中会让左上角"跑"得比鼠标慢一半。
   * box 不传就是编辑器窗口, PDF 预览窗显式传自己的 pdfBox。
   */
  function startResize(event: PointerEvent, corner: 'tl' | 'br', box: FloatingBox = editorBox) {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const startW = box.w;
    const startH = box.h;
    const startDx = box.dx;
    const startDy = box.dy;
    const minW = 520;
    const minH = 380;
    const maxW = window.innerWidth - 16;
    const maxH = window.innerHeight - 16;

    const onMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      if (corner === 'br') {
        box.w = Math.min(maxW, Math.max(minW, startW + deltaX));
        box.h = Math.min(maxH, Math.max(minH, startH + deltaY));
        return;
      }
      const w = Math.min(maxW, Math.max(minW, startW - deltaX));
      const h = Math.min(maxH, Math.max(minH, startH - deltaY));
      box.w = w;
      box.h = h;
      // 居中容器里宽度每少一半, 左边缘就往右挪一半；left 是相对居中位置的位移, 于是只需补差值的一半。
      // 但放大时会把窗口顶出视口外, 所以偏移夹到"窗口刚好还在屏幕里"的范围
      const maxDx = Math.max(0, (window.innerWidth - w) / 2 - 8);
      const maxDy = Math.max(0, (window.innerHeight - h) / 2 - 8);
      box.dx = Math.min(Math.max(startDx + (startW - w) / 2, -maxDx), maxDx);
      box.dy = Math.min(Math.max(startDy + (startH - h) / 2, -maxDy), maxDy);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  /* ---------- 文本编辑器: 富文本(CKEditor 5) / 源码 ---------- */
  /** plain = 纯文本(默认), rich = 富文本(只有 md/html 才给这个选项) */
  const editorMode = ref<'plain' | 'rich'>('plain');
  const richValue = ref('');
  /** 由代码回填 richValue 时不要反过来改写 textContent */
  let syncingRich = false;
  /** 原文件是否以换行结尾, 保存时保持一致, 避免"没改也变成脏" */
  const hadTrailingNewline = ref(false);

  /** CKEditor 5 配置: 开源插件集(GPL), 工具栏对标官方的 feature-rich demo(去掉需要付费/上传适配器的功能) */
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
      // 不折叠成 ⋮ 菜单, 窄屏时横向滚动, 功能一眼可见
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
    /** null 表示在树的空白处点的, 操作对象是根目录 */
    target: null as SftpFileItem | null,
    /** 该菜单实际作用的目录（target 是目录就是它自己, 是文件就是父目录） */
    dirPath: '/',
    /** 在工作区空白处点的: 弹文件管理器那套"新建/粘贴/全选/刷新"菜单, 不是浏览器的默认菜单 */
    blank: false,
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

  /** 换行统一成 \n, 并去掉结尾多余空行, 用于"是否改过"的比较 */
  function normalizeText(text: string) {
    return text.replace(/\r\n/g, '\n').replace(/\n+$/, '');
  }

  /** 纯文本 → Quill 认的 HTML: 一行一个 <p>, 空行用 <br> 占位 */
  function textToHtml(text: string) {
    const escape = (line: string) =>
      line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return text
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => `<p>${escape(line) || '<br>'}</p>`)
      .join('');
  }

  /** Quill 的 HTML → 纯文本: 每个块元素算一行, <br> 算换行 */
  function htmlToText(html: string) {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    holder.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    holder
      .querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,div')
      .forEach((block) => block.append('\n'));
    return (holder.textContent ?? '').replace(/\n+$/, '');
  }

  /** html 文件保留 HTML 源码, 其它文本文件要还原成纯文本 */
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

  /** 只有 Markdown / HTML 才提供富文本编辑; 代码/配置/日志一律纯文本 */
  const RICH_EXTENSIONS = ['md', 'markdown', 'html', 'htm'];
  const richCapable = computed(() => {
    const target = opened.value;
    return !!target && RICH_EXTENSIONS.includes(extensionOf(target));
  });

  /** textarea 里按 Tab 插入两个空格, 而不是跳走焦点(写代码时很需要) */
  function insertIndent(event: KeyboardEvent) {
    const el = event.target as HTMLTextAreaElement | null;
    if (!el || el.readOnly) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    const value = el.value;
    textContent.value = `${value.slice(0, start)}  ${value.slice(end)}`;
    void nextTick(() => {
      el.selectionStart = el.selectionEnd = start + 2;
    });
  }

  function isImageFile(item: SftpFileItem) {
    return IMAGE_EXTENSIONS.includes(extensionOf(item));
  }

  /** PDF 走弹窗内嵌预览, 不进文本编辑器（它的「源码」是二进制） */
  function isPdfFile(item: SftpFileItem) {
    return extensionOf(item) === 'pdf';
  }

  /** 视频: 双击弹窗直接播（有切片播 HLS, 没有播原片） */
  function isVideoFile(item: SftpFileItem) {
    return VIDEO_EXTENSIONS.includes(extensionOf(item));
  }

  /** 列表/网格/搜索命中里的文件图标（按扩展名） */
  function fileIcon(item: SftpFileItem) {
    return fileIconByName(item.fileName).icon;
  }

  /** 与 fileIcon 配套的颜色（模板里 :color 直接用） */
  function fileIconColor(item: SftpFileItem) {
    return fileIconByName(item.fileName).color;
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

  /** 没存过偏好时默认用网格(用户偏好存下来后以存的为准) */
  function readStoredView(): ViewMode {
    const raw = localStorage.getItem(VIEW_KEY);
    return raw === 'list' ? 'list' : 'grid';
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

  /** 只有两种视图, 直接对切；不做"先弹菜单再选"（3 种以上再改回下拉） */
  function toggleView() {
    viewMode.value = viewMode.value === 'grid' ? 'list' : 'grid';
    localStorage.setItem(VIEW_KEY, viewMode.value);
    // 切到网格才需要缩略图: 列表视图省掉这批换票请求; 回收站里没有缩略图, 不打这批请求
    if (viewMode.value === 'grid' && !trashMode.value) void hydrateThumbs(items.value);
  }

  /** 点列表表头的某一列: 同一列再点就翻转升降序, 换列则回到升序 */
  function toggleSort(key: SortKey) {
    if (sortKey.value === key) sortAsc.value = !sortAsc.value;
    else {
      sortKey.value = key;
      sortAsc.value = true;
    }
    localStorage.setItem(SORT_KEY, JSON.stringify({ key: sortKey.value, asc: sortAsc.value }));
    applySort();
  }

  /* ---------- 列顺序（表头整列可以拖着换位置, 默认 名称 / Type / Size / Update date） ---------- */

  type ColId = 'name' | 'type' | 'size' | 'time';

  const COL_LABEL: Record<ColId, string> = {
    name: '名称',
    type: 'Type',
    size: 'Size',
    time: 'Update date',
  };

  /** 每列表头点一下按哪个字段排序 */
  const COL_SORT: Record<ColId, SortKey> = {
    name: 'name',
    type: 'type',
    size: 'size',
    time: 'modified',
  };

  const COL_ORDER_KEY = 'ace-files-cols-order';
  const DEFAULT_COL_ORDER: ColId[] = ['name', 'type', 'size', 'time'];

  function readStoredOrder(): ColId[] {
    try {
      const raw = localStorage.getItem(COL_ORDER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (value): value is ColId =>
              value === 'name' || value === 'type' || value === 'size' || value === 'time',
          );
          const unique = Array.from(new Set(valid));
          if (unique.length === 4) return unique;
        }
      }
    } catch {
      /* 坏数据就当没存过 */
    }
    return [...DEFAULT_COL_ORDER];
  }

  const colOrder = ref<ColId[]>(readStoredOrder());

  /* 表头右键: 列换过序之后需要一个回到默认的入口 */
  const headMenu = reactive({ show: false, x: 0, y: 0 });

  const headMenuOptions = [
    { label: '恢复默认列顺序', key: 'reset-order' },
    { label: '恢复默认列宽', key: 'reset-width' },
  ];

  function openHeadMenu(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    headMenu.x = event.clientX;
    headMenu.y = event.clientY;
    headMenu.show = true;
  }

  function handleHeadMenuSelect(key: string) {
    headMenu.show = false;
    if (key === 'reset-order') {
      colOrder.value = [...DEFAULT_COL_ORDER];
      localStorage.removeItem(COL_ORDER_KEY);
    } else if (key === 'reset-width') {
      Object.assign(cols, COL_DEFAULT);
      localStorage.removeItem(COL_STORE_KEY);
    }
  }

  /** 名称列在第一列时, 行首多一个图标 + 间距, 表头要跟着缩进; 换序后这个缩进要重算 */
  const firstIsName = computed(() => colOrder.value[0] === 'name');

  const headPadLeft = computed(() => {
    const base = firstIsName.value ? 48 : 20;
    return base + (multiMode.value ? 28 : 0);
  });

  const draggingCol = ref<ColId | null>(null);
  const dropIndex = ref(-1);
  /** 刚拖完列的手松开后浏览器还会补一个 click, 不能让它顺手把排序切了 */
  let colDragFinishedAt = 0;

  type ColReorderDrag = { col: ColId; startX: number; startY: number; active: boolean };

  let colReorderDrag: ColReorderDrag | null = null;

  function startColDrag(event: PointerEvent, col: ColId) {
    if (event.button !== 0 || colDrag) return;
    colReorderDrag = { col, startX: event.clientX, startY: event.clientY, active: false };
    document.addEventListener('pointermove', onColReorderMove);
    document.addEventListener('pointerup', onColReorderUp, { once: true });
  }

  function onColReorderMove(event: PointerEvent) {
    if (!colReorderDrag) return;
    const dx = event.clientX - colReorderDrag.startX;
    const dy = event.clientY - colReorderDrag.startY;
    if (!colReorderDrag.active) {
      // 先走一小段才认为是拖列: 原地点击还是要能排序
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        // 竖向不是换列的操作, 交回去当普通点击
        document.removeEventListener('pointermove', onColReorderMove);
        colReorderDrag = null;
        return;
      }
      colReorderDrag.active = true;
      draggingCol.value = colReorderDrag.col;
      document.body.classList.add('files-col-reordering');
    }
    dropIndex.value = dropIndexAt(event.clientX);
  }

  /** 指针越过某列中线 = 插到那列前面; 全越过了就排到最后 */
  function dropIndexAt(x: number) {
    const cells = listHeadEl.value?.querySelectorAll<HTMLElement>('.head-cell');
    if (!cells) return colOrder.value.length;
    const list = Array.from(cells);
    for (let index = 0; index < list.length; index += 1) {
      const rect = list[index].getBoundingClientRect();
      if (x < rect.left + rect.width / 2) return index;
    }
    return list.length;
  }

  function onColReorderUp() {
    document.removeEventListener('pointermove', onColReorderMove);
    document.body.classList.remove('files-col-reordering');
    const drag = colReorderDrag;
    const target = dropIndex.value;
    colReorderDrag = null;
    draggingCol.value = null;
    dropIndex.value = -1;
    if (!drag || !drag.active) return;
    colDragFinishedAt = Date.now();
    const from = colOrder.value.indexOf(drag.col);
    if (from < 0) return;
    // target 是「插到原数组第 target 项之前」, 自己那一项先移走, 后面的索引要往前挪一位
    const to = target > from ? target - 1 : target;
    if (to === from) return;
    const next = [...colOrder.value];
    next.splice(from, 1);
    next.splice(Math.max(0, Math.min(next.length, to)), 0, drag.col);
    colOrder.value = next;
    localStorage.setItem(COL_ORDER_KEY, JSON.stringify(next));
  }

  /** 表头点击: 拖列刚结束的那一下不要顺带改排序 */
  function onHeadClick(col: ColId) {
    if (Date.now() - colDragFinishedAt < 300) return;
    toggleSort(COL_SORT[col]);
  }

  /* ---------- 列宽（表头里的 '|' 分隔条拖拽调节, 名称列吃剩余宽度） ---------- */

  type ColKey = 'type' | 'size' | 'time';

  const COL_STORE_KEY = 'ace-files-cols';
  const COL_MIN: Record<ColKey, number> = { type: 32, size: 48, time: 100 };
  const COL_DEFAULT: Record<ColKey, number> = { type: 44, size: 68, time: 118 };
  /** 名称列最少留这么宽, 拖到快没位置就停手, 不让文件名整列消失 */
  const NAME_MIN_WIDTH = 120;

  const cols = reactive<Record<ColKey, number>>({ ...COL_DEFAULT });

  function readStoredCols() {
    try {
      const raw = localStorage.getItem(COL_STORE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Record<ColKey, number>>;
      (Object.keys(COL_DEFAULT) as ColKey[]).forEach((key) => {
        const value = Number(parsed[key]);
        if (Number.isFinite(value) && value > 0) {
          cols[key] = Math.max(COL_MIN[key], Math.round(value));
        }
      });
    } catch {
      /* 坏数据就当没存过 */
    }
  }

  /** 表头行和数据行共用这三个变量, 两边才能一直对齐 */
  const colVars = computed(() => ({
    '--files-col-type': `${cols.type}px`,
    '--files-col-size': `${cols.size}px`,
    '--files-col-time': `${cols.time}px`,
  }));

  const listHeadEl = ref<HTMLElement | null>(null);

  /** 该列最多能拖多宽: 容器宽度扣掉 padding、三个分隔条、名称最小宽和其它两列 */
  function maxColWidth(key: ColKey) {
    const total = listHeadEl.value?.clientWidth ?? window.innerWidth;
    const others = (Object.keys(COL_DEFAULT) as ColKey[])
      .filter((other) => other !== key)
      .reduce((sum, other) => sum + cols[other], 0);
    // 行首缩进随「名称列在不在最前」变, 20 = 右 padding, 30 = 三个 10px 分隔条
    const room = total - headPadLeft.value - 20 - 30 - NAME_MIN_WIDTH - others;
    return Math.max(COL_MIN[key], room);
  }

  type ColDrag = {
    grow: ColKey;
    /** 需求是「拖宽这一列」还是「拖窄这一列」(名称列左边那条要反着算) */
    sign: number;
    /** 宽度从谁身上出: 相邻的右列让位, 两者之和不变, 名称列吃剩下 */
    shrink: ColKey | null;
    startX: number;
    growW: number;
    shrinkW: number;
  };

  let colDrag: ColDrag | null = null;

  /**
   * 按住表头里的分隔条拖, 分隔条跟着鼠标走:
   * 边界左边那列变宽, 右边相邻那列变窄(两列宽度之和不变, 名称列继续填满剩余的),
   * 所以拖动过程中不会突然留白, 也不会把日期列挤出卡片。
   * 列可以换序, 所以拖动时按「当前顺序里这条分隔条左右各是哪列」现算。
   */
  function startColResize(event: PointerEvent, index: number) {
    event.preventDefault();
    event.stopPropagation();
    const left = colOrder.value[index - 1];
    const right = colOrder.value[index];
    if (!left || !right) return;
    let grow: ColKey;
    let shrink: ColKey | null;
    let sign = 1;
    if (left === 'name') {
      // 名称弹性吃剩余: 它右边那列变窄, 名称自动变宽, 分隔条才跟着鼠标往右走
      grow = right as ColKey;
      shrink = null;
      sign = -1;
    } else if (right === 'name') {
      grow = left as ColKey;
      shrink = null;
    } else {
      grow = left as ColKey;
      shrink = right as ColKey;
    }
    colDrag = {
      grow,
      sign,
      shrink,
      startX: event.clientX,
      growW: cols[grow],
      shrinkW: shrink ? cols[shrink] : 0,
    };
    document.body.classList.add('files-col-dragging');
    document.addEventListener('pointermove', onColResizeMove);
    document.addEventListener('pointerup', onColResizeUp, { once: true });
  }

  function onColResizeMove(event: PointerEvent) {
    if (!colDrag) return;
    const { grow, sign, shrink, growW, shrinkW } = colDrag;
    const want = sign * (event.clientX - colDrag.startX);
    // 上限: 一是别把名称列挤没了, 二是相邻列缩到最小宽就停, drag 过的这两列总和保持不变
    let maxGain = Math.max(0, maxColWidth(grow) - growW);
    if (shrink) maxGain = Math.min(maxGain, Math.max(0, shrinkW - COL_MIN[shrink]));
    const gain = Math.max(-(growW - COL_MIN[grow]), Math.min(want, maxGain));
    cols[grow] = Math.round(growW + gain);
    if (shrink) cols[shrink] = Math.round(shrinkW - gain);
  }

  function onColResizeUp() {
    if (colDrag) {
      localStorage.setItem(COL_STORE_KEY, JSON.stringify({ ...cols }));
    }
    colDrag = null;
    document.body.classList.remove('files-col-dragging');
    document.removeEventListener('pointermove', onColResizeMove);
  }

  /** 排序比较: 文件夹永远在前, 同一组内按当前字段 + 升降序比较 */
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
      // 同值时用名字兜底, 保证顺序稳定
      result = a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' });
    }
    return sortAsc.value ? result : -result;
  }

  /** 文件夹排前面, 同类按当前排序规则排（树和列表表现一致） */
  function sortEntries(list: SftpFileItem[]) {
    return [...list].sort(compareEntry);
  }

  /** 顶层目录里的固定顺序: gallery → media → documents（左树与右侧工作区都遵守, 不随排序按钮变化） */
  const PINNED_ROOT_DIRS = ['gallery', 'media', 'documents'];

  /** 把指定名字的目录按 PINNED_ROOT_DIRS 的顺序提到前面（其余顺序不动） */
  function pinRootDirs(entries: SftpFileItem[]): SftpFileItem[] {
    const rest = [...entries];
    const pinned: SftpFileItem[] = [];
    for (const wanted of PINNED_ROOT_DIRS) {
      const index = rest.findIndex((it) => it.directory && it.fileName.toLowerCase() === wanted);
      if (index >= 0) pinned.push(...rest.splice(index, 1));
    }
    return [...pinned, ...rest];
  }

  /** 某个目录的条目排序: 根目录额外把 gallery / media 钉在最前, 子目录不受影响 */
  function sortForDir(list: SftpFileItem[], dirPath: string) {
    const sorted = sortEntries(list);
    return dirPath === rootPath.value ? pinRootDirs(sorted) : sorted;
  }

  /** 原地重排当前列表（改排序条件后不用重新请求） */
  function applySort() {
    if (!items.value.length) return;
    items.value = sortForDir(items.value, currentPath.value);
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

  /** 左树里目录的实心图标配色: gallery 橙、media 紫、documents 蓝, 其余文件夹灰（跟顶部菜单那种实心图标一致） */
  const TREE_DIR_COLORS: Record<string, string> = {
    gallery: '#f0a020',
    media: '#722ed1',
    documents: '#2080f0',
  };

  /** 目录图标颜色（左树 / 列表 / 网格 / 回收站共用一套, 避免两边不一致） */
  function dirColor(name: string) {
    return TREE_DIR_COLORS[(name || '').toLowerCase()] ?? 'var(--n-text-color-3)';
  }

  function renderTreeIcon({ option }: { option: TreeOption }) {
    const raw = (option as TreeOption & { raw?: SftpFileItem }).raw;
    const isDir = raw ? raw.directory : !option.isLeaf;
    if (!isDir) {
      // 左树里的文件也按扩展名给对应图标, 与右侧列表/网格保持一致
      const spec = fileIconByName(raw?.fileName ?? String(option.label ?? ''));
      return h(NIcon, { size: 22, color: spec.color }, { default: () => h(spec.icon) });
    }
    const name = (raw?.fileName ?? String(option.label ?? '')).toLowerCase();
    // 实心 Folder（不是 FolderOutline）: 灰色用主题变量, 暗色模式下自动跟着变
    return h(
      NIcon,
      { size: 22, color: TREE_DIR_COLORS[name] ?? 'var(--n-text-color-3)' },
      { default: () => h(Folder) }
    );
  }

  /**
   * 把右键和拖放直接绑到树节点元素上（naive 的 node-props 会合并到节点根元素）。
   * 比在外层容器上用 event.target.closest 猜节点可靠: 这里能直接拿到 option/raw。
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
       * Ctrl/Cmd 多选自己实现（capture 阶段先截住, naive 的默认单选就不会覆盖集合）。
       * 用 naive 的 multiple 属性会让它自己改 selected-keys, 跟"点目录就进目录"的逻辑打架。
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

        // Shift: 从锚点到当前节点整段选中（按树当前可见顺序）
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
        const osFile = hasFiles(event);
        if (osFile) osDropDir.value = raw?.directory ? raw.remotePath : null;
        if (event.dataTransfer) event.dataTransfer.dropEffect = osFile ? 'copy' : 'move';
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        // 系统文件拖到树节点上: 目录 → 传到那个目录, 文件/根节点 → 当前目录
        if (hasFiles(event)) {
          const files = Array.from(event.dataTransfer?.files ?? []);
          osDragOver.value = false;
          osDragDepth = 0;
          osDropDir.value = null;
          const dir = raw?.directory && raw ? raw.remotePath : currentPath.value;
          if (files.length && dir) void uploadFilesTo(dir, files);
          return;
        }
        void dropInto(raw && raw.directory ? raw.remotePath : null);
      },
      onDblclick: (event: MouseEvent) => {
        event.stopPropagation();
        if (!raw) return;
        if (raw.directory) {
          openEntry(raw);
          void expandNode(raw.remotePath);
        } else {
          // 树里双击文件 = 与右侧列表一致: 可编辑 → 编辑器; 图片 → 预览; 不可编辑 → 提示不能编辑
          // 重命名改走右键菜单 / F2
          openEntry(raw);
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
    return sortForDir(page.items ?? [], path).map(toTreeNode);
  }

  async function handleLoadChildren(node: TreeOption) {
    node.children = await fetchChildren(String(node.key));
  }

  function handleExpandedKeys(keys: string[]) {
    expandedKeys.value = keys;
  }

  /** 树的 shift 连选锚点 */
  const lastTreeAnchor = ref('');
  /** 树当前可见节点（按展开状态拍平）, shift 连选按这个顺序取区间 */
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
    // Ctrl/Shift 多选或选了多个: 只更新选中集合, 不跳目录（否则每点一个就跳走）
    const modifierOnly = treeSelectModifier;
    treeSelectModifier = false;
    if (modifierOnly || keys.length !== 1) return;
    const key = String(keys[0] ?? '');
    if (!key) return;
    const item = findItemInTree(key);
    if (item) {
      if (item.directory) {
        openEntry(item);
        // 选中目录时顺手展开, 树里就能看到它的子项（双击/单击行为一致）
        void expandNode(item.remotePath);
      } else {
        // 文件只做选中；双击=重命名(见 treeNodeProps), 打开走内容区/右键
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

  /** 重新列根目录的子项, 替换整棵树 */
  async function reloadTree() {
    if (!rootReady.value) return;
    treeLoading.value = true;
    try {
      treeData.value = await fetchChildren(rootPath.value);
    } finally {
      treeLoading.value = false;
    }
  }

  /** 重新列某个目录的子项；节点不存在或还没展开过就整棵树重列, 保证新建/删除一定可见 */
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

  /** 展开某个节点（没有子项就现拉一次）, 配合"点目录同时进目录"使用 */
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

  /** 列目录并渲染右侧列表；返回这一页结果（调用方可复用给左侧树, 避免再列一遍）, 被后来的请求顶掉时返回 null */
  async function loadDirectory(path: string, preloaded?: SftpPage): Promise<SftpPage | null> {
    const nextPath = path || rootPath.value;
    // 任何目录导航(点树、面包屑、上一级、双击目录)都意味着离开回收站视图
    if (trashMode.value) {
      trashMode.value = false;
      trashSelected.value = [];
    }
    // 换目录时先把上一目录的内容清掉、标记成"未加载", 避免短暂显示旧数据/空态
    if (nextPath !== currentPath.value) {
      items.value = [];
      thumbUrls.value = {};
      thumbFailed.value.clear();
      listLoaded.value = false;
    }
    currentPath.value = nextPath;
    activePath.value = '';
    listLoading.value = true;
    const reqId = ++listReqId;
    try {
      // preloaded: 调用方已经列过这个目录（进页面时树的根子项和右侧列表是同一目录）, 不再重复请求
      const page = preloaded ?? await netFiles.listFiles({
        mount: mountName.value || undefined,
        path: currentPath.value,
        pageSize: PAGE_SIZE,
      });
      if (reqId !== listReqId) return null; // 已经切到别的目录了, 这次的结果丢掉
      items.value = sortForDir(page.items ?? [], currentPath.value);
      listLoaded.value = true;
      void hydrateThumbs(items.value);
      hasMore.value = !!page.hasMore;
      if (page.hasMore) {
        message.warning(`该目录文件较多, 先列出前 ${items.value.length} 项, 可点「加载更多」`);
      }
      return page;
    } catch (error) {
      if (reqId !== listReqId) return null;
      message.error((error as Error).message || '读取目录失败');
      return null;
    } finally {
      if (reqId === listReqId) listLoading.value = false;
    }
  }

  /* ---------- 网格缩略图 ----------
   * 方案: 后端读取时即时生成(不落盘), 前端只负责"换一张覆盖整屏图片的票据"再把地址塞进 <img>。
   * 一次目录 = 一次 POST(票据是批量的), 不逐张发票。
   * 用 remotePath 当 key: 换目录/刷新后旧地址自然对不上, 不需要手动失效。
   */
  const thumbUrls = ref<Record<string, string>>({});
  /** 已经换过票但生成失败的路径: 不再重试, 直接显示图标 */
  const thumbFailed = ref<Set<string>>(new Set());
  /** 一屏最多几十张, 分块避免 URL 过长 */
  const THUMB_TICKET_CHUNK = 30;
  const THUMB_WIDTH = 160; // 86px 显示宽, 2x DPR 也够清晰; 再大只是白传字节

  function dropThumb(path: string) {
    const next = { ...thumbUrls.value };
    delete next[path];
    thumbUrls.value = next;
    thumbFailed.value.add(path);
  }

  /** 给当前列表里的图片补缩略图地址(已有的跳过) */
  async function hydrateThumbs(list: SftpFileItem[]) {
    const pending = list
      .filter((item) => !item.directory && isImageFile(item))
      .map((item) => item.remotePath)
      .filter((path) => !thumbUrls.value[path] && !thumbFailed.value.has(path));
    if (!pending.length) return;
    if (viewMode.value !== 'grid') return; // 列表视图不显示缩略图, 不白换票
    const mount = mountName.value || undefined;
    for (let i = 0; i < pending.length; i += THUMB_TICKET_CHUNK) {
      const chunk = pending.slice(i, i + THUMB_TICKET_CHUNK);
      try {
        const ticket = await netFiles.thumbTicket(chunk);
        const next = { ...thumbUrls.value };
        for (const path of chunk) next[path] = netFiles.thumbUrl({ mount, path, ticket, width: THUMB_WIDTH });
        thumbUrls.value = next;
      } catch {
        // 换票失败(未登录/断网)就把这批标成失败, 别每渲染一次重试一遍
        for (const path of chunk) thumbFailed.value.add(path);
      }
    }
  }

  /** 还有没有下一页(服务端 total > 已列条数) */
  const hasMore = ref(false);
  const loadingMore = ref(false);

  /** 加载更多: 追加下一页, 再按当前排序规则整体重排 */
  async function loadMore() {
    if (!hasMore.value || loadingMore.value) return;
    loadingMore.value = true;
    const reqId = listReqId;
    try {
      const page = await netFiles.listFiles({
        mount: mountName.value || undefined,
        path: currentPath.value,
        page: Math.floor(items.value.length / PAGE_SIZE) + 1,
        pageSize: PAGE_SIZE,
      });
      if (reqId !== listReqId) return;
      items.value = sortForDir([...items.value, ...(page.items ?? [])], currentPath.value);
      hasMore.value = !!page.hasMore;
      void hydrateThumbs(items.value);
    } catch (error) {
      message.error((error as Error).message || '加载更多失败');
    } finally {
      loadingMore.value = false;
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

  /** 双击不可编辑的文件时, 明确告诉用户「打不开编辑器」而不是静默无反应 */
  const NON_EDITABLE_LABELS: Record<string, string> = {
    doc: 'Word 文档', docx: 'Word 文档', rtf: 'RTF 文档',
    xls: 'Excel 表格', xlsx: 'Excel 表格', ppt: 'PowerPoint 演示文稿', pptx: 'PowerPoint 演示文稿',
    pdf: 'PDF 文件',
    zip: '压缩包', rar: '压缩包', '7z': '压缩包', tar: '压缩包', gz: '压缩包',
    exe: '可执行程序', dll: '动态库', so: '动态库',
    mp3: '音频文件', mp4: '视频文件', mov: '视频文件', avi: '视频文件',
    psd: 'PSD 文件', ai: 'Illustrator 文件', dwg: 'CAD 图纸',
  };

  function nonEditableLabel(item: SftpFileItem) {
    return NON_EDITABLE_LABELS[extensionOf(item)] || '该二进制/未知类型文件';
  }

  /** 「该文件不支持在线编辑」那个提示框: 记下来, Enter 要等同点「知道了」 */
  let notEditableDialog: DialogReactive | null = null;

  /** 关掉提示框并退回目录列表（Enter / 知道了 / 右上角 ✕ 都是这条路） */
  function dismissNotEditable() {
    const current = notEditableDialog;
    notEditableDialog = null;
    current?.destroy();
    doCloseOpened();
  }

  function notifyNotEditable(item: SftpFileItem) {
    notEditableDialog = dialog.warning({
      title: '该文件不支持在线编辑',
      content: `「${item.fileName}」是${nonEditableLabel(item)}, 无法在编辑器中打开。可以下载后用本地应用编辑。`,
      positiveText: '下载',
      negativeText: '知道了',
      // 知道了 / 右上角关闭 / 点下载: 都回到文件列表, 不把右侧留在「不支持预览」的提示页
      onNegativeClick: () => {
        notEditableDialog = null;
        doCloseOpened();
      },
      onClose: () => {
        notEditableDialog = null;
        doCloseOpened();
      },
      onPositiveClick: () => {
        notEditableDialog = null;
        downloadOne(item);
      },
      // 兜底: 不管用哪种方式消失(✕ / Esc / 遮罩), 都清掉引用, 否则 Enter 会被一直吃掉
      onAfterLeave: () => {
        notEditableDialog = null;
      },
    });
  }

  async function openFile(item: SftpFileItem) {
    const reqId = ++fileReqId;
    opened.value = item;
    previewTruncated.value = false;
    textContent.value = '';
    textOriginal.value = '';

    if (isImageFile(item)) {
      // 图片一律弹全屏预览器: 窄容器里等比缩放永远不如满屏看得清
      opened.value = null;
      openedKind.value = 'other';
      openPreview(item);
      return;
    }

    if (isPdfFile(item)) {
      // PDF: 右侧不留「不支持预览」页, 直接在弹窗里看（关掉弹窗回到列表, 与图片一致）
      opened.value = null;
      openedKind.value = 'other';
      void openPdf(item);
      return;
    }

    if (isVideoFile(item)) {
      // 视频: 同样在弹窗里播, 有切片播切片(秒开), 没有就播原片
      opened.value = null;
      openedKind.value = 'other';
      void openVideo(item);
      return;
    }

    if (!isTextFile(item)) {
      // 不可编辑: 右侧保留文件信息(可下载), 同时弹窗说清楚原因
      openedKind.value = 'other';
      notifyNotEditable(item);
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
      if (reqId !== fileReqId) return; // 又点了别的文件, 这份结果不要了
      textContent.value = result.text ?? '';
      textOriginal.value = textContent.value;
      hadTrailingNewline.value = /\n$/.test(textContent.value);
      previewTruncated.value = !!result.truncated;
      // md/html 优先用富文本看排版; 代码/配置/日志(.java/.txt/...)只能纯文本, 否则保存会吃掉缩进
      editorMode.value = richCapable.value ? 'rich' : 'plain';
      if (editorMode.value === 'rich') {
        await syncRichFromText();
      } else {
        richValue.value = '';
      }
      // 文本文件统一在大窗口里编辑（默认占页面 95%, 可拖拽角落改变大小）
      resetEditorBox();
      editorVisible.value = true;
    } catch (error) {
      if (reqId !== fileReqId) return;
      openedKind.value = 'other';
      message.error((error as Error).message || '读取文件失败');
    } finally {
      listLoading.value = false;
    }
  }

  /* ---------- PDF 预览弹窗（iframe 内嵌浏览器自带阅读器） ---------- */

  /** 双击 .pdf: 换票据拿到 inline 地址, 交给 iframe 渲染 */
  async function openPdf(item: SftpFileItem) {
    pdfItem.value = item;
    pdfUrl.value = '';
    pdfError.value = '';
    pdfLoading.value = true;
    resetPdfBox();
    pdfVisible.value = true;
    try {
      // inline=1: 后端回 Content-Disposition: inline + 按扩展名给 Content-Type,
      // 否则 iframe 会把这个地址当下载, 窗口里只剩一片白
      const url = await netFiles.signedFileUrl({
        mount: mountName.value || undefined,
        path: item.remotePath,
        inline: true,
      });
      pdfUrl.value = url;
    } catch (error) {
      pdfError.value = (error as Error).message || 'PDF 打开失败';
    } finally {
      pdfLoading.value = false;
    }
  }

  function closePdf() {
    pdfVisible.value = false;
    pdfUrl.value = '';
    pdfError.value = '';
  }

  /* ---------- 视频播放弹窗（双击视频: 先探切片, 有就 HLS, 没有回退原片） ---------- */

  /** 切片缓存按账号分目录, 文件路径第一段就是账号（/garlam/media/a.mp4 → garlam） */
  function ownerOfPath(path: string) {
    const first = path.replace(/^\/+/, '').split('/')[0];
    return first || account.value;
  }

  function destroyVideoHls() {
    videoHls?.destroy();
    videoHls = null;
  }

  /** 把地址交给 <video>: 切片走 hls.js(与 Media 播放页同一套), 原片直接给 src */
  function attachVideo(url: string, mode: 'hls' | 'raw') {
    const el = videoEl.value;
    if (!el) return;
    destroyVideoHls();
    videoMode.value = mode;
    el.removeAttribute('src');
    if (mode === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: false });
        hls.loadSource(url);
        hls.attachMedia(el);
        hls.on(Hls.Events.ERROR, (_event, data) => {
          // 清单/分片失效(缓存被清)直接退回原片, 比黑屏报错有用
          if (data.fatal) {
            destroyVideoHls();
            void playRawVideo();
          }
        });
        videoHls = hls;
      } else if (el.canPlayType('application/vnd.apple.mpegurl')) {
        el.src = url;
      } else {
        videoError.value = '当前浏览器不支持 HLS';
        return;
      }
    } else {
      el.src = url;
    }
    // 自动播放被浏览器拦掉不算错误, 用户点一下播放就行
    void el.play().catch(() => {});
  }

  /** 原片直连: 大文件要等浏览器缓冲, 只在没切片/切片失效时走这条路 */
  async function playRawVideo() {
    const item = videoItem.value;
    if (!item) return;
    try {
      const url = await netFiles.signedFileUrl({
        mount: mountName.value || undefined,
        path: item.remotePath,
        inline: true,
      });
      if (!videoVisible.value) return;
      attachVideo(url, 'raw');
    } catch (error) {
      videoError.value = (error as Error).message || '视频打开失败';
    } finally {
      videoLoading.value = false;
    }
  }

  async function openVideo(item: SftpFileItem) {
    videoItem.value = item;
    videoError.value = '';
    videoLoading.value = true;
    videoMode.value = 'raw';
    resetVideoBox();
    videoVisible.value = true;
    // 弹窗内容渲染出来才有 <video> 元素, 拿不到就没法 attach
    await nextTick();
    // 先问一次切片: HLS 是几百 KB 的清单 + 小分片, 比拉整个原片快一个量级
    try {
      const owner = ownerOfPath(item.remotePath);
      const status = await mediaFragmentStatus(item.fileName, owner);
      if (!videoVisible.value) return;
      if (status.ready) {
        attachVideo(
          mediaPlaylistUrl(status.owner || owner, mediaUuid(item.fileName), userStore.getToken),
          'hls'
        );
        videoLoading.value = false;
        return;
      }
    } catch {
      // 探测失败(无权限/网络)一律当没有切片, 回退原片, 不要在这里拦用户
    }
    await playRawVideo();
  }

  function closeVideo() {
    destroyVideoHls();
    const el = videoEl.value;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    videoVisible.value = false;
    videoError.value = '';
    videoLoading.value = false;
  }

  /* ---------- 图片全屏预览（细节在 hooks/useImagePreview） ---------- */
  const {
    previewShow,
    previewSrc,
    previewLoading,
    previewList,
    openPreview,
    previewStep,
    renderPreviewToolbar,
  } = useImagePreview({
      mount: () => mountName.value,
      items,
      isImage: isImageFile,
      selectedPaths,
      onDeleted: (item) => {
        if (opened.value && opened.value.remotePath === item.remotePath) doCloseOpened();
      },
      afterDelete: () => refreshAfterChange(currentPath.value),
    });

  function closeOpened() {
    if (dirty.value) {
      dialog.warning({
        title: '有未保存的修改',
        content: '关闭会丢掉当前编辑内容, 确定吗？',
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
      // 富文本编辑纯文本时会把结尾换行带出来, 按原文件的口径还回去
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
   *  同名冲突对话框: 覆盖 / 保留两者 / 跳过
   *  （后端的 move/rename 现在遇到同名会报冲突, 不再静默覆盖）
   * ============================================================ */

  type ConflictItem = { path: string; target: string; name: string };
  const conflictVisible = ref(false);
  const conflictTitle = ref('');
  const conflictItems = ref<ConflictItem[]>([]);
  let conflictApply: ((choice: 'overwrite' | 'keepBoth' | 'skip') => Promise<void>) | null = null;

  function askConflict(title: string, items: ConflictItem[], apply: (choice: 'overwrite' | 'keepBoth' | 'skip') => Promise<void>) {
    conflictTitle.value = title;
    conflictItems.value = items;
    conflictApply = apply;
    conflictVisible.value = true;
  }

  function chooseConflict(choice: 'overwrite' | 'keepBoth' | 'skip') {
    conflictVisible.value = false;
    const apply = conflictApply;
    conflictApply = null;
    if (apply) void apply(choice);
  }

  /* ============================================================
   *  选择
   * ============================================================ */

  function handleRowClick(item: SftpFileItem, event?: MouseEvent) {
    // 刚做完指针拖拽: 这次 click 是拖拽的尾巴, 不能说成是“选中/进入目录”
    if (Date.now() < suppressClickUntil) {
      event?.preventDefault();
      event?.stopPropagation();
      return;
    }
    activePanel.value = 'list';
    activePath.value = item.remotePath;
    const ctrl = !!(event?.ctrlKey || event?.metaKey);
    const shift = !!event?.shiftKey;

    // Ctrl/Cmd+点击: 加选/减选（不需要先勾"多选"）
    if (ctrl) {
      toggleSelect(item, !selectedPaths.value.includes(item.remotePath));
      return;
    }

    // Shift+点击: 从锚点到当前项整段选中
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
    // 勾了"多选"时保持原来的复选框语义: 再点一下取消
    if (multiMode.value) {
      toggleSelect(item, !selectedPaths.value.includes(item.remotePath));
      return;
    }
    selectedPaths.value = [item.remotePath];
  }

  function handleRowDblClick(item: SftpFileItem) {
    // 双击行(含文件名)统一打开: 目录 → 进去; 文本文件 → 95% 大编辑器; 图片 → 预览; 其它 → 提示不能编辑
    // 重命名不再占用双击, 走右键菜单 / F2
    openEntry(item);
  }

  /** 关掉编辑大窗口（有未保存修改先问一句） */
  function closeEditor() {
    if (dirty.value) {
      dialog.warning({
        title: '有未保存的修改',
        content: '关闭会丢掉当前编辑内容, 确定吗？',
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

  function showContextMenu(event: MouseEvent, target: SftpFileItem | null, dirPath: string, blank = false) {
    contextMenu.x = event.clientX;
    contextMenu.y = event.clientY;
    contextMenu.target = target;
    contextMenu.dirPath = dirPath;
    contextMenu.blank = blank;
    contextMenu.show = true;
  }

  /** 在树区域空白处右键: 操作对象是根目录 */
  function openRootContextMenu(event: MouseEvent) {
    if (busyLabel.value) return;
    showContextMenu(event, null, rootPath.value);
  }

  /**
   * 工作区(列表/网格)空白处右键: 给文件管理器惯用的那套功能(新建 / 粘贴 / 全选 / 刷新 / 上一级),
   * 而不是浏览器自己的右键菜单。回收站里的空白右键没有这些语义, 只挡掉浏览器菜单。
   */
  function openBlankContextMenu(event: MouseEvent) {
    if (busyLabel.value) return;
    if (trashMode.value) return;
    activePanel.value = 'list';
    showContextMenu(event, null, currentPath.value, true);
  }

  /** 在内容行右键: 菜单作用对象是这一行（已多选则整组生效） */
  function openEntryContextMenu(event: MouseEvent, item: SftpFileItem) {
    if (busyLabel.value) return;
    activePanel.value = 'list';
    if (!selectedPaths.value.includes(item.remotePath)) {
      selectedPaths.value = [item.remotePath];
      activePath.value = item.remotePath;
    }
    showContextMenu(event, item, item.directory ? item.remotePath : currentPath.value);
  }

  const contextOptions = computed(() => {
    const target = contextMenu.target;
    // 账号根下三个系统默认目录: 不能重命名、不能剪切移动(改了名下次进页面还会重建一个), 但复制是允许的
    const locked = !!target && isProtectedDir(target.remotePath);
    // 空白处右键: 只放"作用于当前目录"的常用功能, 不针对某个条目
    if (contextMenu.blank) {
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
        { type: 'divider', key: 'd0' },
        { label: '全选', key: 'selectall', disabled: !items.value.length },
        { label: '刷新', key: 'refresh' },
        { label: '上一级', key: 'up', disabled: !canGoUp.value },
        { type: 'divider', key: 'd1' },
        { label: '恢复默认列顺序', key: 'resetorder' },
        { label: '恢复默认列宽', key: 'resetwidth' },
      ];
    }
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
      { label: '重命名', key: 'rename', disabled: !target || locked },
      { label: '剪切', key: 'cut', disabled: !target || locked },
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
    // 空白处菜单里那些"作用于当前目录"的项
    if (key === 'selectall') {
      multiMode.value = true;
      selectAll();
      return;
    }
    if (key === 'refresh') {
      await refreshAll();
      return;
    }
    if (key === 'up') {
      goUp();
      return;
    }
    if (key === 'resetorder' || key === 'resetwidth') {
      handleHeadMenuSelect(key === 'resetorder' ? 'reset-order' : 'reset-width');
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

  /** 当前生效的选中集合: 看最近操作的是树还是列表 */
  function selectionPaths(): string[] {
    if (activePanel.value === 'tree') {
      return selectedKeys.value.filter((key) => key !== rootPath.value);
    }
    return [...selectedPaths.value];
  }

  /** 右键某个条目时, 如果它已在选中集合里就批量作用于整组, 否则只作用于它自己 */
  function targetPaths(target: SftpFileItem) {
    const sel = selectionPaths();
    if (sel.length > 1 && sel.includes(target.remotePath)) return sel;
    return [target.remotePath];
  }

  /* ---------- 工具条上的剪切 / 复制 / 粘贴 / 重命名(和右键菜单同一套逻辑) ---------- */

  /** 选中的全是系统默认目录(账号根下的 gallery/media/documents): 重命名与剪切都要挡掉, 复制仍允许 */
  const selectedAllProtected = computed(
    () => selectedPaths.value.length > 0 && selectedPaths.value.every((path) => isProtectedDir(path)),
  );

  /** 工具条只认列表里勾选的行, 右键那套还会看左树, 两处语义分开更直观 */
  function toolbarToClipboard(mode: 'cut' | 'copy') {
    let paths = [...selectedPaths.value];
    if (!paths.length) return;
    if (mode === 'cut') {
      // 系统默认目录不能剪切: 混选时只搬普通项, 明确告诉用户哪些被留下
      const locked = paths.filter((path) => isProtectedDir(path));
      if (locked.length) {
        message.warning(`${PROTECTED_DIR_NAMES.join(' / ')} 是系统默认目录, 不能剪切`);
        paths = paths.filter((path) => !isProtectedDir(path));
        if (!paths.length) return;
      }
    }
    clipboard.value = { mode, paths };
    message.info(mode === 'cut' ? `已剪切 ${paths.length} 项` : `已复制 ${paths.length} 项`);
  }

  async function toolbarPaste() {
    if (!clipboard.value) return;
    await pasteInto(currentPath.value);
  }

  /** 重命名一次只能一个, 且系统默认目录不能改名: 多选时按钮是禁用的, 这里再兜一层 */
  function toolbarRename() {
    const paths = selectedPaths.value;
    if (paths.length !== 1) return;
    if (isProtectedDir(paths[0])) {
      message.warning(`${PROTECTED_DIR_NAMES.join(' / ')} 是系统默认目录, 不能重命名`);
      return;
    }
    const item = items.value.find((entry) => entry.remotePath === paths[0]);
    if (!item) return;
    openForm('rename', item);
  }

  async function pasteInto(dir: string, options?: { overwrite?: boolean; keepBoth?: boolean }) {
    const board = clipboard.value;
    if (!board) return;
    // 粘贴到源文件/目录自己所在的目录: 复制→自动加 _1.._9999 后缀留两份(和同名文件的处理完全一致);
    // 剪切→本来就搬不进去, 直接提示, 不跑一趟无效请求
    const sameDir = board.paths.every((path) => parentOf(path) === dir);
    if (board.mode === 'cut' && sameDir) {
      message.info('已经在这个目录里了');
      return;
    }
    const autoKeepBoth = board.mode === 'copy' && sameDir;
    const run = async (opts: { overwrite?: boolean; keepBoth?: boolean }) => {
      const params = {
        mount: mountName.value || undefined,
        sources: board.paths,
        targetDir: dir,
        ...opts,
      };
      return board.mode === 'copy' ? netFiles.copyItems(params) : netFiles.moveItems(params);
    };
    const report = async (result: { copied?: number; moved?: number; failed?: { message: string }[] }, mode: 'copy' | 'cut') => {
      const done = result.copied ?? result.moved ?? 0;
      const verb = mode === 'copy' ? '粘贴' : '移动';
      if (result.failed?.length) {
        message.warning(`${done} 项成功, ${result.failed.length} 项失败: ${result.failed[0].message}`);
      } else if (done) {
        message.success(`已${verb} ${done} 项`);
      }
      if (mode === 'cut') clipboard.value = null;
      // 目标目录就是当前目录时只刷一次（两次调用会重复同一条 list）
      await refreshAfterChange(dir);
      if (dir !== currentPath.value) await refreshAfterChange(currentPath.value);
    };
    // 大目录粘贴/移动在后端是多线程搬运, 全程盖忙碌遮罩, 期间整页点不动
    const busyVerb = board.mode === 'copy' ? '粘贴' : '移动';
    try {
      const result = await withBusy(`正在${busyVerb} ${board.paths.length} 项…`, () =>
        run(options ?? (autoKeepBoth ? { keepBoth: true } : {})),
      );
      await report(result, board.mode);
      if (autoKeepBoth && (result.copied ?? 0) > 0) {
        message.info('同一个目录内复制, 同名项已自动加 _1.._9999 后缀');
      }
      if (result.conflicts?.length) {
        askConflict(
          board.mode === 'copy' ? '粘贴时发现同名文件' : '移动时发现同名文件',
          result.conflicts,
          async (choice) => {
            if (choice === 'skip') {
              message.info('已跳过同名项');
              return;
            }
            const retry = await withBusy(`正在${busyVerb} ${board.paths.length} 项…`, () =>
              run({ overwrite: choice === 'overwrite', keepBoth: choice === 'keepBoth' }),
            );
            await report(retry, board.mode);
          },
        );
      }
    } catch (error) {
      message.error((error as Error).message || `${busyVerb}失败`);
    }
  }

  /* ============================================================
   *  左右分栏: 拖动中间的分隔条调整树的宽度（宽度记在 localStorage）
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
    // 右边至少留 360, 避免列表被挤到没地方
    const max = Math.max(min + 80, total - 360);
    return Math.min(Math.max(width, min), max);
  }

  /**
   * pointerdown 是主路径, 同时挂 mouse 事件兜底（个别环境/自动化只派发 mouse）。
   * pointerdown 之后浏览器还会补一个 mousedown, 用 shouldIgnoreGesture 去重。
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

  const onWindowResize = () => {
    leftWidth.value = clampLeftWidth(leftWidth.value);
  };
  window.addEventListener('resize', onWindowResize);

  /* ============================================================
   *  指针拖拽（树 / 列表都用）: cursor 跟随 + 落到文件夹上 = 移动
   *  原生 HTML5 DnD 在 naive 树节点上被组件内部的 preventDefault 拦掉, 
   *  所以这里用 pointerdown/move/up 自己做一套, 鼠标和触控板都能用。
   * ============================================================ */

  const pointerDrag = ref<{ paths: string[]; x: number; y: number } | null>(null);
  let dropHoverEl: HTMLElement | null = null;
  let suppressClickUntil = 0;

  function clearDropHover() {
    dropHoverEl?.classList.remove('is-drop-hover');
    dropHoverEl = null;
  }

  /** 从坐标找到可放置的目录: 树节点 / 内容行 / 树空白(根) / 列表空白(当前目录) */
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
        // 拖拽结束后紧跟的那次 click 要吃掉, 否则会触发“进入目录 / 选中”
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
   *  拖拽: 把内容行拖到树上的目录 = 剪切 + 粘贴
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
  /**
   * 左树区域的拖放（兜底层）。原生 HTML5 DnD 在 naive 树节点里会被组件内部的
   * preventDefault 拦掉, 所以这里不依赖节点的 drop 事件, 而是按落点坐标反查目录
   * （dropTargetAt）, 保证"松手在哪个目录上就传到哪个目录"一定生效。
   */
  function handleTreeAreaDragOver(event: DragEvent) {
    if (!hasFiles(event)) return;
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    const dir = dropTargetAt(event.clientX, event.clientY);
    osDropDir.value = dir;
    const el = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
    const nodeEl = (el?.closest('.n-tree-node') ?? null) as HTMLElement | null;
    const host = dir && nodeEl ? nodeEl : null;
    if (host !== dropHoverEl) {
      clearDropHover();
      dropHoverEl = host;
      dropHoverEl?.classList.add('is-drop-hover');
    }
  }

  function handleTreeAreaDragLeave(event: DragEvent) {
    if (!hasFiles(event)) return;
    const to = event.relatedTarget as Node | null;
    const self = event.currentTarget as HTMLElement | null;
    if (to && self && self.contains(to)) return;
    osDropDir.value = null;
    clearDropHover();
  }

  function handleTreeAreaDrop(event: DragEvent) {
    // 内部拖拽（树里把文件拖到目录上）= 移动
    if (!hasFiles(event)) {
      void dropInto(rootPath.value);
      return;
    }
    // 系统文件拖进来 = 上传到落点目录
    const files = Array.from(event.dataTransfer?.files ?? []);
    const dir = dropTargetAt(event.clientX, event.clientY) || currentPath.value || rootPath.value;
    osDragOver.value = false;
    osDragDepth = 0;
    osDropDir.value = null;
    clearDropHover();
    if (files.length && dir) void uploadFilesTo(dir, files);
  }

  /** 内容区里把行拖到某个文件夹行上 = 移动到那个文件夹 */
  function handleRowDragOver(event: DragEvent, item: SftpFileItem) {
    // 系统文件拖进来: 落在目录行上就传到那个目录, 落在文件行上就传到当前目录
    if (hasFiles(event)) {
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      osDropDir.value = item.directory ? item.remotePath : null;
      osDragOver.value = true;
      return;
    }
    if (!item.directory) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  function handleRowDrop(event: DragEvent, item: SftpFileItem) {
    if (hasFiles(event)) {
      const files = Array.from(event.dataTransfer?.files ?? []);
      event.preventDefault();
      event.stopPropagation();
      osDragOver.value = false;
      osDragDepth = 0;
      osDropDir.value = null;
      // 松开时鼠标在哪个目录行上就传到哪个目录 —— 这才是 SFTP 客户端的行为
      const dir = item.directory ? item.remotePath : currentPath.value;
      if (files.length && dir) void uploadFilesTo(dir, files);
      return;
    }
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
    const run = (opts: { overwrite?: boolean; keepBoth?: boolean }) =>
      netFiles.moveItems({
        mount: mountName.value || undefined,
        sources: paths,
        targetDir: dir,
        ...opts,
      });
    const report = async (result: { moved?: number; failed?: { message: string }[] }) => {
      const done = result.moved ?? 0;
      if (result.failed?.length) {
        message.warning(`${done} 项成功, ${result.failed.length} 项失败: ${result.failed[0].message}`);
      } else if (done) {
        message.success(`已移动 ${done} 项到 ${dir}`);
      }
      // 目标目录就是当前目录时只刷一次（两次调用会重复同一条 list）
      await refreshAfterChange(dir);
      if (dir !== currentPath.value) await refreshAfterChange(currentPath.value);
    };
    try {
      const result = await run({});
      await report(result);
      if (result.conflicts?.length) {
        askConflict('拖拽移动时发现同名文件', result.conflicts, async (choice) => {
          if (choice === 'skip') {
            message.info('已跳过同名项');
            return;
          }
          await report(await run({ overwrite: choice === 'overwrite', keepBoth: choice === 'keepBoth' }));
        });
      }
    } catch (error) {
      message.error((error as Error).message || '移动失败');
    } finally {
      dragging.value = null;
    }
  }

  /* ============================================================
   *  删除 / 下载 / 属性
   * ============================================================ */

  /**
   * 删除: 默认"移入回收站"(可还原), 按住 Shift 才是彻底删除。
   * 和后端一致 —— 以前是直接 rm, 手滑就没救了。
   */
  /* 账号根下这几个目录由后端每次进页面预建, 属于"系统默认目录", 删除/改名都被后端拒绝, 前端先拦一道给明确提示 */
  const PROTECTED_DIR_NAMES = ['gallery', 'media', 'documents'];

  function isProtectedDir(path: string) {
    if (!rootPath.value || parentOf(path) !== rootPath.value) return false;
    return PROTECTED_DIR_NAMES.includes(path.split('/').pop() || '');
  }

  function confirmDelete(paths: string[], permanent = false) {
    const deletable = paths.filter((path) => !isProtectedDir(path));
    if (deletable.length !== paths.length) {
      message.warning(`${PROTECTED_DIR_NAMES.join(' / ')} 是系统默认目录, 不能删除`);
    }
    if (!deletable.length) return;
    const label = deletable.length === 1 ? deletable[0].split('/').pop() : `${deletable.length} 项`;
    dialog[permanent ? 'error' : 'warning']({
      title: permanent ? '彻底删除' : '移入回收站',
      content: permanent
        ? `「${label}」将被直接删除, 不会进回收站, 无法撤销。确定吗？`
        : `「${label}」将移入回收站, 可在回收站里还原。`,
      positiveText: permanent ? '彻底删除' : '移入回收站',
      negativeText: '取消',
      onPositiveClick: async () =>
        // 目录里可能有几百个对象, 后端并发搬运期间整页盖遮罩, 避免再进行第二笔操作
        withBusy(permanent ? `正在彻底删除 ${deletable.length} 项…` : `正在移入回收站 ${deletable.length} 项…`, async () => {
          try {
            const result = await netFiles.deletePaths({
              mount: mountName.value || undefined,
              paths: deletable,
              permanent,
            });
            if (result.failed?.length) {
              message.error(`${result.failed.length} 项删除失败: ${result.failed[0].message}`);
            } else {
              message.success(
                permanent ? `已彻底删除 ${result.deleted} 项` : `已移入回收站 ${result.deleted} 项`,
              );
            }
            if (opened.value && deletable.includes(opened.value.remotePath)) doCloseOpened();
            selectedPaths.value = selectedPaths.value.filter((path) => !deletable.includes(path));
            // 删除项所在目录与当前目录常常是同一个, 别连刷两遍
            const dir = parentOf(deletable[0]);
            await refreshAfterChange(dir);
            if (dir !== currentPath.value) await refreshAfterChange(currentPath.value);
          } catch (error) {
            message.error((error as Error).message || '删除失败');
          }
        }),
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
    // 单个文件走 /download(带 Range), 其余(目录/多选)走 /downloadZip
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

  /**
   * 变更（新建/删除/上传/改名）后刷新左侧树与右侧列表。
   * 关键点: 树节点要刷的目录如果就是右侧刚列过的当前目录, 直接复用那一份结果, 
   * 否则同一个目录会被连列两次甚至更多（删除一次曾经打 4 次 /rest/net/files/list）。
   */
  async function refreshAfterChange(dir: string) {
    if (dir === currentPath.value) {
      const page = await loadDirectory(currentPath.value);
      if (page) {
        applyTreeChildren(dir, page.items ?? []);
        return;
      }
      // 列表被后来的请求顶掉（用户已经切目录）, 树还是得自己刷一次
      await refreshTreeNode(dir);
      return;
    }
    await refreshTreeNode(dir);
    // 改名的场景: 原路径的父目录也要刷新
    if (parentOf(dir) === currentPath.value) {
      await loadDirectory(currentPath.value);
    }
  }

  /** 把一份已经拿到的目录列表写进树（不再发请求）；树里没有对应节点就跳过 */
  function applyTreeChildren(dirPath: string, list: SftpFileItem[]) {
    if (dirPath === rootPath.value) {
      treeData.value = sortForDir(list, dirPath).map(toTreeNode);
      return;
    }
    const node = findTreeNode(dirPath);
    if (node) node.children = sortForDir(list, dirPath).map(toTreeNode);
  }

  /** 刷新按钮: 左边树 + 右边当前目录一起刷（之前只有左边刷） */
  async function refreshAll() {
    // 回收站视图: 只重读回收站, 不碰目录树
    if (trashMode.value) {
      await loadTrash();
      return;
    }
    if (!rootReady.value) return;
    await Promise.all([reloadTree(), loadDirectory(currentPath.value)]);
  }

  /** 表头复位: 列顺序回到默认(名称/Type/Size/Update date), 排序回到按名称升序 */
  function resetHeadToDefault() {
    colOrder.value = [...DEFAULT_COL_ORDER];
    localStorage.removeItem(COL_ORDER_KEY);
    sortKey.value = 'name';
    sortAsc.value = true;
    localStorage.removeItem(SORT_KEY);
    applySort();
  }

  /** 工具条的刷新: 刷数据的同时把表头复位(用户要的「刷新即回默认」) */
  async function handleRefreshClick() {
    resetHeadToDefault();
    await refreshAll();
  }

  /* ============================================================
   *  表单: 新建文件夹 / 新建文件 / 重命名
   * ============================================================ */

  let formDir = '/';

  function openForm(mode: FormMode, target?: SftpFileItem | null, dir?: string) {
    if (mode === 'rename') {
      if (!target) return;
      if (isProtectedDir(target.remotePath)) {
        message.warning(`${PROTECTED_DIR_NAMES.join(' / ')} 是系统默认目录, 不能重命名`);
        return;
      }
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

  /**
   * 重命名: 目标已存在时后端自动改名成 name_1.ext, 这里把实际名字告诉用户;
   * 极端情况(9999 个同名都用完)后端才仍返回 409, 那时再弹"覆盖/跳过".
   */
  async function doRename(from: string, to: string, opts?: { overwrite?: boolean; keepBoth?: boolean }): Promise<boolean> {
    try {
      const res = await netFiles.renamePath({
        mount: mountName.value || undefined,
        from,
        to,
        ...opts,
      });
      const actual = res?.path;
      if (actual && actual !== to) {
        message.info(`${to.split('/').pop() || to} 已存在, 已重命名为 ${actual.split('/').pop() || actual}`);
      }
      return true;
    } catch (error) {
      const text = (error as Error).message || '';
      if (!opts && /already exists|ALREADY_EXISTS|409/i.test(text)) {
        const name = to.split('/').pop() || to;
        // 让用户选; 选了"跳过"就是没改名, 返回 false 免得外面还报"已重命名"
        return await new Promise<boolean>((resolve) => {
          askConflict('重命名时发现同名文件', [{ path: from, target: to, name }], async (choice) => {
            if (choice === 'skip') {
              resolve(false);
              return;
            }
            try {
              resolve(await doRename(from, to, { overwrite: choice === 'overwrite', keepBoth: choice === 'keepBoth' }));
            } catch (retryError) {
              message.error((retryError as Error).message || '重命名失败');
              resolve(false);
            }
          });
        });
      }
      throw error;
    }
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
        const created = await netFiles.makeDirectory({ mount: mountName.value || undefined, path });
        const actual = created?.path?.split('/').pop();
        if (actual && actual !== name) message.info(`${name} 已存在, 已创建为 ${actual}`);
        else message.success('已创建文件夹');
      } else if (formMode.value === 'file') {
        const path = joinPath(formDir, name);
        const created = await netFiles.createFile({ mount: mountName.value || undefined, path, content: '' });
        if (created?.fileName && created.fileName !== name) message.info(`${name} 已存在, 已创建为 ${created.fileName}`);
        else message.success('已创建文件');
      } else {
        const target = renameTarget.value;
        if (!target) return;
        const to = joinPath(parentOf(target.remotePath), name);
        if (to !== target.remotePath) {
          const renamed = await doRename(target.remotePath, to);
          if (!renamed) {
            formVisible.value = false;
            return;
          }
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
      // 上面若已因"父目录是当前目录"刷过右侧, 这里就不再重复
      if (dir !== currentPath.value && parentOf(dir) !== currentPath.value) await loadDirectory(currentPath.value);
    } catch (error) {
      message.error((error as Error).message || '操作失败');
    } finally {
      formSubmitting.value = false;
    }
  }

  /* ============================================================
   *  上传: 系统文件选择框 / 系统拖入 + 多文件 + 大文件切片（走 /uploadChunk + /finishUpload）
   * ============================================================ */

  /** 一片多大: 4MB 在 SFTP/HTTP 上都比较稳, 太大容易在弱网里整片重传 */
  const CHUNK_SIZE = 4 * 1024 * 1024;
  /** 小于这个尺寸直接一次传, 省掉切片的 3 次往返 */
  const SINGLE_UPLOAD_LIMIT = 8 * 1024 * 1024;

  /** 「上传」按钮: 不弹自定义弹窗, 直接调系统文件选择框（支持多选）, 选完立刻开始传 */
  function pickFilesToUpload() {
    if (!rootReady.value || !currentPath.value) return;
    const dir = currentPath.value;
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      input.remove();
      if (files.length) void uploadFilesTo(dir, files);
    });
    // 用户点"取消"时 change 不触发, 这里只负责把临时 input 收掉
    input.addEventListener('cancel', () => input.remove());
    document.body.appendChild(input);
    input.click();
  }

  /**
   * 批量上传到指定目录（系统选择框和"拖进来"共用）。
   * 并发由 MAX_CONCURRENT_UPLOADS 控制, 进度用一个常驻 loading 提示汇总, 不占屏幕中间。
   */
  async function uploadFilesTo(dir: string, files: File[]) {
    if (!rootReady.value || !dir) return;
    const mount = mountName.value || undefined;
    const total = files.length;
    let settled = 0;
    let done = 0;
    let failed = 0;
    const label = total === 1 ? files[0].name : `${total} 个文件`;
    const tip = message.loading(`正在上传 ${label}…`, { duration: 0 });
    for (const file of files) {
      await acquireUploadSlot();
      try {
        await uploadOne(file, dir, mount);
        done += 1;
      } catch (error) {
        failed += 1;
        message.error(`${file.name}: ${(error as Error).message || '上传失败'}`);
      } finally {
        releaseUploadSlot();
        settled += 1;
        if (total > 1) tip.content = `正在上传 ${label}（${settled}/${total}）…`;
      }
    }
    tip.destroy();
    if (done) message.success(`已上传 ${done} 个文件到 ${dir}${failed ? `, ${failed} 个失败` : ''}`);
    else if (failed) message.error('上传失败');
    await refreshAfterChange(dir);
    if (currentPath.value !== dir) await refreshAfterChange(currentPath.value);
  }

  /* ---- 上传并发闸门: 后端 SFTP 连接池默认只有 4 个 permit, 一次放十几个上传会互相打爆 ---- */
  const MAX_CONCURRENT_UPLOADS = 3;
  let activeUploads = 0;
  const uploadWaiters: (() => void)[] = [];

  async function acquireUploadSlot() {
    if (activeUploads < MAX_CONCURRENT_UPLOADS) {
      activeUploads += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      uploadWaiters.push(() => {
        activeUploads += 1;
        resolve();
      });
    });
  }

  function releaseUploadSlot() {
    activeUploads = Math.max(0, activeUploads - 1);
    const next = uploadWaiters.shift();
    if (next) next();
  }

  /**
   * 断点续传用的稳定 uploadId: 同一个文件(名字+大小+修改时间)重传时 id 不变,
   * 于是能接着上次已落盘的字节继续传, 而不用整份重来.
   */
  function stableUploadId(file: File) {
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) | 0;
    return `u${(hash >>> 0).toString(36)}`;
  }

  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  /** 单个切片失败重试: 网络抖一下不至于整份文件白传 */
  async function uploadChunkWithRetry(payload: Parameters<typeof netFiles.uploadChunk>[0], retries = 3) {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        await netFiles.uploadChunk(payload);
        return;
      } catch (error) {
        lastError = error;
        if (attempt === retries) break;
        await sleep(400 * (attempt + 1));
      }
    }
    throw lastError instanceof Error ? lastError : new Error('切片上传失败');
  }

  /**
   * 真正的上传实现(单文件): 小文件走整包, 大文件按 CHUNK_SIZE 切片 + 断点续传。
   * 中断(网络/超时/关页面)时保留已落盘的分片, 重传同名同大小文件会从断点继续。
   */
  /** 同名时后端会自动改名成 name_1.ext, 提示一句实际保存名, 免得用户以为文件丢了 */
  function notifyRenamed(original: string, saved?: string) {
    if (saved && saved !== original) message.info(`${original} 已存在, 已保存为 ${saved}`);
  }

  async function uploadOne(
    raw: File,
    dir: string,
    mount: string | undefined,
    onProgress?: (percent: number) => void,
  ) {
    try {
      if (raw.size <= SINGLE_UPLOAD_LIMIT) {
        onProgress?.(40);
        const saved = await netFiles.uploadFile(raw, { mount, path: dir });
        onProgress?.(100);
        notifyRenamed(raw.name, saved?.fileName);
        return;
      }
      const uploadId = stableUploadId(raw);
      const total = Math.ceil(raw.size / CHUNK_SIZE);
      // 先问一下远端已经收到多少字节(上次中断留下的临时文件), 从整片边界继续
      let received = 0;
      try {
        const stat = await netFiles.uploadStat({ mount, path: dir, fileName: raw.name, uploadId });
        received = stat.received ?? 0;
      } catch {
        received = 0;
      }
      const startIndex = Math.min(total - 1, Math.floor(received / CHUNK_SIZE));
      if (received > 0 && startIndex > 0) {
        message.info(`${raw.name} 继续上传（已完成 ${Math.round((received / raw.size) * 100)}%）`);
      }
      let sent = startIndex * CHUNK_SIZE;
      for (let index = startIndex; index < total; index += 1) {
        const start = index * CHUNK_SIZE;
        const blob = raw.slice(start, Math.min(raw.size, start + CHUNK_SIZE));
        await uploadChunkWithRetry({
          mount,
          path: dir,
          fileName: raw.name,
          uploadId,
          index,
          chunk: blob,
          onProgress: (loaded) => {
            onProgress?.(Math.min(99, Math.floor(((sent + loaded) / raw.size) * 100)));
          },
        });
        sent += blob.size;
      }
      const finished = await netFiles.finishUpload({ mount, path: dir, fileName: raw.name, uploadId, size: raw.size });
      onProgress?.(100);
      notifyRenamed(raw.name, finished?.fileName);
    } catch (error) {
      // 网络/超时之类: 保留已落盘的分片, 重新上传同一个文件会从断点继续(别删!)
      if (raw.size > SINGLE_UPLOAD_LIMIT) {
        message.warning(`${raw.name} 上传中断, 已保留进度, 重新上传同一文件可继续`);
      }
      throw error;
    }
  }

  /* ============================================================
   *  搜索（当前目录递归）/ 上一级 / 回收站 / 系统文件拖入
   * ============================================================ */

  const searchKeyword = ref('');
  const searchActive = ref(false);
  const searchLoading = ref(false);
  const searchResults = ref<SftpFileItem[]>([]);
  let searchReqId = 0;

  async function runSearch() {
    const keyword = searchKeyword.value.trim();
    if (!keyword) {
      clearSearch();
      return;
    }
    if (!rootReady.value) return;
    searchActive.value = true;
    searchLoading.value = true;
    const reqId = ++searchReqId;
    try {
      const list = await netFiles.searchFiles({
        mount: mountName.value || undefined,
        path: currentPath.value,
        keyword,
      });
      if (reqId !== searchReqId) return;
      searchResults.value = list ?? [];
      if (!searchResults.value.length) message.info('没有匹配的文件');
    } catch (error) {
      if (reqId !== searchReqId) return;
      message.error((error as Error).message || '搜索失败');
      searchResults.value = [];
    } finally {
      if (reqId === searchReqId) searchLoading.value = false;
    }
  }

  function clearSearch() {
    searchReqId += 1;
    searchActive.value = false;
    searchKeyword.value = '';
    searchResults.value = [];
  }

  /** 点搜索结果: 目录直接进, 文件打开所在目录并选中它 */
  async function jumpToHit(hit: SftpFileItem) {
    if (hit.directory) {
      clearSearch();
      await loadDirectory(hit.remotePath);
      return;
    }
    const dir = parentOf(hit.remotePath);
    clearSearch();
    await loadDirectory(dir);
    selectedPaths.value = [hit.remotePath];
    activePath.value = hit.remotePath;
    await openFile(hit);
  }

  const canGoUp = computed(() => !!rootPath.value && currentPath.value !== rootPath.value);
  function goUp() {
    if (trashMode.value) {
      closeTrash();
      return;
    }
    if (!canGoUp.value) return;
    void loadDirectory(parentOf(currentPath.value));
  }

  const TRASH_PAGE_SIZE = 200;

  /** 回收站当成工作区里的一个虚拟目录: true 时主区显示回收站列表, 路径仍是原来的 currentPath */
  const trashMode = ref(false);
  const trashLoading = ref(false);
  const trashLoadingMore = ref(false);
  const trashItems = ref<netFiles.TrashItem[]>([]);
  const trashTotal = ref(0);
  const trashHasMore = ref(false);
  const trashSelected = ref<string[]>([]);

  /** 打开/刷新回收站: 只拉第一页, 并清空勾选 */
  async function loadTrash() {
    trashLoading.value = true;
    trashSelected.value = [];
    try {
      const page = await netFiles.listTrash({
        mount: mountName.value || undefined,
        page: 1,
        pageSize: TRASH_PAGE_SIZE,
      });
      trashItems.value = page?.items ?? [];
      trashTotal.value = page?.total ?? 0;
      trashHasMore.value = !!page?.hasMore;
    } catch (error) {
      message.error((error as Error).message || '读取回收站失败');
    } finally {
      trashLoading.value = false;
    }
  }

  /** 追加下一页, 已勾选的 id 保留(只追加不重排) */
  async function loadMoreTrash() {
    if (!trashHasMore.value || trashLoadingMore.value) return;
    trashLoadingMore.value = true;
    try {
      const page = await netFiles.listTrash({
        mount: mountName.value || undefined,
        page: Math.floor(trashItems.value.length / TRASH_PAGE_SIZE) + 1,
        pageSize: TRASH_PAGE_SIZE,
      });
      trashItems.value = [...trashItems.value, ...(page?.items ?? [])];
      trashTotal.value = page?.total ?? trashTotal.value;
      trashHasMore.value = !!page?.hasMore;
    } catch (error) {
      message.error((error as Error).message || '加载更多失败');
    } finally {
      trashLoadingMore.value = false;
    }
  }

  function toggleTrashSelect(id: string, checked: boolean) {
    const set = new Set(trashSelected.value);
    if (checked) set.add(id);
    else set.delete(id);
    trashSelected.value = [...set];
  }

  /* 点行 = 选中这一行(单选, 清掉其它), 与资源管理器/目录列表里点行的习惯一致:
     不必先勾 checkbox, 工具条的「还原选中/删除选中」就能用。
     Ctrl/Cmd 点行 = 追加或取消这一行, 保留已勾的其它行。 */
  function selectTrashRow(id: string, event?: MouseEvent) {
    if (trashLoading.value) return;
    if (event && (event.ctrlKey || event.metaKey)) {
      toggleTrashSelect(id, !trashSelected.value.includes(id));
      return;
    }
    trashSelected.value = [id];
  }

  /** 回收站当前显示的条目: 按搜索词过滤(名称/原路径), 再按 header 的排序字段+方向排 */
  const trashViewItems = computed<netFiles.TrashItem[]>(() => {
    const kw = searchKeyword.value.trim().toLowerCase();
    const list = kw
      ? trashItems.value.filter(
          (item) => item.name.toLowerCase().includes(kw) || item.path.toLowerCase().includes(kw),
        )
      : [...trashItems.value];
    const dir = sortAsc.value ? 1 : -1;
    list.sort((a, b) => {
      if (sortKey.value === 'size') return (a.size - b.size) * dir;
      if (sortKey.value === 'modified') return (a.deletedAt - b.deletedAt) * dir;
      if (sortKey.value === 'type') return (Number(a.directory) - Number(b.directory)) * dir;
      return a.name.localeCompare(b.name) * dir;
    });
    return list;
  });

  const trashAllSelected = computed(
    () =>
      trashViewItems.value.length > 0 &&
      trashViewItems.value.every((item) => trashSelected.value.includes(item.id)),
  );

  function toggleTrashSelectAll(checked: boolean) {
    trashSelected.value = checked ? trashViewItems.value.map((item) => item.id) : [];
  }

  /** 进入回收站视图(工具栏按钮单击 / 左树条目双击)；离开时靠 closeTrash 回到原目录 */
  function openTrash() {
    if (trashMode.value) {
      void loadTrash();
      return;
    }
    trashMode.value = true;
    opened.value = null;
    clearSearch();
    multiMode.value = false;
    selectedPaths.value = [];
    void loadTrash();
  }

  /** 离开回收站, 回到进入前的目录; 还原可能改动了当前目录, 顺手刷一次列表 */
  function closeTrash() {
    if (!trashMode.value) return;
    trashMode.value = false;
    trashSelected.value = [];
    // 回收站里输入的搜索词只对回收站有意义, 回目录时清掉, 免得目录搜索框莫名带着关键字
    clearSearch();
    void loadDirectory(currentPath.value);
    // 从「用户 / 回收站」切回目录路径: 面包屑内容变长, 重新量一次折叠段数
    void measurePath();
  }

  async function restoreOne(item: { id: string }) {
    await restoreIds([item.id]);
  }

  /** 还原勾选的若干项(保留其余, 区别于"全部还原") */
  async function restoreSelected() {
    await restoreIds([...trashSelected.value]);
  }

  /** 全部还原: 批量操作先确认, 与清空回收站一致(避免误点把整个回收站倒回原处) */
  function restoreAll() {
    const ids = trashItems.value.map((item) => item.id);
    if (!ids.length || trashLoading.value) return;
    dialog.warning({
      title: '全部还原',
      content: `回收站里的 ${ids.length} 项会全部还原到各自原来的位置, 原位置已有同名文件的那几项会被跳过。确定吗？`,
      positiveText: '全部还原',
      negativeText: '取消',
      onPositiveClick: () => restoreIds(ids),
    });
  }

  /** 彻底删除勾选项(不可恢复), 与还原区分开 */
  function removeSelectedTrash() {
    const ids = [...trashSelected.value];
    if (!ids.length || trashLoading.value) return;
    dialog.error({
      title: '彻底删除',
      content: `选中的 ${ids.length} 项会被直接删除, 不会留在回收站, 无法恢复。确定吗？`,
      positiveText: '彻底删除',
      negativeText: '取消',
      onPositiveClick: async () =>
        withBusy(`正在彻底删除 ${ids.length} 项…`, async () => {
          trashLoading.value = true;
          try {
            const result = await netFiles.deleteTrashItems({ mount: mountName.value || undefined, ids });
            if (result.failed?.length) {
              message.warning(`${result.deleted} 项已删除, ${result.failed.length} 项失败`);
            } else {
              message.success(`已彻底删除 ${result.deleted} 项`);
            }
            await loadTrash();
          } catch (error) {
            message.error((error as Error).message || '删除失败');
          } finally {
            trashLoading.value = false;
          }
        }),
    });
  }

  async function restoreIds(ids: string[]) {
    if (!ids.length || trashLoading.value) return;
    await withBusy(`正在还原 ${ids.length} 项…`, async () => {
      trashLoading.value = true;
      try {
        const result = await netFiles.restoreTrash({ mount: mountName.value || undefined, ids });
        if (result.failed?.length) {
          message.warning(`${result.restored} 项还原成功, ${result.failed.length} 项失败`);
        } else {
          message.success(`已还原 ${result.restored} 项`);
        }
        if (result.conflicts?.length) message.warning(`${result.conflicts.length} 项因为原位置已有同名文件没还原`);
        await loadTrash();
        if (trashMode.value) {
          // 还在回收站里: 只静默刷一遍左树(还原可能让原目录多了条目), 不能切回目录视图
          await reloadTree();
        } else {
          // refreshAfterChange 已经连带刷了左侧树, 不用再 reloadTree（否则又多一条 list）
          await refreshAfterChange(currentPath.value);
        }
      } catch (error) {
        message.error((error as Error).message || '还原失败');
      } finally {
        trashLoading.value = false;
      }
    });
  }

  function emptyAll() {
    dialog.error({
      title: '清空回收站',
      content: '回收站里的内容会被彻底删除, 无法恢复。确定吗？',
      positiveText: '清空',
      negativeText: '取消',
      onPositiveClick: async () =>
        withBusy('正在清空回收站…', async () => {
          trashLoading.value = true;
          try {
            const result = await netFiles.emptyTrash({ mount: mountName.value || undefined });
            message.success(`已清空 ${result.removed} 项`);
            await loadTrash();
          } catch (error) {
            message.error((error as Error).message || '清空失败');
          } finally {
            trashLoading.value = false;
          }
        }),
    });
  }

  /* ---- 把系统里的文件直接拖进窗口上传 ---- */
  const osDragOver = ref(false);
  /** 系统文件悬停在哪个目录上(用于高亮, 也决定松开时的目标) */
  const osDropDir = ref<string | null>(null);
  let osDragDepth = 0;

  function hasFiles(event: DragEvent) {
    const types = event.dataTransfer?.types;
    return !!types && Array.prototype.includes.call(types, 'Files');
  }

  /** 兜底: 拖到页面任何地方都别让浏览器把文件当网页打开(那是以前最吓人的 bug) */
  function guardGlobalDrop(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.type === 'drop') {
      osDragOver.value = false;
      osDropDir.value = null;
    }
  }

  function onPaneDragEnter(event: DragEvent) {
    if (!hasFiles(event)) return;
    osDragDepth += 1;
    osDragOver.value = true;
  }

  function onPaneDragOver(event: DragEvent) {
    if (!hasFiles(event)) return;
    // 必须 preventDefault 才能收到 drop
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    // 走到这里说明不在目录行上(行上的 dragover 会 stopPropagation) → 目标是当前目录
    osDropDir.value = null;
  }

  function onPaneDragLeave(event: DragEvent) {
    if (!hasFiles(event)) return;
    osDragDepth = Math.max(0, osDragDepth - 1);
    if (!osDragDepth) {
      osDragOver.value = false;
      osDropDir.value = null;
    }
  }

  async function onPaneDrop(event: DragEvent) {
    const files = Array.from(event.dataTransfer?.files ?? []);
    osDragOver.value = false;
    osDragDepth = 0;
    osDropDir.value = null;
    if (!files.length) return;
    event.preventDefault();
    event.stopPropagation();
    // 回收站是虚拟目录, 拖进来的文件没有落点
    if (trashMode.value) return;
    if (!rootReady.value || !currentPath.value) return;
    await uploadFilesTo(currentPath.value, files);
  }

  /* ============================================================
   *  键盘快捷键（Ctrl+C/X/V、Delete、F2）
   * ============================================================ */

  /**
   * 左树方向键移动光标（循环）: 在最顶的文件上再按 ↑ 会落到底部最后一项, 到底再按 ↓ 回到顶部。
   * ← 折叠目录 / 退回父级, → 展开目录 / 进第一个子项, Enter 打开。
   */
  function moveTreeCursor(key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight') {
    const keys = flattenVisibleKeys();
    if (!keys.length) return;
    const currentKey = selectedKeys.value.length === 1 ? String(selectedKeys.value[0]) : '';
    const current = keys.indexOf(currentKey);
    const last = keys.length - 1;

    if (key === 'ArrowUp') {
      // 循环: 在第一位再按上 → 最后一位
      selectTreeKey(keys[current <= 0 ? last : current - 1]);
      return;
    }
    if (key === 'ArrowDown') {
      // 循环: 在最后一位再按下 → 第一位
      selectTreeKey(keys[current < 0 || current >= last ? 0 : current + 1]);
      return;
    }

    if (!currentKey) return;
    const item = findItemInTree(currentKey);
    const isDir = !!item?.directory;

    if (key === 'ArrowRight') {
      if (!isDir) return;
      if (!expandedKeys.value.includes(currentKey)) {
        // 收起状态: 先展开, 光标不动（和资源管理器一致）
        void expandNode(currentKey);
        return;
      }
      const children = findTreeNode(currentKey)?.children as TreeOption[] | undefined;
      if (children?.length) selectTreeKey(String(children[0].key));
      return;
    }

    // ArrowLeft: 已展开的目录先收起, 否则回到父级
    if (isDir && expandedKeys.value.includes(currentKey)) {
      expandedKeys.value = expandedKeys.value.filter((k) => k !== currentKey);
      return;
    }
    const parent = parentOf(currentKey);
    if (parent && parent !== currentKey && keys.includes(parent)) selectTreeKey(parent);
  }

  /** 选中树节点并把右工作区带过去（不自动展开子项, 避免方向键一路展开） */
  function selectTreeKey(key: string) {
    selectedKeys.value = [key];
    activePanel.value = 'tree';
    lastTreeAnchor.value = key;
    const item = findItemInTree(key);
    if (item) {
      if (item.directory) void loadDirectory(item.remotePath);
      else activePath.value = item.remotePath;
    } else if (key === rootPath.value) {
      void loadDirectory(rootPath.value);
    }
    const el = document.querySelector(
      `.tree-wrap [data-path="${CSS.escape(key)}"]`,
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  }

  function isTypingTarget(event: KeyboardEvent) {
    const el = event.target as HTMLElement | null;
    // window/document 上没有 tagName（合成事件 target 可能是 window）, 这里要挡一下
    if (!el || typeof el.tagName !== 'string') return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || el.isContentEditable;
  }

  /** 网格视图一行的列数(按第一个元素所在的 offsetTop 数同排元素), 列表视图恒为 1 */
  function currentGridColumns() {
    if (viewMode.value !== 'grid') return 1;
    const grid = document.querySelector('.files-grid');
    const first = grid?.firstElementChild as HTMLElement | null;
    if (!grid || !first) return 1;
    const top = first.offsetTop;
    let cols = 0;
    for (const child of Array.from(grid.children)) {
      if ((child as HTMLElement).offsetTop !== top) break;
      cols += 1;
    }
    return Math.max(1, cols);
  }

  /**
   * 方向键移动"当前选中项"(光标): 上下按行跳(网格)或按项跳(列表), 左右按项跳。
   * 移动的同时把选中集合同步成单选项——和资源管理器/其它文件管理器的手感一致。
   */
  function moveActiveCursor(key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight') {
    const list = items.value;
    if (!list.length) return;
    const current = list.findIndex((i) => i.remotePath === activePath.value);
    let next = current;
    if (current < 0) {
      // 还没有光标: 向下/向右落第一项, 向上/向左落最后一项
      next = key === 'ArrowUp' || key === 'ArrowLeft' ? list.length - 1 : 0;
    } else if (key === 'ArrowLeft') {
      next = current - 1;
    } else if (key === 'ArrowRight') {
      next = current + 1;
    } else {
      const step = currentGridColumns();
      next = key === 'ArrowUp' ? current - step : current + step;
    }
    next = Math.min(list.length - 1, Math.max(0, next));
    const item = list[next];
    activePanel.value = 'list';
    activePath.value = item.remotePath;
    lastAnchorPath.value = item.remotePath;
    if (!multiMode.value) selectedPaths.value = [item.remotePath];
    // 让光标那一项滚进可视区(只查右工作区, 免得命中左树里的同名节点)
    const el = document.querySelector(
      `.files-pane--main [data-path="${CSS.escape(item.remotePath)}"]`,
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  }

  function handleKeydown(event: KeyboardEvent) {
    // 批量操作(删除/粘贴/移动/还原/彻底删除)还在跑: 键盘一律不响应, 免得再发起第二笔把状态搞乱
    if (busyLabel.value) return;
    // Esc 退出编辑: 有未保存修改就先弹确认（对话框打开时不再二次触发, 交给对话框自己处理 Esc）
    if (event.key === 'Escape' && editorVisible.value) {
      event.preventDefault();
      if (!document.querySelector('.n-dialog')) closeEditor();
      return;
    }
    if (isTypingTarget(event)) return;
    // 「该文件不支持在线编辑」提示框开着时, Enter 等同点「知道了」(关闭提示 + 回到文件列表), 不是下载
    if (notEditableDialog && (event.key === 'Enter' || event.key === 'NumpadEnter') && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      dismissNotEditable();
      return;
    }
    // 有弹窗/对话框挡着时, 键盘全交给弹窗自己处理(Enter 确认、Esc 取消);
    // 否则"选中文件 → Delete 弹确认 → Enter"会一边确认删除一边又把文件打开预览
    if (document.querySelector('.n-modal, .n-dialog')) return;
    // Backspace = 界面上的「返回」: 正在看某个文件时退回目录列表(不进上一级, 那是 ↑ 按钮的事)
    if (event.key === 'Backspace' && opened.value && !editorVisible.value) {
      event.preventDefault();
      closeOpened();
      return;
    }
    // 方向键移动光标 / Enter 打开: 只在左右工作区里生效, 且没有弹窗挡着
    const arrowKey =
      event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    if (!opened.value && !editorVisible.value && !document.querySelector('.n-modal, .n-dialog')) {
      // 左树: ↑↓ 循环移动(到底回顶/到顶回底), ←→ 折叠展开, Enter 打开
      if (activePanel.value === 'tree' && (arrowKey || event.key === 'Enter')) {
        if (arrowKey) {
          event.preventDefault();
          // 拦下冒泡, 避免 naive 树自己的键盘处理再动一次光标
          event.stopPropagation();
          moveTreeCursor(event.key as 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight');
          return;
        }
        if (!event.isComposing) {
          const item = findItemInTree(String(selectedKeys.value[0] ?? ''));
          if (item) {
            event.preventDefault();
            event.stopPropagation();
            openEntry(item);
            return;
          }
        }
      }
      // 右工作区: ↑↓ 按行/按项移动, ←→ 按项移动, Enter 打开
      if (activePanel.value === 'list' && (arrowKey || event.key === 'Enter')) {
        if (arrowKey) {
          event.preventDefault();
          moveActiveCursor(event.key as 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight');
          return;
        }
        if (!event.isComposing) {
          const target =
            items.value.find((i) => i.remotePath === activePath.value) ??
            items.value.find((i) => i.remotePath === selectedPaths.value[0]);
          if (target) {
            event.preventDefault();
            openEntry(target);
            return;
          }
        }
      }
    }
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
    // 回收站里 Delete = 彻底删除勾选项(有确认框); 勾选集合走 trashSelected, 不是 paths
    if (event.key === 'Delete' && trashMode.value && trashSelected.value.length) {
      event.preventDefault();
      removeSelectedTrash();
      return;
    }
    // Delete 进回收站, Shift+Delete 彻底删
    if (event.key === 'Delete' && paths.length) {
      event.preventDefault();
      confirmDelete(paths, event.shiftKey);
      return;
    }
    if (event.key === 'F2' && paths.length === 1) {
      event.preventDefault();
      // 选中项可能只在左树里(当前目录列表里没有), 所以要回落到树里找
      const item =
        items.value.find((i) => i.remotePath === paths[0]) ?? findItemInTree(paths[0]);
      if (item) openForm('rename', item);
      return;
    }
    if (event.key === 'F5') {
      event.preventDefault();
      void refreshAll();
      return;
    }
    // Ctrl/Cmd+A 全选；Ctrl/Cmd+Shift+N 新建文件夹
    if (ctrl && event.key.toLowerCase() === 'a' && !searchActive.value) {
      event.preventDefault();
      if (trashMode.value) {
        toggleTrashSelectAll(true);
        return;
      }
      multiMode.value = true;
      selectAll();
      return;
    }
    if (ctrl && event.shiftKey && event.key.toLowerCase() === 'n') {
      event.preventDefault();
      openForm('mkdir');
      return;
    }
    // Backspace 上一级 / Enter 打开选中项
    if (event.key === 'Backspace' && trashMode.value) {
      event.preventDefault();
      closeTrash();
      return;
    }
    if (event.key === 'Backspace' && canGoUp.value) {
      event.preventDefault();
      goUp();
      return;
    }
    if (event.key === 'Enter' && paths.length === 1) {
      const item = items.value.find((i) => i.remotePath === paths[0]);
      if (item) {
        event.preventDefault();
        void handleRowDblClick(item);
      }
    }
  }

  /* ============================================================
   *  初始化
   * ============================================================ */

  async function loadRoot() {
    // 一进页面就进入"加载中": 否则在拿到 root 之前右侧会先闪一下 empty 图标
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
      // 树的根子项和右侧列表列的是同一个目录: 只请求一次, 两边共用这份结果
      // （原来 reloadTree() + loadDirectory() 会打两次 /rest/net/files/list）
      const page = await netFiles.listFiles({
        mount: root.mount || undefined,
        path: root.path,
        pageSize: PAGE_SIZE,
      });
      treeData.value = sortForDir(page.items ?? [], root.path).map(toTreeNode);
      await loadDirectory(root.path, page);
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
    // 拖文件到窗口任意位置: 阻止浏览器把文件当网页打开/跳走
    window.addEventListener('dragover', guardGlobalDrop);
    window.addEventListener('drop', guardGlobalDrop);
    // 编辑器弹窗: 按住 header 可以拖动整个窗口(小屏时把窗口挪开看后面的内容)
    document.addEventListener('pointerdown', onModalPointerDown);
    // 表头列宽: 用上次拖好的宽度, 没有就用默认
    readStoredCols();
    void loadRoot();

  });

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown, true);
    window.removeEventListener('resize', onWindowResize);
    window.removeEventListener('dragover', guardGlobalDrop);
    window.removeEventListener('drop', guardGlobalDrop);
    document.removeEventListener('pointerdown', onModalPointerDown);
    document.removeEventListener('pointermove', onModalPointerMove);
  });
</script>

<style lang="less" scoped>
  /* 只做布局, 颜色一律交给 naive 的主题变量（暗色下自动跟随） */
  .files-page {
    position: relative;

    .n-card {
      height: 100%;
    }

    /* 左右分栏: 不再是 n-grid 的固定 6/18, 宽度由中间那条分隔条决定 */
    .files-layout {
      display: flex;
      align-items: stretch;
      width: 100%;

      /* 撑满可视区（卡片头 + 内容 + 页脚都在里面, 内容区自己滚动） */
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

      /* naive 的 preset=card 结构是 .n-card-content（单个下划线）, 内容区自己滚 */
      :deep(.n-card-content) {
        overflow: auto;
      }
    }

    .files-pane--tree {
      flex: 0 0 auto;

      /* 首次加载: 卡片内容区变成纵向 flex, 让占位块撑满整列（否则只贴在左上角） */
      :deep(.n-card-content) {
        display: flex;
        flex-direction: column;
      }
    }

    /* 左树首次加载: 只在顶部水平居中, 不做上下居中 */
    .files-placeholder--tree {
      display: flex;
      justify-content: center;
      align-items: flex-start;
      min-height: 0;
      padding: 40px 0 0;
    }

    .files-pane--main {
      flex: 1 1 0;

      /* 选中/激活底色铺满整行: n-list-item 自带 20px 左右内边距会留白边, 
         改成把内边距挪到 .entry-row 上, 行的背景就能通到卡片两边 */
      :deep(.n-list-item) {
        padding: 0;
      }

    /* 网格视图: 主流文件管理器的卡片式浏览 */
    .files-grid {
      display: grid;

      /* 定宽列 + 靠左排: 用 minmax(...,1fr) 时格子会被拉宽, 几项文件就被推到整个宽度上, 
         看起来每个图标的留白都很大。定宽 96px（原 120px 收窄 40%）后图标保持紧凑靠左 */
      grid-template-columns: repeat(auto-fill, 96px);
      justify-content: start;
      gap: 4px;
      padding: 2px 1px;
    }

    .grid-item {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;

      /* 只收格子四周的留白, 图标尺寸和字号不动 */
      padding: 7px 5px 5px;
      border-radius: 6px;
      cursor: default;
      user-select: none;
      min-width: 0;

      &:hover {
        background-color: var(--n-merged-color-hover, rgb(128 128 128 / 12%));
      }

      &.is-active {
        background-color: var(--n-item-color-active, rgb(128 128 128 / 12%));
      }

      &.is-selected {
        background-color: var(--n-merged-color-hover, rgb(64 128 255 / 12%));
      }

      &.is-cut {
        opacity: 0.5;
      }

      &.is-drop-hover {
        background-color: rgb(64 128 255 / 16%);
        outline: 1px dashed rgb(64 128 255 / 75%);
        outline-offset: -1px;
      }

      .grid-check {
        position: absolute;
        top: 4px;
        left: 4px;
      }

      /* 缩略图: 86px 宽(96px 格子减左右 padding), 4:3 裁切, 标题和大小位置保持不动 */
      .grid-thumb {
        width: 86px;
        height: 60px;
        object-fit: cover;
        border-radius: 4px;
        background-color: var(--n-merged-color-hover, rgb(128 128 128 / 8%));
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

    /* 右侧首次加载: 整块下移到列表区上方, 和提示文字拉开距离, 避免 loading 压住文字 */
    .files-placeholder--list {
      padding-top: 88px;
      gap: 16px;
    }

    /* 文件路径: 段与段之间只留一个斜杠, 贴近真实路径写法 */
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

    /* n-space 的每一项默认不收缩, 路径就压不下去 */
    :deep(.n-card-header .n-space-item) {
      min-width: 0;
    }

    /* 只剩最后一段仍放不下时（超长目录名）, 自己打省略号 */
    .files-path-seg.is-current {
      flex: 0 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* 折叠后中间那个「…」, hover 弹出被折起来的层级 */
    .files-path-more {
      padding: 0 2px;
      border-radius: 3px;

      &:hover {
        background-color: var(--n-merged-color-hover, rgb(128 128 128 / 12%));
      }
    }

    .files-path-sep {
      flex: 0 0 auto;
      margin: 0 1px;
      color: var(--n-text-color-3, #999);
    }

    .files-path-seg {
      /* 非当前段不许被压缩: 一压缩 scrollWidth 就和 clientWidth 相等, 
         hooks/usePathCrumbs 会误判「放得下」而不折叠, 最后变成硬裁切 */
      flex: 0 0 auto;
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
        background: var(--n-border-color, rgb(128 128 128 / 30%));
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
        background: rgb(168 168 168 / 90%);
      }
    }

    /* 树里的文件名不换行: 宽度不够就省略号, 拖宽了自然还原全名（title 里也有全名） */
    .tree-wrap {
      flex: 1 1 auto;
      min-height: 0;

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

    /* 拖拽经过的可放置文件夹（内部移动 + 系统文件拖入共用同一套高亮） */
    :deep(.n-tree-node.is-drop-hover .n-tree-node-content),
    .entry-row.is-drop-hover,
    .entry-row.is-os-drop,
    .grid-item.is-os-drop {
      background-color: rgb(64 128 255 / 16%);
      outline: 1px dashed rgb(64 128 255 / 75%);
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

    /* naive 的 list item 是 flex, main 默认按内容撑宽（长文件名会把整行顶出容器）；
       让它可收缩, 行宽才等于列表宽, 文件名才有机会出省略号 */
    :deep(.n-list-item__main) {
      min-width: 0;
      flex: 1 1 auto;
    }

    .entry-row {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;

      /* 内边距在行上（背景才能通到卡片两边）, 所以必须 border-box, 否则内容宽 + padding 会把行撑出容器 */
      box-sizing: border-box;
      cursor: default;
      user-select: none;

      &.is-active {
        background-color: var(--n-item-color-active, rgb(128 128 128 / 12%));
      }

      /* 多选中的行: 整行铺色, 不再画描边（描边会像留了一圈白边） */
      &.is-selected {
        background-color: var(--n-merged-color-hover, rgb(64 128 255 / 12%));
      }

      &.is-cut {
        opacity: 0.5;
      }

      /* 文件名占满剩余宽度: 太长省略号, 不换行；完整名字在 title 里悬停可见 */
      .entry-name {
        min-width: 0;
        flex: 1 1 auto;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        cursor: pointer;
      }

      .entry-link,
      .entry-type,
      .entry-size,
      .entry-time {
        flex: none;
        font-size: 12px;
        white-space: nowrap;
      }

      /* 类型列与表头 Type 同宽, 右对齐贴着 Size */
      .entry-type {
        width: var(--files-col-type, 44px);
        text-align: right;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Size 列定宽右对齐: 数字位数不同也右缘齐, 表头才对得上 */
      .entry-size {
        width: var(--files-col-size, 68px);
        text-align: right;
      }

      .entry-time {
        width: var(--files-col-time, 118px);
        text-align: right;
      }
    }

    /* 列表状态栏(表头): 四列与数据行对齐, 点列名切换排序; 列之间的 '|' 可拖动调宽 */
    .files-list-head {
      display: flex;
      align-items: center;

      /* 列间距交给 col-resizer(10px, 中间一条竖线), 不再用 gap, 这样加了分隔条也不会挤偏列位置 */
      gap: 0;
      box-sizing: border-box;

      /* 行首是 [图标 18px] + gap 10, 表头留同样的缩进, 名称列才和数据列对得上 */
      padding: 6px 20px 6px 48px;
      border-bottom: 1px solid var(--n-border-color, rgb(128 128 128 / 20%));
      font-size: 12px;
      line-height: 18px;
      color: var(--n-text-color-3, #999);
      user-select: none;

      /* 多选时每行前面多一个复选框 + gap, 表头跟着让位 */
      &.is-multi {
        padding-left: 76px;
      }

      .head-cell {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        cursor: pointer;
        position: relative;
        transition: opacity 0.12s;

        &:hover,
        &.is-sorted {
          color: var(--n-text-color, #333);
        }

        /* 按住列名往左右拖 = 整列换位置 */
        &.is-dragging {
          opacity: 0.4;
        }

        /* 插入位置提示: 目标列左侧(或末列右侧)亮一条竖线 */
        &.is-drop-before::before,
        &.is-drop-end::after {
          content: '';
          position: absolute;
          top: -2px;
          bottom: -2px;
          width: 2px;
          border-radius: 1px;
          background-color: var(--primary-color, #4a8fd0);
        }

        &.is-drop-before::before {
          left: -6px;
        }

        &.is-drop-end::after {
          right: -6px;
        }
      }

      .head-name {
        min-width: 0;
        flex: 1 1 auto;

        /* 名称列不在第一列时, 行里它还带着 18px 图标 + 10px 间距, 表头文字跟着让位才齐 */
        &.is-offset {
          padding-left: 28px;
        }
      }

      /* 按文件后缀(type)排序: 宽度由 col-resizer 拖动决定, 右对齐贴着 Size */
      .head-type {
        flex: none;
        width: var(--files-col-type, 44px);
        justify-content: flex-end;
      }

      /* 与行里 .entry-size 同宽同对齐, 右缘才对得上 */
      .head-size {
        flex: none;
        width: var(--files-col-size, 68px);
        justify-content: flex-end;
      }

      /* 与行里 .entry-time 同宽, 右对齐 */
      .head-time {
        flex: none;
        width: var(--files-col-time, 118px);
        justify-content: flex-end;
      }

      /* 可拖的列分隔线: 10px 热区(正好等于原来的列间距), 中间一条 1px 竖线 */
      .col-resizer {
        position: relative;
        flex: none;
        align-self: stretch;
        width: 10px;
        cursor: col-resize;
        touch-action: none;

        &::before {
          content: '';
          position: absolute;
          top: 0;
          bottom: 0;
          left: 50%;
          width: 1px;
          transform: translateX(-50%);
          background-color: var(--n-border-color, rgb(128 128 128 / 30%));
          transition: background-color 0.12s;
        }

        &:hover::before {
          width: 2px;
          background-color: var(--primary-color, #4a8fd0);
        }
      }
    }

    .viewer-text {
      font-family: var(--n-font-family-mono, monospace);
      font-size: 13px;
    }

    .files-toolbar {
      margin-bottom: 8px;
    }

  }
</style>

<style lang="less">
  /* 指针拖拽时跟着光标的浮动标签 */
  .files-drag-ghost {
    position: fixed;
    z-index: 3000;
    padding: 2px 10px;
    border-radius: 10px;
    font-size: 12px;
    line-height: 18px;
    color: #fff;
    background-color: rgb(70 70 70 / 92%);
    box-shadow: 0 2px 8px rgb(0 0 0 / 20%);
    pointer-events: none;
    user-select: none;
  }

  /* 编辑大窗口: 占页面 95%, CKEditor 撑满剩余高度（modal 内容被 teleport 到 body, 只能写全局） */
  .files-editor-modal {
    position: relative; /* 缩放手把直接贴卡片边框定位 */
    display: flex;
    flex-direction: column;

    /* naive 的 fade-in-scale-up 入场动画偶发卡在 enter-from(opacity:0 / scale .5), 
       这个窗口是靠尺寸看内容的, 直接把它钉成最终态, 避免整页看不见 */
    &:is(.fade-in-scale-up-transition-enter-from, .fade-in-scale-up-transition-enter-active) {
      opacity: 1 !important;
      transform: none !important;
    }

    /* 退场同理: 卡住时至少不可见、不可点, 别做一层透明遮罩挡住页面 */
    &:is(
        .fade-in-scale-up-transition-leave-from,
        .fade-in-scale-up-transition-leave-active,
        .fade-in-scale-up-transition-leave-to
      ) {
      opacity: 0 !important;
      transform: none !important;
      pointer-events: none !important;
    }

    /* naive 的 preset=card modal 结构是 .n-card > .n-card-content, 不是 .n-card__content */
    .n-card-content {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;

      /* 不能 hidden: 角落的缩放手把要能贴到卡片边框外面一点 */
      overflow: visible;
    }
  }

  .files-editor-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  /* PDF 预览窗口: 内容区不留内边距, iframe 铺满; 顶部只有标题（下载/关闭用阅读器自带工具条与 ✕） */
  .files-pdf-modal {
    position: relative; /* 缩放手把直接贴卡片边框定位 */
    display: flex;
    flex-direction: column;

    /* 同编辑器窗口: 入场动画偶发卡住时直接钉成最终态, 别让整窗看不见 */
    &:is(.fade-in-scale-up-transition-enter-from, .fade-in-scale-up-transition-enter-active) {
      opacity: 1 !important;
      transform: none !important;
    }

    .n-card-content {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      padding: 0;
      overflow: hidden;
    }
  }

  .files-pdf-body {
    display: flex;
    flex: 1;
    min-height: 0;
    background-color: #525659; /* 浏览器 PDF 阅读器默认的深灰底, 加载瞬间不闪白 */
  }

  .files-pdf-frame {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }

  .files-pdf-placeholder {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: #fff;
  }

  /* 视频播放窗: 与 PDF 窗同一套卡片/把手, 只是底色按播放器走纯黑 */
  .files-video-modal {
    position: relative;
    display: flex;
    flex-direction: column;

    &:is(.fade-in-scale-up-transition-enter-from, .fade-in-scale-up-transition-enter-active) {
      opacity: 1 !important;
      transform: none !important;
    }

    .n-card-content {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      padding: 0;
      overflow: hidden;
    }
  }

  .files-video-body {
    position: relative;
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    min-height: 0;
    background-color: #000;
  }

  /* contain 而不是 cover: 竖屏/宽屏片源都按原比例完整显示 */
  .files-video-el {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background-color: #000;
  }

  .files-video-placeholder {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: #fff;
  }

  /* 左上角一行小字: 说清当前播的是切片还是原片(原片要等缓冲); 放顶部避开底部控制条 */
  .files-video-tip {
    position: absolute;
    top: 8px;
    left: 12px;
    padding: 2px 8px;
    color: rgb(255 255 255 / 75%);
    font-size: 12px;
    pointer-events: none;
    background-color: rgb(0 0 0 / 45%);
    border-radius: 4px;
  }

  /* 左上 / 右下的缩放手把: 贴在卡片边框的两个角上, 三角形里几条细斜线 */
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

      /* 斜线细一点, 13px 里挤三条会糊成一团 */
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
  .files-editor-body .ck.ck-editor {
    display: flex;
    flex: 1;
    flex-direction: column;
    width: 100%;
    min-height: 0;
  }

  .files-editor-body .ck.ck-editor__main {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .files-editor-body .ck-editor__editable_inline {
    min-height: 100%;
    max-height: none;
  }

  .files-editor-body .viewer-text {
    flex: 1;
    min-height: 0;
    font-family: var(--n-font-family-mono, monospace);
    font-size: 13px;
  }

  .files-editor-body .viewer-text .n-input__textarea,
  .files-editor-body .viewer-text .n-input__textarea-el {
    height: 100%;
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

<style lang="less">
  /* 纯文本编辑器: 代码要看得出缩进, Tab 按 4 列显示 */
  .viewer-text .n-input__textarea-el {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 13px;
    line-height: 1.6;
    tab-size: 4;
    white-space: pre;
    overflow: auto;
  }

  /* 目录超过一页时的"加载更多" */
  .files-load-more {
    display: flex;
    justify-content: center;
    padding: 12px 0 4px;
  }

  /* 搜索结果里的所在路径 */
  .entry-hit-path {
    max-width: 46%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
  }

  /* 把系统文件拖进窗口时, 主区域给个虚框提示 */
  .files-pane--main.is-os-dragover {
    outline: 2px dashed var(--primary-color, #4a8fd0);
    outline-offset: -6px;
    background: rgb(74 143 208 / 6%);
  }

  /* 冲突弹窗 / 回收站（teleport 到 body, 必须写全局） */
  .conflict-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 40vh;
    overflow: auto;
  }

  .conflict-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 4px;
    background: rgb(128 128 128 / 8%);
    font-size: 13px;
  }

  .conflict-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* 回收站一行: 勾选 | 图标 | 名称 | 原路径 | 删除时间 | 还原
     .files-page .entry-row[data-v] 那条把行写成 flex(0-3-0), 这里必须同级提权, 否则 grid 不生效 */
  .files-page .entry-row.trash-row {
    display: grid;
    grid-template-columns: auto 18px minmax(72px, 1fr) minmax(64px, 1.6fr) 100px auto;
    align-items: center;
    gap: 8px;
    width: 100%;
  }

  /* 名称/路径/时间都在同一行, 位置不够就各自打省略号, 全名与原路径靠 title */
  .trash-row .entry-name,
  .trash-path,
  .trash-time {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .trash-row .entry-name {
    font-size: 13px;
  }

  .trash-path {
    font-size: 11px;
  }

  .trash-time {
    font-size: 12px;
  }

  /* 刷新按钮: 背景透明, 与工具条同底色; loading 时图标自转而不是出现灰色禁用底 */
  .trash-refresh {
    background-color: transparent;
  }

  .trash-refresh .is-spinning {
    animation: trash-refresh-spin 0.9s linear infinite;
  }

  @keyframes trash-refresh-spin {
    from {
      transform: rotate(0deg);
    }

    to {
      transform: rotate(360deg);
    }
  }

  /* 回收站内容区: 给 loading 遮罩当定位父级 */
  .files-trash-wrap {
    position: relative;
    min-height: 160px;
  }

  /* 批量操作遮罩: 盖住整个右侧内容区(含 header / tab 条 / 目录树 / 文件区),
   * 只让出最左侧菜单栏(左边界由 busyMaskLeft 实测给出);
   * 中性灰纱 + backdrop grayscale: 底下整片变成灰色只读态(不抽成全白, 仍看得清在动什么),
   * 请求结束自动消失 */
  .files-busy-mask {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 3000;
    display: flex;
    align-items: center;
    justify-content: center;
    outline: none;

    /* 固定灰两档, 不吃主题变量(理由同 .files-loading-mask) */
    background: rgb(84 88 96 / 16%);
    backdrop-filter: grayscale(1);
    cursor: progress;
  }

  body.ace-dark .files-busy-mask {
    background: rgb(0 0 0 / 32%);
  }

  .files-busy-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 18px 26px 16px;
    min-width: 260px;
    background: #fff;
    border-radius: 10px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 16%);
  }

  body.ace-dark .files-busy-card {
    background: #24242a;
    box-shadow: 0 6px 24px rgb(0 0 0 / 55%);
  }

  /* 顶部 indeterminate 进度条: 没有真实进度时来回扫的条, 比转圈更能说明"正在忙" */
  .files-busy-bar {
    position: relative;
    width: 100%;
    height: 3px;
    overflow: hidden;
    border-radius: 2px;
    background: rgb(0 0 0 / 8%);
  }

  body.ace-dark .files-busy-bar {
    background: rgb(255 255 255 / 12%);
  }

  .files-busy-bar span {
    position: absolute;
    top: 0;
    height: 100%;
    width: 40%;
    border-radius: 2px;
    background: #2d8cf0;
    animation: files-busy-slide 1.1s ease-in-out infinite;
  }

  @keyframes files-busy-slide {
    0% {
      left: -40%;
    }

    100% {
      left: 100%;
    }
  }

  /* loading 遮罩: 盖住整块内容, 让勾选/还原/删除/清空在请求期间都点不到 */
  .files-loading-mask {
    position: absolute;
    inset: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;

    /* 遮罩底色固定白/深两档: 不能用 --n-color, 它在文件区会被主题色覆盖成主色蓝(实测 #2d8cf0 72%) */
    background: rgb(255 255 255 / 80%);
    border-radius: 6px;
  }

  body.ace-dark .files-loading-mask {
    background: rgb(24 24 28 / 80%);
  }

  .files-loading-gif {
    width: 126px;
    height: auto;
  }

  /* 预览切图的过渡层: 只在屏幕中央放一块与图片相称的深灰占位框, 不铺满整屏 */
  .files-preview-loading {
    position: fixed;
    z-index: 3000;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(52vw, 52vh, 480px);
    height: min(52vw, 52vh, 480px);
    display: flex;
    align-items: center;
    justify-content: center;

    /* 深灰固定档, 不吃主题色 */
    background: #262629;
    border-radius: 8px;
    pointer-events: none;
  }

  .files-preview-loading-gif {
    width: 96px;
    height: auto;
  }

  .files-trash-more {
    display: flex;
    justify-content: center;
    padding: 8px 0 4px;
  }
</style>

<style lang="less">
  /* 编辑器弹窗: header 可以按住拖动整窗 */
  .files-editor-modal .n-card-header {
    cursor: move;
    user-select: none;
  }

  .files-editor-modal .n-card-header button,
  .files-editor-modal .n-card-header input,
  .files-editor-modal .n-card-header .n-radio-group {
    cursor: pointer;
  }

  body.files-modal-dragging {
    user-select: none;
  }
</style>
