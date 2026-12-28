import './styles/tailwind.css';
import './styles/index.less';
import { createApp } from 'vue';
import { installSecureContextPolyfills } from '@/utils/secureContext';
import { setupDiscreteApi, setupDirectives, setupDialogKeyboard } from '@/plugins';
import { setupI18n } from '@/locales';
import App from './App.vue';
import router, { setupRouter } from './router';
import { setupStore } from '@/store';

async function bootstrap() {
  // 最先执行：补齐非安全上下文缺失的 API（crypto.randomUUID、navigator.clipboard 等）。
  // 手机用 http://<局域网IP> 访问开发服务器时这些 API 是 undefined，
  // 会在上传等 async 回调里抛错，且调用方收不到任何回调，表现为静默卡死。
  installSecureContextPolyfills();

  const app = createApp(App);

  // 挂载状态管理
  setupStore(app);

  // 挂载国际化（非默认语言会按需加载语言包）
  await setupI18n(app);

  // 挂载 naive-ui 脱离上下文的 Api
  setupDiscreteApi();

  // 注册全局自定义组件
  //setupCustomComponents();

  // 注册全局自定义指令，如：v-permission权限指令
  setupDirectives(app);

  // 弹窗键盘操作：← → 切按钮、Enter 确定、Esc 取消（覆盖 naive 全局 dialog 与自绘 .ace-dialog）
  setupDialogKeyboard();

  // 注册全局方法，如：app.config.globalProperties.$message = message
  //setupGlobalMethods(app);

  // 挂载路由
  setupRouter(app);

  // 路由准备就绪后挂载 APP 实例
  // https://router.vuejs.org/api/interfaces/router.html#isready
  await router.isReady();

  // https://www.naiveui.com/en-US/os-theme/docs/style-conflict#About-Tailwind's-Preflight-Style-Override
  const meta = document.createElement('meta');
  meta.name = 'component-style';
  document.head.appendChild(meta);

  app.mount('#app', true);
}

void bootstrap();
