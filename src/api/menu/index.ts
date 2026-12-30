import { Alova } from '@/utils/http/alova/index';

/**
 * 菜单管理（/users/menu 页）的数据接口。
 * <p>
 * 后端是 MenuRestController（/rest/menu/*），menu 表的 `menu` 列存前端路由 name（users / roles_list / menu_list …），
 * `visible` 用可读枚举 'show' / 'hidden'（库里另有 CHECK 约束）。
 */
export const MENU_VISIBLE_SHOW = 'show';
export const MENU_VISIBLE_HIDDEN = 'hidden';

export type MenuVisible = typeof MENU_VISIBLE_SHOW | typeof MENU_VISIBLE_HIDDEN;

export interface MenuRow {
  menuId: number;
  /** 前端路由 name，如 users / users_list / menu_list */
  menu: string;
  parentId?: number | null;
  parentMenu?: string | null;
  visible: MenuVisible;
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

/** 改菜单名称 / 可见性；visible 只接受 show 或 hidden */
export function updateMenu(menuId: number, payload: { menu?: string; visible?: MenuVisible }) {
  return Alova.Post<MenuRow>('/rest/menu/update.html', { menuId, ...payload });
}

/** 新建菜单；parentId 为空时建为顶级菜单 */
export function createMenu(payload: { menu: string; parentId?: number | null }) {
  return Alova.Post<MenuRow>('/rest/menu/create.html', payload);
}

/** 删除菜单（连子节点一起删）；内置菜单会被后端拒绝 */
export function deleteMenu(menuId: number) {
  return Alova.Post<{ deleted: number }>('/rest/menu/delete.html', { menuId });
}
