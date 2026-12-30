/**
 * 前端路由 → `menu` 表的 key 映射。
 * <p>
 * `menu.menu` 存的是 **route name**：侧边栏每一个可点的条目（含容器组）就是一行，
 * 这样 Database > Connection / Csv Backup 这种"同一权限下多个子页"才能各自控显隐。
 * 早期版本拿 `meta.permissions[0]` 当 key，结果共享同一个 permission 的兄弟页被压成一条
 * （Users / Database / WebSocket 的子菜单在树里全都不见了），已改回 route name。
 * <p>
 * 唯一的例外是"单子页容器"：只有一个可见子页、又没有 `meta.alwaysShow` 的容器（`files`、`nextdoc`…）
 * 在侧边栏会被扁平化成一项，所以只为**父路由**建节点，把子页 name 记成父 key 的别名，
 * 免得一个侧边栏条目在树里出现两行（`files` + `files_page`）。
 */

export interface MenuKeyNode {
  /** 写入 menu.menu 的值 */
  key: string;
  /** 产生这个节点的路由 name */
  routeName: string;
  /** 路由 meta.title 的 i18n key，由调用方翻译 */
  titleKey?: string;
  /** 父节点的 key，顶级为 null */
  parentKey: string | null;
  /** 前端 meta.sort，用于让 menu 表与侧边栏同序 */
  sort?: number;
}

export interface MenuAnalysis {
  /** 父级先于子级 */
  nodes: MenuKeyNode[];
  /** route name -> 菜单 key（含"单子页容器"里子页的别名） */
  routeKey: Map<string, string>;
}

/** 菜单 key 就是 route name；没有 name 的路由不参与 */
function menuKeyOf(route: any): string {
  return route?.name || '';
}

function visibleChildren(route: any): any[] {
  return (route?.children || []).filter((child: any) => child?.name && !child?.meta?.hidden);
}

export function analyzeMenus(routes: any[]): MenuAnalysis {
  const nodes: MenuKeyNode[] = [];
  const routeKey = new Map<string, string>();
  const seen = new Set<string>();

  const addNode = (route: any, parentKey: string | null): string => {
    const key = menuKeyOf(route);
    if (!key) return parentKey ?? '';
    routeKey.set(route.name, key);
    if (!seen.has(key)) {
      seen.add(key);
      nodes.push({
        key,
        routeName: route.name,
        titleKey: route.meta?.title,
        parentKey,
        sort: typeof route.meta?.sort === 'number' ? route.meta.sort : undefined,
      });
    }
    return key;
  };

  const walk = (list: any[], parentKey: string | null) => {
    (list || []).forEach((route: any) => {
      if (!route?.name || route.meta?.hidden) return;
      const children = visibleChildren(route);
      // 单子页容器：侧边栏只有一项，只建父节点，子页 name 记成别名
      const single = children.length === 1 && !route.meta?.alwaysShow;
      if (single && visibleChildren(children[0]).length === 0) {
        const key = addNode(route, parentKey);
        routeKey.set(children[0].name, key);
        return;
      }
      const key = addNode(route, parentKey);
      walk(children, key);
    });
  };

  walk(routes, null);
  return { nodes, routeKey };
}
