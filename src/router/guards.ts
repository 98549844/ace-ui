import { PageEnum } from '@/enums/pageEnum';
import { ErrorPageRoute } from '@/router/base';
import { useAsyncRoute } from '@/store/modules/asyncRoute';
import { useUser } from '@/store/modules/user';
import { ACCESS_TOKEN } from '@/store/mutation-types';
import { storage, sessionStore } from '@/utils/Storage';
import { tr } from '@/locales';
import type { RouteRecordRaw } from 'vue-router';
import { isNavigationFailure, Router } from 'vue-router';
import { RedirectName } from './constant';
import type { CurrentUser } from '@/api/auth';

const LOGIN_PATH = PageEnum.BASE_LOGIN;

const whitePathList = [LOGIN_PATH]; // no redirect whitelist

export function createRouterGuards(router: Router) {
  const userStore = useUser();
  const asyncRouteStore = useAsyncRoute();
  router.beforeEach(async (to, from, next) => {
    const Loading = window['$loading'] || null;
    Loading && Loading.start();

    // Whitelist can be directly entered
    if (whitePathList.includes(to.path as PageEnum)) {
      next();
      return;
    }

    const token = storage.get(ACCESS_TOKEN) || sessionStore.get(ACCESS_TOKEN);

    if (!token) {
      // You can access without permissions. You need to set the routing meta.ignoreAuth to true
      if (to.meta.ignoreAuth) {
        next();
        return;
      }
      // redirect login page
      const redirectData: { path: string; replace: boolean; query?: Recordable<string> } = {
        path: LOGIN_PATH,
        replace: true,
      };
      if (to.path) {
        redirectData.query = {
          ...redirectData.query,
          // 用 fullPath 保留 query(如 /media/play?playId=xxx)，否则登录后回不到原视频
          redirect: to.fullPath,
        };
      }
      next(redirectData);
      return;
    }

    if (asyncRouteStore.getIsDynamicRouteAdded) {
      next();
      return;
    }

    /**
     * 拉当前用户。后端没起 / 网关 502 时这一步会抛错；
     * 早先这里没人接，守卫 reject → vue-router 中止导航 → 首次进入就是白屏
     * （地址栏还停在 /files，页面上什么都没有）。所以必须分两种情况收尾：
     *  - 令牌还在：是"连不上服务"，不是"会话失效"。不清登录态（后端恢复后还能继续用），
     *    送到登录页并用 query.reason=offline 让登录页给出原因。
     *  - 令牌已被 401 拦截器清掉：它会自己弹倒计时，这里直接回登录页即可。
     */
    let userInfo: CurrentUser;
    try {
      userInfo = await userStore.getInfo();
    } catch {
      const latestToken = storage.get(ACCESS_TOKEN) || sessionStore.get(ACCESS_TOKEN);
      next({
        path: LOGIN_PATH,
        replace: true,
        query: latestToken ? { redirect: to.fullPath, reason: 'offline' } : undefined,
      });
      Loading && Loading.finish();
      return;
    }

    const routes = await asyncRouteStore.generateRoutes(userInfo);

    // 动态添加可访问路由表
    routes.forEach((item) => {
      router.addRoute(item as unknown as RouteRecordRaw);
    });

    //添加404
    const isErrorPage = router.getRoutes().findIndex((item) => item.name === ErrorPageRoute.name);
    if (isErrorPage === -1) {
      router.addRoute(ErrorPageRoute as unknown as RouteRecordRaw);
    }

    const redirectPath = (from.query.redirect || to.fullPath) as string;
    const redirect = decodeURIComponent(redirectPath);
    asyncRouteStore.setDynamicRouteAdded(true);
    // 动态路由刚 add 完，必须让 router 以 path 重新匹配一次。
    // 不能写成 next({...to, replace:true})：首次导航时 /files 这类页面还没注册，to 已经被解析成
    // 404 路由（name = ErrorPageSon、matched 指向 ErrorPage），spread 之后 vue-router 按 name
    // 解析，命中的仍是 404 组件 —— 于是地址栏是 /files、内容却渲染「你访问的页面不存在」。
    const resolved = router.resolve(redirect);
    next({ path: resolved.path, query: resolved.query, hash: resolved.hash, replace: true });
    Loading && Loading.finish();
  });

  router.afterEach((to, _, failure) => {
    // meta.title 存的是 i18n key，需要翻译后再写入浏览器标签
    document.title = tr(to?.meta?.title) || document.title;
    if (isNavigationFailure(failure)) {
      //console.log('failed navigation', failure)
    }
    const asyncRouteStore = useAsyncRoute();
    // 在这里设置需要缓存的组件名称
    const keepAliveComponents = asyncRouteStore.keepAliveComponents;
    const currentComName: any = to.matched.find((item) => item.name == to.name)?.name;
    if (currentComName && !keepAliveComponents.includes(currentComName) && to.meta?.keepAlive) {
      // 需要缓存的组件
      keepAliveComponents.push(currentComName);
    } else if (!to.meta?.keepAlive || to.name == RedirectName) {
      // 不需要缓存的组件
      const index = asyncRouteStore.keepAliveComponents.findIndex((name) => name == currentComName);
      if (index != -1) {
        keepAliveComponents.splice(index, 1);
      }
    }
    asyncRouteStore.setKeepAliveComponents(keepAliveComponents);
    const Loading = window['$loading'] || null;
    Loading && Loading.finish();
  });

  router.onError((error) => {
    console.log(error, '路由错误');
  });
}
