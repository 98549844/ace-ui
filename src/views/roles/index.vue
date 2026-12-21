<template>
  <!-- 旧页 ace/modules/roles/roles.html：6 列角色表格 + 可折叠的新建角色面板 + 权限编辑弹窗。
       数据来自 RolesNaiveController（/naive/roles/*），行为与旧页一致。 -->
  <n-config-provider :theme-overrides="aceDialogTheme">
    <div class="ace-roles">
      <div class="page-header">
        <h1>
          Roles
          <small>
            <i class="ace-fa icon-double-angle">&#xf101;</i>
            Role list
          </small>
        </h1>
      </div>

      <div class="table-wrap">
        <table class="table table-bordered table-hover">
          <thead>
            <tr>
              <th>Role Description</th>
              <th>Role code</th>
              <th>Status</th>
              <th>Action</th>
              <th>Code</th>
              <th>Operation</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="role in roles" :key="role.roleId">
              <td>{{ role.roleName }}</td>
              <td>{{ role.roleCode }}</td>
              <td :class="role.status === 'ACTIVE' ? 'blue' : 'red'">{{ role.status }}</td>
              <td>
                <span v-for="p in role.permissions" :key="'a-' + p.action" class="perm-text">
                  {{ p.action }}&nbsp;&nbsp;
                </span>
              </td>
              <td>
                <span v-for="p in role.permissions" :key="'c-' + p.action" class="blue perm-text">
                  {{ p.permissionCode }}&nbsp;&nbsp;
                </span>
              </td>
              <td>
                <div class="btn-group">
                  <button type="button" class="btn btn-xs btn-info" title="Update permission" @click="openPermissions(role)">
                    <i class="ace-fa bigger-120">&#xf040;</i>
                  </button>
                  <button type="button" class="btn btn-xs btn-danger" title="Clean all permission" @click="askClear(role)">
                    <i class="ace-fa bigger-120">&#xf014;</i>
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!roles.length && !loading">
              <td colspan="6" class="center text-muted">No roles</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="hr hr-24"></div>

      <div class="widget-col">
        <div class="widget-box" :class="{ collapsed: !createOpen }">
          <div class="widget-header" @click="createOpen = !createOpen">
            <h4 class="widget-title">
              <i class="ace-fa widget-title-icon">&#xf067;</i>
              Create New Role
            </h4>
            <div class="widget-toolbar">
              <a href="#" @click.prevent.stop="createOpen = !createOpen">
                <i v-if="createOpen" class="ace-fa">&#xf077;</i>
                <i v-else class="ace-fa">&#xf078;</i>
              </a>
            </div>
          </div>
          <div v-show="createOpen" class="widget-body">
            <div class="widget-main">
              <form ref="createForm" class="form-horizontal" @submit.prevent="submitCreate">
                <div class="form-group">
                  <label class="control-label" for="roleCode">Role Code</label>
                  <div class="control-input code-input">
                    <input id="roleCode" v-model="form.roleCode" type="text" required placeholder="Role Code" />
                  </div>
                </div>

                <div class="form-group">
                  <label class="control-label" for="roleName">Role Description</label>
                  <div class="control-input">
                    <input id="roleName" v-model="form.roleName" type="text" required placeholder="Role Description" />
                  </div>
                </div>

                <div class="form-checkboxes">
                  <label v-for="item in createActions" :key="item.action" class="ace-check">
                    <input v-model="form.actions" type="checkbox" :value="item.action" />
                    <span class="lbl">{{ item.label }}</span>
                  </label>
                </div>

                <div class="form-actions">
                  <div class="actions-inner">
                    <button type="submit" class="btn btn-info" :disabled="creating">
                      <i class="ace-fa bigger-110">&#xf00c;</i>
                      Submit
                    </button>
                    <button type="reset" class="btn btn-reset" @click.prevent="resetForm">
                      <i class="ace-fa bigger-110">&#xf112;</i>
                      Reset
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      <!-- 旧页 #modal-table：深蓝标题条的权限编辑弹窗（旧页 jQuery 缺失无法打开，样式按模板还原） -->
      <Teleport to="body">
        <div v-if="permShow" class="ace-modal-overlay" @click.self="permShow = false">
          <div class="ace-modal">
            <div class="ace-modal-header">
              <strong>Update {{ currentRole?.roleCode }} permission</strong>
              <button type="button" class="close" @click="permShow = false"><span>&times;</span></button>
            </div>
            <div class="ace-modal-body">
              <!-- 旧页没有这两项，按用户要求补：可改 Role description / Role code，
                   权限开关是即时保存的，所以只有这两项变了 Submit 才可用 -->
              <div class="ace-modal-form">
                <div class="form-group">
                  <label class="control-label" for="editRoleName">Role Description</label>
                  <div class="control-input">
                    <input id="editRoleName" v-model="editForm.roleName" type="text" placeholder="Role Description" />
                  </div>
                </div>
                <div class="form-group">
                  <label class="control-label" for="editRoleCode">Role code</label>
                  <div class="control-input">
                    <input id="editRoleCode" v-model="editForm.roleCode" type="text" placeholder="Role code" />
                  </div>
                </div>
              </div>
              <table class="table table-striped table-bordered table-hover">
                <thead>
                  <tr class="center">
                    <th>Action</th>
                    <th>Permission code</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in actionRows" :key="row.action">
                    <td>
                      <span class="action-name"><strong>{{ row.action }}</strong></span>
                      <span
                        class="ace-switch"
                        :class="{ off: !isGranted(row.action) }"
                        role="switch"
                        :aria-checked="isGranted(row.action)"
                        @click="onToggle(row.action)"
                      >
                        <span class="switch-yes">YES</span>
                        <span class="switch-no">NO</span>
                      </span>
                    </td>
                    <td :class="{ blue: isGranted(row.action) }">{{ row.code }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="ace-modal-footer">
              <button
                type="button"
                class="btn btn-sm btn-info"
                :disabled="!canSubmitEdit"
                @click="submitEdit"
              >
                <i class="ace-fa">&#xf00c;</i>
                {{ savingEdit ? 'Saving...' : 'Submit' }}
              </button>
              <button type="button" class="btn btn-sm btn-close" @click="permShow = false">
                <i class="ace-fa">&#xf00d;</i>
                Close
              </button>
            </div>
          </div>
        </div>
      </Teleport>

      <!-- 旧页 artDialog：清空角色全部权限 -->
      <n-modal v-model:show="showClear" preset="card" class="ace-dialog" style="width: 430px" title="Clean role all permission !">
        <div class="ace-dialog-body">Are you confirm to CLEAN ALL PERMISSION ?</div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button @click="showClear = false">Cancel</n-button>
            <n-button type="primary" :loading="clearing" @click="doClear">Confirm</n-button>
          </div>
        </template>
      </n-modal>

      <n-modal v-model:show="showAlert" preset="card" class="ace-dialog" style="width: 430px" :title="alertTitle">
        <div class="ace-dialog-body">{{ alertContent }}</div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button type="primary" @click="showAlert = false">OK</n-button>
          </div>
        </template>
      </n-modal>
    </div>
  </n-config-provider>
</template>

<script lang="ts" setup>
  import { computed, onMounted, reactive, ref } from 'vue';
  import { useUserStore } from '@/store/modules/user';
  import {
    type RoleRow,
    clearRolePermissions,
    createRole,
    getRoleList,
    toggleRolePermission,
    updateRole,
  } from '@/api/roles';

  defineOptions({ name: 'RolesListPage' });

  /** 弹窗/按钮还原 Bootstrap3（与 Gallery / Media / Users 用同一份主题覆盖） */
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

  const userStore = useUserStore();

  /* ---------------- 角色表格 ---------------- */

  const roles = ref<RoleRow[]>([]);
  const loading = ref(false);

  async function loadList() {
    loading.value = true;
    try {
      roles.value = (await getRoleList()) || [];
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : 'role list load failed');
    } finally {
      loading.value = false;
    }
  }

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

  /* 弹窗里可编辑的两个字段（权限开关是即时保存的，这两个要手动 Submit） */
  const editForm = reactive({ roleCode: '', roleName: '' });
  const editBaseline = reactive({ roleCode: '', roleName: '' });
  const savingEdit = ref(false);

  const canSubmitEdit = computed(() => {
    if (savingEdit.value) return false;
    const code = editForm.roleCode.trim();
    const name = editForm.roleName.trim();
    if (!code || !name) return false;
    return code !== editBaseline.roleCode || name !== editBaseline.roleName;
  });

  function isGranted(action: string) {
    return !!currentRole.value?.permissions?.some((p) => p.action === action);
  }

  function openPermissions(role: RoleRow) {
    currentRole.value = role;
    editForm.roleCode = role.roleCode;
    editForm.roleName = role.roleName;
    editBaseline.roleCode = role.roleCode;
    editBaseline.roleName = role.roleName;
    permShow.value = true;
  }

  async function submitEdit() {
    const role = currentRole.value;
    if (!role || !canSubmitEdit.value) return;
    const roleCode = editForm.roleCode.trim();
    const roleName = editForm.roleName.trim();
    savingEdit.value = true;
    try {
      const saved = await updateRole(role.roleId, { roleCode, roleName });
      const newCode = saved?.roleCode || roleCode;
      const newName = saved?.roleName || roleName;
      role.roleCode = newCode;
      role.roleName = newName;
      editBaseline.roleCode = newCode;
      editBaseline.roleName = newName;
      // 旧页式交互：先关弹窗，再提示成功，最后重新拉列表把记录刷成新值
      permShow.value = false;
      alertDialog('Success', `Role ${newCode} updated successfully`);
      await loadList();
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : 'update role failed');
    } finally {
      savingEdit.value = false;
    }
  }

  async function onToggle(action: string) {
    const role = currentRole.value;
    if (!role) return;
    try {
      const res = await toggleRolePermission(role.roleId, action);
      const list = role.permissions || [];
      if (res?.result) {
        if (!list.some((p) => p.action === action)) {
          list.push({
            permissionsId: 0,
            permissionCode: res.pCode || '',
            action,
            enabled: true,
          });
        }
      } else {
        role.permissions = list.filter((p) => p.action !== action);
      }
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : 'update permission failed');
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
  const createForm = ref<HTMLFormElement | null>(null);
  const createActions = [
    { action: 'SELECT', label: 'select' },
    { action: 'UPDATE', label: 'update' },
    { action: 'INSERT', label: 'insert' },
    { action: 'DELETE', label: 'delete' },
  ];
  const form = reactive({ roleCode: '', roleName: '', actions: [] as string[] });

  function resetForm() {
    form.roleCode = '';
    form.roleName = '';
    form.actions = [];
    createForm.value?.reset();
  }

  async function submitCreate() {
    if (!form.roleCode.trim() || !form.roleName.trim()) {
      alertDialog('Info', 'Role Description / Role Code 不能为空');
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
  /* 数值取自旧页 http://localhost:8088/ace/roles.html 的 computed style */
  .ace-roles {
    font-size: 13px;
    color: #393939;

    .page-header {
      margin-bottom: 12px;
      padding-bottom: 16px;
      border-bottom: 1px dotted #e2e2e2;

      h1 {
        margin: 0 8px;
        font-size: 24px;
        font-weight: 100;
        line-height: 26.4px;
        color: #2679b5;
      }

      h1 small {
        margin-left: 6px;
        font-size: 14px;
        font-weight: 400;
        color: #8089a0;
      }

      .icon-double-angle {
        margin-right: 3px;
        color: #aaa;
      }
    }

    /* 表格 */
    .table-wrap {
      overflow-x: auto;
    }

    .table {
      width: 100%;
      margin-bottom: 20px;
      border: 1px solid #ddd;
      border-collapse: collapse;
      font-size: 13px;

      th,
      td {
        padding: 8px;
        border: 1px solid #ddd;
        text-align: left;
        vertical-align: top;
      }

      thead tr {
        background: linear-gradient(#f8f8f8 0, #ececec 100%) repeat-x #f2f2f2;
      }

      th {
        border-top: 0;
        border-bottom: 2px solid #ddd;
        font-weight: 700;
        color: #707070;
      }

      td {
        color: #393939;
        line-height: 18.5714px;
      }

      td .perm-text {
        white-space: normal;
      }

      td .blue.perm-text {
        white-space: nowrap;
      }

      /* 旧页 td.blue / td.red 覆盖 td 自身颜色 */
      td.blue {
        color: #478fca;
      }

      td.red {
        color: #dd5a43;
      }

      tbody tr:hover > td {
        background: #f2f9fc;
      }

      .center {
        text-align: center;
      }

      .text-muted {
        color: #999;
      }
    }

    .blue {
      color: #478fca;
    }

    .red {
      color: #dd5a43;
    }

    .perm-text {
      /* 旧页 action/code 用 &nbsp;&nbsp; 分隔，窄屏可在 span 之间换行 */
      white-space: normal;
    }

    /* 操作按钮 */
    .btn-group {
      display: inline-flex;

      .btn {
        box-sizing: border-box;
        margin: 0 0 0 -1px;
        padding: 3px 5px;
        border: 1px solid transparent;
        border-radius: 0;
        font-size: 12px;
        line-height: 18px;
        color: #fff;
        cursor: pointer;

        &:first-child {
          margin-left: 0;
        }
      }

      .btn-info {
        border-color: #61a0c8;
        background: #6fb3e0;
      }

      .btn-danger {
        border-color: #bb4b39;
        background: #d15b47;
      }

      .btn i {
        font-size: 14.4px;
      }
    }

    /* 分割线 hr hr-24 */
    .hr-24 {
      margin: 24px 0;
      border-top: 1px solid rgb(0 0 0 / 11%);
    }

    /* 旧页 col-xs-5 的宽度：所有宽度下都是 41.6667% */
    .widget-col {
      box-sizing: border-box;
      width: 41.6667%;
      padding: 0 12px;
    }

    .widget-box {
      margin-bottom: 7px;
      border: 1px solid #ccc;
      border-radius: 0;
      background: #fff;
    }

    .widget-header {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-sizing: border-box;
      min-height: 38px;
      padding: 0 0 0 12px;
      background: linear-gradient(#fff 0, #eee 100%) repeat-x #f7f7f7;
      color: #669fc7;
      cursor: pointer;
      user-select: none;

      .widget-title {
        margin: 0;
        font-size: 18px;
        font-weight: 400;
        line-height: 36px;
        color: #669fc7;
      }

      .widget-title-icon {
        margin-right: 5px;
        font-size: 14px;
      }

      .widget-toolbar {
        padding-right: 12px;

        a {
          color: #a0b4c9;
          text-decoration: none;
        }
      }
    }

    .widget-box.collapsed .widget-body {
      display: none;
    }

    .widget-main {
      padding: 12px;
    }

    /* 表单 */
    .form-group {
      display: flex;
      align-items: flex-start;
      margin: 0 0 15px;

      .control-label {
        box-sizing: border-box;
        flex: 0 0 25%;
        padding-top: 7px;
        font-size: 14px;
        font-weight: 400;
        line-height: 21px;
        color: #393939;
        text-align: right;
      }

      .control-input {
        flex: 1 1 auto;
        min-width: 0;
        padding: 0 12px;

        &.code-input input {
          width: 41.6667%;
        }

        input {
          box-sizing: border-box;
          width: 100%;
          padding: 5px 4px 6px;
          border: 1px solid #d5d5d5;
          border-radius: 0;
          background: #fff;
          font-size: 14px;
          line-height: 21px;
          color: #858585;
          outline: none;

          &::placeholder {
            color: #999;
          }
        }
      }
    }

    /* Ace 复选框：16px 方框 + FontAwesome 对勾 */
    .form-checkboxes {
      margin-top: 7px;

      .ace-check {
        display: block;
        box-sizing: border-box;
        height: 21px;
        min-height: 21px;
        margin-bottom: 7.5px;
        font-size: 14px;
        line-height: 21px;
        cursor: pointer;

        input {
          position: absolute;
          width: 1px;
          height: 1px;
          opacity: 0;
        }

        .lbl {
          display: inline-block;
          min-height: 18px;
          font-size: 14px;
          line-height: 20px;
          vertical-align: middle;

          &::before {
            content: '\f00c';
            display: inline-block;
            box-sizing: border-box;
            width: 16px;
            height: 16px;
            margin-right: 4px;
            border: 1px solid #c8c8c8;
            border-radius: 0;
            background: #fafafa;
            color: transparent;
            font-family: FontAwesomeLegacy, sans-serif;
            font-size: 12px;
            line-height: 14px;
            text-align: center;
            vertical-align: middle;
          }
        }

        input:checked + .lbl::before {
          border-color: #32a3ce;
          color: #32a3ce;
        }
      }
    }

    .form-actions {
      margin: 20px 0;
      padding: 19px 20px 20px;
      border-top: 1px solid #e5e5e5;
      background: #f5f5f5;

      /* 旧页 .col-md-offset-3.col-md-9 包裹按钮 */
      .actions-inner {
        margin-left: 25%;
        padding: 0 12px;
      }
    }

    /* 旧页用 bootstrap 栅格：<768px 时 label/input 竖排、按钮不再偏移 */
    @media (max-width: 767px) {
      .form-group {
        display: block;

        .control-label {
          display: block;
          padding: 0 0 4px;
          text-align: left;
        }

        .control-input {
          padding: 0;

          &.code-input input {
            width: 100%;
          }
        }
      }

      .form-actions .actions-inner {
        margin-left: 0;
        padding: 0;
      }
    }

    .btn {
      box-sizing: border-box;
      padding: 6px 12px;
      border-radius: 0;
      font-size: 14px;
      line-height: 20px;
      color: #fff;
      cursor: pointer;

      .ace-fa {
        margin-right: 3px;
        font-size: 15.4px;
        vertical-align: middle;
      }
    }

    .btn-info {
      border: 5px solid #6fb3e0;
      background: #6fb3e0;

      &:hover {
        border-color: #4f99c6;
        background: #4f99c6;
      }
    }

    .btn-reset {
      margin-left: 23.7px;
      border: 5px solid #abbac3;
      background: #abbac3;

      &:hover {
        border-color: #8b9aa3;
        background: #8b9aa3;
      }
    }

    .btn-sm {
      padding: 4px 9px;
      border-width: 4px;
      font-size: 13px;
    }

    /* 暗色: 表格/widget 卡片/表单/操作条都是硬编码的 light 配色 */
    body.ace-dark & {
      color: var(--ace-text);

      .page-header {
        border-bottom-color: var(--ace-border);

        h1 small,
        .icon-double-angle {
          color: var(--ace-text-weak);
        }
      }

      .hr-24 {
        border-top-color: var(--ace-border);
      }

      .table {
        border-color: var(--ace-border);

        th,
        td {
          border-color: var(--ace-border);
        }

        thead tr {
          background: var(--ace-head-bg);
        }

        th {
          border-bottom-color: var(--ace-border);
          color: var(--ace-text);
        }

        td {
          color: var(--ace-text);
        }

        tbody tr:hover > td {
          background: var(--ace-hover);
        }

        .text-muted {
          color: var(--ace-text-weak);
        }
      }

      .widget-box {
        background: var(--ace-surface);
        border-color: var(--ace-border);
      }

      .widget-header {
        background: var(--ace-head-bg);
        border-bottom: 1px solid var(--ace-border);
      }

      .form-group {
        .control-label {
          color: var(--ace-text);
        }

        .control-input input {
          background: transparent;
          border-color: var(--ace-border);
          color: var(--ace-text);

          &::placeholder {
            color: var(--ace-text-weak);
          }
        }
      }

      .form-checkboxes .ace-check .lbl::before {
        background: var(--ace-head-bg);
        border-color: var(--ace-border);
      }

      .form-actions {
        background: var(--ace-head-bg);
        border-top-color: var(--ace-border);
      }
    }
  }

  /* 权限弹窗内容 teleport 到 body，样式写在这里(非 scoped 见下) */
</style>

<!-- Teleport 到 body 的弹窗拿不到 scoped 属性，单独写非 scoped 规则 -->
<style lang="less">
  .ace-modal-overlay {
    position: fixed;
    inset: 0;
    z-index: 2050;
    overflow-y: auto;
    background: rgb(0 0 0 / 35%);

    .ace-modal {
      box-sizing: border-box;
      width: 600px;
      max-width: calc(100vw - 20px);
      margin: 30px auto;
      border: 1px solid rgb(0 0 0 / 20%);
      border-radius: 0;
      background: #fff;
    }

    .ace-modal-header {
      position: relative;
      padding: 0 0 0 12px;
      background: #307ecc;
      color: #fff;
      line-height: 38px;

      strong {
        font-size: 14px;
        font-weight: 700;
        color: #fff;
      }

      .close {
        position: absolute;
        top: 0;
        right: 8px;
        padding: 0;
        border: 0;
        background: transparent;
        color: #000;
        font-size: 32px;
        line-height: 38px;
        opacity: 0.45;
        cursor: pointer;

        span {
          color: #fff;
        }

        &:hover {
          opacity: 0.8;
        }
      }
    }

    .ace-modal-body {
      padding: 0;

      /* 新增的 Role description / Role code 编辑区（旧页没有，按表单风格补） */
      .ace-modal-form {
        padding: 12px 12px 2px;
        border-bottom: 1px solid #ddd;

        .form-group {
          display: flex;
          align-items: flex-start;
          margin: 0 0 10px;
        }

        .control-label {
          box-sizing: border-box;
          flex: 0 0 130px;
          padding-top: 7px;
          font-size: 14px;
          font-weight: 400;
          line-height: 21px;
          color: #393939;
          text-align: right;
        }

        .control-input {
          flex: 1 1 auto;
          min-width: 0;
          padding-left: 12px;

          input {
            box-sizing: border-box;
            width: 100%;
            padding: 5px 4px 6px;
            border: 1px solid #d5d5d5;
            border-radius: 0;
            background: #fff;
            font-size: 14px;
            line-height: 21px;
            color: #858585;
            outline: none;

            &:focus {
              border-color: #6fb3e0;
            }
          }
        }
      }

      .table {
        width: 100%;
        margin-bottom: 0;
        border: 1px solid #ddd;
        border-top: 0;
        border-collapse: collapse;
        font-size: 13px;

        th,
        td {
          padding: 8px;
          border: 1px solid #ddd;
          text-align: left;
          vertical-align: top;
        }

        td {
          color: #393939;
        }

        thead th {
          font-weight: 700;
          color: #707070;
        }

        thead tr {
          background: linear-gradient(#f8f8f8 0, #ececec 100%) repeat-x #f2f2f2;
        }

        tbody tr:nth-child(odd) > td {
          background: #f9f9f9;
        }

        tbody tr:hover > td {
          background: #f5f5f5;
        }
      }

      .action-name {
        display: inline-block;
        width: 56px;
        margin-right: 4px;
        font-size: 13px;
        line-height: 24px;
        vertical-align: middle;
      }

      .blue {
        color: #478fca;
      }

      td.blue {
        color: #478fca;
      }
    }

    .ace-modal-footer {
      padding: 12px 15px 14px;
      border-top: 1px solid #e4e9ee;
      background: #eff3f8;
      text-align: right;

      /* 旧页 footer 按钮：btn-sm btn-info（新增的 Submit 同款，Close 用 btn 默认灰白） */
      .btn {
        box-sizing: border-box;
        padding: 4px 9px;
        border: 4px solid #6fb3e0;
        border-radius: 0;
        background: #6fb3e0;
        font-size: 13px;
        line-height: 18px;
        color: #fff;
        cursor: pointer;

        .ace-fa {
          margin-right: 3px;
          font-size: 13px;
        }

        &:hover {
          border-color: #4f99c6;
          background: #4f99c6;
        }

        &.btn-close {
          padding: 7px 12px;
          border: 1px solid #ccc;
          background: #fff;
          color: #333;

          &:hover {
            border-color: #adadad;
            background: #ebebeb;
          }
        }

        &:disabled,
        &[disabled] {
          border-color: #6fb3e0;
          background: #6fb3e0;
          opacity: 0.65;
          cursor: not-allowed;
        }

        &.btn-close:disabled {
          border-color: #ccc;
          background: #fff;
        }
      }

      .btn + .btn {
        margin-left: 6px;
      }
    }

    /* Ace 开关（与 Users 列表同一套外观）：只显示当前状态那一侧文案 */
    .ace-switch {
      position: relative;
      display: inline-block;
      width: 56px;
      height: 24px;
      margin-left: 4px;
      vertical-align: middle;
      cursor: pointer;

      &::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        box-sizing: border-box;
        width: 56px;
        height: 24px;
        border-radius: 12px;
        background: #468fcc;
      }

      .switch-yes,
      .switch-no {
        position: absolute;
        top: 0;
        width: 34px;
        color: #fff;
        font-size: 12px;
        line-height: 24px;
        text-align: center;
        pointer-events: none;
      }

      .switch-yes {
        left: 0;
      }

      .switch-no {
        left: 22px;
      }

      &:not(.off) .switch-no,
      &.off .switch-yes {
        visibility: hidden;
      }

      &::after {
        content: 'III';
        position: absolute;
        top: 2px;
        right: 2px;
        width: 20px;
        height: 20px;
        border-radius: 100%;
        background: #fff;
        box-shadow: 0 1px 1px 1px rgb(0 0 0 / 30%);
        color: #468fcc;
        font-size: 11px;
        line-height: 20px;
        text-align: center;
        transition: right 0.15s;
      }

      &.off::before {
        background: #9a9a9a;
      }

      &.off::after {
        right: 34px;
      }
    }
  }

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

  .ace-dialog-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }

  /* 暗色: 权限弹窗/确认框都 teleport 到 body, 只能写非 scoped 规则 */
  body.ace-dark .ace-modal {
    background: var(--ace-surface);
    border-color: var(--ace-border);
  }

  body.ace-dark .ace-modal-body {
    .ace-modal-form {
      border-bottom-color: var(--ace-border);

      .control-label {
        color: var(--ace-text);
      }

      .control-input input {
        background: transparent;
        border-color: var(--ace-border);
        color: var(--ace-text);
      }
    }

    .table {
      border-color: var(--ace-border);

      th,
      td {
        border-color: var(--ace-border);
        color: var(--ace-text);
      }

      thead th {
        color: var(--ace-text);
      }

      thead tr {
        background: var(--ace-head-bg);
      }

      tbody tr:nth-child(odd) > td {
        background: var(--ace-head-bg);
      }

      tbody tr:hover > td {
        background: var(--ace-hover);
      }
    }
  }

  body.ace-dark .ace-modal-footer {
    background: var(--ace-head-bg);
    border-top-color: var(--ace-border);

    .btn.btn-close {
      background: transparent;
      border-color: var(--ace-border);
      color: var(--ace-text);

      &:hover {
        background: var(--ace-hover);
      }
    }
  }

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
