import { toRaw, unref } from 'vue';
import { defineStore } from 'pinia';
import { RouteRecordRaw } from 'vue-router';
import { store } from '@/store';
import { asyncRoutes, constantRouter } from '@/router/index';
import nextDocRoutes from '@/router/modules/nextdoc';
import { generateDynamicRoutes } from '@/router/generator';
import { useProjectSetting } from '@/hooks/setting/useProjectSetting';
import { analyzeMenus } from '@/utils/menuKey';

interface TreeHelperConfig {
  id: string;
  children: string;
  pid: string;
}

const DEFAULT_CONFIG: TreeHelperConfig = {
  id: 'id',
  children: 'children',
  pid: 'pid',
};

const getConfig = (config: Partial<TreeHelperConfig>) => Object.assign({}, DEFAULT_CONFIG, config);

export interface IAsyncRouteState {
  menus: RouteRecordRaw[];
  routers: any[];
  routersAdded: any[];
  keepAliveComponents: string[];
  isDynamicRouteAdded: boolean;
}

function filter<T = any>(
  tree: T[],
  func: (n: T) => boolean,
  config: Partial<TreeHelperConfig> = {}
): T[] {
  config = getConfig(config);
  const children = config.children as string;

  function listFilter(list: T[]) {
    return list
      .map((node: any) => ({ ...node }))
      .filter((node) => {
        node[children] = node[children] && listFilter(node[children]);
        return func(node) || (node[children] && node[children].length);
      });
  }

  return listFilter(tree);
}

export const useAsyncRouteStore = defineStore({
  id: 'app-async-route',
  state: (): IAsyncRouteState => ({
    menus: [],
    routers: constantRouter,
    routersAdded: [],
    keepAliveComponents: [],
    // Whether the route has been dynamically added
    isDynamicRouteAdded: false,
  }),
  getters: {
    getMenus(): RouteRecordRaw[] {
      return this.menus;
    },
    getIsDynamicRouteAdded(): boolean {
      return this.isDynamicRouteAdded;
    },
  },
  actions: {
    getRouters() {
      return toRaw(this.routersAdded);
    },
    setDynamicRouteAdded(added: boolean) {
      this.isDynamicRouteAdded = added;
    },
    // 设置动态路由
    setRouters(routers: RouteRecordRaw[]) {
      this.routersAdded = routers;
      this.routers = constantRouter.concat(routers);
    },
    setMenus(menus: RouteRecordRaw[]) {
      // 设置动态路由
      this.menus = menus;
    },
    setKeepAliveComponents(compNames: string[]) {
      // 设置需要缓存的组件
      this.keepAliveComponents = compNames;
    },
    /**
     * 登出后清空动态路由状态。
     * <p>
     * 不清理会导致下一次登录时守卫看到 isDynamicRouteAdded=true 直接放行，
     * 既不拉 getInfo 也不生成菜单；切账号后菜单还停留在上一个用户。
     */
    reset(router?: any) {
      if (router) {
        this.routersAdded.forEach((route) => {
          const name = route?.name;
          if (name && router.hasRoute(name)) {
            router.removeRoute(name);
          }
        });
      }
      this.menus = [];
      this.routers = constantRouter;
      this.routersAdded = [];
      this.keepAliveComponents = [];
      this.isDynamicRouteAdded = false;
    },
    async generateRoutes(data) {
      let accessedRouters;
      const permissionsList = data.permissions ?? [];
      // 可见性的第二道闸：menu 表里 visible=hidden 的 key。
      // permissions 只能删「声明了 permission 的页面」，AI / NextDoc 这类不声明权限的菜单、
      // 以及 dashboard 这种纯容器组只能靠这份名单剔除，按 route name 反查菜单 key。
      const hiddenMenus = new Set<string>(data.hiddenMenus ?? []);
      const { routeKey } = analyzeMenus(asyncRoutes as any[]);
      const hiddenRoute = (route) => {
        const key = route?.name ? routeKey.get(route.name) : undefined;
        return !!key && hiddenMenus.has(key);
      };
      const routeFilter = (route) => {
        if (hiddenRoute(route)) return false;
        const { meta } = route;
        const { permissions } = meta || {};
        if (!permissions) return true;
        return permissionsList.some((item) => permissions.includes(item.value));
      };
      const { permissionMode } = useProjectSetting();
      if (unref(permissionMode) === 'BACK') {
        // 动态获取菜单
        try {
          accessedRouters = await generateDynamicRoutes();
        } catch (error) {
          console.log(error);
        }
      } else {
        try {
          //过滤账户是否拥有某一个权限，并将菜单从加载列表移除
          accessedRouters = filter(asyncRoutes, routeFilter);
        } catch (error) {
          console.log(error);
        }
      }
      // NextDoc 是前端内置的文档入口，不依赖后端菜单表，登录用户都可见。
      // 位置固定在 Users 之前（PDF 之后），而不是无脑放到菜单最顶部。
      accessedRouters = (accessedRouters || []).filter((route) => route.path !== '/nextdoc');
      const usersIndex = accessedRouters.findIndex(
        (route) => route.path === '/users' || route.path?.endsWith('/users')
      );
      if (usersIndex >= 0) {
        accessedRouters.splice(usersIndex, 0, ...nextDocRoutes);
      } else {
        accessedRouters = [...nextDocRoutes, ...accessedRouters];
      }
      accessedRouters = accessedRouters.filter(routeFilter);
      this.setRouters(accessedRouters);
      this.setMenus(accessedRouters);
      return toRaw(accessedRouters);
    },
  },
});

// Need to be used outside the setup
export function useAsyncRoute() {
  return useAsyncRouteStore(store);
}
