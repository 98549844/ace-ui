<template>
  <!-- 旧页 ace/modules/users/users.html：搜索 + 用户表格（可展开明细行）+ 分页，
       数据全部来自 UsersPageRestController /rest/users/page/*。 -->
  <n-config-provider :theme-overrides="aceDialogTheme">
    <div class="ace-users">
      <div class="page-header">
        <h1>
          Users
          <small>
            <i class="ace-fa icon-double-angle">&#xf101;</i>
            User list
          </small>
        </h1>
      </div>

      <!-- 旧页 col-xs-12 col-sm-3 的 well 搜索面板 -->
      <div class="search-row">
        <div class="search-area">
          <div class="input-group">
            <input
              v-model="searchInput"
              type="text"
              class="form-control"
              placeholder="Search user (use space-separated)"
              @keydown.enter.prevent="doSearch"
            />
            <span class="input-group-btn">
              <button type="button" class="btn" title="Search" @click="doSearch">
                <i class="ace-fa bigger-110">&#xf002;</i>
              </button>
              <button type="button" class="btn" title="Clear search" @click="clearSearch">
                <i class="ace-fa bigger-110">&#xf00d;</i>
              </button>
            </span>
          </div>
        </div>
      </div>

      <!-- 批量操作条：常驻，未勾选时整条只读（按钮灰掉但仍可见），勾选后转为可用 -->
      <div class="batch-bar" :class="{ idle: !batchReady }">
        <span class="batch-count">已选 <b>{{ selectedIds.length }}</b> 个账号</span>
        <span class="batch-sep"></span>

        <!-- 状态：三态开关。全 Enable 显示 YES、全 Disable 显示 NO、混合卡在中间，点一下统一切到目标状态 -->
        <span class="batch-status">
          <span class="batch-status-label">Status</span>
          <span
            class="ace-switch tri"
            :class="{ off: batchStatus === 'off', mixed: batchStatus === 'mixed', idle: !batchReady }"
            role="switch"
            :aria-checked="batchReady && batchStatus === 'on'"
            :aria-disabled="!batchReady"
            :title="batchStatusTitle"
            @click="toggleBatchStatus"
          >
            <span class="switch-yes">YES</span>
            <span class="switch-no">NO</span>
          </span>
        </span>

        <span class="batch-sep"></span>
        <n-button size="small" secondary :disabled="!batchReady" title="批量修改角色组" @click="openBatchRoles">
          Roles
        </n-button>
        <n-button size="small" secondary :disabled="!batchReady" title="批量修改到期时间" @click="openBatchExpire">
          Expire Date
        </n-button>
        <n-button
          size="small"
          secondary
          type="error"
          :disabled="!batchReady"
          title="批量删除选中账号"
          @click="showBatchDelete = true"
        >
          <template #icon>
            <n-icon :component="TrashOutline" />
          </template>
        </n-button>
        <span class="batch-sep"></span>
        <n-button size="small" quaternary :disabled="!batchReady" @click="clearSelection">清空选择</n-button>
      </div>

      <div class="table-wrap">
        <table class="table table-bordered table-hover">
          <thead>
            <tr>
              <th class="select-col">
                <input
                  type="checkbox"
                  class="batch-check"
                  :checked="allSelectableSelected"
                  :indeterminate="someSelected"
                  :disabled="!selectableUsers.length"
                  title="全选可操作账号（同级或更高级不可选）"
                  @change="onSelectAllChange"
                />
              </th>
              <th class="detail-col">Details</th>
              <th>Account</th>
              <th>User Name</th>
              <th>Status</th>
              <th>Roles</th>
              <th>Region</th>
              <th class="col-time">
                <i class="ace-fa bigger-110">&#xf017;</i>
                Login Time
              </th>
              <th class="col-time">Expire Date</th>
              <th class="col-actions">Operation</th>
            </tr>
          </thead>

          <tbody>
            <template v-for="u in users" :key="u.userId">
              <tr>
                <td class="select-col">
                  <input
                    type="checkbox"
                    class="batch-check"
                    :checked="selectedIds.includes(u.userId)"
                    :disabled="!batchSelectable(u)"
                    :title="batchSelectTitle(u)"
                    @change="onRowSelectChange(u, $event)"
                  />
                </td>
                <td class="center detail-col">
                  <a class="show-details-btn" href="#" @click.prevent="toggleDetails(u)">
                    <i class="ace-fa">
                      {{ isExpanded(u.userId) ? '&#xf102;' : '&#xf103;' }}
                    </i>
                    <span class="sr-only">Details</span>
                  </a>
                </td>
                <td>{{ u.userAccount }}</td>

                <!-- 显示名：铅笔 -> 就地输入框 + 勾/叉，Enter 保存 / Esc 取消 -->
                <td class="name-cell">
                  <template v-if="edit && edit.key === `row-${u.userId}`">
                    <span class="name-editor">
                      <input
                        v-model="edit.value"
                        type="text"
                        class="name-editor-input"
                        maxlength="32"
                        @keydown.enter.prevent="submitUsername()"
                        @keydown.esc.prevent="edit = null"
                      />
                      <button type="button" class="btn btn-xs btn-success" title="保存(Enter)" @click="submitUsername()">
                        <i class="ace-fa">&#xf00c;</i>
                      </button>
                      <button type="button" class="btn btn-xs btn-default" title="取消(Esc)" @click="edit = null">
                        <i class="ace-fa">&#xf00d;</i>
                      </button>
                    </span>
                    <div v-if="edit.error" class="name-editor-hint">{{ edit.error }}</div>
                  </template>
                  <template v-else>
                    <a
                      class="edit-username"
                      href="#"
                      title="修改显示名称"
                      @click.prevent="startUsernameEdit(u, `row-${u.userId}`)"
                    >
                      <i class="ace-fa">&#xf040;</i>
                    </a>
                    <span class="user-name-text">{{ u.username }}</span>
                  </template>
                </td>

                <td class="status-cell">
                  <span class="status-text" :class="u.enabled ? 'green' : 'red'">
                    <strong>{{ u.enabled ? 'Enable' : 'Disable' }}</strong>
                  </span>
                  <span
                    v-if="canToggle(u)"
                    class="ace-switch"
                    :class="{ off: !u.enabled }"
                    role="switch"
                    :aria-checked="u.enabled"
                    @click="onToggleEnabled(u)"
                  >
                    <span class="switch-yes">YES</span>
                    <span class="switch-no">NO</span>
                  </span>
                </td>

                <td>{{ (u.roleCodes || []).join(', ') }}</td>
                <td>{{ u.region }}</td>
                <td class="col-time">{{ u.loginDateTime }}</td>

                <td class="col-time">
                  <n-popover
                    v-if="canEditExpire(u)"
                    raw
                    :show-arrow="false"
                    trigger="click"
                    placement="bottom-start"
                    :show="expireEditing === u.userId"
                    @update:show="onExpireShow(u, $event)"
                  >
                    <template #trigger>
                      <span class="editable expire">{{ u.expireDate }}</span>
                    </template>
                    <div class="expire-editor">
                      <n-date-picker
                        v-model:formatted-value="expireDraft"
                        type="date"
                        value-format="yyyy-MM-dd"
                        :actions="['confirm']"
                        @confirm="saveExpire(u)"
                      />
                    </div>
                  </n-popover>
                  <span v-else>{{ u.expireDate }}</span>
                </td>

                <td class="col-actions">
                  <div class="btn-group">
                    <button type="button" class="btn btn-xs btn-success">
                      <i class="ace-fa bigger-120">&#xf00c;</i>
                    </button>
                    <button type="button" class="btn btn-xs btn-info">
                      <router-link :to="`/users/profile/${u.userId}`">
                        <i class="ace-fa bigger-120 white">&#xf040;</i>
                      </router-link>
                    </button>
                    <button
                      v-if="canDelete(u)"
                      type="button"
                      class="btn btn-xs btn-danger"
                      @click="askDelete(u)"
                    >
                      <i class="ace-fa bigger-120">&#xf014;</i>
                    </button>
                    <button type="button" class="btn btn-xs btn-warning">
                      <i class="ace-fa bigger-120">&#xf024;</i>
                    </button>
                  </div>
                </td>
              </tr>

              <!-- 明细行：头像 + profile info + 角色组多选 -->
              <tr v-if="isExpanded(u.userId)" class="detail-row open">
                <td colspan="10">
                  <div class="table-detail">
                    <div class="detail-avatar-col">
                      <div class="avatar-box">
                        <img :src="avatarSrc" height="150" alt="Domain Owner's Avatar" />
                      </div>
                      <div class="profile-ribbon">
                        <i class="ace-fa ribbon-dot">&#xf111;</i>
                        <span>{{ u.username }}</span>
                      </div>
                    </div>

                    <div class="detail-info-col">
                      <div class="profile-user-info">
                        <div class="profile-info-row">
                          <div class="profile-info-name">Username</div>
                          <div class="profile-info-value">
                            <template v-if="edit && edit.key === `detail-${u.userId}`">
                              <span class="name-editor">
                                <input
                                  v-model="edit.value"
                                  type="text"
                                  class="name-editor-input"
                                  maxlength="32"
                                  @keydown.enter.prevent="submitUsername()"
                                  @keydown.esc.prevent="edit = null"
                                />
                                <button type="button" class="btn btn-xs btn-success" @click="submitUsername()">
                                  <i class="ace-fa">&#xf00c;</i>
                                </button>
                                <button type="button" class="btn btn-xs btn-default" @click="edit = null">
                                  <i class="ace-fa">&#xf00d;</i>
                                </button>
                              </span>
                              <div v-if="edit.error" class="name-editor-hint">{{ edit.error }}</div>
                            </template>
                            <template v-else>
                              <a
                                class="edit-username detail"
                                href="#"
                                title="修改显示名称"
                                @click.prevent="startUsernameEdit(u, `detail-${u.userId}`)"
                              >
                                <i class="ace-fa">&#xf040;</i>
                              </a>
                              <span class="user-name-text">{{ u.username }}</span>
                            </template>
                          </div>
                        </div>
                        <div class="profile-info-row">
                          <div class="profile-info-name">Location</div>
                          <div class="profile-info-value">
                            <i class="ace-fa pin">&#xf041;</i>
                            {{ u.ip }}
                          </div>
                        </div>
                        <div class="profile-info-row">
                          <div class="profile-info-name">Date of birth</div>
                          <div class="profile-info-value">{{ u.dateOfBirth }}</div>
                        </div>
                        <div class="profile-info-row">
                          <div class="profile-info-name">Age</div>
                          <div class="profile-info-value">{{ u.age }}</div>
                        </div>
                        <div class="profile-info-row">
                          <div class="profile-info-name">Joined</div>
                          <div class="profile-info-value">{{ u.createdDate }}</div>
                        </div>
                        <div class="profile-info-row">
                          <div class="profile-info-name">Last Online</div>
                          <div class="profile-info-value">{{ u.loginDateTime }}</div>
                        </div>
                        <div class="profile-info-row">
                          <div class="profile-info-name">About Me</div>
                          <div class="profile-info-value">{{ (u.roleCodes || []).join(', ') }}</div>
                        </div>
                      </div>
                    </div>

                    <div class="detail-roles-col">
                      <h4 class="header blue">[{{ u.username }}]'s roles group</h4>

                      <n-popover
                        raw
                        :disabled="!canEditRoles(u)"
                        :show-arrow="false"
                        trigger="click"
                        placement="bottom-start"
                        :show="chosenFor === u.userId"
                        @update:show="onChosenShow(u, $event)"
                      >
                        <template #trigger>
                          <div class="chosen" :class="{ 'chosen-readonly': !canEditRoles(u) }">
                            <ul class="chosen-choices">
                              <li v-for="code in selectedRoles[u.userId] || []" :key="code" class="search-choice">
                                {{ code }}
                                <a class="search-choice-close" href="#" @click.prevent.stop="toggleRoleCode(u, code)">×</a>
                              </li>
                              <li class="chosen-search">
                                <input v-model="chosenQuery" type="text" autocomplete="off" />
                              </li>
                            </ul>
                          </div>
                        </template>
                        <ul class="chosen-drop">
                          <li
                            v-for="r in filteredRoles"
                            :key="r.roleCode"
                            class="active-result"
                            :class="{
                              'result-selected': (selectedRoles[u.userId] || []).includes(r.roleCode),
                              'result-disabled': !canGrantCode(r.roleCode),
                            }"
                            @click="toggleRoleCode(u, r.roleCode)"
                          >
                            {{ r.roleCode }}
                          </li>
                          <li v-if="!filteredRoles.length" class="no-results">No results match</li>
                        </ul>
                      </n-popover>

                      <p class="roles-submit">
                        <button
                          type="button"
                          class="btn btn-sm btn-info"
                          :disabled="!canEditRoles(u)"
                          @click="saveRoles(u)"
                        >
                          <i class="ace-fa">&#xf0c7;</i>
                          update
                        </button>
                      </p>
                    </div>
                  </div>
                </td>
              </tr>
            </template>

            <tr v-if="!users.length && !loading">
              <td colspan="9" class="center text-muted">No users</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pager-row">
        <ul v-if="!isAll && totalPages > 0" class="pagination">
          <li :class="{ disabled: page === 0 }">
            <a href="#" @click.prevent="page > 0 && loadList({ page: page - 1 })">
              <i class="ace-fa">&#xf100;</i>
            </a>
          </li>
          <li v-for="p in pageWindow" :key="p" :class="{ active: p === page + 1 }">
            <a href="#" @click.prevent="loadList({ page: p - 1 })">{{ p }}</a>
          </li>
          <li :class="{ disabled: page + 1 >= totalPages }">
            <a href="#" @click.prevent="page + 1 < totalPages && loadList({ page: page + 1 })">
              <i class="ace-fa">&#xf101;</i>
            </a>
          </li>
        </ul>

        <div class="page-size">
          <label>size</label>
          <select v-model.number="limitSelect" @change="onLimitChange">
            <option v-for="opt in limitOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
        </div>
      </div>

      <div class="pagination-info">{{ paginationInfo }}</div>

      <!-- 旧页 bootbox 确认框：删除用户 -->
      <n-modal v-model:show="showDelete" preset="card" class="ace-dialog" style="width: 430px" title="Delete User">
        <div class="ace-dialog-body">Are you sure to delete this user ?</div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button :disabled="deleting" @click="showDelete = false">Cancel</n-button>
            <n-button type="primary" :loading="deleting" @click="doDelete">OK</n-button>
          </div>
        </template>
      </n-modal>

      <!-- 旧页 artDialog / bootbox 的纯提示框（搜索超限、无结果、权限不足、角色组已更新） -->
      <n-modal v-model:show="showAlert" preset="card" class="ace-dialog" style="width: 430px" :title="alertTitle">
        <div class="ace-dialog-body">{{ alertContent }}</div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button type="primary" @click="showAlert = false">OK</n-button>
          </div>
        </template>
      </n-modal>

      <!-- 批量改角色 -->
      <n-modal v-model:show="showBatchRoles" preset="card" class="ace-dialog" style="width: 460px" title="批量修改角色组">
        <div class="ace-dialog-body">
          <p class="batch-hint">将对已选的 {{ selectedIds.length }} 个账号设置同一组角色（原有角色会被替换）；必须至少选择一个。</p>
          <div class="batch-role-list">
            <label v-for="r in roles" :key="r.roleCode" class="batch-role-item" :class="{ 'is-disabled': !canGrantCode(r.roleCode) }">
              <input
                type="checkbox"
                class="batch-check"
                :checked="batchRoleCodes.includes(r.roleCode)"
                :disabled="!canGrantCode(r.roleCode)"
                @change="toggleBatchRoleCode(r.roleCode)"
              />
              <span class="batch-role-name">{{ r.roleCode }}</span>
              <span v-if="!canGrantCode(r.roleCode)" class="batch-role-lock">高于本人级别，不可授出</span>
            </label>
          </div>
          <p v-if="batchRolesError" class="batch-hint warn">{{ batchRolesError }}</p>
        </div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button :disabled="batchBusy" @click="showBatchRoles = false">Cancel</n-button>
            <n-button type="primary" :loading="batchBusy" @click="doBatchRoles">OK</n-button>
          </div>
        </template>
      </n-modal>

      <!-- 批量改过期时间 -->
      <n-modal v-model:show="showBatchExpire" preset="card" class="ace-dialog" style="width: 430px" title="批量修改到期时间">
        <div class="ace-dialog-body">
          <p class="batch-hint">将对已选的 {{ selectedIds.length }} 个账号设置同一个到期日期。</p>
          <n-date-picker
            v-model:formatted-value="batchExpireDraft"
            type="date"
            value-format="yyyy-MM-dd"
            :actions="['confirm']"
            style="width: 100%"
          />
        </div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button :disabled="batchBusy" @click="showBatchExpire = false">Cancel</n-button>
            <n-button type="primary" :loading="batchBusy" @click="doBatchExpire">OK</n-button>
          </div>
        </template>
      </n-modal>

      <!-- 批量删除 -->
      <n-modal v-model:show="showBatchDelete" preset="card" class="ace-dialog" style="width: 430px" title="批量删除账号">
        <div class="ace-dialog-body">
          确定删除已选的 {{ selectedIds.length }} 个账号吗？该操作不可恢复。
        </div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button :disabled="batchBusy" @click="showBatchDelete = false">Cancel</n-button>
            <n-button type="primary" :loading="batchBusy" @click="doBatchDelete">OK</n-button>
          </div>
        </template>
      </n-modal>
    </div>
  </n-config-provider>
</template>

<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';
  import {
    type RoleItem,
    type UserRow,
    deleteUser,
    getUserRoleCodes,
    getUsersPage,
    toggleUserEnabled,
    updateUserExpire,
    updateUserRoles,
    updateUsername,
  } from '@/api/users';
  import { aceDialogTheme } from '@/theme/ace';
  import { ROLE_LEVEL, levelOfRoles } from '@/utils/authLevel';
  import { TrashOutline } from '@vicons/ionicons5';

  defineOptions({ name: 'UsersListPage' });

  /* ---------------- 列表状态 ---------------- */

  const users = ref<UserRow[]>([]);
  const roles = ref<RoleItem[]>([]);
  /** 每行角色组是否补齐（批量勾选的权限判定依赖它，没补齐前一律不给勾） */
  const rolesLoaded = ref(false);
  const currentUser = ref({ userId: null as number | null, userAccount: '', username: '', roleCodes: [] as string[] });

  const page = ref(0);
  const limit = ref(50);
  const total = ref(0);
  const totalPages = ref(0);
  const isAll = ref(false);
  const keyword = ref('');
  const loading = ref(false);

  const searchInput = ref('');
  const limitSelect = ref(50);
  const limitOptions = [
    { value: 20, label: '20' },
    { value: 50, label: '50' },
    { value: 100, label: '100' },
    { value: 200, label: '200' },
    { value: 500, label: '500' },
    { value: 1000, label: '1000' },
    { value: 0, label: 'ALL' },
  ];

  /**
   * 级别判定统一走 authLevel（与后端 UserRoleLevel 一致），不要再用 /ADMIN/.test(roleCodes)：
   * 子串匹配会误判 "SUPER_ADMIN"，也会漏掉 SYSTEM。
   */
  const myLevel = computed(() => levelOfRoles(currentUser.value.roleCodes || []));
  /** MANAGER 及以上：能看列表、能停用比自己低级的账号 */
  const isManager = computed(() => myLevel.value >= ROLE_LEVEL.MANAGER);
  /** ADMIN 及以上：能改角色、删账号、改过期时间 */
  const isAdmin = computed(() => myLevel.value >= ROLE_LEVEL.ADMIN);

  const pageWindow = computed(() => {
    const cur = page.value + 1;
    const tp = totalPages.value;
    const windowSize = 5;
    let start = Math.max(1, cur - 2);
    const end = Math.min(tp, start + windowSize - 1);
    start = Math.max(1, end - windowSize + 1);
    const out: number[] = [];
    for (let i = start; i <= end; i++) out.push(i);
    return out;
  });

  const paginationInfo = computed(() => {
    if (isAll.value) return `total ${total.value}, showing all`;
    const cur = total.value === 0 ? 0 : page.value + 1;
    return `total ${total.value}, page ${limit.value}, current page ${cur} / ${totalPages.value}`;
  });

  /* ---------------- 弹窗 ---------------- */

  const showAlert = ref(false);
  const alertTitle = ref('');
  const alertContent = ref('');

  const showDelete = ref(false);
  const deleteTarget = ref<UserRow | null>(null);
  const deleting = ref(false);

  function alertDialog(title: string, content: string) {
    alertTitle.value = title;
    alertContent.value = content;
    showAlert.value = true;
  }

  /* ---------------- 列表加载 ---------------- */

  async function loadList(opts: { page?: number; limit?: number; keyword?: string } = {}) {
    if (typeof opts.page === 'number') page.value = opts.page;
    if (typeof opts.limit === 'number') limit.value = opts.limit;
    if (typeof opts.keyword === 'string') keyword.value = opts.keyword;

    loading.value = true;
    try {
      const data = await getUsersPage({
        page: page.value,
        limit: limit.value,
        username: keyword.value,
      });
      if (!data) return;

      const hit = keyword.value && keyword.value.trim().length > 0;
      if (hit && (!data.users || data.users.length === 0)) {
        alertDialog(
          'No result',
          `No user matches "${keyword.value}". Try fewer or different keywords.`
        );
        return;
      }

      page.value = data.page;
      limit.value = data.limit;
      total.value = data.total;
      totalPages.value = data.totalPages;
      isAll.value = !!data.isAll;
      keyword.value = data.keyword || '';
      currentUser.value = data.currentUser || { userId: null, userAccount: '', username: '', roleCodes: [] };
      roles.value = data.roles || [];
      users.value = data.users || [];
      limitSelect.value = isAll.value ? 0 : limit.value;
      expandedIds.value = [];
      selectedIds.value = [];
      rolesLoaded.value = false;
      // 列表接口只给用户本身、不带每行的角色组，Roles 列会是空白；
      // 这里按 userId 补齐（不阻塞列表先渲染）
      void hydrateRoleCodes(users.value);
    } finally {
      loading.value = false;
    }
  }

  /**
   * 补齐每行的角色组：/rest/users/page/list 的 roleCodes 恒为空，
   * 真源要按 userId 取。已缓存过的直接用，其余并发请求，失败按空角色处理（不打断列表）。
   * 补齐完才放批量勾选（否则空 roleCodes 会被当成最低级别，同级账号会被误判成可操作）。
   */
  async function hydrateRoleCodes(rows: UserRow[]) {
    if (!rows.length) {
      rolesLoaded.value = true;
      return;
    }
    try {
      await Promise.allSettled(
        rows.map(async (u) => {
          const cached = userRoles.value[u.userId];
          const codes = cached ?? ((await getUserRoleCodes(u.userId).catch(() => [])) as string[]);
          u.roleCodes = codes;
          if (!cached) {
            userRoles.value = { ...userRoles.value, [u.userId]: codes };
          }
        })
      );
    } finally {
      rolesLoaded.value = true;
    }
  }

  function countTokens(text: string) {
    if (!text) return 0;
    return text.trim().split(/\s+/).filter((t) => t.length > 0).length;
  }

  function doSearch() {
    const value = searchInput.value || '';
    if (countTokens(value) > 5) {
      alertDialog('Search keyword limit', 'exceed keyword limit, please limit within 5 keywords');
      return;
    }
    loadList({ page: 0, keyword: value });
  }

  function clearSearch() {
    searchInput.value = '';
    loadList({ page: 0, keyword: '' });
  }

  function onLimitChange() {
    const v = Number(limitSelect.value);
    loadList({ page: 0, limit: Number.isNaN(v) ? 50 : v });
  }

  /* ---------------- 明细行 ---------------- */

  const expandedIds = ref<number[]>([]);
  const userRoles = ref<Record<number, string[]>>({});
  const selectedRoles = ref<Record<number, string[]>>({});

  /**
   * 头像是旧 /ace/users/avatar/* 的 HttpSession 资源，新前端登录走 sa-token，
   * 拿不到那份 session（<img> 也带不了 satoken 头），所以统一用旧页的默认头像；
   * 真实头像要等后端补一个 /api/users/avatar/{userId} 出口再接。
   */
  const avatarSrc = '/images/avatars/profile-pic.jpg';

  function isExpanded(userId: number) {
    return expandedIds.value.includes(userId);
  }

  async function loadRoles(userId: number) {
    try {
      const codes = (await getUserRoleCodes(userId)) || [];
      userRoles.value = { ...userRoles.value, [userId]: codes };
      selectedRoles.value = { ...selectedRoles.value, [userId]: [...codes] };
    } catch {
      userRoles.value = { ...userRoles.value, [userId]: [] };
      selectedRoles.value = { ...selectedRoles.value, [userId]: [] };
    }
  }

  async function toggleDetails(u: UserRow) {
    if (isExpanded(u.userId)) {
      expandedIds.value = expandedIds.value.filter((id) => id !== u.userId);
      return;
    }
    expandedIds.value = [...expandedIds.value, u.userId];
    if (!userRoles.value[u.userId]) await loadRoles(u.userId);
  }

  /* ---------------- 角色下拉（chosen 外观） ---------------- */

  const chosenFor = ref<number | null>(null);
  const chosenQuery = ref('');

  const filteredRoles = computed(() => {
    const q = chosenQuery.value.trim().toUpperCase();
    if (!q) return roles.value;
    return roles.value.filter((r) => r.roleCode.toUpperCase().includes(q));
  });

  function onChosenShow(u: UserRow, show: boolean) {
    chosenFor.value = show ? u.userId : null;
    if (show) chosenQuery.value = '';
  }

  /** 能否改这个账号的角色组：只能改比自己级别低的账号（与后端 canAssignRolesTo 一致） */
  function canEditRoles(u: UserRow) {
    return isManager.value && !isSelf(u) && roleLevelOf(u) < myLevel.value;
  }

  /** 这个角色码能否由我授出：授予后级别不得超过我自己（MANAGER 最多提到 MANAGER） */
  function canGrantCode(code: string) {
    return levelOfRoles([code]) <= myLevel.value;
  }

  function toggleRoleCode(u: UserRow, code: string) {
    const cur = selectedRoles.value[u.userId] || [];
    // 摘掉已挂的角色总是允许；新加的角色不得超过自己级别
    if (!cur.includes(code) && !canGrantCode(code)) {
      alertDialog('用户权限不足', `你无法授出比自己级别更高的角色：${code}`);
      return;
    }
    const next = cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code];
    selectedRoles.value = { ...selectedRoles.value, [u.userId]: next };
  }

  async function saveRoles(u: UserRow) {
    if (!canEditRoles(u)) {
      alertDialog('用户权限不足', '只能修改比自己级别低的账号的角色组');
      return;
    }
    const codes = selectedRoles.value[u.userId] || [];
    const tooHigh = codes.filter((c) => !canGrantCode(c));
    if (tooHigh.length) {
      alertDialog('用户权限不足', `无法授出比自己级别更高的角色：${tooHigh.join(', ')}`);
      return;
    }
    try {
      const res = await updateUserRoles(u.userId, codes);
      if (!codes.length) {
        u.roleCodes = ['DISABLE'];
      } else {
        const display = codes.join('  ');
        alertDialog('用户组更新', `用户组已更新为: ${display}`);
        u.roleCodes = res?.roleCodes?.length ? res.roleCodes : codes;
      }
      userRoles.value = { ...userRoles.value, [u.userId]: [...codes] };
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : String(e));
    }
  }

  /* ---------------- 启用 / 删除 ---------------- */

  function isSelf(u: UserRow) {
    return currentUser.value.userId !== null && Number(currentUser.value.userId) === Number(u.userId);
  }

  function canToggle(u: UserRow) {
    // 与后端 AceAuthz.canToggleAccount 对齐：不能动自己，
    // 停用（削权）只能动比自己低级的账号，启用方向同级及以下都能开
    if (isSelf(u) || !isManager.value) return false;
    const lvl = roleLevelOf(u);
    return u.enabled ? lvl < myLevel.value : lvl <= myLevel.value;
  }

  function roleLevelOf(u: UserRow) {
    return levelOfRoles(u.roleCodes || []);
  }

  /**
   * 过期时间只有 ADMIN 能改（后端 /rest/users/page/expire 也是 ADMIN），
   * 且只能改比自己级别低的账号：同级/更高级（含自己）连入口都不显示。
   */
  function canEditExpire(u: UserRow) {
    return rolesLoaded.value && isAdmin.value && !isSelf(u) && roleLevelOf(u) < myLevel.value;
  }

  /** 删除同口径：ADMIN 且目标级别严格低于自己，同级/更高级连删除图标都不渲染 */
  function canDelete(u: UserRow) {
    return rolesLoaded.value && isAdmin.value && !isSelf(u) && roleLevelOf(u) < myLevel.value;
  }

  async function onToggleEnabled(u: UserRow) {
    if (!isManager.value) {
      alertDialog('用户权限不足', '只有 MANAGER 及以上可以启用/停用账号');
      return;
    }
    try {
      const res = await toggleUserEnabled(u.userId);
      if (res) u.enabled = !!res.enabled;
    } catch {
      alertDialog('错误', 'toggle enable failed');
    }
  }

  function askDelete(u: UserRow) {
    if (!isAdmin.value) {
      alertDialog('用户权限不足', '用户不是ADMIN, 没有权限删除用户');
      return;
    }
    deleteTarget.value = u;
    showDelete.value = true;
  }

  async function doDelete() {
    const u = deleteTarget.value;
    if (!u) return;
    deleting.value = true;
    try {
      await deleteUser(u.userId);
      users.value = users.value.filter((item) => item.userId !== u.userId);
      expandedIds.value = expandedIds.value.filter((id) => id !== u.userId);
      showDelete.value = false;
      deleteTarget.value = null;
    } finally {
      deleting.value = false;
    }
  }

  /* ---------------- 批量选择 / 批量操作 ---------------- */

  const selectedIds = ref<number[]>([]);
  const batchBusy = ref(false);
  const showBatchRoles = ref(false);
  const batchRoleCodes = ref<string[]>([]);
  /** 角色弹窗内的校验提示（点 OK 时一个角色都没勾就在这里报） */
  const batchRolesError = ref('');
  const showBatchExpire = ref(false);
  const batchExpireDraft = ref<string | null>(null);
  const showBatchDelete = ref(false);

  /**
   * 能不能勾：不是自己，且级别严格低于我。
   * 同级/更高级一律锁死 —— 否则会出现两个 MANAGER 互相停用、把对方权限拿掉。
   * 另外角色组是列表加载后异步补的，补齐前 roleCodes 为空会被误判成「级别 0」，
   * 所以 rolesLoaded 为 false 时统一不可勾。
   */
  function batchSelectable(u: UserRow) {
    if (!rolesLoaded.value || !currentUser.value.userId) return false;
    if (isSelf(u)) return false;
    return roleLevelOf(u) < myLevel.value;
  }

  function batchSelectTitle(u: UserRow) {
    if (!rolesLoaded.value) return '角色组加载中…';
    if (isSelf(u)) return '不能选择自己';
    if (roleLevelOf(u) >= myLevel.value) return '同级或更高级账号不可批量操作';
    return '';
  }

  const selectedUsers = computed(() => users.value.filter((u) => selectedIds.value.includes(u.userId)));

  /** 批量条是否可用：没勾选、或正在执行批量操作时整条处于只读态（按钮仍显示但灰掉） */
  const batchReady = computed(() => selectedIds.value.length > 0 && !batchBusy.value);

  const selectableUsers = computed(() => users.value.filter(batchSelectable));
  const allSelectableSelected = computed(
    () =>
      selectableUsers.value.length > 0 &&
      selectableUsers.value.every((u) => selectedIds.value.includes(u.userId))
  );
  const someSelected = computed(() => selectedIds.value.length > 0 && !allSelectableSelected.value);

  function onRowSelectChange(u: UserRow, event: Event) {
    if (!(event.target as HTMLInputElement).checked) {
      selectedIds.value = selectedIds.value.filter((id) => id !== u.userId);
      return;
    }
    if (!batchSelectable(u)) return;
    if (!selectedIds.value.includes(u.userId)) selectedIds.value = [...selectedIds.value, u.userId];
  }

  function onSelectAllChange(event: Event) {
    selectedIds.value = (event.target as HTMLInputElement).checked
      ? selectableUsers.value.map((u) => u.userId)
      : [];
  }

  function clearSelection() {
    selectedIds.value = [];
  }

  /* ---------------- 批量状态三态开关 ---------------- */

  /** on = 全部 Enable、off = 全部 Disable、mixed = 混合（开关卡在中间） */
  const batchStatus = computed<'on' | 'off' | 'mixed'>(() => {
    const sel = selectedUsers.value;
    if (!sel.length) return 'mixed';
    const onCount = sel.filter((u) => u.enabled).length;
    if (onCount === sel.length) return 'on';
    if (onCount === 0) return 'off';
    return 'mixed';
  });

  const batchStatusTitle = computed(() => {
    const sel = selectedUsers.value;
    if (!sel.length) return '未勾选账号：先勾选可操作账号，再统一改状态';
    const onCount = sel.filter((u) => u.enabled).length;
    if (onCount === sel.length) return `已选账号全部 Enable，点击统一停用`;
    if (onCount === 0) return `已选账号全部 Disable，点击统一启用`;
    return `混合状态：${onCount} 个 Enable、${sel.length - onCount} 个 Disable；点击统一切为 Enable`;
  });

  /** 混合态先归一为 Enable（点一次就到确定性状态），之后在 YES/NO 之间切换 */
  function toggleBatchStatus() {
    if (!batchReady.value) return;
    void batchSetEnabled(batchStatus.value !== 'on');
  }

  /** 批量结果统一口径：成功报数，失败列账号，不静默吞掉 */
  function reportBatch(label: string, okCount: number, fails: string[]) {
    alertDialog(
      `${label}结果`,
      fails.length ? `成功 ${okCount} 个，失败 ${fails.length} 个：${fails.join(', ')}` : `成功 ${okCount} 个`
    );
  }

  /**
   * 批量启用/停用：后端是 toggle（切换），所以只对「当前状态与目标相反」的账号发请求，
   * 否则会把已经处于目标状态的账号切反。
   */
  async function batchSetEnabled(enable: boolean) {
    if (!isManager.value) {
      alertDialog('用户权限不足', '只有 MANAGER 及以上可以启用/停用账号');
      return;
    }
    const targets = selectedUsers.value.filter((u) => (enable ? !u.enabled : u.enabled));
    if (!targets.length) {
      alertDialog('无需修改', `已选账号都已经是「${enable ? '启用' : '停用'}」状态`);
      return;
    }
    batchBusy.value = true;
    try {
      const results = await Promise.allSettled(targets.map((u) => toggleUserEnabled(u.userId)));
      let ok = 0;
      const fails: string[] = [];
      results.forEach((r, i) => {
        const u = targets[i];
        if (r.status === 'fulfilled' && r.value) {
          u.enabled = !!r.value.enabled;
          ok++;
        } else {
          fails.push(u.userAccount);
        }
      });
      reportBatch(enable ? '批量启用' : '批量停用', ok, fails);
    } finally {
      batchBusy.value = false;
    }
  }

  function openBatchRoles() {
    if (!isManager.value) {
      alertDialog('用户权限不足', '只有 MANAGER 及以上可以修改角色组');
      return;
    }
    batchRoleCodes.value = [];
    batchRolesError.value = '';
    showBatchRoles.value = true;
  }

  function toggleBatchRoleCode(code: string) {
    const cur = batchRoleCodes.value;
    if (!cur.includes(code) && !canGrantCode(code)) return;
    batchRoleCodes.value = cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code];
    if (batchRoleCodes.value.length) batchRolesError.value = '';
  }

  async function doBatchRoles() {
    const codes = [...batchRoleCodes.value];
    // 必须明确选一组角色：空选择不再当作「置 DISABLE」，由用户自己决定降权
    if (!codes.length) {
      batchRolesError.value = '必须至少选择一个角色组，再点 OK。';
      return;
    }
    // 同一份角色组授给多个账号：先整体校验，避免一部分成功一部分失败
    const tooHigh = codes.filter((c) => !canGrantCode(c));
    if (tooHigh.length) {
      alertDialog('用户权限不足', `无法授出比自己级别更高的角色：${tooHigh.join(', ')}`);
      return;
    }
    const targets = [...selectedUsers.value];
    if (!targets.length) return;
    batchBusy.value = true;
    try {
      const results = await Promise.allSettled(targets.map((u) => updateUserRoles(u.userId, codes)));
      let ok = 0;
      const fails: string[] = [];
      results.forEach((r, i) => {
        const u = targets[i];
        if (r.status === 'fulfilled') {
          u.roleCodes = [...codes];
          userRoles.value = { ...userRoles.value, [u.userId]: [...codes] };
          selectedRoles.value = { ...selectedRoles.value, [u.userId]: [...codes] };
          ok++;
        } else {
          fails.push(u.userAccount);
        }
      });
      showBatchRoles.value = false;
      reportBatch('批量改角色', ok, fails);
    } finally {
      batchBusy.value = false;
    }
  }

  function openBatchExpire() {
    if (!isAdmin.value) {
      alertDialog('用户权限不足', '只有 ADMIN 可以修改到期时间');
      return;
    }
    batchExpireDraft.value = null;
    showBatchExpire.value = true;
  }

  async function doBatchExpire() {
    const value = batchExpireDraft.value;
    if (!value) return;
    const targets = [...selectedUsers.value];
    batchBusy.value = true;
    try {
      const results = await Promise.allSettled(targets.map((u) => updateUserExpire(u.userId, value)));
      let ok = 0;
      const fails: string[] = [];
      results.forEach((r, i) => {
        const u = targets[i];
        if (r.status === 'fulfilled') {
          u.expireDate = value;
          ok++;
        } else {
          fails.push(u.userAccount);
        }
      });
      showBatchExpire.value = false;
      reportBatch('批量改过期时间', ok, fails);
    } finally {
      batchBusy.value = false;
    }
  }

  async function doBatchDelete() {
    if (!isAdmin.value) {
      alertDialog('用户权限不足', '用户不是ADMIN, 没有权限删除用户');
      return;
    }
    const targets = [...selectedUsers.value];
    batchBusy.value = true;
    try {
      const results = await Promise.allSettled(targets.map((u) => deleteUser(u.userId)));
      const okIds: number[] = [];
      const fails: string[] = [];
      results.forEach((r, i) => {
        const u = targets[i];
        if (r.status === 'fulfilled') okIds.push(u.userId);
        else fails.push(u.userAccount);
      });
      users.value = users.value.filter((u) => !okIds.includes(u.userId));
      expandedIds.value = expandedIds.value.filter((id) => !okIds.includes(id));
      selectedIds.value = [];
      showBatchDelete.value = false;
      reportBatch('批量删除', okIds.length, fails);
    } finally {
      batchBusy.value = false;
    }
  }

  /* ---------------- 显示名就地编辑 ---------------- */


  const edit = ref<{ key: string; userId: number; account: string; value: string; error: string } | null>(null);

  /** JS trim 只认 ASCII 空白，这里把全角空格一起干掉，口径和后端 strip() 一致 */
  function trimName(text: string) {
    return (text == null ? '' : String(text)).replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
  }

  function startUsernameEdit(u: UserRow, key: string) {
    const me = currentUser.value;
    const self = me.userAccount && me.userAccount === u.userAccount;
    if (!isAdmin.value && !self) {
      alertDialog('用户权限不足', '只有本人或 ADMIN 可以修改显示名称');
      return;
    }
    edit.value = { key, userId: u.userId, account: u.userAccount, value: trimName(u.username), error: '' };
  }

  async function submitUsername() {
    const state = edit.value;
    if (!state) return;
    const value = trimName(state.value);
    if (value === '') {
      state.error = '名称不能为空';
      return;
    }
    if (value.length > 32) {
      state.error = '名称不能超过 32 个字符';
      return;
    }
    if (/[<>\r\n]/.test(value)) {
      state.error = '名称不能包含 < > 或换行';
      return;
    }
    const target = users.value.find((u) => u.userId === state.userId);
    if (!target) {
      edit.value = null;
      return;
    }
    if (value === trimName(target.username)) {
      edit.value = null;
      return;
    }
    try {
      const res = await updateUsername(state.account, value);
      const newName = res?.username || value;
      target.username = newName;
      edit.value = null;
    } catch (e) {
      state.error = e instanceof Error ? e.message : '更新失败, 请稍后再试';
    }
  }

  /* ---------------- 到期时间就地编辑 ---------------- */

  const expireEditing = ref<number | null>(null);
  const expireDraft = ref<string | null>(null);

  function onExpireShow(u: UserRow, show: boolean) {
    expireEditing.value = show ? u.userId : null;
    if (show) {
      // 后端返回 "2024-09-30 17:30:14"，adate 只编辑日期部分
      expireDraft.value = (u.expireDate || '').slice(0, 10) || null;
    }
  }

  async function saveExpire(u: UserRow) {
    const value = expireDraft.value;
    if (!value) return;
    try {
      await updateUserExpire(u.userId, value);
      u.expireDate = value;
      expireEditing.value = null;
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : String(e));
    }
  }

  onMounted(() => {
    loadList();
  });
</script>

<style lang="less" scoped>
  /* 批量操作的弹窗内容会被 n-modal teleport 到 body，不在 .ace-users 内，
     所以这些规则写在顶层、以 .ace-dialog 作前缀，不能嵌在页面容器里 */
  .ace-dialog {
    .batch-hint {
      margin: 0 0 10px;
      font-size: 12px;
      line-height: 1.6;
      color: #6b6b6b;

      &.warn {
        margin: 10px 0 0;
        color: #c0392b;
      }
    }

    .batch-role-list {
      max-height: 240px;
      overflow-y: auto;
      padding: 4px 8px;
      border: 1px solid #e2e8ea;
      border-radius: 4px;
      background: #fbfdfe;
    }

    .batch-role-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 2px;
      font-size: 13px;
      cursor: pointer;

      & + .batch-role-item {
        border-top: 1px solid #f0f3f5;
      }

      &.is-disabled {
        color: #999;
        cursor: not-allowed;
      }
    }

    .batch-role-name {
      min-width: 76px;
    }

    .batch-role-lock {
      margin-left: auto;
      font-size: 11px;
      color: #b98a00;
    }

    .batch-check {
      width: 14px;
      height: 14px;
      margin: 0;
      vertical-align: middle;
      cursor: pointer;
      accent-color: #4b9ccc;

      &:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
    }
  }

  /* 表格内的多选 checkbox */
  .ace-users .batch-check {
    width: 14px;
    height: 14px;
    margin: 0;
    vertical-align: middle;
    cursor: pointer;
    accent-color: #4b9ccc;

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
  }

  /* 数值取自旧页 http://localhost:8088/ace/users/users.html 的 computed style */
  .ace-users {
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

    /* 搜索面板：旧页 col-sm-3 的 well */
    .search-row {
      padding: 0 12px;
    }

    .search-area {
      box-sizing: border-box;
      width: 25%;
      margin-bottom: 20px;
      padding: 9px;
      border: 1px solid #d6e1ea;
      border-radius: 0;
      background: #ecf1f4;
    }

    @media (max-width: 767px) {
      .search-area {
        width: 100%;
      }
    }

    .input-group {
      display: flex;
      width: 100%;
    }

    .form-control {
      box-sizing: border-box;
      flex: 1 1 auto;
      min-width: 0;
      height: 34px;
      padding: 5px 4px 6px;
      border: 1px solid #d5d5d5;
      border-radius: 0;
      background: #fff;
      font-size: 14px;
      line-height: 21px;
      color: #858585;
      outline: none;
    }

    .input-group-btn {
      display: flex;
      flex: 0 0 auto;
    }

    .input-group-btn .btn {
      box-sizing: border-box;
      width: 42px;
      height: 34px;
      margin: 0;
      padding: 0;
      border: 4px solid #abbac3;
      border-radius: 0;
      background: #abbac3;
      color: #fff;
      font-size: 13px;
      cursor: pointer;

      &:hover {
        border-color: #9fb3bd;
        background: #9fb3bd;
      }
    }

    /* 批量操作条 */
    .batch-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 0 0 10px;
      padding: 7px 10px;
      border: 1px solid #d7e6ee;
      border-radius: 4px;
      background: #f2f9fc;
      font-size: 13px;
      color: #393939;
    }

    /* 没勾选账号时整条只读：底色调淡，文字和控件不抢注意力，但结构仍可见 */
    .batch-bar.idle {
      border-color: #e6ebee;
      background: #f8fafb;
      color: #9aa5ac;
    }

    .batch-bar.idle .batch-count b {
      color: #9aa5ac;
    }

    .batch-count b {
      color: #1a7ab8;
    }

    .batch-sep {
      width: 1px;
      height: 18px;
      background: #d7e6ee;
    }

    /* 批量条里的状态三态开关：与列表 Status 列同一套药丸外观，混合态钮停中间 */
    .batch-status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .batch-status-label {
      font-size: 12px;
      color: #6b6b6b;
    }

    .ace-switch.tri::before {
      background: #468fcc;
    }

    .ace-switch.tri.off::before {
      background: #9a9a9a;
    }

    .ace-switch.tri.mixed::before {
      background: #aab8c2;
    }

    .ace-switch.tri.mixed::after {
      right: 18px;
      color: #7d8f9b;
    }

    /* 混合态两侧都藏着，钮停中间就表示「有开有关」 */
    .ace-switch.tri.mixed .switch-yes,
    .ace-switch.tri.mixed .switch-no {
      visibility: hidden;
    }

    /* 只读态（没勾选）：开关变灰、钮停中间、不可点 */
    .ace-switch.tri.idle {
      cursor: not-allowed;
    }

    .ace-switch.tri.idle::before {
      background: #dde3e7;
    }

    .ace-switch.tri.idle::after {
      right: 18px;
      background: #f4f6f8;
      color: #b6c0c7;
      box-shadow: none;
    }

    /* 表格 */
    .table-wrap {
      overflow-x: auto;
    }

    .table {
      width: 100%;
      min-width: 700px;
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

      th {
        border-top: 0;
        border-bottom: 2px solid #ddd;
        font-size: 13px;
        font-weight: 700;
        color: #707070;
      }

      th .ace-fa {
        margin-right: 3px;
        color: #999;
      }

      td {
        color: #393939;
      }

      tbody tr:hover > td {
        background: #f2f9fc;
      }

      .center {
        text-align: center;
      }

      .detail-col {
        width: 48px;
        text-align: center;
      }

      /* 多选列：只占 checkbox 宽度 */
      .select-col {
        width: 1%;
        padding-right: 4px;
        padding-left: 6px;
        text-align: center;
        white-space: nowrap;
      }

      /* 时间列按"整列最长内容"定宽：nowrap 让单元格不折断，width:1% 让浏览器把这列收到
         恰好容纳最长的那一条，auto 布局下同列所有行宽度一致，不会出现某行三行、某行一行的错位 */
      .col-time {
        width: 1%;
        white-space: nowrap;
      }

      /* 操作列同理：按钮组不换行，宽度收到"整列最宽的按钮组"（权限不同按钮数不同，
         有删除按钮的行会多一颗），所有行仍是同一列宽，右侧不会参差不齐 */
      .col-actions {
        width: 1%;
        white-space: nowrap;
      }

      .text-muted {
        color: #999;
      }
    }

    .show-details-btn {
      display: inline-block;
      font-size: 18.2px;
      line-height: 26px;
      color: #69aa46;
      text-decoration: none;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    /* 显示名铅笔 */
    .edit-username {
      margin-right: 4px;
      font-size: 13px;
      color: #478fca;
      text-decoration: none;
      opacity: 0.55;

      &:hover {
        opacity: 1;
      }
    }

    .name-editor {
      display: inline-flex;
      align-items: center;

      .name-editor-input {
        box-sizing: border-box;
        width: 60%;
        min-width: 90px;
        height: 26px;
        padding: 2px 4px;
        border: 1px solid #d5d5d5;
        border-radius: 0;
        font-size: 13px;
        color: #858585;
        outline: none;
      }

      .btn {
        margin-left: 2px;
      }
    }

    .name-editor-hint {
      margin-top: 2px;
      color: #dd5a43;
      font-size: 12px;
    }

    /* 状态列：宽度锁死 + 不换行，避免 Enable/Disable 文字长短变化时整表重排 */
    .status-cell {
      width: 132px;
      white-space: nowrap;
    }

    .status-text {
      display: inline-block;
      width: 56px;
    }

    .green strong {
      color: #69aa46;
    }

    .red strong {
      color: #dd5a43;
    }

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

      /* YES / NO 各自在药丸的左右半区居中，而不是靠一串空格凑位置 */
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

      /* 只显示当前状态那一侧的文案：开=YES，关=NO，另一侧完全隐藏，免得从圆钮边漏出半个字母 */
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

    /* 到期时间：x-editable 的虚线可编辑文本 */
    .editable.expire {
      display: inline-block;
      padding: 1px 2px;
      border-bottom: 1px dashed #bbb;
      color: #393939;
      cursor: pointer;
    }

    /* 操作按钮 */
    .btn-group {
      display: inline-flex;

      .btn {
        box-sizing: border-box;
        height: 24px;
        margin: 0 0 0 -1px;
        padding: 3px 5px;
        border: 1px solid transparent;
        border-radius: 0;
        font-size: 12px;
        line-height: 16px;
        color: #fff;
        cursor: pointer;

        &:first-child {
          margin-left: 0;
        }
      }

      .btn-success {
        border-color: #7fae77;
        background: #87b87f;
      }

      .btn-info {
        border-color: #61a0c8;
        background: #6fb3e0;
      }

      .btn-danger {
        border-color: #bb4b39;
        background: #d15b47;
      }

      .btn-warning {
        border-color: #e08600;
        background: #f89406;
      }

      a {
        color: #fff;
        text-decoration: none;
      }

      .white {
        color: #fff;
      }
    }

    .btn-xs {
      box-sizing: border-box;
      height: 24px;
      padding: 2px 5px;
      border: 1px solid transparent;
      border-radius: 0;
      font-size: 12px;
      cursor: pointer;
    }

    .btn-xs.btn-success {
      border-color: #7fae77;
      background: #87b87f;
      color: #fff;
    }

    .btn-xs.btn-default {
      border-color: #ccc;
      background: #fff;
      color: #333;
    }

    /* 分页 */
    .pager-row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
    }

    .pagination {
      display: flex;
      margin: 20px 0;
      padding: 0;
      list-style: none;

      li {
        a {
          display: block;
          margin-left: -1px;
          padding: 6px 12px;
          border: 1px solid #d4dfe3;
          background: #fafafa;
          font-size: 13px;
          line-height: 1.4286;
          color: #2283c5;
          text-decoration: none;
        }

        &:first-child a {
          margin-left: 0;
        }

        &.active a {
          border-color: #6faed9;
          background: #6faed9;
          color: #fff;
        }

        &.disabled a {
          color: #ddd;
          cursor: default;
        }
      }
    }

    .page-size {
      display: flex;
      align-items: center;
      margin: 20px 12px;
      font-size: 13px;
      color: #393939;

      label {
        margin-right: 6px;
      }

      select {
        box-sizing: border-box;
        height: 30px;
        padding: 2px 3px;
        border: 1px solid #d5d5d5;
        border-radius: 0;
        background: #fff;
        font-size: 12px;
        color: #393939;
      }
    }

    .pagination-info {
      color: #777;
      font-size: 13px;
    }

    /* 明细行 */
    .detail-row > td {
      padding: 8px;
      border-top: 3px solid #d1e1ea;
      background: #f1f6f8;
    }

    .table-detail {
      display: flex;
      flex-wrap: wrap;
      padding: 12px;
      border: 1px solid #dcebf7;
      background: #fff;
    }

    .detail-avatar-col {
      box-sizing: border-box;
      width: 16.6667%;
      min-width: 160px;
      padding: 0 12px;
      text-align: center;
    }

    .avatar-box {
      display: inline-block;
      padding: 4px;
      border: 1px solid #ddd;
      border-radius: 4px;
      background: #fff;
    }

    .avatar-box img {
      display: block;
      width: 136px;
      height: 150px;
      object-fit: cover;
      cursor: pointer;
    }

    .profile-ribbon {
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: 80%;
      margin: 12px auto 0;
      padding: 4px 10px 6px;
      background: #3a87ad;
      font-size: 14px;
      line-height: 18.2px;
      color: #fff;

      .ribbon-dot {
        margin-right: 5px;
        font-size: 12px;
        color: #b5e28a;
      }
    }

    .detail-info-col {
      box-sizing: border-box;
      width: 58.3333%;
      padding: 0 12px;
    }

    .profile-user-info {
      border-top: 1px dotted #e1e8ed;
    }

    .profile-info-row {
      display: flex;
      border-bottom: 1px dotted #e1e8ed;
      font-size: 13px;
    }

    .profile-info-name {
      box-sizing: border-box;
      width: 110px;
      flex: 0 0 110px;
      padding: 6px 10px 6px 4px;
      background: #edf3f4;
      text-align: right;
      color: #336199;
    }

    .profile-info-value {
      flex: 1 1 auto;
      padding: 6px 4px 6px 12px;
      color: #393939;
      overflow-wrap: break-word;

      .ace-fa.pin {
        margin-right: 4px;
        color: #f2a73d;
      }
    }

    .edit-username.detail {
      margin-right: 8px;
    }

    .detail-roles-col {
      box-sizing: border-box;
      position: relative;
      width: 25%;
      min-width: 240px;
      padding: 0 12px;
    }

    .header.blue {
      margin: 10px 0;
      font-size: 18px;
      font-weight: 100;
      line-height: 28px;
      color: #478fca;
    }

    .chosen {
      position: relative;
      width: 100%;
    }

    /* 无权改这个账号的角色组时：整块灰掉，鼠标提示不可编辑 */
    .chosen.chosen-readonly .chosen-choices {
      background: #f5f5f5;
      border-color: #ddd;
      cursor: not-allowed;
    }

    .chosen.chosen-readonly .search-choice-close {
      display: none;
    }

    .chosen-choices {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      box-sizing: border-box;
      min-height: 33px;
      margin: 0;
      padding: 4px 4px 0;
      border: 1px solid #aaa;
      border-radius: 3px;
      background: #fff;
      list-style: none;
      cursor: text;
    }

    .search-choice {
      position: relative;
      margin: 0 5px 4px 0;
      padding: 3px 20px 4px 5px;
      border: 1px solid #aaa;
      border-radius: 3px;
      background: #eee;
      font-size: 13px;
      line-height: 14px;
      color: #333;
    }

    .search-choice-close {
      position: absolute;
      top: 4px;
      right: 4px;
      font-size: 13px;
      line-height: 1;
      color: #999;
      text-decoration: none;

      &:hover {
        color: #d15b47;
      }
    }

    .chosen-search {
      display: inline-block;
      margin-bottom: 4px;

      input {
        width: 80px;
        height: 22px;
        padding: 0 2px;
        border: 0;
        background: transparent;
        font-size: 13px;
        outline: none;
      }
    }

    .roles-submit {
      margin: 10px 0 0;
      text-align: right;

      .btn {
        box-sizing: border-box;
        height: 34px;
        padding: 4px 9px;
        border: 4px solid #6fb3e0;
        border-radius: 0;
        background: #6fb3e0;
        font-size: 13px;
        line-height: 24px;
        color: #fff;
        cursor: pointer;

        &:hover {
          border-color: #4f99c6;
          background: #4f99c6;
        }

        .ace-fa {
          margin-right: 4px;
        }
      }
    }

    .expire-editor {
      border: 1px solid #ccc;
      border-radius: 4px;
      background: #fff;
      box-shadow: 0 5px 10px rgb(0 0 0 / 20%);
    }

    /* 暗色: 搜索面板/表格/分页/明细/资料卡都是硬编码的 light 配色 */
    body.ace-dark & {
      color: var(--ace-text);

      .page-header {
        border-bottom-color: var(--ace-border);

        h1 small,
        .icon-double-angle {
          color: var(--ace-text-weak);
        }
      }

      .search-area {
        background: var(--ace-head-bg);
        border-color: var(--ace-border);
      }

      .form-control {
        background: transparent;
        border-color: var(--ace-border);
        color: var(--ace-text);
      }

      .table {
        border-color: var(--ace-border);

        th,
        td {
          border-color: var(--ace-border);
        }

        th {
          border-bottom-color: var(--ace-border);
          color: var(--ace-text);
        }

        th .ace-fa {
          color: var(--ace-text-weak);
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

      .name-editor .name-editor-input {
        background: transparent;
        border-color: var(--ace-border);
        color: var(--ace-text);
      }

      .btn-xs.btn-default {
        background: var(--ace-head-bg);
        border-color: var(--ace-border);
        color: var(--ace-text);
      }

      .pagination li {
        a {
          border-color: var(--ace-border);
          background: transparent;
        }

        &.disabled a {
          color: var(--ace-text-weak);
        }
      }

      .page-size {
        color: var(--ace-text);

        select {
          background: transparent;
          border-color: var(--ace-border);
          color: var(--ace-text);
        }
      }

      .pagination-info {
        color: var(--ace-text-weak);
      }

      .detail-row > td {
        border-top-color: var(--ace-border);
        background: var(--ace-head-bg);
      }

      .table-detail {
        background: var(--ace-surface);
        border-color: var(--ace-border);
      }

      .avatar-box {
        background: transparent;
        border-color: var(--ace-border);
      }

      .profile-user-info {
        border-top-color: var(--ace-border);
      }

      .profile-info-row {
        border-bottom-color: var(--ace-border);
      }

      .profile-info-name {
        background: var(--ace-head-bg);
        color: var(--ace-link);
      }

      .chosen-choices {
        background: transparent;
        border-color: var(--ace-border);
      }

      .search-choice {
        background: var(--ace-head-bg);
        border-color: var(--ace-border);
        color: var(--ace-text);
      }

      .expire-editor {
        background: var(--ace-surface);
        border-color: var(--ace-border);
      }
    }
  }
</style>

<!-- 弹窗与 chosen 下拉都 teleport 到 body，拿不到 scoped 属性，只能写成非 scoped 规则 -->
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

  .ace-dialog-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }

  .chosen-drop {
    box-sizing: border-box;
    max-height: 240px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    border: 1px solid #aaa;
    background: #fff;
    list-style: none;
    box-shadow: 0 4px 5px rgb(0 0 0 / 15%);
    font-size: 13px;

    li {
      padding: 5px 6px;
      color: #333;
      cursor: pointer;

      &:hover,
      &.highlighted {
        background: #3875d7;
        color: #fff;
      }

      &.result-selected {
        color: #ccc;
      }

      /* 级别不够授出这个角色：灰掉且不响应 hover */
      &.result-disabled {
        color: #bbb;
        cursor: not-allowed;

        &:hover {
          background: #fff;
          color: #bbb;
        }
      }
    }

    .no-results {
      padding: 5px 6px;
      color: #999;
      cursor: default;
      background: #fff;
    }
  }

  /* 暗色: 弹窗卡片与 chosen 下拉(teleport 到 body, 只能走非 scoped 规则) */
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

  body.ace-dark .chosen-drop {
    background: var(--ace-surface);
    border-color: var(--ace-border);

    li {
      color: var(--ace-text);
    }

    .no-results {
      background: transparent;
      color: var(--ace-text-weak);
    }
  }
</style>