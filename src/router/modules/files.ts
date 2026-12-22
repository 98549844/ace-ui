import { RouteRecordRaw } from 'vue-router';
import { Layout } from '@/router/constant';
import { aceIcon } from '@/utils/aceIcon';

/**
 * 旧 Ace 的「Files」菜单项（nav-list.html: /ace/files.html）。
 * 原页是静态演示：左边一棵假目录树，右边两份列表，没有后端逻辑。
 */
const routes: Array<RouteRecordRaw> = [
  {
    path: '/files',
    name: 'files',
    component: Layout,
    meta: {
      title: 'route.files',
      isRoot: true,
      activeMenu: 'files_page',
      icon: aceIcon('\uf07c'),
      permissions: ['files'],
      sort: -6,
    },
    children: [
      {
        path: '',
        name: 'files_page',
        meta: {
          title: 'route.files',
          activeMenu: 'files_page',
          permissions: ['files'],
        },
        component: () => import('@/views/files/index.vue'),
      },
    ],
  },
];

export default routes;
