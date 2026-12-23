import { createAlova } from 'alova';
import VueHook from 'alova/vue';
import adapterFetch from 'alova/fetch';
import { createAlovaMockAdapter } from '@alova/mock';
import { h, ref } from 'vue';
import { NButton } from 'naive-ui';
import { isString } from 'lodash-es';
import mocks from './mocks';
import { useUser } from '@/store/modules/user';
import { storage, sessionStore } from '@/utils/Storage';
import { useGlobSetting, useLocalSetting } from '@/hooks/setting';
import { PageEnum } from '@/enums/pageEnum';
import { ResultEnum } from '@/enums/httpEnum';
import { isUrl } from '@/utils';

const { apiUrl, urlPrefix } = useGlobSetting();

const { useMock, loggerMock } = useLocalSetting();

/**
 * 会话失效提示的全局状态: 并发请求会一起 401, 只能弹一个弹窗、开一个倒计时。
 */
let sessionExpiring = false;
let countdownTimer: ReturnType<typeof setInterval> | null = null;

// mock 数据（faker + mockjs，约 0.5MB）只在 VITE_USE_MOCK=true 时才进入产物。
// 该值由 Vite 在构建期静态替换，因此关闭时整段会被摇掉，
// 生产构建不再把 mock 数据与造数库一起打包给用户。
const enableMock = import.meta.env.VITE_USE_MOCK === 'true';

const requestAdapter = enableMock
  ? createAlovaMockAdapter([...mocks], {
      // 全局控制是否启用mock接口，默认为true
      enable: useMock,

      // 非模拟请求适配器，用于未匹配mock接口时发送请求
      httpAdapter: adapterFetch(),

      // mock接口响应延迟，单位毫秒
      delay: 1000,

      // 自定义打印mock接口请求信息
      // mockRequestLogger: (res) => {
      //   loggerMock && console.log(`Mock Request ${res.url}`, res);
      // },
      mockRequestLogger: loggerMock,
      onMockError(error, currentMethod) {
        console.error('🚀 ~ onMockError ~ currentMethod:', currentMethod);
        console.error('🚀 ~ onMockError ~ error:', error);
      },
    })
  : adapterFetch();

export const Alova = createAlova({
  baseURL: apiUrl,
  statesHook: VueHook,
  // 关闭全局请求缓存
  // cacheFor: null,
  // 全局缓存配置
  // cacheFor: {
  //   POST: {
  //     mode: 'memory',
  //     expire: 60 * 10 * 1000
  //   },
  //   GET: {
  //     mode: 'memory',
  //     expire: 60 * 10 * 1000
  //   },
  //   HEAD: 60 * 10 * 1000 // 统一设置HEAD请求的缓存模式
  // },
  // 在开发环境开启缓存命中日志
  cacheLogger: process.env.NODE_ENV === 'development',
  requestAdapter,
  beforeRequest(method) {
    const userStore = useUser();
    const token = userStore.getToken;
    // 后端 sa-token 的 token-name 是 satoken：请求头必须用这个键，否则认不到登录态。
    // 同时保留 cookie 兜底（同域部署时 sa-token 自己写 cookie）。
    if (!method.meta?.ignoreToken && token) {
      method.config.headers['satoken'] = token;
    }
    // 处理 api 请求前缀
    const isUrlStr = isUrl(method.url as string);
    if (!isUrlStr && urlPrefix) {
      method.url = `${urlPrefix}${method.url}`;
    }
    if (!isUrlStr && apiUrl && isString(apiUrl)) {
      method.url = `${apiUrl}${method.url}`;
    }
  },
  responded: {
    onSuccess: async (response, method) => {
      // 非 2xx 先处理：nginx / 容器层错误（413 请求体过大、502 后端未起）返回的多是 HTML，
      // 直接 response.json() 会抛 SyntaxError，页面只剩一个红叉、没有任何原因。
      if (response.status >= 400) {
        let detail = '';
        try {
          const body = await response.json();
          detail = body?.message || body?.error || '';
        } catch {
          // 非 JSON（nginx 自带错误页），只按状态码给可读原因
        }
        if (!detail && response.status === 413) {
          detail = `文件过大（HTTP 413），超过服务器允许的上传大小`;
        }
        if (!detail && response.status === 502) {
          detail = `后端服务不可用（HTTP 502）`;
        }
        const errText = detail || `请求失败（HTTP ${response.status}）`;
        if (method.meta?.showError !== false) {
          // @ts-expect-error 全局挂载的 naive-ui discrete api
          window.$message?.error(errText);
        }
        throw new Error(errText);
      }

      const res = (response.json && (await response.json())) || response.body;

      // 是否返回原生响应头 比如：需要获取响应头时使用该属性
      if (method.meta?.isReturnNativeResponse) {
        return res;
      }
      // 非 JSON 契约（裸字符串 / 裸 boolean 等）直接原样返回，交给对应 api 文件自己解释
      if (res === null || res === undefined || typeof res !== 'object') {
        return res;
      }

      // 后端 RespResult = {ok, code, message, data}；业务失败同样是 HTTP 200 + ok:false，
      // 所以判定必须看 ok/code，而不是 HTTP 状态码。
      const ok = res.ok === true || res.code === ResultEnum.SUCCESS;

      // 不进行任何处理，原样返回响应体：
      // 用于返回「裸对象」的接口（如 /rest/net/files/** 既没有 ok 也没有 code），
      // 这类响应体本身不是 RespResult，就不能拿 ok/code 去判定成败。
      if (method.meta?.isTransformResponse === false) {
        return res;
      }

      // @ts-expect-error 全局挂载的 naive-ui discrete api
      const Message = window.$message;
      // @ts-expect-error 全局挂载的 naive-ui discrete api
      const Modal = window.$dialog;
      const LoginPath = PageEnum.BASE_LOGIN;

      if (ok) {
        return res.data;
      }

      const message = res.message || '请求失败';
      // 401：后端「未登录 / 会话失效」；912：naive 老约定，兼容保留
      if (res.code === 401 || res.code === 912) {
        storage.clear();
        sessionStore.clear();
        if (window.location.pathname !== LoginPath) {
          // 会话失效要让用户知道发生了什么: 弹窗 + 9 秒倒计时, 倒计时结束自动跳登录页;
          // 点「立即登录」/关掉浏览器标签前都不用等。并发请求同时 401 时只开一个倒计时。
          // 注意 destroyAll 必须放在 if 里面：否则后到的并发 401 会把正在倒计时的弹窗一起关掉,
          // 用户看不到提示, 却仍会被 9 秒后的跳转带走。
          if (!sessionExpiring) {
            sessionExpiring = true;
            Modal?.destroyAll?.();
            const countdown = ref(9);
            const redirectToLogin = () => {
              if (countdownTimer) {
                clearInterval(countdownTimer);
                countdownTimer = null;
              }
              const redirect = encodeURIComponent(
                window.location.pathname + window.location.search
              );
              window.location.replace(`${LoginPath}?redirect=${redirect}`);
            };
            countdownTimer = setInterval(() => {
              countdown.value -= 1;
              if (countdown.value <= 0) {
                redirectToLogin();
              }
            }, 1000);
            Modal?.warning({
              title: '提示',
              // 加一个类名, 供全局样式把遮罩换成登录页的木纹背景图
              contentClass: 'ace-session-expired',
              // content 用渲染函数, 才能把每秒变化的秒数显示出来
              content: () =>
                h('div', { style: 'line-height: 1.8' }, [
                  h('div', '登录身份已失效，请重新登录！'),
                  h(
                    'div',
                    { style: 'margin-top: 8px; color: #808695' },
                    `${countdown.value} 秒后自动跳转到登录页`
                  ),
                  // 除了底部的「立即登录」, 内容区再给一个显眼的快捷入口, 方便用户不等倒计时直接走
                  h(
                    'div',
                    { style: 'margin-top: 14px' },
                    h(
                      NButton,
                      { type: 'primary', size: 'small', onClick: redirectToLogin },
                      { default: () => 'Return to login' }
                    )
                  ),
                ]),
              okText: '立即登录',
              closable: false,
              maskClosable: false,
              onOk: redirectToLogin,
              onClose: () => {
                if (countdownTimer) {
                  clearInterval(countdownTimer);
                  countdownTimer = null;
                }
              },
            });
          }
        }
        throw new Error(message);
      }

      // 默认弹全局错误提示；登录这类要自己展示错误的接口用 meta.showError=false 关掉
      if (method.meta?.showError !== false) {
        Message?.error(message);
      }
      throw new Error(message);
    },
    onError: (error) => {
      // @ts-expect-error 全局挂载的 naive-ui discrete api
      const Message = window.$message;
      Message?.error(error?.message || '网络异常，请稍后重试');
      throw error;
    },
  },
});

// 项目，多个不同 api 地址，可导出多个实例
// export const AlovaTwo = createAlova({
//   baseURL: 'http://localhost:9001',
// });
