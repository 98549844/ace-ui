<template>
  <!-- 旧页 ace/modules/roles/roles.html 的功能（6 列清单 + 权限编辑 + 清空 + 新建角色），
       换成框架自己的 naive 版式（n-card 页头 + 卡片表格 + 弹窗表单），数据接口不变（/api/roles/*）。 -->
  <div class="ace-roles">
    <div class="n-layout-page-header">
      <n-card :bordered="false" title="角色权限管理">
        角色与权限数据来自 <b>RolesApiController</b>（/api/roles/*），权限开关保存即时生效；清空权限仅 ADMIN 可执行。
      </n-card>
    </div>

    <n-card :bordered="false" class="mt-4 ace-roles__card">
      <div class="ace-roles__toolbar">
        <n-button type="primary" @click="openCreate">
          <template #icon>
            <n-icon><AddOutline /></n-icon>
          </template>
          新增角色
        </n-button>
        <n-button quaternary circle title="刷新" :loading="loading" @click="loadList">
          <template #icon>
            <n-icon><RefreshOutline /></n-icon>
          </template>
        </n-button>
      </div>

      <n-data-table
        :columns="columns"
        :data="roles"
        :loading="loading"
        :row-key="rowKey"
        :bordered="false"
        :single-line="false"
        :pagination="false"
        :default-sort="{ columnKey: 'level', order: 'ascend' }"
      />
    </n-card>

    <!-- 权限编辑：改 Role Description / Role code + 6 个 action 的开关（开关只改本地草稿，点 Submit 才一次提交） -->
    <n-modal
      v-model:show="permShow"
      preset="card"
      class="ace-roles__modal"
      style="width: 680px"
      :title="`Update ${currentRole?.roleCode || ''} permission`"
    >
      <n-form label-placement="left" :label-width="120" size="small" class="ace-roles__form">
        <n-form-item label="Role Description">
          <n-input v-model:value="editForm.roleName" placeholder="Role Description" />
        </n-form-item>
        <n-form-item label="Role code">
          <n-input v-model:value="editForm.roleCode" placeholder="Role code" />
        </n-form-item>
        <n-form-item label="Level">
          <div class="ace-roles__level-row">
            <n-input-number
              v-model:value="editForm.level"
              :min="1"
              :step="5"
              :precision="0"
              style="width: 140px"
              :disabled="!canEditLevel"
            />
            <div class="ace-roles__level-hint">
              <div>数值越小权限越大</div>
              <div class="ace-roles__level-hint-en">
                (SYSTEM 100 / ADMIN 110 / MANAGER 120 / USER 130 / VIEWER 140)
              </div>
            </div>
          </div>
        </n-form-item>
        <n-form-item v-if="!canEditLevel" label=" ">
          <n-text type="warning" depth="1">{{ levelLockReason }}</n-text>
        </n-form-item>
      </n-form>

      <n-data-table
        :columns="permColumns"
        :data="permRows"
        :bordered="false"
        :single-line="false"
        :pagination="false"
        size="small"
        class="ace-roles__perm"
      />

      <template #footer>
        <div class="ace-roles__modal-actions">
          <n-button :disabled="savingEdit" @click="permShow = false">Close</n-button>
          <n-button type="primary" :disabled="!canSubmitEdit" :loading="savingEdit" @click="submitEdit">
            Submit
          </n-button>
        </div>
      </template>
    </n-modal>

    <!-- 新建角色：旧页折叠面板 → naive 弹窗表单，字段与勾选项保持一致 -->
    <n-modal
      v-model:show="createOpen"
      preset="card"
      class="ace-roles__modal"
      style="width: 560px"
      title="Create New Role"
    >
      <n-form ref="createFormRef" :model="form" :rules="createRules" label-placement="left" :label-width="130">
        <n-form-item label="Role Code" path="roleCode">
          <n-input v-model:value="form.roleCode" placeholder="Role Code" />
        </n-form-item>
        <n-form-item label="Role Description" path="roleName">
          <n-input v-model:value="form.roleName" placeholder="Role Description" />
        </n-form-item>
        <n-form-item label="Permission">
          <n-checkbox-group v-model:value="form.actions">
            <n-space>
              <n-checkbox v-for="item in createActions" :key="item.action" :value="item.action" :label="item.label" />
            </n-space>
          </n-checkbox-group>
        </n-form-item>
      </n-form>

      <template #footer>
        <div class="ace-roles__modal-actions">
          <n-button @click="resetForm">Reset</n-button>
          <n-button type="primary" :loading="creating" @click="submitCreate">Submit</n-button>
        </div>
      </template>
    </n-modal>

    <!-- 清空角色全部权限（旧页 artDialog） -->
    <n-modal v-model:show="showClear" preset="card" style="width: 430px" title="Clean role all permission !">
      <div class="ace-roles__dialog-body">
        Are you confirm to CLEAN ALL PERMISSION of <b>{{ clearTarget?.roleCode }}</b> ?
      </div>
      <template #footer>
        <div class="ace-roles__modal-actions">
          <n-button @click="showClear = false">Cancel</n-button>
          <n-button type="primary" :loading="clearing" @click="doClear">Confirm</n-button>
        </div>
      </template>
    </n-modal>

    <n-modal v-model:show="showAlert" preset="card" style="width: 430px" :title="alertTitle">
      <div class="ace-roles__dialog-body">{{ alertContent }}</div>
      <template #footer>
        <div class="ace-roles__modal-actions">
          <n-button type="primary" @click="showAlert = false">OK</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script lang="ts" setup>
  import { computed, h, onMounted, reactive, ref } from 'vue';
  import {
    NButton,
    NCheckbox,
    NCheckboxGroup,
    NDataTable,
    NForm,
    NFormItem,
    NIcon,
    NInput,
    NInputNumber,
    NModal,
    NSpace,
    NSwitch,
    NTag,
    NText,
  } from 'naive-ui';
  import type { DataTableColumns, FormInst, FormRules } from 'naive-ui';
  import { AddOutline, CreateOutline, RefreshOutline, TrashOutline } from '@vicons/ionicons5';
  import { useUserStore } from '@/store/modules/user';
  import { levelOfRoles, setRoleLevels } from '@/utils/authLevel';
  import {
    type RoleRow,
    clearRolePermissions,
    createRole,
    getRoleList,
    getRolePermissions,
    toggleRolePermission,
    updateRole,
  } from '@/api/roles';

  defineOptions({ name: 'RolesListPage' });

  const userStore = useUserStore();

  /* ---------------- 角色表格 ---------------- */

  const roles = ref<RoleRow[]>([]);
  const loading = ref(false);
  const rowKey = (row: RoleRow) => row.roleId;

  /**
   * Code 列 auto fit：整列内容只有数字和空格，按最长字符串估宽即可。
   * 14px 数字约 8.6px / 字符，再留 24px 单元格左右 padding 与 2px 余量。
   */
  function fitCodeColumnWidth(list: RoleRow[]) {
    let maxChars = 'Code'.length;
    list.forEach((row) => {
      const text = (row.permissions || []).map((p) => p.permissionCode).join(' ');
      if (text.length > maxChars) maxChars = text.length;
    });
    return Math.ceil(maxChars * 8.6) + 26;
  }

  async function loadList() {
    loading.value = true;
    try {
      const list = (await getRoleList()) || [];
      // 高权限在前：level 数值越小权限越大，这里再兜底排一次（后端 findAllByLevel 已是升序）
      roles.value = list
        .slice()
        .sort((a, b) => (a.level ?? Number.MAX_SAFE_INTEGER) - (b.level ?? Number.MAX_SAFE_INTEGER));
      // 用后端返回的 level 刷新前端的级别表（改完 level 后按钮的禁用状态立即跟着变）
      setRoleLevels(roles.value);
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : 'role list load failed');
    } finally {
      loading.value = false;
    }
  }

  const columns = computed<DataTableColumns<RoleRow>>(() => [
    { title: '角色名称', key: 'roleName', minWidth: 110, ellipsis: { tooltip: true } },
    { title: 'Role Code', key: 'roleCode', width: 95, ellipsis: { tooltip: true } },
    {
      title: 'Level',
      key: 'level',
      width: 96,
      sorter: (a: RoleRow, b: RoleRow) => (a.level ?? 999) - (b.level ?? 999),
      // 数值越小权限越大，所以 level 越小的高亮成"高级"
      render: (row: RoleRow) =>
        row.level == null
          ? h(NText, { depth: 3 }, { default: () => '—' })
          : h(
              NTag,
              { size: 'small', bordered: false, type: row.level <= 110 ? 'success' : 'default' },
              { default: () => String(row.level) }
            ),
    },
    {
      title: '状态',
      key: 'status',
      width: 80,
      render: (row) =>
        h(
          NTag,
          { size: 'small', bordered: false, type: row.status === 'ACTIVE' ? 'success' : 'error' },
          { default: () => row.status }
        ),
    },
    {
      title: '权限',
      key: 'actions',
      minWidth: 160,
      render: (row) => {
        const list = row.permissions || [];
        if (!list.length) return h(NText, { depth: 3 }, { default: () => '—' });
        return h(NSpace, { size: 4, inline: false }, {
          default: () =>
            list.map((p) =>
              h(NTag, { key: p.action, size: 'small', bordered: false, type: 'info' }, { default: () => p.action })
            ),
        });
      },
    },
    {
      title: 'Code',
      key: 'permissionCode',
      // auto fit：按整列最长内容（含表头）算宽度，保证 "4 2 1 3" 一行显示
      width: fitCodeColumnWidth(roles.value),
      render: (row) => {
        const list = row.permissions || [];
        if (!list.length) return h(NText, { depth: 3 }, { default: () => '—' });
        return h(
          NText,
          {
            type: 'info',
            // 行内样式：NText 的 class 不进 scope，写在 scoped style 里会被摇掉，所以这里直给
            style: 'white-space: nowrap; font-variant-numeric: tabular-nums;',
          },
          { default: () => list.map((p) => p.permissionCode).join(' ') }
        );
      },
    },
    {
      title: '操作',
      key: 'operation',
      width: 150,
      align: 'right',
      render: (row) =>
        h(NSpace, { size: 12, justify: 'end', inline: true, wrap: false }, {
          default: () => [
            h(
              NButton,
              { text: true, type: 'primary', title: 'Update permission', onClick: () => openPermissions(row) },
              {
                icon: () => h(NIcon, null, { default: () => h(CreateOutline) }),
                default: () => '编辑',
              }
            ),
            h(
              NButton,
              {
                text: true,
                type: 'error',
                title: userStore.isAdmin ? 'Clean all permission' : '用户不是ADMIN, 不允许执行该操作',
                disabled: !userStore.isAdmin,
                onClick: () => askClear(row),
              },
              {
                icon: () => h(NIcon, null, { default: () => h(TrashOutline) }),
                default: () => '清空',
              }
            ),
          ],
        }),
    },
  ]);

  /* ---------------- 权限编辑弹窗 ---------------- */

  /** 旧页 tBodyInit 写死的 6 行：action + permissionCode */
  const actionRows = [
    { action: 'ALL', code: '0' },
    { action: 'INSERT', code: '1' },
    { action: 'UPDATE', code: '2' },
    { action: 'DELETE', code: '3' },
    { action: 'SELECT', code: '4' },
    { action: 'DENY', code: '10' },
  ];

  const permShow = ref(false);
  const currentRole = ref<RoleRow | null>(null);

  /**
   * 6 个 action 的编辑态（本地草稿）：拨开关只改这里，不发请求。
   * 点 Submit 时与基线比对，只对真正变化的 action 调一次后端 toggle，
   * 避免旧实现「每拨一次就即时保存一次」造成多次写库和误操作无法撤回。
   */
  const permDraft = ref<Record<string, boolean>>({});
  const permBaseline = ref<Record<string, boolean>>({});

  const editForm = reactive<{ roleCode: string; roleName: string; level: number | null }>({
    roleCode: '',
    roleName: '',
    level: null,
  });
  const editBaseline = reactive<{ roleCode: string; roleName: string; level: number | null }>({
    roleCode: '',
    roleName: '',
    level: null,
  });
  const savingEdit = ref(false);

  /** 我的 rank（越大权限越高）；后端有护栏，这里只用于提前禁用输入框 */
  const myRank = computed(() => levelOfRoles(userStore.roles || []));
  /** 我的 DB level；10 段模型下 rank = 1000 - level */
  const myLevel = computed(() => (myRank.value > 0 ? 1000 - myRank.value : null));

  /** Level 输入框能否编辑：ADMIN 以上 + 不是 SYSTEM + 别改自己持有的角色 + 我的 level 已知 */
  const canEditLevel = computed(() => {
    const role = currentRole.value;
    if (!role) return false;
    if (!userStore.isAdmin) return false;
    if (role.roleCode.toUpperCase() === 'SYSTEM') return false;
    if ((userStore.roles || []).some((r) => String(r).toUpperCase() === role.roleCode.toUpperCase())) {
      return false;
    }
    return myLevel.value !== null;
  });

  const levelLockReason = computed(() => {
    const role = currentRole.value;
    if (!role) return '';
    if (!userStore.isAdmin) return '只有 ADMIN 及以上可以调整角色级别';
    if (role.roleCode.toUpperCase() === 'SYSTEM') return 'SYSTEM 是最高级角色，级别不允许修改';
    if ((userStore.roles || []).some((r) => String(r).toUpperCase() === role.roleCode.toUpperCase())) {
      return '不能调整自己持有的角色（' + role.roleCode + '）的级别';
    }
    if (myLevel.value === null) return '无法确定你自己的级别，已锁定';
    return '';
  });

  const canSubmitEdit = computed(() => {
    if (savingEdit.value) return false;
    const code = editForm.roleCode.trim();
    const name = editForm.roleName.trim();
    if (!code || !name) return false;
    if (code !== editBaseline.roleCode || name !== editBaseline.roleName) return true;
    if (canEditLevel.value && editForm.level !== editBaseline.level) return true;
    return permDirty.value;
  });

  /** 草稿里被拨过的 action（与基线不一致）；Submit 时只提交这些 */
  const permDirtyActions = computed(() =>
    actionRows.map((r) => r.action).filter((a) => !!permDraft.value[a] !== !!permBaseline.value[a])
  );
  const permDirty = computed(() => permDirtyActions.value.length > 0);

  /** 由草稿派生：拨开关只改本地，表格跟着重算 */
  const permRows = computed(() => actionRows.map((r) => ({ ...r, granted: !!permDraft.value[r.action] })));

  const permColumns = computed<DataTableColumns<{ action: string; code: string; granted: boolean }>>(() => [
    { title: 'Action', key: 'action', width: 160 },
    {
      title: 'Permission code',
      key: 'code',
      width: 160,
      render: (row) => h(NText, { type: row.granted ? 'info' : undefined }, { default: () => row.code }),
    },
    {
      title: 'Status',
      key: 'granted',
      render: (row) =>
        h(NSpace, { size: 8, align: 'center', inline: false }, {
          default: () => [
            h(NSwitch, {
              size: 'small',
              value: row.granted,
              disabled: savingEdit.value,
              onUpdateValue: (v: boolean) => {
                permDraft.value = { ...permDraft.value, [row.action]: v };
              },
            }),
            h(NText, { type: row.granted ? 'success' : undefined, depth: row.granted ? 1 : 3 }, {
              default: () => (row.granted ? 'YES' : 'NO'),
            }),
          ],
        }),
    },
  ]);

  /** 把某个角色的权限明细写进草稿与基线；打开弹窗、或提交失败后回滚都用它 */
  function seedPermDraft(perms: RoleRow['permissions']) {
    const granted = new Set((perms || []).map((p) => p.action));
    permDraft.value = Object.fromEntries(actionRows.map((r) => [r.action, granted.has(r.action)]));
    permBaseline.value = { ...permDraft.value };
  }

  function openPermissions(role: RoleRow) {
    currentRole.value = role;
    editForm.roleCode = role.roleCode;
    editForm.roleName = role.roleName;
    editBaseline.roleCode = role.roleCode;
    editBaseline.roleName = role.roleName;
    editForm.level = role.level ?? null;
    editBaseline.level = role.level ?? null;
    seedPermDraft(role.permissions);
    permShow.value = true;
  }

  async function submitEdit() {
    const role = currentRole.value;
    if (!role || !canSubmitEdit.value) return;
    const roleCode = editForm.roleCode.trim();
    const roleName = editForm.roleName.trim();
    const changedActions = [...permDirtyActions.value];
    const metaChanged =
      roleCode !== editBaseline.roleCode ||
      roleName !== editBaseline.roleName ||
      (canEditLevel.value && editForm.level !== editBaseline.level);
    savingEdit.value = true;
    try {
      let newCode = roleCode;
      if (metaChanged) {
        // level 只在允许编辑且真的改过时才带上，避免触发后端护栏报错
        const sendLevel =
          canEditLevel.value && editForm.level !== editBaseline.level && editForm.level != null
            ? editForm.level
            : undefined;
        const saved = await updateRole(role.roleId, { roleCode, roleName, level: sendLevel });
        newCode = saved?.roleCode || roleCode;
        const newName = saved?.roleName || roleName;
        role.roleCode = newCode;
        role.roleName = newName;
        role.level = saved?.level ?? role.level;
        editBaseline.roleCode = newCode;
        editBaseline.roleName = newName;
        editBaseline.level = role.level ?? null;
        editForm.level = role.level ?? null;
      }
      // 权限：只对变化的 action 各调一次后端 toggle（服务端是翻转语义），失败的立刻报出来并保留弹窗
      for (const action of changedActions) {
        try {
          await toggleRolePermission(role.roleId, action);
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'toggle failed';
          alertDialog('错误', `${action} ${permDraft.value[action] ? 'enable' : 'disable'} failed: ${msg}`);
          // 前面的 action 可能已经落库：拉一次最新权限把草稿/基线对齐，避免再次 Submit 时重复翻转
          const fresh = await getRolePermissions(role.roleId).catch(() => null);
          if (fresh) {
            role.permissions = fresh.permissions || [];
            seedPermDraft(role.permissions);
          }
          return;
        }
      }
      permShow.value = false;
      const what = [metaChanged ? `Role ${newCode}` : '', changedActions.length ? 'permission' : '']
        .filter(Boolean)
        .join(' and ');
      alertDialog('Success', `${what || 'Role'} updated successfully`);
      await loadList();
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : 'update role failed');
    } finally {
      savingEdit.value = false;
    }
  }

  /* ---------------- 清空权限 ---------------- */

  const showClear = ref(false);
  const clearing = ref(false);
  const clearTarget = ref<RoleRow | null>(null);

  function askClear(role: RoleRow) {
    if (!userStore.isAdmin) {
      alertDialog('用户权限不足', '用户不是ADMIN, 不允许执行该操作');
      return;
    }
    clearTarget.value = role;
    showClear.value = true;
  }

  async function doClear() {
    const role = clearTarget.value;
    if (!role) return;
    clearing.value = true;
    try {
      await clearRolePermissions(role.roleId);
      role.permissions = [];
      showClear.value = false;
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : 'clean permission failed');
    } finally {
      clearing.value = false;
    }
  }

  /* ---------------- 新建角色 ---------------- */

  const createOpen = ref(false);
  const creating = ref(false);
  const createFormRef = ref<FormInst | null>(null);
  const createActions = [
    { action: 'SELECT', label: 'select' },
    { action: 'UPDATE', label: 'update' },
    { action: 'INSERT', label: 'insert' },
    { action: 'DELETE', label: 'delete' },
  ];
  const form = reactive({ roleCode: '', roleName: '', actions: [] as string[] });
  const createRules: FormRules = {
    roleCode: { required: true, message: 'Role Code 不能为空', trigger: ['blur', 'input'] },
    roleName: { required: true, message: 'Role Description 不能为空', trigger: ['blur', 'input'] },
  };

  function openCreate() {
    resetForm();
    createOpen.value = true;
  }

  function resetForm() {
    form.roleCode = '';
    form.roleName = '';
    form.actions = [];
    createFormRef.value?.restoreValidation();
  }

  async function submitCreate() {
    try {
      await createFormRef.value?.validate();
    } catch {
      return;
    }
    creating.value = true;
    try {
      await createRole({
        roleCode: form.roleCode.trim(),
        roleName: form.roleName.trim(),
        actions: [...form.actions],
      });
      await loadList();
      resetForm();
      createOpen.value = false;
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : 'create role failed');
    } finally {
      creating.value = false;
    }
  }

  /* ---------------- 提示框 ---------------- */

  const showAlert = ref(false);
  const alertTitle = ref('');
  const alertContent = ref('');

  function alertDialog(title: string, content: string) {
    alertTitle.value = title;
    alertContent.value = content;
    showAlert.value = true;
  }

  onMounted(() => {
    loadList();
  });
</script>

<style lang="less" scoped>
  .ace-roles {
    /* 工具条：新增按钮在左、刷新在右，与框架 demo 的表格标题位对齐 */
    &__toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }

    &__card {
      :deep(.n-data-table .n-data-table-th) {
        font-weight: 600;
      }
    }

    /* 弹窗：权限表上留一点间隙，底部按钮右对齐 */
    &__perm {
      margin-top: 4px;
    }

    &__modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }

    &__dialog-body {
      font-size: 14px;
      line-height: 22px;
    }

    /* Level 输入 + 提示文字同一行：输入框定宽，提示占剩余宽度并可换行 */
    &__level-row {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      width: 100%;
    }

    &__level-hint {
      font-size: 12px;
      line-height: 20px;
      flex: 1 1 auto;
      min-width: 0;
      color: var(--ace-text-3, #9aa0aa);
    }

    /* 英文档位说明固定一行：字号再收一档，且不折行 */
    &__level-hint-en {
      font-size: 11px;
      line-height: 18px;
      white-space: nowrap;
      letter-spacing: -0.1px;
    }

    :deep(.n-modal .n-card__content) {
      font-size: 14px;
    }
  }

  /* 暗色：页头说明与表格间隙用项目变量兜底 */
  body.ace-dark .ace-roles {
    &__dialog-body {
      color: var(--ace-text);
    }
  }
</style>
