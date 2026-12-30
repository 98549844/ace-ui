import { Alova } from '@/utils/http/alova/index';

/**
 * 角色列表页（旧 ace/modules/roles/roles.html）的数据接口。
 * 后端是 RolesApiController（/api/roles/*），返回 RespResult，
 * alova 统一拦截器已按 code === 200 解出 data。
 */
export interface RolePermission {
  permissionsId: number;
  permissionCode: string;
  action: string;
  description?: string;
  enabled: boolean;
}

export interface RoleRow {
  roleId: number;
  roleCode: string;
  roleName: string;
  status: string;
  /** 权限级别：数值越小权限越大（100 SYSTEM / 110 ADMIN / 120 MANAGER / 130 USER / 140 VIEWER） */
  level?: number | null;
  permissions: RolePermission[];
}

export interface ToggleResult {
  result: boolean;
  pCode: string | null;
}

/** 角色列表（每个角色带权限明细） */
export function getRoleList() {
  return Alova.Get<RoleRow[]>('/api/roles/list', { cacheFor: 0 });
}

/** 某个角色的权限明细（弹窗标题与开关初始态） */
export function getRolePermissions(roleId: number) {
  return Alova.Get<RoleRow>(`/api/roles/${roleId}/permissions`, { cacheFor: 0 });
}

/** 开关某个权限：返回是否已授予 + 权限码 */
export function toggleRolePermission(roleId: number, action: string) {
  return Alova.Get<ToggleResult>(`/api/roles/${roleId}/toggle/${encodeURIComponent(action)}`, {
    cacheFor: 0,
  });
}

/** 清空角色全部权限 */
export function clearRolePermissions(roleId: number) {
  return Alova.Delete<boolean>(`/api/roles/${roleId}/permissions`);
}

export interface CreateRolePayload {
  roleCode: string;
  roleName: string;
  actions: string[];
}

/** 新建角色（roleCode + roleName + 勾选的 action） */
export function createRole(payload: CreateRolePayload) {
  return Alova.Post<RoleRow>('/api/roles/create', payload);
}

export interface UpdateRolePayload {
  roleCode: string;
  roleName: string;
  /** 权限级别：数值越小权限越大；不传表示不改 */
  level?: number;
}

/** 修改角色描述/编码/级别（权限弹窗里的输入框，权限开关本身是即时保存的） */
export function updateRole(roleId: number, payload: UpdateRolePayload) {
  return Alova.Put<RoleRow>(`/api/roles/${roleId}`, payload);
}
