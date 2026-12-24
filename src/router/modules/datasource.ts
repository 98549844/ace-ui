import { RouteRecordRaw } from 'vue-router';
import { Layout } from '@/router/constant';
import { aceIcon } from '@/utils/aceIcon';

/**
 * 旧 Ace 的 Database 菜单（nav-list.html #database，fa-database，badge 1）：
 * Connection /ace/datasource/connection.html（url + username + password 试连弹 artDialog）
 * 与 Csv Backup /ace/datasource/csvBackUp.html（按 sql 导出 csv + 备份列表 + 下载/删除）。
 * 迁移版走 /api/datasource/*。
 */
const routes: Array<RouteRecordRaw> = [
  {
    path: '/datasource',
    name: 'datasource',
    component: Layout,
    meta: {
      title: 'route.datasource',
      isRoot: true,
      activeMenu: 'datasource_connection',
      icon: aceIcon('\uf1c0'),
      permissions: ['datasource'],
      sort: -2.4,
    },
    children: [
      {
        path: '',
        name: 'datasource_connection',
        meta: {
          title: 'route.datasource_connection',
          activeMenu: 'datasource_connection',
          permissions: ['datasource'],
        },
        component: () => import('@/views/datasource/connection.vue'),
      },
      {
        path: 'csv',
        name: 'datasource_csv',
        meta: {
          title: 'route.datasource_csv',
          activeMenu: 'datasource_csv',
          permissions: ['datasource'],
        },
        component: () => import('@/views/datasource/csvBackUp.vue'),
      },
    ],
  },
];

export default routes;
