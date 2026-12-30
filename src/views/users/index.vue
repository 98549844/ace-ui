<template>
  <!-- 旧页 ace/modules/users/users.html 的功能（搜索 / 列表 / 明细 / 批量 / 分页）原样保留，
       版式换成框架自己的 naive 卡片 + n-data-table（与 users/roles 页同一套视觉）。 -->
  <div class="ace-users" :class="{ 'is-busy': rolesSaving }">
    <!-- 保存角色组期间的只读遮罩：盖住整个内容区，挡住所有点击（左侧菜单不在里面） -->
    <div v-if="rolesSaving" class="ace-users__mask" @click.stop @mousedown.stop />
    <div class="n-layout-page-header">
      <n-card :bordered="false" title="用户列表">
        数据来自 <b>UsersPageRestController</b>（/rest/users/page/*）。勾选后可批量改状态 / 角色组 / 到期时间 / 删除；
        同级或更高级账号不可勾选，也不渲染越权的行内入口。
      </n-card>
    </div>

    <n-card :bordered="false" class="mt-4 ace-users__card">
      <!-- 搜索：Enter 提交，清空按钮沿用 clearSearch -->
      <div class="ace-users__search">
        <n-input
          v-model:value="searchInput"
          class="ace-users__search-input"
          placeholder="Search user (use space-separated)"
          clearable
          @keydown.enter.prevent="doSearch"
        >
          <template #prefix>
            <n-icon><SearchOutline /></n-icon>
          </template>
        </n-input>
        <n-button type="primary" @click="doSearch">
          <template #icon>
            <n-icon><SearchOutline /></n-icon>
          </template>
          搜索
        </n-button>
        <n-button quaternary @click="clearSearch">
          <template #icon>
            <n-icon><CloseOutline /></n-icon>
          </template>
          清除
        </n-button>
      </div>

      <!-- 批量操作条：常驻，未勾选时整条只读（按钮灰掉但仍可见），勾选后转为可用 -->
      <div class="ace-users__batch" :class="{ idle: !batchReady }">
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

      <n-data-table
        :columns="columns"
        :data="users"
        :loading="loading"
        :row-key="(row) => row.userId"
        :bordered="false"
        :single-line="false"
        :pagination="false"
        :scroll-x="1274"
      />

      <!-- 分页：旧页 ul.pagination + 右侧 size 下拉 + 底部信息行 -->
      <div class="ace-users__pager">
        <n-pagination
          v-if="!isAll && totalPages > 0"
          :page="page + 1"
          :page-count="totalPages"
          @update:page="(p) => loadList({ page: p - 1 })"
        />
        <div class="ace-users__pagesize">
          <span>size</span>
          <n-select
            v-model:value="limitSelect"
            :options="limitOptions"
            size="small"
            style="width: 90px"
            @update:value="onLimitChange"
          />
        </div>
        <span class="ace-users__pager-info">{{ paginationInfo }}</span>
      </div>
    </n-card>

    <!-- 明细：旧页的可展开行 → naive 抽屉，内容与权限口径不变 -->
    <n-drawer v-model:show="detailOpen" :width="520" placement="right">
      <n-drawer-content closable>
        <template #header>
          <span>用户明细 - {{ detailUser?.userAccount }}</span>
        </template>

        <div v-if="detailUser" class="ace-users__detail">
          <div class="ace-users__detail-head">
            <img :src="avatarSrc" class="ace-users__avatar" alt="Domain Owner's Avatar" />
            <div class="ace-users__detail-title">
              <div class="ace-users__detail-name">{{ detailUser.username }}</div>
              <n-text depth="3">{{ detailUser.userAccount }}</n-text>
            </div>
          </div>

          <n-descriptions bordered :column="1" label-placement="left" size="small">
            <n-descriptions-item label="Username">
              <span class="ace-users__name-cell">
                <span>{{ detailUser.username }}</span>
                <n-button
                  text
                  type="primary"
                  size="tiny"
                  title="修改显示名称"
                  @click="startUsernameEdit(detailUser, `detail-${detailUser.userId}`)"
                >
                  <template #icon>
                    <n-icon><CreateOutline /></n-icon>
                  </template>
                </n-button>
              </span>
            </n-descriptions-item>
            <n-descriptions-item label="Location">{{ detailUser.ip }}</n-descriptions-item>
            <n-descriptions-item label="Date of birth">{{ detailUser.dateOfBirth }}</n-descriptions-item>
            <n-descriptions-item label="Age">{{ detailUser.age }}</n-descriptions-item>
            <n-descriptions-item label="Joined">{{ detailUser.createdDate }}</n-descriptions-item>
            <n-descriptions-item label="Last Online">{{ detailUser.loginDateTime }}</n-descriptions-item>
            <n-descriptions-item label="About Me">{{ (detailUser.roleCodes || []).join(', ') }}</n-descriptions-item>
          </n-descriptions>

          <div class="ace-users__roles">
            <div class="ace-users__roles-title">[{{ detailUser.username }}]'s roles group</div>
            <n-select
              v-model:value="detailRoleValue"
              multiple
              filterable
              :options="roleSelectOptions"
              :disabled="!canEditRoles(detailUser)"
              placeholder="选择角色组"
            />
            <div class="ace-users__roles-actions">
              <n-button type="primary" size="small" :disabled="!canEditRoles(detailUser)" @click="saveRoles(detailUser)">
                update
              </n-button>
            </div>
          </div>
        </div>
      </n-drawer-content>
    </n-drawer>

    <!-- 显示名编辑：原行内就地编辑 → 弹窗，校验逻辑（submitUsername）一字未改 -->
    <!-- 保存角色组：只读遮罩 + 提示框，让用户知道正在更新 -->
    <n-modal
      v-model:show="rolesSaving"
      preset="card"
      style="width: 360px"
      title="更新中"
      :mask-closable="false"
      :close-on-esc="false"
      :closable="false"
    >
      <div class="ace-dialog-body ace-users__saving">
        <n-spin size="small" />
        <span>正在更新角色组，请稍候…</span>
      </div>
    </n-modal>

    <n-modal v-model:show="nameEditOpen" preset="card" style="width: 430px" title="修改显示名称">
      <template v-if="edit">
        <n-input
          v-model:value="edit.value"
          maxlength="32"
          placeholder="显示名称"
          @keydown.enter.prevent="submitUsername()"
          @keydown.esc.prevent="edit = null"
        />
        <p v-if="edit.error" class="ace-users__name-error">{{ edit.error }}</p>
      </template>
      <template #footer>
        <div class="ace-dialog-actions">
          <n-button @click="edit = null">Cancel</n-button>
          <n-button type="primary" @click="submitUsername()">Save</n-button>
        </div>
      </template>
    </n-modal>

    <!-- 删除用户 -->
    <n-modal v-model:show="showDelete" preset="card" style="width: 430px" title="Delete User">
      <div class="ace-dialog-body">Are you sure to delete this user ?</div>
      <template #footer>
        <div class="ace-dialog-actions">
          <n-button :disabled="deleting" @click="showDelete = false">Cancel</n-button>
          <n-button type="primary" :loading="deleting" @click="doDelete">OK</n-button>
        </div>
      </template>
    </n-modal>

    <!-- 清空角色组 = 停用账号，先确认 -->
    <n-modal
      v-model:show="showEmptyRoles"
      preset="card"
      style="width: 430px"
      title="清空角色组将停用账号"
    >
      <div class="ace-dialog-body">
        <b>{{ emptyTarget?.userAccount || '' }}</b>
        的角色组将被清空，账号同时转为停用（Disabled）。之后可以再用状态开关重新启用。
      </div>
      <template #footer>
        <div class="ace-dialog-actions">
          <n-button @click="showEmptyRoles = false">Cancel</n-button>
          <n-button type="primary" @click="confirmEmptyRoles">OK</n-button>
        </div>
      </template>
    </n-modal>

    <!-- 纯提示框（搜索超限、无结果、权限不足、角色组已更新） -->
    <n-modal v-model:show="showAlert" preset="card" style="width: 430px" :title="alertTitle">
      <div class="ace-dialog-body">{{ alertContent }}</div>
      <template #footer>
        <div class="ace-dialog-actions">
          <n-button type="primary" @click="showAlert = false">OK</n-button>
        </div>
      </template>
    </n-modal>

    <!-- 批量改角色 -->
    <n-modal v-model:show="showBatchRoles" preset="card" style="width: 460px" title="批量修改角色组">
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
    <n-modal v-model:show="showBatchExpire" preset="card" style="width: 430px" title="批量修改到期时间">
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
    <n-modal v-model:show="showBatchDelete" preset="card" style="width: 430px" title="批量删除账号">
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
</template>


<script lang="ts" setup>
  import { computed, h, nextTick, onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import {
    NButton,
    NCheckbox,
    NDataTable,
    NDatePicker,
    NDescriptions,
    NDescriptionsItem,
    NDrawer,
    NDrawerContent,
    NIcon,
    NInput,
    NModal,
    NPagination,
    NPopover,
    NSelect,
    NSpace,
    NSpin,
    NSwitch,
    NTag,
    NText,
  } from 'naive-ui';
  import type { DataTableColumns } from 'naive-ui';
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
  import { ROLE_LEVEL, levelOfRoles, rankOfRole, setRoleLevels } from '@/utils/authLevel';
  import {
    CheckmarkOutline,
    CloseOutline,
    CreateOutline,
    SearchOutline,
    TrashOutline,
  } from '@vicons/ionicons5';

  defineOptions({ name: 'UsersListPage' });

  const router = useRouter();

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

  const paginationInfo = computed(() => {
    if (isAll.value) return `total ${total.value}, showing all`;
    const cur = total.value === 0 ? 0 : page.value + 1;
    return `total ${total.value}, page ${limit.value}, current page ${cur} / ${totalPages.value}`;
  });

  /* ---------------- 弹窗 ---------------- */

  const showAlert = ref(false);
  const alertTitle = ref('');
  const alertContent = ref('');

  /** 保存角色组进行中：整个内容区置灰只读 + 弹"更新中"提示 */
  const rolesSaving = ref(false);

  const showDelete = ref(false);
  const deleteTarget = ref<UserRow | null>(null);
  const deleting = ref(false);

  /** 清空角色组（= 停用账号）的确认框 */
  const showEmptyRoles = ref(false);
  const emptyTarget = ref<UserRow | null>(null);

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
      // 用后端返回的 level 刷新前端级别表（生产上改 role level 后无需重新发版）
      setRoleLevels(roles.value);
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

  /* ---------------- 角色编辑（行内气泡） ---------------- */

  /** 能否改这个账号的角色组：比自己级别低的账号；自己的账号也可以，但只能加减比自己级别低的角色 */
  function canEditRoles(u: UserRow) {
    return isManager.value && (isSelf(u) || roleLevelOf(u) < myLevel.value);
  }

  /** 这个角色码能否由我授出：授予后级别不得超过我自己（MANAGER 最多提到 MANAGER） */
  function canGrantCode(code: string) {
    return levelOfRoles([code]) <= myLevel.value;
  }

  /**
   * 行内气泡里某个角色码能不能点：
   * - 改别人的账号：口径与 canGrantCode 一致（不得超过自己级别）
   * - 改自己的账号：只能动“比自己级别更低”的角色；自己身上同级/更高级的角色锁住，
   *   避免把自己降权或提权（例如 garlam=ADMIN，只能加减 VIEWER/MANAGER/USER，ADMIN 本身不可摘）
   */
  function canPickCode(code: string, row: UserRow) {
    if (!isSelf(row)) return canGrantCode(code);
    const level = levelOfRoles([code]);
    if ((row.roleCodes || []).includes(code) && level >= myLevel.value) return false;
    return level < myLevel.value;
  }

  async function saveRoles(u: UserRow) {
    if (!canEditRoles(u)) {
      alertDialog(
        '用户权限不足',
        '只能修改比自己级别低的账号的角色组；自己的账号只能加减比自己级别低的角色。'
      );
      return;
    }
    const codes = selectedRoles.value[u.userId] ?? u.roleCodes ?? [];
    const tooHigh = codes.filter((c) => !canGrantCode(c));
    if (tooHigh.length) {
      alertDialog('用户权限不足', `无法授出比自己级别更高的角色：${tooHigh.join(', ')}`);
      return;
    }
    // 先关掉行内气泡、页面转只读遮罩，再发请求；结果提示等遮罩撤掉之后才弹，避免两个弹窗叠在一起
    roleEditId.value = null;
    rolesSaving.value = true;
    let done: (() => void) | null = null;
    try {
      const res = await updateUserRoles(u.userId, codes);
      if (!codes.length) {
        // 空角色组 = 后端把账号停用；行内不再显示 DISABLE 胶囊
        u.roleCodes = res?.roleCodes?.length ? res.roleCodes : [];
        u.enabled = false;
        u.status = 'DISABLE';
        done = () => alertDialog('账号已停用', '角色组已清空，账号同时被停用（Disabled）。');
      } else {
        const display = sortRoleCodes(codes).join('  ');
        u.roleCodes = res?.roleCodes?.length ? res.roleCodes : sortRoleCodes(codes);
        done = () => alertDialog('用户组更新', `用户组已更新为: ${display}`);
      }
      userRoles.value = { ...userRoles.value, [u.userId]: [...codes] };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      done = () => alertDialog('错误', msg);
    } finally {
      rolesSaving.value = false;
      // 等遮罩/更新中弹窗真正撤掉再弹结果，否则两个 modal 会重叠
      await nextTick();
      done?.();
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
   * 角色码按权限从高到低排序（SYSTEM → ADMIN → MANAGER → USER → VIEWER）。
   *
   * <p>级别真源是 roles.level（越小权限越大，前端经 rankOfRole 换算成"越大权限越高"），
   * 所以这里直接按 rank 降序排，不再按后端返回顺序或是添加顺序。</p>
   */
  function sortRoleCodes(codes?: string[] | null): string[] {
    if (!codes || codes.length === 0) return [];
    return [...codes].sort((a, b) => rankOfRole(b) - rankOfRole(a));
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

  const expirePickerRef = ref<{ focus?: () => void } | null>(null);

  function onExpireShow(u: UserRow, show: boolean) {
    expireEditing.value = show ? u.userId : null;
    if (show) {
      // 后端返回 "2024-09-30 17:30:14"，adate 只编辑日期部分
      expireDraft.value = (u.expireDate || '').slice(0, 10) || null;
      // 弹出后直接点一下日期框，日历面板立刻展开，不用再点第二次
      void nextTick(() => {
        setTimeout(() => {
          document
            .querySelector<HTMLInputElement>('.ace-users__expire-editor .n-date-picker input')
            ?.click();
        }, 150);
      });
    }
  }

  async function saveExpire(u: UserRow) {
    const draft = expireDraft.value;
    if (!draft) return;
    // 后端 /rest/users/page/expire 只认 "yyyy-MM-dd HH:mm:ss"，日期选择器给的是纯日期，补零点
    const value = draft.length === 10 ? `${draft} 00:00:00` : draft;
    try {
      await updateUserExpire(u.userId, value);
      u.expireDate = value;
      expireEditing.value = null;
    } catch (e) {
      alertDialog('错误', e instanceof Error ? e.message : String(e));
    }
  }

  /* ---------------- 明细抽屉（原行内展开改为抽屉，内容与权限口径不变） ---------------- */

  const detailUser = ref<UserRow | null>(null);
  const detailOpen = computed({
    get: () => !!detailUser.value,
    set: (show: boolean) => {
      if (!show) detailUser.value = null;
    },
  });

  function openDetail(u: UserRow) {
    detailUser.value = u;
    // 列表接口只带 roleCodes，抽屉里的多选要先有值；随后再拉一次该用户的精确角色
    const picked = selectedRoles.value[u.userId];
    if (!picked || !picked.length) {
      selectedRoles.value = { ...selectedRoles.value, [u.userId]: [...(u.roleCodes || [])] };
    }
    void loadRoles(u.userId);
  }

  /** 抽屉里角色组多选：已挂角色都在可授出范围内（只能编辑比自己级别低的账号），不可授出的直接禁用 */
  const detailRoleValue = computed<string[]>({
    get: () => (detailUser.value ? selectedRoles.value[detailUser.value.userId] || [] : []),
    set: (val: string[]) => {
      if (!detailUser.value) return;
      selectedRoles.value = { ...selectedRoles.value, [detailUser.value.userId]: val };
    },
  });

  /** 角色组选项：可授出与否按“这一行”的口径算（改自己时只允许比自己级别低的角色） */
  function roleOptionsFor(row: UserRow | null) {
    // 按权限从高到低排（SYSTEM 先，VIEWER 最后），三列一行时第一行就是最高级
    return sortRoleCodes(roles.value.map((r) => r.roleCode)).map((code) => ({
      label: code,
      value: code,
      disabled: row ? !canPickCode(code, row) : !canGrantCode(code),
    }));
  }

  const roleSelectOptions = computed(() => roleOptionsFor(detailUser.value));

  /** 行内角色下拉打开前：先用列表里的 roleCodes 垫上，再拉该账号的精确角色 */
  function ensureRolesFor(u: UserRow) {
    const picked = selectedRoles.value[u.userId];
    if (!picked || !picked.length) {
      selectedRoles.value = { ...selectedRoles.value, [u.userId]: [...(u.roleCodes || [])] };
    }
    if (!userRoles.value[u.userId]) void loadRoles(u.userId);
  }

  /* ---------------- 行内 Roles 气泡（hover 全显示 / click 编辑，同一个 popover） ---------------- */

  /** 鼠标停在哪个账号的 Roles 单元格上（null = 没有） */
  const roleHoverId = ref<number | null>(null);
  /** 正在编辑哪个账号的 Roles（null = 没有） */
  const roleEditId = ref<number | null>(null);
  /** 编辑中的角色草稿，点 OK 才提交 */
  const roleDraft = ref<string[]>([]);
  let roleHoverTimer: ReturnType<typeof setTimeout> | null = null;

  function onRolesEnter(u: UserRow) {
    if (roleEditId.value === u.userId) return;
    // 只有角色被折成 “+n” 的行才需要悬停铺开全部
    if ((u.roleCodes || []).length <= 3) return;
    if (roleHoverTimer) clearTimeout(roleHoverTimer);
    roleHoverTimer = setTimeout(() => {
      if (roleEditId.value === null) roleHoverId.value = u.userId;
    }, 150);
  }

  function onRolesLeave(u: UserRow) {
    if (roleHoverTimer) clearTimeout(roleHoverTimer);
    if (roleHoverId.value === u.userId) roleHoverId.value = null;
  }

  function openRoleEditor(u: UserRow) {
    if (!canEditRoles(u)) return;
    ensureRolesFor(u);
    roleHoverId.value = null;
    roleDraft.value = [...(selectedRoles.value[u.userId] ?? u.roleCodes ?? [])];
    roleEditId.value = u.userId;
  }

  function closeRoleEditor(u: UserRow) {
    if (roleEditId.value === u.userId) roleEditId.value = null;
    if (roleHoverId.value === u.userId) roleHoverId.value = null;
  }

  function toggleRoleDraft(code: string, row: UserRow) {
    if (!canPickCode(code, row)) return;
    roleDraft.value = roleDraft.value.includes(code)
      ? roleDraft.value.filter((c) => c !== code)
      : [...roleDraft.value, code];
  }

  function submitRoleEditor(u: UserRow) {
    if (!canEditRoles(u)) return;
    if (!roleDraft.value.length) {
      // 后端口径：一个角色都不给 = 停用这个账号（DISABLE 只是状态，不是角色）
      emptyTarget.value = u;
      showEmptyRoles.value = true;
      return;
    }
    selectedRoles.value = { ...selectedRoles.value, [u.userId]: [...roleDraft.value] };
    roleEditId.value = null;
    void saveRoles(u);
  }

  /** 确认清空角色组 → 提交空数组，账号随即被后端停用 */
  function confirmEmptyRoles() {
    const u = emptyTarget.value;
    showEmptyRoles.value = false;
    emptyTarget.value = null;
    if (!u) return;
    selectedRoles.value = { ...selectedRoles.value, [u.userId]: [] };
    roleEditId.value = null;
    void saveRoles(u);
  }

  /* ---------------- 显示名弹窗 ---------------- */

  const nameEditOpen = computed({
    get: () => !!edit.value,
    set: (show: boolean) => {
      if (!show) edit.value = null;
    },
  });

  /* ---------------- 多选（n-checkbox 用布尔回调，判定仍走 batchSelectable） ---------------- */

  function onRowCheck(u: UserRow, checked: boolean) {
    if (!checked) {
      selectedIds.value = selectedIds.value.filter((id) => id !== u.userId);
      return;
    }
    if (!batchSelectable(u)) return;
    if (!selectedIds.value.includes(u.userId)) selectedIds.value = [...selectedIds.value, u.userId];
  }

  function onSelectAllCheck(checked: boolean) {
    selectedIds.value = checked ? selectableUsers.value.map((u) => u.userId) : [];
  }

  /* ---------------- 表格列 ---------------- */

  const columns = computed<DataTableColumns<UserRow>>(() => {
    /**
     * 列宽按“整列最长内容”估算：等宽数字/字母约 7.6px 一个字符，
     * 再加上单元格左右内边距（26px），保证整列按最长那一格收紧、各行能对齐。
     */
    const fit = (texts: string[], extra = 26) =>
      Math.max(72, Math.ceil(Math.max(0, ...texts.map((t) => t.length)) * 7.6) + extra);

    const rows = users.value;
    const loginW = fit(rows.map((u) => u.loginDateTime || '-'));
    const expireW = fit(rows.map((u) => u.expireDate || '-'));
    // Roles：单元格里最多 3 个角色胶囊 + “+n”，列宽按最长的那一行胶囊收紧
    const chipW = (t: string) => Math.ceil(t.length * 7.2) + 18;
    const rolesW = Math.max(
      150,
      ...rows.map((u) => {
        const codes = u.roleCodes || [];
        const w =
          codes.slice(0, 3).reduce((sum, c) => sum + chipW(c) + 4, 0) + (codes.length > 3 ? 34 : 0);
        return Math.ceil(w) + 24;
      })
    );
    // Operation：三个 tiny 图标按钮，每个约 24px
    const opW = 104;

    return [
    {
      key: '__select',
      width: 44,
      fixed: 'left',
      align: 'center',
      title: () =>
        h(NCheckbox, {
          checked: allSelectableSelected.value,
          indeterminate: someSelected.value,
          disabled: !selectableUsers.value.length,
          onUpdateChecked: (v: boolean) => onSelectAllCheck(v),
        }),
      render: (row) =>
        h(NCheckbox, {
          checked: selectedIds.value.includes(row.userId),
          disabled: !batchSelectable(row),
          onUpdateChecked: (v: boolean) => onRowCheck(row, v),
        }),
    },
    { title: 'Account', key: 'userAccount', width: 110, ellipsis: { tooltip: true } },
    {
      title: 'User Name',
      key: 'username',
      width: 165,
      render: (row) =>
        h(NSpace, { size: 4, align: 'center', inline: true, wrap: false }, {
          default: () => [
            h(
              NButton,
              {
                text: true,
                type: 'primary',
                size: 'tiny',
                title: '修改显示名称',
                onClick: () => startUsernameEdit(row, `row-${row.userId}`),
              },
              { icon: () => h(NIcon, null, { default: () => h(CreateOutline) }) }
            ),
            h(NText, { ellipsis: { tooltip: true } }, { default: () => row.username }),
          ],
        }),
    },
    {
      title: 'Status',
      key: 'enabled',
      width: 125,
      render: (row) =>
        h(NSpace, { size: 6, align: 'center', inline: true, wrap: false }, {
          default: () => [
            h(
              NTag,
              { size: 'small', bordered: false, type: row.enabled ? 'success' : 'error' },
              { default: () => (row.enabled ? 'Enable' : 'Disable') }
            ),
            canToggle(row)
              ? h(NSwitch, {
                  size: 'small',
                  value: row.enabled,
                  onUpdateValue: () => onToggleEnabled(row),
                })
              : null,
          ],
        }),
    },
    {
      title: 'Roles',
      key: 'roleCodes',
      width: rolesW,
      render: (row) => {
        const codes = row.roleCodes || [];
        const editable = canEditRoles(row);
        const editing = roleEditId.value === row.userId;
        const hovered = roleHoverId.value === row.userId;
        // 角色按权限从高到低排；单元格最多平铺 3 个胶囊，多出来的折成 “+n”
        const sorted = sortRoleCodes(codes);
        const shown = sorted.slice(0, 3);
        const more = sorted.length - shown.length;

        const cell = h(
          'div',
          {
            class: `ace-roles-cell${editable ? ' is-editable' : ''}`,
            onMouseenter: () => onRolesEnter(row),
            onMouseleave: () => onRolesLeave(row),
            onClick: editable ? () => openRoleEditor(row) : undefined,
          },
          [
            ...shown.map((c) => h('span', { class: 'ace-role-chip' }, c)),
            more > 0 ? h('span', { class: 'ace-role-chip is-more' }, `+${more}`) : null,
            !codes.length ? h('span', { class: 'ace-roles-empty' }, editable ? '选择角色组' : '—') : null,
          ]
        );

        // 展示态：三列铺开这个账号的全部角色（只读）
        const viewPane = h('div', { class: 'ace-roles-pop__wrap' }, [
          h(
            'div',
            { class: 'ace-roles-pop__grid' },
            sorted.map((c) => h('span', { class: 'ace-role-chip' }, c))
          ),
        ]);

        // 编辑态：三列胶囊点选，点 OK 才提交（与 Expire Date 一样是就地气泡，不是 dialog）
        const editPane = h('div', { class: 'ace-roles-pop__wrap' }, [
          h(
            'div',
            { class: 'ace-roles-pop__grid' },
            roleOptionsFor(row).map((o) =>
              h(
                'span',
                {
                  class: [
                    'ace-role-chip ace-roles-pop__pick',
                    o.disabled ? 'is-locked' : '',
                    roleDraft.value.includes(o.value) ? 'is-on' : '',
                  ]
                    .filter(Boolean)
                    .join(' '),
                  onClick: (e: MouseEvent) => {
                    e.stopPropagation();
                    toggleRoleDraft(o.value, row);
                  },
                },
                o.label
              )
            )
          ),
          h('div', { class: 'ace-roles-pop__foot' }, [
            h(
              NButton,
              {
                size: 'tiny',
                onClick: (e: MouseEvent) => {
                  e.stopPropagation();
                  closeRoleEditor(row);
                },
              },
              { default: () => 'Cancel' }
            ),
            h(
              NButton,
              {
                size: 'tiny',
                type: 'primary',
                onClick: (e: MouseEvent) => {
                  e.stopPropagation();
                  submitRoleEditor(row);
                },
              },
              { default: () => 'OK' }
            ),
          ]),
        ]);

        return h(
          NPopover,
          {
            trigger: 'manual',
            show: editing || hovered,
            raw: true,
            showArrow: false,
            placement: 'bottom-start',
            style: 'max-width:340px',
            onClickoutside: () => closeRoleEditor(row),
            'onUpdate:show': (show: boolean) => {
              if (!show) closeRoleEditor(row);
            },
          },
          { trigger: () => cell, default: () => (editing ? editPane : viewPane) }
        );
      },
    },
    { title: 'Region', key: 'region', width: 90, ellipsis: { tooltip: true } },
    { title: 'Login Time', key: 'loginDateTime', width: loginW },
    {
      title: 'Expire Date',
      key: 'expireDate',
      width: expireW,
      render: (row) =>
        canEditExpire(row)
          ? h(
              NPopover,
              {
                raw: true,
                showArrow: false,
                trigger: 'click',
                placement: 'bottom-start',
                show: expireEditing.value === row.userId,
                'onUpdate:show': (show: boolean) => onExpireShow(row, show),
              },
              {
                trigger: () =>
                  h(NText, { class: 'ace-users__expire' }, { default: () => row.expireDate }),
                default: () =>
                  h('div', { class: 'ace-users__expire-editor' }, [
                    h(NDatePicker, {
                      ref: expirePickerRef,
                      formattedValue: expireDraft.value,
                      type: 'date',
                      valueFormat: 'yyyy-MM-dd',
                      // 不要底部按钮：点日历上的某一天就直接保存并关面板
                      actions: null,
                      style: 'width: 240px',
                      'onUpdate:formattedValue': (v: string | null) => {
                        expireDraft.value = v;
                        if (v) void saveExpire(row);
                      },
                    }),
                  ]),
              }
            )
          : row.expireDate,
    },
    {
      title: 'Operation',
      key: '__operation',
      width: opW,
      fixed: 'right',
      align: 'right',
      render: (row) =>
        h(NSpace, { size: 2, justify: 'end', inline: true, wrap: false }, {
          default: () => [
            h(
              NButton,
              { text: true, size: 'tiny', title: '查看明细', onClick: () => openDetail(row) },
              { icon: () => h(NIcon, null, { default: () => h(CheckmarkOutline) }) }
            ),
            h(
              NButton,
              {
                text: true,
                size: 'tiny',
                type: 'info',
                title: '编辑资料',
                onClick: () => router.push(`/users/profile/${row.userId}`),
              },
              { icon: () => h(NIcon, null, { default: () => h(CreateOutline) }) }
            ),
            canDelete(row)
              ? h(
                  NButton,
                  { text: true, size: 'tiny', type: 'error', title: '删除账号', onClick: () => askDelete(row) },
                  { icon: () => h(NIcon, null, { default: () => h(TrashOutline) }) }
                )
              : null,
          ],
        }),
    },
    ];
  });

  onMounted(() => {
    loadList();
  });
</script>
<style lang="less" scoped>
    /* 批量弹窗内容会被 n-modal teleport 到 body，所以这些规则不挂在页面容器下 */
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
      border-radius: 6px;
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

    .ace-users {
      /* 只读遮罩要盖住整页内容区，所以容器本身得是定位上下文 */
      position: relative;

      /* 保存角色组期间的只读遮罩：整块发灰、吃掉所有点击（左侧菜单不在容器内） */
      &__mask {
        position: absolute;
        inset: 0;
        z-index: 9;
        background: rgb(0 0 0 / 35%);
        cursor: not-allowed;
      }

      &__saving {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      /* 卡片内表头加粗一点，与框架 demo 一致 */
      &__card {
        :deep(.n-data-table .n-data-table-th) {
          font-weight: 600;
        }
      }

      &__search {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
        flex-wrap: wrap;
      }

      &__search-input {
        width: 340px;
        max-width: 100%;
      }

      /* 批量操作条 */
      &__batch {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
        padding: 7px 10px;
        border: 1px solid #d7e6ee;
        border-radius: 6px;
        background: #f2f9fc;
        font-size: 13px;
        color: #393939;

        /* 没勾选账号时整条只读：底色调淡，文字和控件不抢注意力，但结构仍可见 */
        &.idle {
          border-color: #e6ebee;
          background: #f8fafb;
          color: #9aa5ac;
        }

        &.idle .batch-count b {
          color: #9aa5ac;
        }
      }

      &__pager {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
        margin-top: 12px;
      }

      &__pagesize {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        color: #6b6b6b;
      }

      &__pager-info {
        margin-left: auto;
        font-size: 12px;
        color: #8a9499;
      }

      /* 明细抽屉 */
      &__detail {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      &__detail-head {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      &__avatar {
        width: 72px;
        height: 72px;
        border-radius: 8px;
        object-fit: cover;
      }

      &__detail-name {
        font-size: 16px;
        font-weight: 600;
      }

      &__name-cell {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      &__roles {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      &__roles-title {
        font-size: 14px;
        font-weight: 600;
        color: #2679b5;
      }

      &__roles-actions {
        display: flex;
        justify-content: flex-end;
      }

      &__name-error {
        margin: 8px 0 0;
        font-size: 12px;
        color: #c0392b;
      }

      &__expire {
        border-bottom: 1px dashed #bbb;
        cursor: pointer;
      }
    }

    .batch-count b {
      color: #1a7ab8;
    }

    .batch-sep {
      width: 1px;
      height: 18px;
      background: #d7e6ee;
    }

    /* 批量条里的状态三态开关：药丸外观，混合态钮停中间 */
    .batch-status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .batch-status-label {
      font-size: 12px;
      color: #6b6b6b;
    }

    /* 三态/两态共用的药丸开关 */
    .ace-switch {
      position: relative;
      display: inline-block;
      width: 56px;
      height: 24px;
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

      &.tri::before {
        background: #468fcc;
      }

      &.tri.off::before {
        background: #9a9a9a;
      }

      &.tri.mixed::before {
        background: #aab8c2;
      }

      &.tri.mixed::after {
        right: 18px;
        color: #7d8f9b;
      }

      &.tri.mixed .switch-yes,
      &.tri.mixed .switch-no {
        visibility: hidden;
      }

      &.tri.idle {
        cursor: not-allowed;
      }

      &.tri.idle::before {
        background: #dde3e7;
      }

      &.tri.idle::after {
        right: 18px;
        background: #f4f6f8;
        color: #b6c0c7;
        box-shadow: none;
      }
    }
  </style>

<!-- 弹窗内容会被 n-modal teleport 到 body，这几条写非 scoped 更稳 -->
<style lang="less">
  .ace-dialog-body {
    font-size: 14px;
    color: #333;
  }

  .ace-dialog-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }

  body.ace-dark .ace-dialog-body {
    color: var(--ace-text);
  }

  /* ---- 行内 Roles 胶囊与气泡 ----
     气泡内容会被 n-popover teleport 到 body，scoped 样式命中不了，所以放非 scoped 块 */
  .ace-roles-cell {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    padding: 1px 0;
    white-space: nowrap;

    &.is-editable {
      cursor: pointer;
    }
  }

  .ace-role-chip {
    display: inline-block;
    padding: 0 8px;
    border-radius: 10px;
    background: #eef4f9;
    color: #2b6a9b;
    font-size: 12px;
    line-height: 20px;
    white-space: nowrap;

    &.is-more {
      padding: 0 6px;
      background: #eef0f2;
      color: #6b7780;
    }
  }

  .ace-roles-empty {
    font-size: 12px;
    color: #a5b0b8;
  }

  .ace-roles-pop__wrap {
    min-width: 232px;
    padding: 9px 11px;
    background: #fff;
    border-radius: 6px;
    box-shadow: 0 3px 12px rgb(0 0 0 / 12%);
  }

  .ace-roles-pop__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;

    .ace-role-chip {
      text-align: center;
    }
  }

  .ace-roles-pop__pick {
    background: #f4f6f8;
    color: #7b8a95;
    cursor: pointer;
    user-select: none;
    transition: background 0.12s;

    &:hover {
      background: #e4edf5;
    }

    &.is-on {
      background: #2679b5;
      color: #fff;

      &:hover {
        background: #2b86c6;
      }
    }

    &.is-locked {
      background: #f7f7f7;
      color: #c2c9ce;
      cursor: not-allowed;

      &:hover {
        background: #f7f7f7;
      }
    }
  }

  .ace-roles-pop__foot {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid #f0f3f5;
  }
</style>
