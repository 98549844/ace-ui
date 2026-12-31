<template>
  <!-- 菜单权限管理：左树 + 右侧三段（基础 / 授权 / 预览）。
       授权是这一页唯一的写入口：选一条菜单 → 勾哪些角色可见 → 再勾这些角色下哪些账号额外看不到。
       roles 页不承担菜单授权；「菜单名称(key)」只读、不提供新建菜单 —— 那是前端路由的事，手工建只会造孤儿行。 -->
  <div class="ace-menu-manage">
    <n-card :bordered="false" title="菜单权限管理" class="ace-menu-manage__intro">
      可见菜单 =
      <b>角色授权并集</b> ∪ <b>public（登录即可见）</b>，再<b>减去</b>「账号例外（只能减不能加）」，
      最后受 <b>visible = hidden（整站下线）</b> 与父链上卷约束。SYSTEM 恒为全通，且「用户管理」整组对它永不裁剪。
    </n-card>

    <div ref="splitHost" class="ace-menu-manage__split-body">
      <div class="ace-menu-manage__pane-left" :style="{ width: `${leftWidth}px` }">
        <n-card :segmented="{ content: true }" :bordered="false" size="small">
          <template #header>
            <n-space :size="8">
              <n-button type="info" ghost size="small" @click="toggleExpand">
                全部{{ expandedKeys.length ? '收起' : '展开' }}
              </n-button>
              <n-tag v-if="orphanCount" size="small" type="error" :bordered="false">
                {{ orphanCount }} 行 not exist
              </n-tag>
            </n-space>
          </template>

          <n-input v-model:value="pattern" placeholder="输入菜单名称或路由标识搜索" clearable />

          <div class="ace-menu-manage__tree">
            <n-spin :show="loading">
              <n-tree
                v-if="treeData.length"
                class="ace-menu-manage__tree-inner"
                block-line
                selectable
                :pattern="pattern"
                :data="treeData"
                :expanded-keys="expandedKeys"
                :selected-keys="selectedKeys"
                :render-label="renderLabel"
                :render-suffix="renderSuffix"
                @update:selected-keys="onSelectKeys"
                @update:expanded-keys="onExpandedKeys"
              />
              <n-empty v-else description="菜单表为空，正在按当前前端菜单播种…" />
            </n-spin>
          </div>
        </n-card>
      </div>

      <!-- 宽度调节：中间的灰色竖线，按住左右拖 -->
      <div
        class="ace-menu-manage__splitter"
        :class="{ 'is-dragging': splitDragging }"
        role="separator"
        aria-orientation="vertical"
        title="拖动调整左右宽度"
        @mousedown.prevent="onSplitDown"
        @dblclick="resetSplit"
      ></div>

      <div class="ace-menu-manage__pane-right">
        <n-card :segmented="{ content: true }" :bordered="false" size="small" title="菜单设置">
          <n-alert v-if="!selectedRow" type="info" closable>
            从左侧选择一条菜单后，可设置可见性、受众、角色授权与账号例外
          </n-alert>

          <n-tabs v-else v-model:value="tab" type="line" animated>
            <!-- ================= 基础 ================= -->
            <n-tab-pane name="basic" tab="基础">
              <n-form label-placement="left" :label-width="110" class="ace-menu-manage__form">
                <n-form-item label="类型">
                  <n-text depth="2">{{ selectedRow.parentId ? '侧边栏子菜单' : '侧边栏一级菜单' }}</n-text>
                </n-form-item>
                <n-form-item label="菜单名称">
                  <n-space :size="8" align="center">
                    <n-text code>{{ selectedRow.menu }}</n-text>
                    <n-text depth="3" class="ace-menu-manage__hint-inline">
                      只读：这是前端路由 name，改名会造孤儿行
                    </n-text>
                  </n-space>
                </n-form-item>
                <n-form-item label="父菜单">
                  <n-text depth="2">{{ parentLabel(selectedRow) }}</n-text>
                </n-form-item>
                <n-form-item label="可见性">
                  <n-space vertical :size="4">
                    <n-radio-group v-model:value="form.visible">
                      <n-space :size="16">
                        <n-radio value="show">显示</n-radio>
                        <n-radio value="hidden" :disabled="builtinSelected">隐藏</n-radio>
                      </n-space>
                    </n-radio-group>
                    <n-text v-if="builtinSelected" type="warning" depth="1">
                      内置菜单：隐藏后连本页都进不去，因此不允许设为隐藏
                    </n-text>
                    <n-text v-else depth="3" class="ace-menu-manage__hint">
                      整站总闸：隐藏后所有账号都看不到（SYSTEM 对内置菜单豁免）；刷新页面或重新登录后生效
                    </n-text>
                  </n-space>
                </n-form-item>
                <n-form-item label="受众">
                  <n-space vertical :size="4">
                    <n-radio-group v-model:value="form.audience">
                      <n-space :size="16">
                        <n-radio value="public">public（登录即可见）</n-radio>
                        <n-radio value="granted">granted（需角色授权）</n-radio>
                      </n-space>
                    </n-radio-group>
                    <n-text depth="3" class="ace-menu-manage__hint">
                      public 会绕过角色授权，对所有登录用户可见；改成 granted 后只对「授权」页里勾上的角色可见
                    </n-text>
                  </n-space>
                </n-form-item>
                <n-form-item v-if="childCount" label="子菜单">
                  <n-text depth="2">{{ childCount }} 项，父级不可见时子菜单同样不显示</n-text>
                </n-form-item>
                <n-form-item label=" ">
                  <n-space :size="12">
                    <n-button type="primary" :loading="saving" :disabled="!canSaveBasic" @click="saveBasic">
                      保存
                    </n-button>
                    <n-button :disabled="!canSaveBasic" @click="resetBasic">重置</n-button>
                    <n-button
                      type="error"
                      ghost
                      :disabled="!isOrphan"
                      :title="isOrphan ? '' : '只能删除 not exist 行（前端已没有对应路由）'"
                      @click="remove"
                    >
                      删除
                    </n-button>
                  </n-space>
                </n-form-item>
                <n-form-item label=" ">
                  <n-text depth="3" class="ace-menu-manage__hint">
                    删除只对 <b>not exist</b> 行开放（前端已删掉该路由、库里残留）。正常菜单不可删 ——
                    删了下次进本页同步时又会被补回来。
                  </n-text>
                </n-form-item>
              </n-form>
            </n-tab-pane>

            <!-- ================= 授权（唯一写入口） ================= -->
            <n-tab-pane name="grant" tab="授权">
              <div class="ace-menu-manage__grant-wrap">
                <div v-if="loadingGrants" class="ace-menu-manage__loading">
                  <img :src="loadingGif" class="ace-menu-manage__loading-gif" alt="loading" />
                  <n-text depth="3" class="ace-menu-manage__hint-inline">正在读取授权…</n-text>
                </div>
                <div v-if="isOrphan" class="ace-menu-manage__empty">
                  <n-alert type="warning" :bordered="false">
                    这行是 not exist（前端已没有对应路由），没有可授权的对象；请直接在「基础」里删除它。
                  </n-alert>
                </div>
                <template v-else-if="grants">
                  <n-form label-placement="top" class="ace-menu-manage__form">
                    <n-form-item label="哪些角色能看到这条菜单（只能改级别严格低于自己的角色；SYSTEM 恒为全通）">
                      <div class="ace-menu-manage__grant-block">
                        <div class="ace-menu-manage__grant-filters">
                          <n-input
                            v-model:value="rolePattern"
                            size="small"
                            class="ace-menu-manage__grant-search"
                            placeholder="搜索角色：code 或名称，如 admin"
                            clearable
                          />
                          <n-button size="small" type="info" ghost @click="selectAllRoles">
                            Select all
                          </n-button>
                          <n-button v-if="roleDraft.length" size="small" text @click="clearRoleDraft">
                            清空
                          </n-button>
                        </div>
                        <!-- 搜索框下方的角色授权保存 -->
                        <div class="ace-menu-manage__grant-actions">
                          <n-button
                            size="small"
                            type="info"
                            :loading="savingRoles"
                            :disabled="!canSaveRoles"
                            @click="saveRoleGrants"
                          >
                            保存角色授权
                          </n-button>
                          <n-button size="small" :disabled="!roleDirty || savingRoles" @click="resetRoleDraft">
                            重置
                          </n-button>
                          <n-text depth="3" class="ace-menu-manage__hint-inline">
                            勾上 = 这些角色都能看到这条菜单
                          </n-text>
                        </div>
                        <n-data-table
                          :columns="roleColumns"
                          :data="visibleRoles"
                          :row-key="(row: MenuRoleGrant) => row.roleId"
                          size="small"
                          :bordered="false"
                          :single-line="false"
                          :pagination="false"
                          class="ace-menu-manage__table"
                        />
                      </div>
                    </n-form-item>

                    <n-form-item label="这些角色下的账号谁额外看不到（勾上=可见；取消=对这个账号单独隐藏，只减不加）">
                      <div v-if="!checkedRoleCodes.length" class="ace-menu-manage__empty">
                        <n-text depth="3">
                          上面还没勾任何角色 —— 没有角色就没有候选账号（每个账号都有自己的角色，别把全站账号倒出来）。
                          勾上角色后，这里才列「通过该角色拿到这条菜单」的账号。
                        </n-text>
                      </div>
                      <div v-else-if="!grants.users.length" class="ace-menu-manage__empty">
                        <n-text depth="3">
                          先在上面勾至少一个角色。候选账号只列「通过已授权角色拿到这条菜单」的人，不会把全站账号倒出来。
                        </n-text>
                      </div>
                      <div v-else class="ace-menu-manage__grant-block">
                        <div class="ace-menu-manage__grant-filters">
                          <n-input
                            v-model:value="userPattern"
                            size="small"
                            class="ace-menu-manage__grant-search"
                            placeholder="账号关键词：多个用空格分隔（任一匹配），如 mary"
                            clearable
                            @keyup.enter="applyUserSearch"
                          />
                          <n-button size="small" type="primary" ghost @click="applyUserSearch">
                            Search
                          </n-button>
                          <n-button v-if="userFilterActive" size="small" text @click="clearUserFilter">
                            清除
                          </n-button>
                        </div>
                        <!-- 账号表上方的用户授权保存 -->
                        <div class="ace-menu-manage__grant-actions">
                          <n-button
                            size="small"
                            type="info"
                            :loading="savingUsers"
                            :disabled="!canSaveUsers"
                            @click="saveUserGrants"
                          >
                            保存用户授权
                          </n-button>
                          <n-button size="small" :disabled="!userDirty || savingUsers" @click="resetUserDraft">
                            重置
                          </n-button>
                          <n-text depth="3" class="ace-menu-manage__hint-inline">
                            勾上 = 这个账号能看到；取消勾 = 对他单独隐藏（只能减，不能凭空给人加授权）
                          </n-text>
                          <n-tag v-if="roleDirty && userDirty" size="small" type="warning" :bordered="false">
                            两层都有改动 → 用上方的「保存授权」一次存
                          </n-tag>
                          <n-tag v-else-if="roleDirty" size="small" type="warning" :bordered="false">
                            角色授权有未保存的改动，先保存角色授权
                          </n-tag>
                        </div>
                        <div class="ace-menu-manage__grant-meta">
                          <n-text depth="3" class="ace-menu-manage__hint-inline">
                            候选 {{ grants.users.length }} 个 · 当前显示 {{ visibleUsers.length }} 个 · 已隐藏
                            {{ userDraft.length }} 个
                          </n-text>
                          <n-tag v-if="checkedRoleCodes.length" size="small" :bordered="false" type="info">
                            角色：{{ checkedRoleCodes.join(', ') }}
                          </n-tag>
                          <n-tag v-if="appliedKeyword" size="small" :bordered="false" type="success">
                            账号含：{{ appliedKeyword }}
                          </n-tag>
                          <n-tag v-if="hiddenCheckedCount" size="small" :bordered="false" type="warning">
                            {{ hiddenCheckedCount }} 个已隐藏被筛选挡住
                          </n-tag>
                        </div>
                        <n-data-table
                          :columns="userColumns"
                          :data="visibleUsers"
                          :row-key="(row: MenuUserGrant) => row.userId"
                          size="small"
                          :bordered="false"
                          :single-line="false"
                          :pagination="userPagination"
                          :scroll-x="720"
                          class="ace-menu-manage__table"
                        />
                      </div>
                    </n-form-item>

                    <!-- 底部合并保存：两层都有改动时用这个一次存 -->
                    <n-form-item label=" ">
                      <div class="ace-menu-manage__grant-actions">
                        <n-button
                          size="medium"
                          type="success"
                          :loading="savingRoles || savingUsers"
                          :disabled="!canSaveAll"
                          @click="saveAllGrants"
                        >
                          保存授权
                        </n-button>
                        <n-text depth="3" class="ace-menu-manage__hint-inline">
                          角色授权和账号例外一起提交（先落角色，再按新的角色重算候选后存账号例外）
                        </n-text>
                        <n-tag v-if="roleDirty && userDirty" size="small" type="warning" :bordered="false">
                          待保存：角色 + 账号
                        </n-tag>
                        <n-tag v-else-if="roleDirty" size="small" :bordered="false">待保存：角色</n-tag>
                        <n-tag v-else-if="userDirty" size="small" :bordered="false">待保存：账号</n-tag>
                        <n-text depth="3" class="ace-menu-manage__hint-inline">
                          下层无改动时，也可以直接用上面各层的保存按钮
                        </n-text>
                      </div>
                    </n-form-item>
                  </n-form>
                </template>
              </div>
            </n-tab-pane>

            <!-- ================= 只读预览 ================= -->
            <n-tab-pane name="preview" tab="只读预览">
              <n-form label-placement="left" :label-width="110" class="ace-menu-manage__form">
                <n-form-item label="预览对象">
                  <n-space :size="8" align="center">
                    <n-radio-group v-model:value="previewMode" size="small">
                      <n-radio-button value="role">按角色</n-radio-button>
                      <n-radio-button value="user">按账号</n-radio-button>
                    </n-radio-group>
                    <n-select
                      v-model:value="previewTargetId"
                      :options="previewOptions"
                      :placeholder="previewMode === 'role' ? '选择一个角色' : '选择一个账号'"
                      filterable
                      size="small"
                      style="width: 260px"
                      @update:value="loadPreview"
                    />
                    <n-text v-if="!previewOptions.length" depth="3" class="ace-menu-manage__hint-inline">
                      {{
                        previewMode === 'role'
                          ? '先切到「授权」页加载角色列表'
                          : '这条菜单还没授权给任何角色（例如 public），没有候选账号；可先用「按角色」预览'
                      }}
                    </n-text>
                  </n-space>
                </n-form-item>
                <n-form-item label="可见菜单">
                  <n-space vertical :size="6" style="width: 100%">
                    <n-text depth="3" class="ace-menu-manage__hint-inline">
                      按角色 = 该角色单独能看到的（含 public，不含账号例外）；
                      按账号 = 这个账号最终真实看到的（与登录后的侧边栏同一算法），纯只读
                    </n-text>
                    <n-spin :show="previewLoading">
                      <div v-if="previewResult" class="ace-menu-manage__preview">
                        <div class="ace-menu-manage__preview-head">
                          <b>{{ previewResult.label }}</b>
                          <n-tag size="small" :bordered="false">{{ previewResult.keys.length }} 条</n-tag>
                        </div>
                        <div v-for="line in previewTree" :key="line.key" class="ace-menu-manage__preview-row">
                          <span :style="{ paddingLeft: `${line.depth * 16}px` }">{{ line.title }}</span>
                          <n-text depth="3" code>{{ line.key }}</n-text>
                        </div>
                        <n-empty v-if="!previewTree.length" description="没有任何可见菜单" />
                      </div>
                      <n-text v-else depth="3">先选一个预览对象</n-text>
                    </n-spin>
                  </n-space>
                </n-form-item>
              </n-form>
            </n-tab-pane>
          </n-tabs>
        </n-card>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed, h, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
  import type { VNode } from 'vue';
  import {
    NAlert,
    NButton,
    NCard,
    NCheckbox,
    NDataTable,
    NEmpty,
    NForm,
    NFormItem,
    NInput,
    NRadio,
    NRadioButton,
    NRadioGroup,
    NSelect,
    NSpace,
    NSpin,
    NTabPane,
    NTabs,
    NTag,
    NText,
    NTree,
    useDialog,
    useMessage,
  } from 'naive-ui';
  import type { DataTableColumns, TreeOption } from 'naive-ui';
  // 与 Files / 后端同一张 loading.gif，加载提示统一用它，不再用 n-spin 的小圆圈
  import loadingGif from '@/assets/images/loading.gif';
  import { tr } from '@/locales';
  import { asyncRoutes } from '@/router/index';
  import { analyzeMenus, type MenuKeyNode } from '@/utils/menuKey';
  import {
    deleteMenu,
    getMenuGrants,
    getMenuManageTree,
    MENU_AUDIENCE_GRANTED,
    MENU_AUDIENCE_PUBLIC,
    MENU_VISIBLE_HIDDEN,
    MENU_VISIBLE_SHOW,
    previewMenuByRole,
    previewMenuByUser,
    setMenuHiddenUsers,
    setMenuRoleGrants,
    type MenuGrant,
    type MenuPreview,
    type MenuRoleGrant,
    type MenuRow,
    type MenuSyncNode,
    type MenuUserGrant,
    syncMenus,
    updateMenu,
  } from '@/api/menu';

  defineOptions({ name: 'MenuPage' });

  const message = useMessage();
  const dialog = useDialog();

  /* ---------------- 左右分栏：拖灰色竖线调宽度 ---------------- */

  const SPLIT_MIN = 200; // 左树最小宽度
  const SPLIT_RIGHT_MIN = 360; // 右侧菜单设置最小宽度
  const SPLIT_MAX = 760;
  const SPLIT_DEFAULT = 300;
  const splitHost = ref<HTMLElement | null>(null);
  const leftWidth = ref(SPLIT_DEFAULT);
  const splitDragging = ref(false);

  function onSplitMove(e: MouseEvent) {
    const host = splitHost.value;
    if (!splitDragging.value || !host) return;
    const rect = host.getBoundingClientRect();
    const max = Math.max(SPLIT_MIN, Math.min(SPLIT_MAX, rect.width - SPLIT_RIGHT_MIN));
    leftWidth.value = Math.min(Math.max(e.clientX - rect.left, SPLIT_MIN), max);
  }

  function onSplitUp() {
    if (!splitDragging.value) return;
    splitDragging.value = false;
    window.removeEventListener('mousemove', onSplitMove);
    window.removeEventListener('mouseup', onSplitUp);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }

  function onSplitDown() {
    splitDragging.value = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onSplitMove);
    window.addEventListener('mouseup', onSplitUp);
  }

  function resetSplit() {
    leftWidth.value = SPLIT_DEFAULT;
  }

  onBeforeUnmount(onSplitUp);

  /* ---------------- 前端已注册菜单的目录 ---------------- */

  interface MenuNode extends MenuKeyNode {
    title: string;
  }

  const menuNodes = computed<MenuNode[]>(() =>
    analyzeMenus(asyncRoutes as any[]).nodes.map((node) => ({
      ...node,
      title: tr(node.titleKey) || node.key,
    }))
  );

  const menuCatalog = computed(() => {
    const catalog = new Map<string, MenuNode>();
    menuNodes.value.forEach((node) => catalog.set(node.key, node));
    return catalog;
  });

  const knownMenuKeys = computed(() => new Set(menuCatalog.value.keys()));

  function displayName(key: string) {
    return menuCatalog.value.get(key)?.title || key;
  }

  /* ---------------- 左侧树 ---------------- */

  const rows = ref<MenuRow[]>([]);
  const loading = ref(false);
  const pattern = ref('');
  const expandedKeys = ref<number[]>([]);
  const selectedKeys = ref<number[]>([]);
  const selectedRow = ref<MenuRow | null>(null);
  const tab = ref<'basic' | 'grant' | 'preview'>('basic');

  /** 内置菜单（route name）：隐藏或删除任意一项都会把自己锁在门外，前后端都拒绝 */
  const BUILTIN_KEYS = new Set(['users', 'users_list', 'roles_list', 'permissions_list', 'menu_list']);
  const builtinSelected = computed(
    () => !!selectedRow.value && BUILTIN_KEYS.has(selectedRow.value.menu)
  );
  /** 前端已没有对应路由的孤儿行：只有这一种行允许删除 */
  const isOrphan = computed(() => !!selectedRow.value && !knownMenuKeys.value.has(selectedRow.value.menu));

  const treeData = computed<TreeOption[]>(() => toTreeOptions(rows.value));
  const orphanCount = computed(() => flatten(rows.value).filter((r) => !knownMenuKeys.value.has(r.menu)).length);

  function toTreeOptions(list: MenuRow[]): TreeOption[] {
    return (list || []).map((row) => ({
      key: row.menuId,
      label: displayName(row.menu),
      raw: row,
      children: row.children?.length ? toTreeOptions(row.children) : undefined,
    })) as TreeOption[];
  }

  function renderLabel({ option }: { option: TreeOption }) {
    const row = (option as any).raw as MenuRow;
    const hidden = row.visible === MENU_VISIBLE_HIDDEN;
    return h(
      'span',
      { class: ['ace-menu-manage__label', hidden ? 'is-hidden' : ''], title: option.label as string },
      option.label as string
    );
  }

  function renderSuffix({ option }: { option: TreeOption }) {
    const row = (option as any).raw as MenuRow;
    const tags: VNode[] = [];
    if (row.audience === MENU_AUDIENCE_PUBLIC) {
      tags.push(h(NTag, { size: 'small', type: 'success', bordered: false, key: 'public' }, {
        default: () => 'public',
      }));
    }
    if (row.visible === MENU_VISIBLE_HIDDEN) {
      tags.push(h(NTag, { size: 'small', type: 'warning', bordered: false, key: 'hidden' }, {
        default: () => '隐藏',
      }));
    }
    if (BUILTIN_KEYS.has(row.menu)) {
      tags.push(h(NTag, { size: 'small', bordered: false, key: 'builtin' }, { default: () => '内置' }));
    }
    if (!knownMenuKeys.value.has(row.menu)) {
      tags.push(h(NTag, { size: 'small', type: 'error', bordered: false, key: 'orphan' }, {
        default: () => 'not exist',
      }));
    }
    return tags.length ? h(NSpace, { size: 4, inline: true }, { default: () => tags }) : null;
  }

  function flatten(list: MenuRow[], out: MenuRow[] = []) {
    list.forEach((row) => {
      out.push(row);
      if (row.children?.length) flatten(row.children, out);
    });
    return out;
  }

  function onSelectKeys(keys: Array<string | number>) {
    const id = Number(keys[0]);
    const row = flatten(rows.value).find((item) => item.menuId === id) || null;
    selectedKeys.value = row ? [row.menuId] : [];
    selectedRow.value = row;
    previewResult.value = null;
    previewTargetId.value = null;
    if (row) {
      resetBasic();
      loadGrants(row.menuId);
    } else {
      grants.value = null;
    }
  }

  function onExpandedKeys(keys: Array<string | number>) {
    expandedKeys.value = keys.map((k) => Number(k));
  }

  function toggleExpand() {
    expandedKeys.value = expandedKeys.value.length ? [] : flatten(rows.value).map((row) => row.menuId);
  }

  const childCount = computed(() => selectedRow.value?.children?.length || 0);

  function parentLabel(row: MenuRow) {
    if (!row.parentId) return '—（顶级菜单）';
    return row.parentMenu && row.parentMenu !== '0' ? displayName(row.parentMenu) : '—（顶级菜单）';
  }

  /* ---------------- 基础：可见性 / 受众 ---------------- */

  const saving = ref(false);
  const form = reactive({
    visible: MENU_VISIBLE_SHOW as MenuRow['visible'],
    audience: MENU_AUDIENCE_GRANTED as MenuRow['audience'],
    baselineVisible: MENU_VISIBLE_SHOW as MenuRow['visible'],
    baselineAudience: MENU_AUDIENCE_GRANTED as MenuRow['audience'],
  });

  function resetBasic() {
    const row = selectedRow.value;
    form.visible = row?.visible || MENU_VISIBLE_SHOW;
    form.audience = row?.audience || MENU_AUDIENCE_GRANTED;
    form.baselineVisible = form.visible;
    form.baselineAudience = form.audience;
  }

  const canSaveBasic = computed(
    () =>
      !!selectedRow.value &&
      !isOrphan.value &&
      (form.visible !== form.baselineVisible || form.audience !== form.baselineAudience)
  );

  async function saveBasic() {
    if (!selectedRow.value) return;
    saving.value = true;
    try {
      const payload: { visible?: MenuRow['visible']; audience?: MenuRow['audience'] } = {};
      if (form.visible !== form.baselineVisible) payload.visible = form.visible;
      if (form.audience !== form.baselineAudience) payload.audience = form.audience;
      await updateMenu(selectedRow.value.menuId, payload);
      message.success('已保存；对应用户刷新页面或重新登录后生效');
      await loadTree(false);
    } catch {
      // 失败信息由 alova 全局拦截器统一弹出
    } finally {
      saving.value = false;
    }
  }

  function remove() {
    const row = selectedRow.value;
    if (!row || !isOrphan.value) return;
    const count = childCount.value;
    const target = count ? `「${row.menu}」及其 ${count} 个子菜单` : `「${row.menu}」`;
    dialog.warning({
      title: '删除 not exist 行',
      content: `前端已没有 ${row.menu} 这条路由，这行只是库里的残留数据。确定删除${target}吗？`,
      positiveText: '确定删除',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          await deleteMenu(row.menuId);
          message.success('已删除');
          selectedRow.value = null;
          selectedKeys.value = [];
          await loadTree(false);
        } catch {
          // 全局拦截器已提示
        }
      },
    });
  }

  /* ---------------- 授权：角色勾选 + 账号例外 ---------------- */

  const grants = ref<MenuGrant | null>(null);
  const loadingGrants = ref(false);
  const savingRoles = ref(false);
  const savingUsers = ref(false);
  const roleDraft = ref<number[]>([]);
  const userDraft = ref<number[]>([]);
  const roleBaseline = ref<number[]>([]);
  const userBaseline = ref<number[]>([]);
  // 授权页搜索（只过滤显示，不动草稿）
  const rolePattern = ref('');
  const userPattern = ref('');
  // 角色筛选是实时的：直接用上面 checked 的角色；账号关键词仍需点 Search 提交
  const appliedKeyword = ref('');

  const visibleRoles = computed(() => {
    const key = rolePattern.value.trim().toLowerCase();
    const list = grants.value?.roles || [];
    if (!key) return list;
    return list.filter((r) => `${r.roleCode} ${r.roleName}`.toLowerCase().includes(key));
  });

  /** 当前角色勾选对应的 code 集合（Filter 的输入：拿上面 checked 的角色去筛账号） */
  const checkedRoleCodes = computed(() =>
    (grants.value?.roles || []).filter((r) => roleDraft.value.includes(r.roleId)).map((r) => r.roleCode)
  );

  const visibleUsers = computed(() => {
    const list = grants.value?.users || [];
    // 1. 角色过滤：实时跟随上面 checked 的角色；一个都没勾就没有候选项可谈（不能把 215 个账号倒出来）
    if (!checkedRoleCodes.value.length) return [];
    const codes = new Set(checkedRoleCodes.value.map((c) => c.toLowerCase()));
    // 2. 账号关键词：空格分隔，任一匹配即显示（等价 LIKE %a% OR LIKE %b%），纯前端，不打后端
    const keys = appliedKeyword.value
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    return list.filter((u) => {
      if (codes.size && !u.roleCodes.some((code) => codes.has(code.toLowerCase()))) return false;
      if (!keys.length) return true;
      return keys.some((key) => u.userAccount.toLowerCase().includes(key));
    });
  });

  const userFilterActive = computed(() => !!appliedKeyword.value);

  /** 被当前筛选挡住的已勾选账号数：>0 就提示一下，避免以为勾选丢了 */
  const hiddenCheckedCount = computed(() => {
    const shown = new Set(visibleUsers.value.map((u) => u.userId));
    return (grants.value?.users || []).filter((u) => userDraft.value.includes(u.userId) && !shown.has(u.userId))
      .length;
  });

  /** Search：在角色过滤后的结果里再按 userAccount 模糊收窄（前端完成，不查库） */
  function applyUserSearch() {
    appliedKeyword.value = userPattern.value.trim();
  }
  function clearUserFilter() {
    userPattern.value = '';
    appliedKeyword.value = '';
  }

  /* ---------------- 授权面板的两张简单表格（仿 basic table 版式） ---------------- */

  const roleColumns = computed<DataTableColumns<MenuRoleGrant>>(() => [
    {
      key: 'checked',
      width: 48,
      align: 'center',
      render: (row) =>
        h(NCheckbox, {
          checked: roleDraft.value.includes(row.roleId),
          disabled: !row.editable,
          'onUpdate:checked': (v: boolean) => toggleRole(row, v),
        }),
    },
    { title: 'Role code', key: 'roleCode', width: 130 },
    { title: 'Role name', key: 'roleName', width: 160 },
    { title: 'Level', key: 'level', width: 80, render: (row) => row.level ?? '—' },
    {
      title: 'Status',
      key: 'status',
      width: 100,
      render: (row) => {
        const active = (row.status ?? 'ACTIVE') === 'ACTIVE';
        return h(
          NTag,
          { size: 'small', bordered: false, type: active ? 'success' : 'default' },
          { default: () => (active ? '启用' : '已停用') }
        );
      },
    },
    {
      title: '能否修改',
      key: 'editable',
      render: (row) => {
        if (row.roleCode === 'SYSTEM') {
          return h(NTag, { size: 'small', bordered: false }, { default: () => '恒为全通' });
        }
        if (!row.editable) {
          return h(
            NTag,
            { size: 'small', type: 'warning', bordered: false },
            { default: () => '只读（同级或更高级）' }
          );
        }
        return h(NText, { depth: 3 }, { default: () => '可改' });
      },
    },
  ]);

  const userColumns = computed<DataTableColumns<MenuUserGrant>>(() => [
    {
      key: 'checked',
      width: 48,
      align: 'center',
      render: (row) =>
        h(NCheckbox, {
          // 勾上 = 这个账号能看到；取消 = 额外隐藏（内部仍写 user_menu_hidden）
          checked: !userDraft.value.includes(row.userId),
          disabled: !row.editable,
          'onUpdate:checked': (v: boolean) => setUserVisible(row, v),
        }),
    },
    { title: 'User account', key: 'userAccount', width: 200 },
    { title: 'Roles', key: 'roleCodes', minWidth: 220, render: (row) => row.roleCodes.join(', ') },
    {
      title: '当前状态',
      key: 'status',
      width: 130,
      // 状态是「按角色可见 − 账号例外」推出来的，直接摊在这一列，不用去预览页反推
      render: (row) =>
        userDraft.value.includes(row.userId)
          ? h(NTag, { size: 'small', type: 'error', bordered: false }, { default: () => '额外隐藏' })
          : h(NTag, { size: 'small', type: 'success', bordered: false }, { default: () => '可见' }),
    },
    { title: 'Level', key: 'level', width: 90 },
    {
      title: '能否修改',
      key: 'editable',
      width: 110,
      render: (row) =>
        row.editable
          ? h(NText, { depth: 3 }, { default: () => '可改' })
          : h(NTag, { size: 'small', type: 'warning', bordered: false }, { default: () => '只读' }),
    },
  ]);

  // 候选账号可能上千个，表格分页 + 可切每页条数；筛选条件变了回到第一页
  const userPagination = reactive({
    page: 1,
    pageSize: 10,
    pageSizes: [10, 20, 50, 100],
    showSizePicker: true,
    onChange: (page: number) => {
      userPagination.page = page;
    },
    onUpdatePageSize: (size: number) => {
      userPagination.pageSize = size;
      userPagination.page = 1;
    },
  });

  watch(visibleUsers, () => {
    userPagination.page = 1;
  });

  async function loadGrants(menuId: number) {
    grants.value = null;
    roleDraft.value = [];
    userDraft.value = [];
    roleBaseline.value = [];
    userBaseline.value = [];
    rolePattern.value = '';
    userPattern.value = '';
    appliedKeyword.value = '';
    const row = selectedRow.value;
    if (row && !knownMenuKeys.value.has(row.menu)) {
      // not exist 行不查授权（后端会拒绝也没有意义）
      return;
    }
    loadingGrants.value = true;
    try {
      const data = await getMenuGrants(menuId);
      grants.value = data;
      syncDrafts(data);
    } catch {
      // 全局拦截器已提示
    } finally {
      loadingGrants.value = false;
    }
  }

  function syncDrafts(data: MenuGrant) {
    roleDraft.value = data.roles.filter((r) => r.granted).map((r) => r.roleId);
    userDraft.value = data.users.filter((u) => u.hidden).map((u) => u.userId);
    roleBaseline.value = [...roleDraft.value];
    userBaseline.value = [...userDraft.value];
  }

  function toggleRole(role: MenuRoleGrant, checked: boolean) {
    if (checked) {
      if (!roleDraft.value.includes(role.roleId)) roleDraft.value = [...roleDraft.value, role.roleId];
    } else {
      roleDraft.value = roleDraft.value.filter((id) => id !== role.roleId);
    }
  }

  /**
   * Select all：勾上所有「启用(ACTIVE) 且我有权改(editable)」的角色。
   * 注意不能直接把 draft 覆盖成这批 id —— 已授权但我无权改的角色（ADMIN/SYSTEM）必须留在草稿里，
   * 否则保存时会被当作"取消授权"，后端 assertCanEditRole 会直接拒掉。
   */
  function selectAllRoles() {
    const roles = grants.value?.roles || [];
    const add = roles.filter((r) => r.editable && (r.status ?? 'ACTIVE') === 'ACTIVE').map((r) => r.roleId);
    if (!add.length) {
      message.warning('没有可勾选的启用角色（同级或更高级的角色不能改）');
      return;
    }
    const keepLocked = roleDraft.value.filter((id) => {
      const role = roles.find((r) => r.roleId === id);
      return role && !role.editable;
    });
    roleDraft.value = Array.from(new Set([...keepLocked, ...add]));
  }

  /** 清空草稿里的角色（同样保留无权改的已授权角色） */
  function clearRoleDraft() {
    const roles = grants.value?.roles || [];
    roleDraft.value = roleDraft.value.filter((id) => {
      const role = roles.find((r) => r.roleId === id);
      return role && !role.editable;
    });
  }

  /**
   * 账号表的勾选语义：勾上 = 这个账号能看到，取消 = 额外隐藏。
   * 底层是 deny-only 的 user_menu_hidden，所以这里做一次反向映射：visible=false 才写进 draft。
   */
  function setUserVisible(user: MenuUserGrant, visible: boolean) {
    if (visible) {
      userDraft.value = userDraft.value.filter((id) => id !== user.userId);
    } else if (!userDraft.value.includes(user.userId)) {
      userDraft.value = [...userDraft.value, user.userId];
    }
  }

  const sameSet = (a: number[], b: number[]) =>
    a.length === b.length && [...a].sort((x, y) => x - y).every((v, i) => v === [...b].sort((x, y) => x - y)[i]);

  /** 角色这一层的脏标记 */
  const roleDirty = computed(() => !!grants.value && !sameSet(roleDraft.value, roleBaseline.value));
  /** 账号这一层的脏标记 */
  const userDirty = computed(() => !!grants.value && !sameSet(userDraft.value, userBaseline.value));

  /**
   * 三种保存的组合：
   * - 只有角色层脏 → 「保存角色授权」单独可用
   * - 只有账号层脏 → 「保存用户授权」单独可用
   * - 两层都脏 → 两个单独按钮都禁用，只能点「保存授权」一起存
   *   （单独存角色会重拉授权，把还没提交的账号改动冲掉，所以不能让人分两次存）
   */
  const canSaveAll = computed(
    () => (roleDirty.value || userDirty.value) && !savingRoles.value && !savingUsers.value
  );
  /** 只有角色层脏时，单独存角色 */
  const canSaveRoles = computed(
    () => roleDirty.value && !userDirty.value && !savingRoles.value && !savingUsers.value
  );
  /** 账号例外必须建立在"已落库的角色授权"上（后端按 role_menu 校验候选范围） */
  const canSaveUsers = computed(
    () => userDirty.value && !roleDirty.value && !savingUsers.value && !savingRoles.value
  );

  function resetRoleDraft() {
    roleDraft.value = [...roleBaseline.value];
  }

  function resetUserDraft() {
    userDraft.value = [...userBaseline.value];
  }

  /** 保存授权：两层一起存，顺序不能反（账号例外要按已落库的角色授权校验候选范围） */
  async function saveAllGrants() {
    const row = selectedRow.value;
    if (!row || !grants.value) return;
    savingRoles.value = true;
    savingUsers.value = true;
    try {
      await setMenuRoleGrants(row.menuId, roleDraft.value);
      const data = await getMenuGrants(row.menuId);
      // 角色变了，用户草稿里可能混进"已不在候选范围"的 id —— 只保留仍然合法的那些，避免后端整批拒掉
      const candidateIds = new Set(data.users.map((u) => u.userId));
      const hidden = userDraft.value.filter((id) => candidateIds.has(id));
      await setMenuHiddenUsers(row.menuId, hidden);
      message.success('角色授权 + 用户授权已一起保存；对应用户刷新页面后生效');
      await loadGrants(row.menuId);
      await loadTree(false);
    } catch {
      await loadGrants(row.menuId).catch(() => undefined);
    } finally {
      savingRoles.value = false;
      savingUsers.value = false;
    }
  }

  /** 保存角色授权：只写 role_menu，成功后重拉——账号候选与可见状态立刻跟着变 */
  async function saveRoleGrants() {
    const row = selectedRow.value;
    if (!row || !grants.value) return;
    savingRoles.value = true;
    try {
      await setMenuRoleGrants(row.menuId, roleDraft.value);
      message.success('角色授权已保存；下方账号可见性已按新角色重算');
      await loadGrants(row.menuId);
      await loadTree(false);
    } catch {
      await loadGrants(row.menuId).catch(() => undefined);
    } finally {
      savingRoles.value = false;
    }
  }

  /** 保存用户授权：只写 user_menu_hidden（只减不加） */
  async function saveUserGrants() {
    const row = selectedRow.value;
    if (!row || !grants.value) return;
    if (roleDirty.value) {
      message.warning('角色授权有未保存的改动，先保存角色授权');
      return;
    }
    savingUsers.value = true;
    try {
      await setMenuHiddenUsers(row.menuId, userDraft.value);
      message.success('用户授权已保存；对应用户刷新页面后生效');
      await loadGrants(row.menuId);
    } catch {
      await loadGrants(row.menuId).catch(() => undefined);
    } finally {
      savingUsers.value = false;
    }
  }

  /* ---------------- 只读预览 ---------------- */

  const previewMode = ref<'role' | 'user'>('user');
  const previewTargetId = ref<number | null>(null);
  const previewResult = ref<MenuPreview | null>(null);
  const previewLoading = ref(false);

  const previewOptions = computed(() => {
    const data = grants.value;
    if (!data) return [];
    if (previewMode.value === 'role') {
      return data.roles.map((r) => ({ label: `${r.roleCode}（level ${r.level ?? '—'}）`, value: r.roleId }));
    }
    return data.users.map((u) => ({
      label: `${u.userAccount}（${u.roleCodes.join(', ')}）`,
      value: u.userId,
    }));
  });

  /** 预览结果按「左侧树的结构」展示，只保留可见的那几条，方便对照侧边栏 */
  const previewTree = computed(() => {
    const keys = new Set(previewResult.value?.keys || []);
    const out: { key: string; title: string; depth: number }[] = [];
    const walk = (list: MenuRow[], depth: number) => {
      list.forEach((row) => {
        if (keys.has(row.menu)) {
          out.push({ key: row.menu, title: displayName(row.menu), depth });
        }
        if (row.children?.length) walk(row.children, keys.has(row.menu) ? depth + 1 : depth);
      });
    };
    walk(rows.value, 0);
    return out;
  });

  /** 切换「按角色/按账号」时，之前选中的 id 已经不是同一类对象，必须清掉，否则会拿 roleId 当 userId 查 */
  watch(previewMode, () => {
    previewTargetId.value = null;
    previewResult.value = null;
  });

  async function loadPreview(value: number | null) {
    previewResult.value = null;
    if (!value) return;
    previewLoading.value = true;
    try {
      previewResult.value =
        previewMode.value === 'role' ? await previewMenuByRole(value) : await previewMenuByUser(value);
    } catch {
      // 全局拦截器已提示
    } finally {
      previewLoading.value = false;
    }
  }

  /* ---------------- 数据加载 ---------------- */

  function syncPayload(): MenuSyncNode[] {
    return menuNodes.value.map((node) => ({
      key: node.key,
      name: node.title,
      parentKey: node.parentKey,
      sort: node.sort,
    }));
  }

  async function loadTree(doSync = true) {
    loading.value = true;
    try {
      if (doSync) {
        const nodes = syncPayload();
        if (nodes.length) await syncMenus(nodes);
      }
      const tree = (await getMenuManageTree()) || [];
      rows.value = tree;
      expandedKeys.value = tree.map((row) => row.menuId);
      const current = selectedRow.value;
      if (current) {
        const keep = flatten(tree).find((row) => row.menuId === current.menuId);
        selectedRow.value = keep || null;
        selectedKeys.value = keep ? [keep.menuId] : [];
        if (keep) resetBasic();
      }
    } catch {
      // 全局拦截器已提示
    } finally {
      loading.value = false;
    }
  }

  onMounted(() => {
    loadTree(true);
  });
</script>

<style lang="less" scoped>
  .ace-menu-manage {
    &__split-body {
      margin-top: 16px;
      display: flex;
      align-items: stretch;
    }

    &__pane-left {
      flex: none;
      min-width: 0;
    }

    &__pane-right {
      flex: 1 1 auto;
      min-width: 0;
    }

    // 宽度调节手柄：默认一条灰色竖线，hover / 拖拽时变成主题蓝
    &__splitter {
      flex: none;
      width: 8px;
      margin: 0 4px;
      cursor: col-resize;
      display: flex;
      justify-content: center;

      &::before {
        content: '';
        width: 2px;
        border-radius: 2px;
        background: var(--ace-border, #d9dce3);
        transition: background 0.15s;
      }

      &:hover::before,
      &.is-dragging::before {
        background: var(--ace-primary, #63a1ff);
      }
    }

    @media (max-width: 900px) {
      &__split-body {
        flex-direction: column;
      }

      &__pane-left {
        width: auto !important;
      }

      &__splitter {
        display: none;
      }
    }

    &__tree {
      padding-top: 12px;
      min-height: 0;
    }

    // 树自己滚，不裁切：全部展开后靠这一块上下滚动看全（原 overflow:hidden 会把超出部分直接吞掉）
    &__tree-inner {
      max-height: calc(100vh - 300px);
      min-height: 260px;
      overflow: auto;
      overscroll-behavior: contain;

      // 左栏拖窄后名字放不下就省略号截断（同 Files 页做法），不换行撑破这一栏
      :deep(.n-tree-node-content) {
        min-width: 0;
      }

      :deep(.n-tree-node-content__text) {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
      }

      :deep(.n-tree-node-content__prefix),
      :deep(.n-tree-node-content__suffix) {
        flex: none;
      }

      // 这个名字 span 是 renderLabel 里 h() 出来的，拿不到本组件的 scoped 属性，
      // 所以必须走 :deep 才能命中（否则只会换行、省略号不生效）
      :deep(.ace-menu-manage__label) {
        display: block;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;

        &.is-hidden {
          color: var(--ace-text-3, #9aa0aa);
          text-decoration: line-through;
        }
      }
    }

    &__intro {
      :deep(.n-card__content) {
        font-size: 15px;
        line-height: 24px;
      }
    }

    &__form {
      padding-top: 12px;

      // 两段的说明文字（「哪些角色能看到这条菜单…」这种）放大一号，别让说明比内容还小
      :deep(.n-form-item-label) {
        font-size: 15px;
        line-height: 22px;
        font-weight: 500;
        white-space: normal;
      }
    }

    &__hint {
      font-size: 13px;
      line-height: 20px;
      max-width: 560px;
    }

    &__hint-inline {
      font-size: 13px;
      line-height: 20px;
    }

    &__empty {
      padding: 8px 0;
      font-size: 14px;
      line-height: 20px;
    }

    &__grant-block {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }

    // 角色筛选 + 账号关键词：同一行，窄了就换行
    &__grant-filters {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      width: 100%;
    }

    &__grant-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      width: 100%;
    }

    &__grant-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    // 授权面板的加载态：上下左右居中，用 loading.gif 当 loading bar
    &__grant-wrap {
      position: relative;
      min-height: 320px;
    }

    &__loading {
      position: absolute;
      inset: 0;
      z-index: 10;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background: rgb(255 255 255 / 82%);
      border-radius: 6px;
    }

    &__loading-gif {
      width: 126px;
      height: auto;
    }

    &__grant-search {
      flex: 1 1 260px;
      min-width: 200px;
      max-width: 380px;
    }

    // 授权面板的两张表：仿 basic table，浅边框圆角、表头略深
    &__table {
      border: 1px solid var(--ace-border, #eef0f5);
      border-radius: 6px;
      overflow: hidden;
      width: 100%;
    }

    &__checks {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 260px;
      overflow: auto;
      width: 100%;

      &--users {
        max-height: 320px;
      }
    }

    &__check-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    &__check-label {
      font-size: 13px;
    }

    &__preview {
      width: 100%;
      max-height: 420px;
      overflow: auto;
      border: 1px solid var(--ace-border, #eef0f5);
      border-radius: 6px;
      padding: 8px 12px;
    }

    &__preview-head {
      display: flex;
      align-items: center;
      gap: 8px;
      padding-bottom: 6px;
      margin-bottom: 6px;
      border-bottom: 1px dashed var(--ace-border, #eef0f5);
    }

    &__preview-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;
      line-height: 24px;
    }
  }

  body.ace-dark .ace-menu-manage__loading {
    background: rgb(24 24 28 / 82%);
  }
</style>
