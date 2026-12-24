import { RouteRecordRaw } from 'vue-router';
import { Layout } from '@/router/constant';
import { aceIcon } from '@/utils/aceIcon';

/**
 * 旧 Ace 的 Reports 菜单（nav-list.html #issueReport，fa-bug，badge 1）：
 * 报告列表 /ace/report/list.html，另有 newIssue.html 与 detail.html/{id} 两个不着菜单的页面。
 * 迁移版列表走 /api/reports/list，编辑器（Editor.md）静态资源从旧站原样复制到 public/assets。
 */
const routes: Array<RouteRecordRaw> = [
  {
    path: '/reports',
    name: 'reports',
    component: Layout,
    meta: {
      title: 'route.reports',
      isRoot: true,
      activeMenu: 'reports_list',
      icon: aceIcon('\uf188'),
      permissions: ['reports'],
      sort: -2.6,
    },
    children: [
      {
        path: '',
        name: 'reports_list',
        meta: {
          title: 'route.reports_list',
          activeMenu: 'reports_list',
          permissions: ['reports'],
        },
        component: () => import('@/views/reports/list.vue'),
      },
      {
        // 旧页 /ace/report/detail.html/{id}
        path: 'detail/:reportId',
        name: 'reports_detail',
        meta: {
          title: 'route.reports_detail',
          activeMenu: 'reports_list',
          permissions: ['reports'],
          hidden: true,
          noKeepAlive: true,
        },
        component: () => import('@/views/reports/detail.vue'),
      },
      {
        // 旧页 /ace/report/newIssue.html
        path: 'issue',
        name: 'reports_issue',
        meta: {
          title: 'route.reports_issue',
          activeMenu: 'reports_list',
          permissions: ['reports'],
          hidden: true,
          noKeepAlive: true,
        },
        component: () => import('@/views/reports/issue.vue'),
      },
    ],
  },
];

export default routes;
