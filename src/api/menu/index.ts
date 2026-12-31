import { Alova } from '@/utils/http/alova/index';

/**
 * 菜单管理（/users/menu 页）的数据接口。
 * <p>
 * 后端是 MenuRestController（/rest/menu/*），menu 表的 `menu` 列存前端路由 name（users / roles_list / menu_list …），
 * `visible` 用可读枚举 'show' / 'hidden'（库里另有 CHECK 约束）。
 */
export const MENU_VISIBLE_SHOW = 'show';
export const MENU_VISIBLE_HIDDEN = 'hidden';

/** 受众：public=登录即可见，granted=需要在 role_menu 里授权（默认） */
export const MENU_AUDIENCE_PUBLIC = 'public';
export const MENU_AUDIENCE_GRANTED = 'granted';

export type MenuVisible = typeof MENU_VISIBLE_SHOW | typeof MENU_VISIBLE_HIDDEN;
export type MenuAudience = typeof MENU_AUDIENCE_PUBLIC | typeof MENU_AUDIENCE_GRANTED;

export interface MenuRow {
  menuId: number;
  /** 前端路由 name，如 users / users_list / menu_list */
  menu: string;
  parentId?: number | null;
  parentMenu?: string | null;
  visible: MenuVisible;
  /** 受众（授予方式），与 visible 的「整站总闸」分工 */
  audience?: MenuAudience;
  sort?: number | null;
  children?: MenuRow[];
}

export interface MenuSyncNode {
  /** 前端路由 name，唯一标识 */
  key: string;
  /** 展示用的中文标题（后端只存 key，这个字段仅便于排查） */
  name?: string;
  /** 父菜单的 key；顶级菜单为 null */
  parentKey?: string | null;
  /** 前端 meta.sort，后端 ×10 存进 sort 列，让树与侧边栏同序 */
  sort?: number;
}

/** 菜单管理树（含 parentId / visible / sort，按 sort 排同级） */
export function getMenuManageTree() {
  return Alova.Get<MenuRow[]>('/rest/menu/manage/tree.html', { cacheFor: 0 });
}

/** 把当前前端注册的菜单树上报给后端，只补缺失行（默认 show），不改已有配置 */
export function syncMenus(nodes: MenuSyncNode[]) {
  return Alova.Post<{ created: number }>('/rest/menu/sync.html', nodes);
}

/** 改菜单名称 / 可见性 / 受众；visible 只接受 show 或 hidden，audience 只接受 public 或 granted */
export function updateMenu(
  menuId: number,
  payload: { menu?: string; visible?: MenuVisible; audience?: MenuAudience }
) {
  return Alova.Post<MenuRow>('/rest/menu/update.html', { menuId, ...payload });
}

/** 新建菜单；parentId 为空时建为顶级菜单 */
export function createMenu(payload: { menu: string; parentId?: number | null }) {
  return Alova.Post<MenuRow>('/rest/menu/create.html', payload);
}

/** 删除菜单（连子节点一起删）；内置菜单会被后端拒绝。页面只对 not exist 行开放删除 */
export function deleteMenu(menuId: number) {
  return Alova.Post<{ deleted: number }>('/rest/menu/delete.html', { menuId });
}

/* ================= 授权面板（唯一写入口） ================= */

/** 一行角色授权：editable=false 表示同级/更高级或 SYSTEM，只读 */
export interface MenuRoleGrant {
  roleId: number;
  roleCode: string;
  roleName: string;
  level?: number | null;
  /** 角色状态：ACTIVE / INACTIVE（「Select all」只勾 ACTIVE 的） */
  status?: string | null;
  granted: boolean;
  editable: boolean;
}

/**
 * 一行「该角色下的账号例外」：hidden=true 表示已单独隐藏。
 * 候选范围 = 通过已授权角色拿到这条菜单的账号，不是全站账号。
 */
export interface MenuUserGrant {
  userId: number;
  userAccount: string;
  username?: string;
  roleCodes: string[];
  level: number;
  hidden: boolean;
  editable: boolean;
}

export interface MenuGrant {
  menuId: number;
  menu: string;
  visible: MenuVisible;
  audience: MenuAudience;
  roles: MenuRoleGrant[];
  users: MenuUserGrant[];
}

/** 某条菜单的授权现状（角色勾选 + 隐藏账号） */
export function getMenuGrants(menuId: number) {
  return Alova.Get<MenuGrant>('/rest/menu/grants.html', { params: { menuId }, cacheFor: 0 });
}

/** 整体覆盖某条菜单的角色授权（只增删变化行） */
export function setMenuRoleGrants(menuId: number, roleIds: number[]) {
  return Alova.Post<boolean>('/rest/menu/grants/roles.html', { menuId, roleIds });
}

/** 整体覆盖某条菜单的隐藏账号（只能减不能加） */
export function setMenuHiddenUsers(menuId: number, userIds: number[]) {
  return Alova.Post<boolean>('/rest/menu/grants/users.html', { menuId, userIds });
}

export interface MenuPreview {
  /** role:MANAGER / user:garlam */
  target: string;
  label: string;
  /** 最终可见的菜单 key（route name） */
  keys: string[];
}

/** 只读预览：某角色单独会看到什么（不含用户级减权） */
export function previewMenuByRole(roleId: number) {
  return Alova.Get<MenuPreview>('/rest/menu/preview/role.html', { params: { roleId }, cacheFor: 0 });
}

/** 只读预览：某账号真实看到什么（与登录载荷同一算法） */
export function previewMenuByUser(userId: number) {
  return Alova.Get<MenuPreview>('/rest/menu/preview/user.html', { params: { userId }, cacheFor: 0 });
}

