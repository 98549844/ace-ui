import { RouteRecordRaw } from 'vue-router';
import { Layout } from '@/router/constant';
import { aceIcon } from '@/utils/aceIcon';

/**
 * 旧 Ace 的 Gallery 菜单（/ace/gallery.html）：Dropzone 上传 + colorbox 图片墙。
 * 迁移版用 n-upload / n-image 顶掉 Dropzone 和 colorbox，接口走 /api/gallery/*。
 */
const routes: Array<RouteRecordRaw> = [
  {
    path: '/gallery',
    name: 'gallery',
    component: Layout,
    meta: {
      title: 'route.gallery',
      isRoot: true,
      activeMenu: 'gallery_page',
      icon: aceIcon('\uf03e'),
      permissions: ['gallery'],
      sort: -5,
    },
    children: [
      {
        path: '',
        name: 'gallery_page',
        meta: {
          title: 'route.gallery',
          activeMenu: 'gallery_page',
          permissions: ['gallery'],
        },
        component: () => import('@/views/gallery/index.vue'),
      },
    ],
  },
];

export default routes;
