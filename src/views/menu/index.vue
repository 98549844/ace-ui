<template>
  <!-- 菜单管理：版式照搬框架 demo（src/views/system/menu/menu.vue）的左树 + 右编辑面板，
       数据换成真实的 /rest/menu/*。menu 表只有 menu / parentId / visible / sort 四列，
       所以编辑区只留「类型 / 菜单名称 / 父菜单 / 可见性」，不摆空输入框。 -->
  <div class="ace-menu-manage">
    <n-card :bordered="false" title="菜单权限管理">
      数据来自 <b>MenuRestController</b>（/rest/menu/*）。<b>visible = hidden</b> 的菜单不会出现在任何账号的侧边栏；
      内置菜单（用户管理 / 角色列表 / 菜单管理）不允许隐藏，避免把本页锁死。
    </n-card>

    <n-grid class="ace-menu-manage__grid" cols="1 s:1 m:1 l:3 xl:3 2xl:3" responsive="screen" :x-gap="12">
      <n-gi span="1">
        <n-card :segmented="{ content: true }" :bordered="false" size="small">
          <template #header>
            <n-space :size="8">
              <n-button type="info" ghost size="small" @click="openCreate()">添加顶级菜单</n-button>
              <n-button
                type="info"
                ghost
                size="small"
                :disabled="!selectedRow"
                @click="openCreate(selectedRow)"
              >
                添加子菜单
              </n-button>
              <n-button type="info" ghost size="small" @click="toggleExpand">
                全部{{ expandedKeys.length ? '收起' : '展开' }}
              </n-button>
            </n-space>
          </template>

          <n-input v-model:value="pattern" placeholder="输入菜单名称搜索" clearable />

          <div class="ace-menu-manage__tree">
            <n-spin :show="loading">
              <n-tree
                v-if="treeData.length"
                block-line
                selectable
                :pattern="pattern"
                :data="treeData"
                :expanded-keys="expandedKeys"
                :selected-keys="selectedKeys"
                :render-label="renderLabel"
                :render-suffix="renderSuffix"
                style="max-height: 620px; overflow: hidden"
                @update:selected-keys="onSelectKeys"
                @update:expanded-keys="onExpandedKeys"
              />
              <n-empty v-else description="菜单表为空，正在按当前前端菜单播种…" />
            </n-spin>
          </div>
        </n-card>
      </n-gi>

      <n-gi span="2">
        <n-card :segmented="{ content: true }" :bordered="false" size="small" title="编辑菜单">
          <n-alert v-if="!selectedRow" type="info" closable>
            从菜单列表选择一项后，进行编辑
          </n-alert>

          <n-form v-else label-placement="left" :label-width="100" class="ace-menu-manage__form">
            <n-form-item label="类型">
              <n-text depth="2">{{ selectedRow.parentId ? '侧边栏子菜单' : '侧边栏一级菜单' }}</n-text>
            </n-form-item>
            <n-form-item label="菜单名称" required>
              <n-input v-model:value="form.menu" placeholder="请输入菜单名称" />
            </n-form-item>
            <n-form-item label="路由标识">
              <n-space :size="8" align="center">
                <n-text depth="2" code>{{ selectedRow.menu }}</n-text>
                <n-tag
                  v-if="!knownMenuKeys.has(selectedRow.menu)"
                  size="small"
                  type="warning"
                  :bordered="false"
                >
                  前端未注册
                </n-tag>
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
                  隐藏后所有账号的侧边栏都不再显示该菜单；已登录的账号刷新页面或重新登录后生效
                </n-text>
              </n-space>
            </n-form-item>
            <n-form-item v-if="childCount" label="子菜单">
              <n-text depth="2">{{ childCount }} 项，父级隐藏时子菜单同样不显示</n-text>
            </n-form-item>
            <n-form-item label=" ">
              <n-space :size="12">
                <n-button type="primary" :loading="saving" :disabled="!canSave" @click="save">
                  保存修改
                </n-button>
                <n-button :disabled="!canSave" @click="resetForm">重置</n-button>
                <n-button type="error" ghost :disabled="builtinSelected" @click="remove">删除</n-button>
              </n-space>
            </n-form-item>
          </n-form>
        </n-card>
      </n-gi>
    </n-grid>

    <!-- 新建菜单：沿用 demo 的「添加菜单」入口，这里用一个轻量弹窗收菜单名 -->
    <n-modal
      v-model:show="createShow"
      preset="card"
      style="width: 460px"
      :title="createParent ? `添加子菜单：${displayName(createParent.menu)}` : '添加顶级菜单'"
    >
      <n-form label-placement="left" :label-width="90">
        <n-form-item label="菜单名称" required>
          <n-input v-model:value="createName" placeholder="请输入菜单名称" @keyup.enter="submitCreate" />
        </n-form-item>
        <n-form-item label="路由标识">
          <n-input v-model:value="createKey" placeholder="前端路由 name，例如 reports_list" />
        </n-form-item>
      </n-form>
      <template #footer>
        <n-space justify="end">
          <n-button @click="createShow = false">取消</n-button>
          <n-button type="primary" :loading="creating" @click="submitCreate">确定</n-button>
        </n-space>
      </template>
    </n-modal>
  </div>
</template>

<script lang="ts" setup>
  import { computed, h, onMounted, reactive, ref } from 'vue';
  import type { VNode } from 'vue';
  import {
    NAlert,
    NButton,
    NCard,
    NEmpty,
    NForm,
    NFormItem,
    NGi,
    NGrid,
    NInput,
    NModal,
    NRadio,
    NRadioGroup,
    NSpace,
    NSpin,
    NTag,
    NText,
    NTree,
    useDialog,
    useMessage,
  } from 'naive-ui';
  import type { TreeOption } from 'naive-ui';
  import { tr } from '@/locales';
  import { asyncRoutes } from '@/router/index';
  import {
    createMenu,
    deleteMenu,
    getMenuManageTree,
    MENU_VISIBLE_HIDDEN,
    MENU_VISIBLE_SHOW,
    type MenuRow,
    type MenuSyncNode,
    syncMenus,
    updateMenu,
  } from '@/api/menu';

  defineOptions({ name: 'MenuPage' });

  const message = useMessage();
  const dialog = useDialog();

  /* ---------------- 前端已注册菜单的目录 ---------------- */

  interface MenuMeta {
    title: string;
    /** 父菜单的 permission key，顶级为 null */
    parentKey: string | null;
  }

  /**
   * permission key -> 中文标题 + 父级。
   * <p>
   * menu 表存的就是前端 meta.permissions 的第一个 key（users / roles / menu / files …），
   * 后端按同一 key 剔除登录载荷里的权限，所以前后端必须用这一套 key，不能换成 route name。
   * 目录从静态 asyncRoutes 收集，被隐藏的菜单标题也在这里找得到。
   */
  const menuCatalog = computed(() => {
    const catalog = new Map<string, MenuMeta>();
    const walk = (list: any[], parentKey: string | null) => {
      (list || []).forEach((route: any) => {
        if (!route?.name) return;
        const key = permissionKeyOf(route);
        let childParent = parentKey;
        // 同一个 key 只建一个菜单节点：users 组与它的默认子页 users_list 共用一个 key
        if (key && !route.meta?.hidden && !catalog.has(key)) {
          catalog.set(key, { title: routeTitle(route) || key, parentKey });
          childParent = key;
        }
        walk(route.children || [], childParent);
      });
    };
    walk(asyncRoutes as any[], null);
    return catalog;
  });

  const knownMenuKeys = computed(() => new Set(menuCatalog.value.keys()));

  function permissionKeyOf(route: any): string {
    const perms = route?.meta?.permissions;
    return Array.isArray(perms) && perms.length ? perms[0] : '';
  }

  function routeTitle(route: any): string {
    return tr(route?.meta?.title) || route?.name || '';
  }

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

  /** 内置菜单：隐藏/删除会把自己锁在外面，前后端都拒绝 */
  const BUILTIN_KEYS = new Set(['users', 'roles', 'menu']);
  const builtinSelected = computed(
    () => !!selectedRow.value && BUILTIN_KEYS.has(selectedRow.value.menu)
  );

  const treeData = computed<TreeOption[]>(() => toTreeOptions(rows.value));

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
      { class: ['ace-menu-manage__label', hidden ? 'is-hidden' : ''] },
      option.label as string
    );
  }

  function renderSuffix({ option }: { option: TreeOption }) {
    const row = (option as any).raw as MenuRow;
    const tags: VNode[] = [];
    if (row.visible === MENU_VISIBLE_HIDDEN) {
      tags.push(
        h(NTag, { size: 'small', type: 'warning', bordered: false, key: 'hidden' }, {
          default: () => '隐藏',
        })
      );
    }
    if (BUILTIN_KEYS.has(row.menu)) {
      tags.push(
        h(NTag, { size: 'small', bordered: false, key: 'builtin' }, { default: () => '内置' })
      );
    }
    if (!knownMenuKeys.value.has(row.menu)) {
      tags.push(
        h(NTag, { size: 'small', type: 'error', bordered: false, key: 'orphan' }, {
          default: () => '未注册',
        })
      );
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
    if (row) {
      form.menu = row.menu;
      form.visible = row.visible || MENU_VISIBLE_SHOW;
      form.baselineMenu = row.menu;
      form.baselineVisible = form.visible;
    }
  }

  function onExpandedKeys(keys: Array<string | number>) {
    expandedKeys.value = keys.map((k) => Number(k));
  }

  function toggleExpand() {
    expandedKeys.value = expandedKeys.value.length
      ? []
      : flatten(rows.value).map((row) => row.menuId);
  }

  const childCount = computed(() => selectedRow.value?.children?.length || 0);

  function parentLabel(row: MenuRow) {
    if (!row.parentId) return '—（顶级菜单）';
    return row.parentMenu && row.parentMenu !== '0' ? displayName(row.parentMenu) : '—（顶级菜单）';
  }

  /* ---------------- 右侧编辑 ---------------- */

  const saving = ref(false);
  const form = reactive({
    menu: '',
    visible: MENU_VISIBLE_SHOW as MenuRow['visible'],
    baselineMenu: '',
    baselineVisible: MENU_VISIBLE_SHOW as MenuRow['visible'],
  });

  const canSave = computed(
    () =>
      !!selectedRow.value &&
      form.menu.trim().length > 0 &&
      (form.menu.trim() !== form.baselineMenu || form.visible !== form.baselineVisible)
  );

  function resetForm() {
    form.menu = form.baselineMenu;
    form.visible = form.baselineVisible;
  }

  async function save() {
    if (!selectedRow.value) return;
    saving.value = true;
    try {
      const payload: { menu?: string; visible?: MenuRow['visible'] } = {};
      if (form.menu.trim() !== form.baselineMenu) payload.menu = form.menu.trim();
      if (form.visible !== form.baselineVisible) payload.visible = form.visible;
      await updateMenu(selectedRow.value.menuId, payload);
      message.success('已保存；侧边栏在下次登录或刷新页面后同步');
      await loadTree(false);
    } catch {
      // 失败信息由 alova 全局拦截器统一弹出，这里不再重复提示
    } finally {
      saving.value = false;
    }
  }

  function remove() {
    if (!selectedRow.value) return;
    const row = selectedRow.value;
    const count = childCount.value;
    dialog.warning({
      title: '删除菜单',
      content: count
        ? `确定删除「${displayName(row.menu)}」及其 ${count} 个子菜单吗？`
        : `确定删除「${displayName(row.menu)}」吗？`,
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

  /* ---------------- 新建 ---------------- */

  const createShow = ref(false);
  const creating = ref(false);
  const createName = ref('');
  const createKey = ref('');
  const createParent = ref<MenuRow | null>(null);

  function openCreate(parent: MenuRow | null = null) {
    createParent.value = parent;
    createName.value = '';
    createKey.value = '';
    createShow.value = true;
  }

  async function submitCreate() {
    const key = (createKey.value || createName.value).trim();
    if (!key) {
      message.warning('请填写菜单名称');
      return;
    }
    creating.value = true;
    try {
      await createMenu({ menu: key, parentId: createParent.value?.menuId ?? null });
      message.success('已创建');
      createShow.value = false;
      await loadTree(false);
    } catch {
      // 全局拦截器已提示
    } finally {
      creating.value = false;
    }
  }

  /* ---------------- 数据加载 ---------------- */

  /** 把 asyncRoutes 里注册的菜单上报，父级先于子级（后端按 parentKey 找父行） */
  function syncPayload() {
    const nodes: MenuSyncNode[] = [];
    const walk = (list: any[], parentKey: string | null) => {
      (list || []).forEach((route: any) => {
        if (!route?.name) return;
        const key = permissionKeyOf(route);
        let childParent = parentKey;
        if (key && !route.meta?.hidden && !nodes.some((node) => node.key === key)) {
          nodes.push({ key, name: routeTitle(route), parentKey });
          childParent = key;
        }
        walk(route.children || [], childParent);
      });
    };
    walk(asyncRoutes as any[], null);
    return nodes;
  }

  async function loadTree(doSync = true) {
    loading.value = true;
    try {
      if (doSync) {
        const nodes = syncPayload();
        if (nodes.length) {
          await syncMenus(nodes);
        }
      }
      const tree = (await getMenuManageTree()) || [];
      rows.value = tree;
      expandedKeys.value = tree.map((row) => row.menuId);
      // 刷新后保持选中
      const current = selectedRow.value;
      if (current) {
        const keep = flatten(tree).find((row) => row.menuId === current.menuId);
        selectedRow.value = keep || null;
        selectedKeys.value = keep ? [keep.menuId] : [];
        if (keep) {
          form.menu = keep.menu;
          form.visible = keep.visible || MENU_VISIBLE_SHOW;
          form.baselineMenu = keep.menu;
          form.baselineVisible = form.visible;
        }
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
    &__grid {
      margin-top: 16px;
    }

    &__tree {
      padding-top: 12px;
    }

    &__label {
      &.is-hidden {
        color: var(--ace-text-3, #9aa0aa);
        text-decoration: line-through;
      }
    }

    &__form {
      padding-top: 12px;
    }

    &__hint {
      font-size: 12px;
      line-height: 18px;
      max-width: 460px;
    }
  }
</style>
