import { defineStore } from 'pinia';
import { store } from '@/store';
import { ACCESS_TOKEN, CURRENT_USER, IS_SCREENLOCKED } from '@/store/mutation-types';

import { getUserInfoApi, loginApi, logoutApi } from '@/api/auth';
import type { CurrentUser, LoginParams, PermissionItem } from '@/api/auth';
import { storage, sessionStore } from '@/utils/Storage';
import { ROLE_LEVEL, levelOfRoles } from '@/utils/authLevel';

/**
 * 当前用户信息。
 * 后端 /api/currentUserInfo 的形状见 src/api/auth.ts 的 CurrentUser，
 * 这里保留 Record 兜底，避免上个版本存进 localStorage 的旧结构在读取时报类型错。
 */
export type UserInfoType = Partial<CurrentUser> & Record<string, any>;

export interface IUserState {
  token: string;
  username: string;
  welcome: string;
  avatar: string;
  permissions: PermissionItem[];
  roles: string[];
  info: UserInfoType;
}

export const useUserStore = defineStore({
  id: 'app-user',
  state: (): IUserState => ({
    // 记住我 → localStorage:不记住 → sessionStorage（关浏览器即失效）
    token: storage.get(ACCESS_TOKEN, '') || sessionStore.get(ACCESS_TOKEN, ''),
    username: '',
    welcome: '',
    avatar: '',
    permissions: [],
    roles: [],
    info: storage.get(CURRENT_USER, {}) || sessionStore.get(CURRENT_USER, {}),
  }),
  getters: {
    getToken(): string {
      return this.token;
    },
    getAvatar(): string {
      return this.avatar;
    },
    getNickname(): string {
      return this.username;
    },
    getPermissions(): PermissionItem[] {
      return this.permissions;
    },
    getRoles(): string[] {
      return this.roles;
    },
    /**
     * 当前账号可见的菜单 key（route name），后端算好直接下发。
     * 规则：role_menu 并集 ∪ audience=public ∩ 整站总闸(visible=show) ∩ 父链上卷；SYSTEM 隐式全通。
     * 页面刷新即重新计算（守卫每次刷新都会拉 getInfo），不需要重新登录。
     */
    getVisibleMenus(): string[] {
      return this.info?.menus || [];
    },
    /** 菜单表里已有的全部 key；未出现在这里的路由视为「还没播种过的新页面」，前端先放出来 */
    getMenuKeys(): string[] {
      return this.info?.menuKeys || [];
    },
    getUserInfo(): UserInfoType {
      return this.info;
    },
    /**
     * ADMIN 门控。旧写法是 roleGroup.contains('ADMIN') / roles.some(includes('ADMIN'))，
     * 那个写法会漏掉 SYSTEM（最高级反而不算 ADMIN），也可能被 "SUPER_ADMIN" 之类的子串误命中。
     * 统一按五级模型比级别：>= ADMIN 即true（SYSTEM 自然包含）。
     */
    isAdmin(): boolean {
      return levelOfRoles(this.roles) >= ROLE_LEVEL.ADMIN;
    },
    /** 当前账号级别（L5 SYSTEM ~ L0 DISABLE），无角色返回 -1 */
    getLevel(): number {
      return levelOfRoles(this.roles);
    },
  },
  actions: {
    setToken(token: string) {
      this.token = token;
    },
    setAvatar(avatar: string) {
      this.avatar = avatar;
    },
    setPermissions(permissions: PermissionItem[]) {
      this.permissions = permissions;
    },
    setUserInfo(info: UserInfoType) {
      this.info = info;
      this.username = info.username || info.userAccount || '';
      this.roles = info.roles || [];
    },

    /** 登录：成功后持久化 token 与用户信息，并返回后端给的完整对象（含 token） */
    async login(params: LoginParams): Promise<CurrentUser> {
      const result = await loginApi(params);
      // 「记住我」决定令牌落地位置：勾选 → localStorage 存 7 天；不勾选 → sessionStorage，
      // 关掉浏览器就失效，和用户对复选框的预期一致（后端 sa-token 会话时长同步受 rememberMe 影响）。
      const remember = params.rememberMe !== false;
      const target = remember ? storage : sessionStore;
      const stale = remember ? sessionStore : storage;
      target.set(ACCESS_TOKEN, result.token, remember ? 7 * 24 * 60 * 60 : null);
      target.set(CURRENT_USER, result, remember ? 7 * 24 * 60 * 60 : null);
      target.set(IS_SCREENLOCKED, false);
      // 清掉另一种落地方式里的旧凭证，避免切换勾选后两处都有 token
      stale.remove(ACCESS_TOKEN);
      stale.remove(CURRENT_USER);
      this.setToken(result.token || '');
      this.setUserInfo(result);
      this.setPermissions(result.permissions || []);
      this.setAvatar(result.avatar || '');
      return result;
    },

    /** 拉取当前用户（路由守卫每次刷新页面都会调用） */
    async getInfo(): Promise<CurrentUser> {
      const result = await getUserInfoApi();
      // 后端在 RBAC 补齐前只给最小权限集；为空也不要抛错，否则整站进不去
      this.setPermissions(result.permissions || []);
      this.setUserInfo(result);
      this.setAvatar(result.avatar || '');
      return result;
    },

    /** 登出：先通知后端注销 sa-token，再清本地状态（后端失败不阻塞前端登出） */
    async logout() {
      try {
        await logoutApi();
      } catch {
        // 忽略：会话本来就失效时也会走到这里
      }
      this.setPermissions([]);
      this.setUserInfo({});
      this.setToken('');
      this.setAvatar('');
      storage.remove(ACCESS_TOKEN);
      storage.remove(CURRENT_USER);
      sessionStore.remove(ACCESS_TOKEN);
      sessionStore.remove(CURRENT_USER);
    },
  },
});

// Need to be used outside the setup
export function useUser() {
  return useUserStore(store);
}
