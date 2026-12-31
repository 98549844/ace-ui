import { Alova } from '@/utils/http/alova/index';

/**
 * 认证相关的接口契约。
 * <p>
 * 全部指向前端的 /api/** 出口（后端 LoginApiController），
 * 返回体是项目统一的 RespResult：拦截器已把 data 解包出来，所以这里的返回值就是业务对象。
 */

export interface LoginParams {
  username: string;
  password: string;
  rememberMe?: boolean;
  deviceType?: string;
  preUri?: string;
}

export interface PermissionItem {
  label: string;
  value: string;
}

export interface CurrentUser {
  userId: number;
  userAccount: string;
  /** 展示名（昵称） */
  username: string;
  realName: string;
  email?: string;
  mobile?: string;
  /** 地区，设置页「联系地址」用它回填 */
  region?: string;
  remark?: string;
  gender?: string;
  /** 头像地址，可能为空串 */
  avatar: string;
  desc?: string;
  roles: string[];
  /** 过渡期遗留：框架 demo 组件在读，与侧边栏可见性无关 */
  permissions: PermissionItem[];
  /**
   * 侧边栏可见性的唯一依据：后端按 role_menu + audience(public) + 整站总闸算好的菜单 key（route name）。
   * 计算规则见后端 MenuVisibilityService。
   */
  menus?: string[];
  /** 菜单表里已有的全部 key：用来区分「还没播种过的新页面」与「被收权的页面」 */
  menuKeys?: string[];
  /** 仅登录接口返回，currentUserInfo 不带 */
  token?: string;
  preUri?: string;
}

/** 登录：JSON body {username, password, rememberMe} */
export function loginApi(data: LoginParams) {
  return Alova.Post<CurrentUser>('/api/login', data, {
    meta: { showError: false },
  });
}

/** 当前用户：ace-ui 的 getInfo() 依赖这个结构 */
export function getUserInfoApi() {
  return Alova.Get<CurrentUser>('/api/currentUserInfo');
}

/** 登出 */
export function logoutApi() {
  return Alova.Post<null>('/api/logout');
}

/**
 * 找回密码：给注册邮箱发重置邮件。
 * 后端 /api/password/reset 复用旧 ResetPasswordController 的发信逻辑，
 * 失败原因（Email not registered / Fail to send reset mail）走 message 返回，这里不弹全局提示。
 */
export function resetPasswordApi(email: string) {
  return Alova.Post<string>('/api/password/reset', { email }, {
    meta: { showError: false },
  });
}

export interface RegisterParams {
  email: string;
  userAccount: string;
  password: string;
  confirmPassword: string;
}

/**
 * 注册：后端 /api/register 复用旧 RegistrationController 的校验与落库语义。
 * 校验失败原因（User exist / Password not match ...）走 message 返回，不弹全局提示。
 */
export function registerApi(data: RegisterParams) {
  return Alova.Post<string>('/api/register', data, {
    meta: { showError: false },
  });
}

/** 微信注册：获取授权二维码（后端未配置微信时返回业务失败 + 提示文案） */
export function wechatQrcodeApi() {
  return Alova.Get<{ state: string; qrCode: string; authorizeUrl: string; expiresIn: number }>(
    '/rest/ace/wechat/qrcode',
    { meta: { showError: false } }
  );
}

/** 微信注册：按 state 轮询授权进度 */
export function wechatStatusApi(state: string) {
  return Alova.Get<{ status: string; message?: string; redirectUrl?: string }>('/rest/ace/wechat/status', {
    params: { state },
    meta: { showError: false },
  });
}
