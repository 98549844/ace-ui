<template>
  <div
    class="ace-login"
    :class="themeMode === 'none' ? '' : `ace-login--${themeMode}`"
    :style="{ backgroundImage: `url(${loginBg})` }"
  >
    <div class="ace-login__container">
      <!-- 旧页顶部的 ACE APPLICATION 标识：绿色叶子图标，与 Ace 的 fa-leaf 同色 -->
      <header class="ace-login__brand">
        <h1>
          <!-- 旧页是 Font Awesome 4.5 的 fa-leaf（\f06c），沿用旧项目的字体文件才能一模一样 -->
          <i class="ace-login__leaf" aria-hidden="true">&#xf06c;</i>
          <span class="ace-login__brand-ace">ACE</span>
          <span class="ace-login__brand-app">APPLICATION</span>
        </h1>
        <p>© Company Ace</p>
      </header>

      <section class="ace-login__box" :key="mode" :class="{ 'ace-login__box--forgot': mode === 'forgot' }">
        <template v-if="mode === 'login'">
          <h2 class="ace-login__box-title">
            <!-- 同上：旧页是 fa-coffee（\f0f4），沿用旧字体 -->
            <i class="ace-login__coffee" aria-hidden="true">&#xf0f4;</i>
            <span>请输入登录信息</span>
          </h2>

        <!-- 旧页把登录失败的文案直接渲染在这个位置，这里改成内联提示条 -->
        <n-alert v-if="errorMsg" class="ace-login__alert" type="error" :bordered="false" closable
                 @close="errorMsg = ''">
          <div class="ace-login__alert-body">
            <span>{{ errorMsg }}</span>
            <!-- 只有"连不上后端"这条才需要重新探测：进页面时已经自动查过一次，后端后来起来了点这里即可 -->
            <n-button v-if="offlineHint" text type="primary" size="tiny" class="ace-login__alert-retry"
                      :loading="probeLoading" @click="refreshOfflineHint">
              重新检查
            </n-button>
          </div>
        </n-alert>

        <n-form ref="formRef" :model="formInline" :rules="rules" :show-label="false" @keydown.enter.prevent="handleSubmit">
          <n-form-item path="username">
            <n-input
              ref="usernameRef"
              v-model:value="formInline.username"
              placeholder="账号 / Account"
              size="large"
              clearable
            >
              <template #suffix>
                <n-icon size="18"><PersonOutline /></n-icon>
              </template>
            </n-input>
          </n-form-item>

          <n-form-item path="password">
            <n-input
              ref="passwordRef"
              v-model:value="formInline.password"
              type="password"
              show-password-on="click"
              placeholder="密码 / Password"
              size="large"
            >
              <template #suffix>
                <n-icon size="18"><LockClosedOutline /></n-icon>
              </template>
            </n-input>
          </n-form-item>

          <div class="ace-login__row">
            <n-checkbox v-model:checked="rememberMe" @update:checked="persistRememberMe">记住我</n-checkbox>
            <n-button text type="primary" @click="openForgot">忘记密码？</n-button>
          </div>

          <n-button type="primary" size="large" block :loading="loading" @click="handleSubmit">
            <template #icon>
              <n-icon><KeyOutline /></n-icon>
            </template>
            登录 / Login
          </n-button>
        </n-form>

        <div class="ace-login__divider"><span>或使用以下方式登录</span></div>

        <div class="ace-login__social">
          <n-tooltip v-for="item in socialLogins" :key="item.key" trigger="hover">
            <template #trigger>
              <n-button circle quaternary class="ace-login__social-btn" @click="notReady(item.title)">
                <n-icon size="20"><component :is="item.icon" /></n-icon>
              </n-button>
            </template>
            微信扫码登录尚未移植
          </n-tooltip>
        </div>

        <!-- 旧页 toolbar 的两个入口 -->
        <div class="ace-login__toolbar">
          <n-button text class="ace-login__link" @click="openForgot">
            <n-icon :size="18" class="ace-login__link-icon"><ArrowBackSharp /></n-icon>
            I forgot my password
          </n-button>
          <n-button text class="ace-login__link" @click="openRegister">
            I want to register
            <n-icon :size="18" class="ace-login__link-icon"><ArrowForwardSharp /></n-icon>
          </n-button>
        </div>
        </template>

        <!-- 旧页 #forgot-box：Retrieve Password -->
        <template v-else-if="mode === 'forgot'">
          <h2 class="ace-login__forgot-title">
            <n-icon class="ace-login__forgot-key" size="20"><KeyOutline /></n-icon>
            <span>Retrieve Password</span>
          </h2>

          <p class="ace-login__forgot-tip">Enter your email and to receive instructions</p>

          <n-alert v-if="resetMsg" class="ace-login__alert" :type="resetOk ? 'success' : 'error'"
                   :bordered="false" closable @close="resetMsg = ''">
            {{ resetMsg }}
          </n-alert>

          <n-form ref="resetFormRef" :model="resetForm" :rules="resetRules" :show-label="false"
                  @keydown.enter.prevent="handleReset">
            <n-form-item path="email">
              <n-input v-model:value="resetForm.email" placeholder="Email" size="large" clearable>
                <template #suffix>
                  <n-icon size="18"><MailOutline /></n-icon>
                </template>
              </n-input>
            </n-form-item>

            <div class="ace-login__forgot-actions">
              <n-button size="large" class="ace-login__send" color="#d15b47" text-color="#fff"
                        border-color="#d15b47" :loading="resetLoading" @click="handleReset">
                <template #icon>
                  <n-icon><BulbOutline /></n-icon>
                </template>
                Send Me!
              </n-button>
            </div>
          </n-form>

          <div class="ace-login__toolbar ace-login__toolbar--danger">
            <n-button text class="ace-login__link ace-login__link--danger" @click="backToLogin">
              Back to login
              <n-icon :size="18" class="ace-login__link-icon"><ArrowForwardSharp /></n-icon>
            </n-button>
          </div>
        </template>

        <!-- 旧页 #signup-box：New User Registration（账号注册 / 微信注册两个 tab） -->
        <template v-else>
          <h2 class="ace-login__signup-title">
            <i
              :class="registerTab === 'wechat' ? 'ace-login__wechat-icon' : 'ace-login__users-icon'"
              aria-hidden="true"
              v-text="registerTab === 'wechat' ? '\uf1d7' : '\uf0c0'"
            />
            <span>{{ registerTab === 'wechat' ? 'WeChat Registration' : 'New User Registration' }}</span>
          </h2>

          <div class="ace-login__signup-tabs">
            <n-button size="small" :class="{ 'is-primary': registerTab === 'account' }"
                      @click="switchRegisterTab('account')">账号注册
            </n-button>
            <n-button size="small" :class="{ 'is-primary': registerTab === 'wechat' }"
                      @click="switchRegisterTab('wechat')">微信注册
            </n-button>
          </div>

          <template v-if="registerTab === 'account'">
            <p class="ace-login__signup-tip">Enter your details to begin:</p>

            <n-alert v-if="registerMsg" class="ace-login__alert" :type="registerOk ? 'success' : 'error'"
                     :bordered="false" closable @close="registerMsg = ''">
              {{ registerMsg }}
            </n-alert>

            <n-form ref="regFormRef" :model="regForm" :rules="regRules" :show-label="false"
                    @keydown.enter.prevent="handleRegister">
              <n-form-item path="email">
                <n-input v-model:value="regForm.email" placeholder="Email" size="large" clearable>
                  <template #suffix>
                    <n-icon size="18"><MailOutline /></n-icon>
                  </template>
                </n-input>
              </n-form-item>

              <n-form-item path="userAccount">
                <n-input v-model:value="regForm.userAccount" placeholder="Account" size="large" clearable>
                  <template #suffix>
                    <n-icon size="18"><PersonOutline /></n-icon>
                  </template>
                </n-input>
              </n-form-item>

              <n-form-item path="password">
                <n-input v-model:value="regForm.password" type="password"
                         placeholder="Password" size="large">
                  <template #suffix>
                    <n-icon size="18"><LockClosedOutline /></n-icon>
                  </template>
                </n-input>
              </n-form-item>

              <n-form-item path="confirmPassword">
                <n-input v-model:value="regForm.confirmPassword" type="password"
                         placeholder="Repeat password" size="large">
                  <template #suffix>
                    <n-icon size="18"><RefreshOutline /></n-icon>
                  </template>
                </n-input>
              </n-form-item>

              <div class="ace-login__agree">
                <n-checkbox v-model:checked="regForm.agree">I accept the</n-checkbox>
                <a class="ace-login__agree-link" href="#" @click.prevent>User Agreement</a>
              </div>

              <div class="ace-login__signup-actions">
                <n-button class="ace-login__reset" @click="resetRegisterForm">
                  <template #icon>
                    <n-icon><RefreshOutline /></n-icon>
                  </template>
                  Reset
                </n-button>

                <n-button class="ace-login__register" :loading="registerLoading" @click="handleRegister">
                  Register
                  <!-- 旧页箭头在文字右侧（icon-on-right） -->
                  <n-icon class="ace-login__register-arrow" :size="16"><ArrowForwardSharp /></n-icon>
                </n-button>
              </div>
            </n-form>
          </template>

          <template v-else>
            <p class="ace-login__signup-tip ace-login__signup-tip--center">请使用微信扫描二维码，并在手机上点击"同意"</p>
            <div class="ace-login__wechat-qr">
              <n-spin v-if="wechatLoading" size="small" />
              <img v-else-if="wechatQr" :src="wechatQr" alt="WeChat QR Code" />
              <span v-else class="ace-login__wechat-error">{{ wechatMsg || '二维码加载中…' }}</span>
            </div>
            <div class="ace-login__signup-actions">
              <n-button class="ace-login__reset ace-login__reset--full" @click="loadWechatQr">
                <template #icon>
                  <n-icon><RefreshOutline /></n-icon>
                </template>
                刷新二维码
              </n-button>
            </div>
          </template>

          <!-- 旧页 signup-box 的 toolbar 是绿色(#76B774)，文字仍是 #FE9 -->
          <div class="ace-login__toolbar ace-login__toolbar--success">
            <n-button text class="ace-login__link ace-login__link--danger" @click="backToLogin">
              <n-icon :size="18" class="ace-login__link-icon"><ArrowBackSharp /></n-icon>
              Back to login
            </n-button>
          </div>
        </template>
      </section>

    </div>

    <div class="ace-login__theme">
      <a href="#" @click.prevent="themeMode = 'dark'">Dark</a>
      <span>/</span>
      <a href="#" @click.prevent="themeMode = 'blur'">Blur</a>
      <span>/</span>
      <a href="#" @click.prevent="themeMode = 'light'">Light</a>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { storage } from '@/utils/Storage';
  import { useDialog, useMessage } from 'naive-ui';
  import type { FormInst, FormRules, InputInst } from 'naive-ui';
  import {
    ArrowBackSharp,
    ArrowForwardSharp,
    BulbOutline,
    KeyOutline,
    LockClosedOutline,
    LogoFacebook,
    LogoGithub,
    LogoWechat,
    MailOutline,
    PersonOutline,
    RefreshOutline,
  } from '@vicons/ionicons5';
  import { PageEnum } from '@/enums/pageEnum';
  import { useUserStore } from '@/store/modules/user';
  import { resetPasswordApi, registerApi, wechatQrcodeApi, wechatStatusApi } from '@/api/auth';
  import loginBg from '@/assets/images/login.jpg';

  interface FormState {
    username: string;
    password: string;
  }

  const message = useMessage();
  const dialog = useDialog();
  const router = useRouter();
  const route = useRoute();
  const userStore = useUserStore();

  const formRef = ref<FormInst | null>(null);
  const usernameRef = ref<InputInst | null>(null);
  const passwordRef = ref<InputInst | null>(null);
  const loading = ref(false);
  // 记住我：默认勾选（与旧页一致），勾选状态单独持久化，下次打开登录页保持上次选择
  const REMEMBER_KEY = 'REMEMBER-ME';
  const rememberMe = ref<boolean>(storage.get(REMEMBER_KEY, true) !== false);
  const persistRememberMe = (checked: boolean) => {
    storage.set(REMEMBER_KEY, checked, null);
  };
  // 路由守卫在后端连不上时会带 reason=offline 过来：这时的失败原因不是账号密码，
  // 先把真正的原因显示出来，别让用户拿着正确的密码反复试
  // 注意 reason=offline 只是"上次那一跳失败"的遗留标记，URL 会一直带着它（刷新也还在）。
  // 所以进页面必须实测一次后端，通了就把提示和 query 一起清掉，否则后端起来了页面还在喊没启动。
  const offlineHint = ref(route.query?.reason === 'offline');
  const probeLoading = ref(false);
  const errorMsg = ref(offlineHint.value ? '无法连接服务器：后端未启动或已断开。请先把后端跑起来，再刷新本页登录。' : '');

  /** /api 代理只要拿到响应就说明后端在（401/404 也是后端回的），只有 5xx / 网络错误才算没起 */
  async function probeBackend(): Promise<boolean> {
    try {
      const res = await fetch('/api/currentUserInfo', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      return res.status < 500;
    } catch {
      return false;
    }
  }

  async function refreshOfflineHint() {
    if (!offlineHint.value || probeLoading.value) return;
    probeLoading.value = true;
    try {
      if (!(await probeBackend())) return;
      offlineHint.value = false;
      errorMsg.value = '';
      // 去掉一次性的 reason，保留 redirect，刷新后不会再误报
      const rest = { ...route.query };
      delete rest.reason;
      router.replace({ path: route.path, query: rest });
    } finally {
      probeLoading.value = false;
    }
  }
  // 对应旧页的 loginTheme(Dark / Blur / Light)。默认 none = 旧页初始态：背景图原样显示
  const themeMode = ref<'none' | 'dark' | 'blur' | 'light'>('none');

  // 旧页 login.html 用 login-box / forgot-box / signup-box 三个 widget 互相切换，这里用 mode 复刻
  const mode = ref<'login' | 'forgot' | 'signup'>('login');

  // 找回密码（旧页 #forgot-box）
  const resetFormRef = ref<FormInst | null>(null);
  const resetLoading = ref(false);
  const resetMsg = ref('');
  const resetOk = ref(false);
  const resetForm = reactive({ email: '' });
  const resetRules = computed<FormRules>(() => ({
    email: [
      { required: true, message: '请输入邮箱', trigger: ['blur', 'input'] },
      { type: 'email', message: '邮箱格式不正确', trigger: ['blur', 'input'] },
    ],
  }));

  const formInline = reactive<FormState>({
    username: '',
    password: '',
  });

  // 注册（旧页 #signup-box）：账号注册 + 微信注册两个 tab
  const regFormRef = ref<FormInst | null>(null);
  const registerLoading = ref(false);
  const registerMsg = ref('');
  const registerOk = ref(false);
  const registerTab = ref<'account' | 'wechat'>('account');
  const regForm = reactive({
    email: '',
    userAccount: '',
    password: '',
    confirmPassword: '',
    agree: false,
  });

  // 微信注册：是否已启用以配置为准，前端只负责展示二维码 / 轮询状态
  const wechatLoading = ref(false);
  const wechatQr = ref('');
  const wechatMsg = ref('');
  let wechatState = '';
  let wechatTimer: number | null = null;

  const regRules = computed<FormRules>(() => ({
    email: [
      { required: true, message: '请输入 Email', trigger: ['blur', 'input'] },
      { type: 'email', message: 'Email 格式不正确', trigger: ['blur', 'input'] },
    ],
    userAccount: { required: true, message: '请输入账号', trigger: ['blur', 'input'] },
    password: { required: true, message: '请输入密码', trigger: ['blur', 'input'] },
    confirmPassword: [
      { required: true, message: '请再次输入密码', trigger: ['blur', 'input'] },
      {
        validator: (_rule, value: string) => value === regForm.password,
        message: '两次输入的密码不一致',
        trigger: ['blur', 'input'],
      },
    ],
  }));

  // 旧页 social-login 一排图标（指向的都是占位链接，这里只保留视觉）
  const socialLogins = computed(() => [
    { key: 'wechat', title: '微信', icon: LogoWechat },
    { key: 'github', title: 'GitHub', icon: LogoGithub },
    { key: 'facebook', title: 'Facebook', icon: LogoFacebook },
  ]);

  const rules = computed<FormRules>(() => ({
    username: { required: true, message: '请输入账号', trigger: ['blur', 'input'] },
    password: { required: true, message: '请输入密码', trigger: ['blur', 'input'] },
  }));

  function notReady(feature: string) {
    message.info(`${feature} 将在后续步骤移植，接口已记录在 process.md §11.1`);
  }

  /** 切到旧的 #forgot-box，同时清空上一轮结果提示 */
  function openForgot() {
    resetMsg.value = '';
    mode.value = 'forgot';
  }

  /** 切回 #login-box */
  function backToLogin() {
    resetMsg.value = '';
    registerMsg.value = '';
    stopWechatPoll();
    mode.value = 'login';
  }

  /** 打开旧页 #signup-box（登录页底部 "I want to register" 的入口） */
  function openRegister() {
    registerMsg.value = '';
    registerTab.value = 'account';
    stopWechatPoll();
    mode.value = 'signup';
  }

  /** 注册方式切换：账号 / 微信（对应旧页 switchRegisterTab） */
  function switchRegisterTab(tab: 'account' | 'wechat') {
    registerTab.value = tab;
    registerMsg.value = '';
    if (tab === 'wechat') {
      loadWechatQr();
    } else {
      stopWechatPoll();
    }
  }

  /** Reset 按钮：只清表单，不清当前提示以外的状态（旧页是 type="reset"） */
  function resetRegisterForm() {
    regForm.email = '';
    regForm.userAccount = '';
    regForm.password = '';
    regForm.confirmPassword = '';
    regForm.agree = false;
    registerMsg.value = '';
    regFormRef.value?.restoreValidation();
  }

  /**
   * 账号注册：POST /api/register，成功后直接登录并进首页（不再回登录页手动登录）。
   * 校验失败原因沿用旧页文案（User exist / Password not match ...）。
   */
  async function handleRegister() {
    if (registerLoading.value) return;
    registerMsg.value = '';
    try {
      await regFormRef.value?.validate();
    } catch {
      return;
    }
    // 旧页未勾选协议时弹 "Please read the agreement"
    if (!regForm.agree) {
      registerOk.value = false;
      registerMsg.value = 'Please read the agreement';
      return;
    }

    const account = regForm.userAccount.trim();
    const password = regForm.password.trim();

    registerLoading.value = true;
    try {
      const res: any = await registerApi({
        email: regForm.email.trim(),
        userAccount: account,
        password,
        confirmPassword: regForm.confirmPassword.trim(),
      });
      registerOk.value = true;
      resetRegisterForm();

      // 注册即登录：后端注册接口不带会话，这里用同一份账号密码走 /api/login 拿 token
      try {
        await userStore.login({ username: account, password, rememberMe: rememberMe.value });
        message.success('注册成功，已自动登录');
        const toPath = decodeURIComponent((route.query?.redirect as string) || PageEnum.BASE_HOME);
        router.replace(toPath);
      } catch (loginError: any) {
        // 极端情况（如账号被并发占用/账号被禁用）退回登录页，账号预填，用户仍可手动登录
        message.warning(res || '注册成功，请手动登录');
        formInline.username = account;
        formInline.password = password;
        mode.value = 'login';
        errorMsg.value = loginError?.message || '自动登录失败，请手动登录';
      }
    } catch (e: any) {
      registerOk.value = false;
      registerMsg.value = e?.message || '注册失败，请重试';
    } finally {
      registerLoading.value = false;
    }
  }

  /** 微信注册：取二维码；未配置微信时后端返回业务失败文案，直接展示 */
  async function loadWechatQr() {
    stopWechatPoll();
    wechatLoading.value = true;
    wechatQr.value = '';
    wechatMsg.value = '';
    try {
      const res: any = await wechatQrcodeApi();
      wechatQr.value = res?.qrCode || '';
      wechatState = res?.state || '';
      if (wechatQr.value) {
        wechatMsg.value = '请使用微信扫描二维码，并在手机上点击"同意"';
        startWechatPoll();
      } else {
        wechatMsg.value = '二维码获取失败，请稍后重试';
      }
    } catch (e: any) {
      wechatMsg.value = e?.message || '二维码获取失败，请稍后重试';
    } finally {
      wechatLoading.value = false;
    }
  }

  /** 微信注册：轮询授权状态，成功后跳后端给的 redirectUrl 完成登录 */
  function startWechatPoll() {
    stopWechatPoll();
    if (!wechatState) return;
    wechatTimer = window.setInterval(async () => {
      if (!wechatState) {
        stopWechatPoll();
        return;
      }
      try {
        const res: any = await wechatStatusApi(wechatState);
        const status = String(res?.status || '').toLowerCase();
        if (status === 'success') {
          stopWechatPoll();
          const redirectUrl = res?.redirectUrl || '';
          if (redirectUrl) {
            window.location.href = redirectUrl;
          } else {
            wechatMsg.value = '授权成功，请返回登录';
          }
        } else if (status === 'expired' || status === 'failed') {
          stopWechatPoll();
          wechatMsg.value = res?.message || (status === 'expired' ? '二维码已过期，请刷新' : '微信授权失败');
        }
      } catch (e: any) {
        stopWechatPoll();
        wechatMsg.value = e?.message || '状态查询失败，请刷新二维码';
      }
    }, 2000);
  }

  function stopWechatPoll() {
    if (wechatTimer) {
      window.clearInterval(wechatTimer);
      wechatTimer = null;
    }
    wechatState = '';
  }

  /**
   * 找回密码：POST /api/password/reset。
   * 成功/失败文案沿用旧页（Sent reset mail / Email not registered / fail to send reset mail）。
   */
  async function handleReset() {
    if (resetLoading.value) return;
    resetMsg.value = '';
    try {
      await resetFormRef.value?.validate();
    } catch {
      return;
    }

    resetLoading.value = true;
    try {
      const res: any = await resetPasswordApi(resetForm.email.trim());
      resetOk.value = true;
      resetMsg.value = res || 'Sent reset mail';
    } catch (e: any) {
      resetOk.value = false;
      resetMsg.value = e?.message || 'Fail to send reset mail';
    } finally {
      resetLoading.value = false;
    }
  }

  async function handleSubmit() {
    if (loading.value) return;
    errorMsg.value = '';
    try {
      await formRef.value?.validate();
    } catch {
      return;
    }

    loading.value = true;
    try {
      await userStore.login({
        username: formInline.username.trim(),
        password: formInline.password,
        rememberMe: rememberMe.value,
      });
      const toPath = decodeURIComponent((route.query?.redirect as string) || PageEnum.BASE_HOME);
      message.success('登录成功');
      // 已在本页登录时 route.name 就是 Login，直接去首页/原先要去的地址
      router.replace(toPath);
    } catch (e: any) {
      // 后端把失败原因放在 RespResult.message（Account/Password incorrect 等），原样展示
      const msg = e?.message || '登录失败，请重试';
      // L0 禁用账号：后端返回 code=403 + "Account disabled: ..."，这里换成 dialog，
      // 明确告诉用户"不是密码错，是被禁用，去找 IT"，避免他反复试密码
      if (/account\s*disabled/i.test(msg)) {
        dialog.error({
          title: '账号已被禁用',
          content: '该账号已被管理员禁用（DISABLE / L0），当前无法登录。请联系 IT 管理员解除后再试；如果这是误操作，也请让 IT 确认。',
          positiveText: '我知道了',
          maskClosable: false,
        });
        return;
      }
      errorMsg.value = msg;
      passwordRef.value?.focus();
    } finally {
      loading.value = false;
    }
  }

  onMounted(() => {
    usernameRef.value?.focus();
    // reason=offline 可能是几分钟前的旧状态，进页面先实测一次
    refreshOfflineHint();
  });

  // 离开登录页时停掉微信轮询，避免定时器泄漏
  onUnmounted(() => {
    stopWechatPoll();
  });
</script>

<style lang="less" scoped>
  // 旧页品牌图标是 Font Awesome 4.5 的 fa-leaf（U+F06C），复用旧项目的字体文件，形状才和原版一致
  @font-face {
    font-family: FontAwesomeLegacy;
    src:
      url('@/assets/fonts/fontawesome-webfont.woff2') format('woff2'),
      url('@/assets/fonts/fontawesome-webfont.ttf') format('truetype');
    font-weight: normal;
    font-style: normal;
    font-display: block;
  }

  .ace-login {
    @keyframes ace-box-in {
      from {
        transform: scale(0, 1) translate(-150px);
        opacity: 0.6;
      }

      to {
        transform: scale(1, 1) translate(0);
        opacity: 1;
      }
    }

    position: relative;
    display: flex;
    // 从 dashboard 登出回到本页时，父级可能还处在路由切换的中间态（宽度为 0），
    // 显式给满宽，避免卡片被压成一条竖线
    width: 100%;
    box-sizing: border-box;
    align-items: flex-start;
    justify-content: center;
    min-height: 100vh;
    // 旧页是顶部对齐：品牌贴顶，卡片紧跟其下，不垂直居中
    padding-top: 16px;
    background-position: center;
    background-size: cover;

    &__container {
      position: relative;
      z-index: 1;
      width: 100%;
      max-width: 420px;
      padding: 0 16px;
    }

    &__brand {
      margin-bottom: 16px;
      color: #fff;
      text-align: center;

      h1 {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        margin: 0;
        font-size: 30px;
        font-weight: 600;
        letter-spacing: 1px;
      }

      p {
        margin: 8px 0 0;
        // 对应旧页 <h4 class="blue">© Company Ace</h4>：Bootstrap h4 = 18px
        font-size: 18px;
        line-height: 1.2;
        color: #4b8ef7;
      }
    }

    // ---------- 主题只改文字颜色 ----------
    // 旧页背景是 <body style="background-image">，三种主题改的是 body class，
    // 但公司文案/标题文字用的是 blue / white / grey / light-blue 这些文字色类。
    // 这里不套用背景遮罩，只按同样语义切换品牌文字与主题链接的颜色。

    // Dark：APPLICATION 白 + © Company Ace 蓝（旧页 .white / .blue）
    &--dark &__brand p {
      color: #4b8ef7;
    }

    // Light：APPLICATION 灰 + © Company Ace 蓝（旧页 .grey / .blue）
    &--light &__brand h1 {
      color: #333;
    }

    &--light &__brand-app {
      color: #777;
    }

    &--light &__brand p {
      color: #2f6fd0;
    }

    // Blur：APPLICATION 白 + © Company Ace 浅蓝（旧页 .white / .light-blue）
    &--blur &__brand p {
      color: #7cbdf7;
    }

    // Ace 主题里的绿色：旧页 .green 实际是 #69AA46（不是浅绿 #87B87F）
    &__leaf {
      // fa-leaf 字形：\f06c，字号按原版截图比例定（叶子比字母略高一点），基线与文字对齐
      display: inline-block;
      margin-right: 6px;
      font-family: FontAwesomeLegacy, sans-serif;
      font-size: 32px;
      font-style: normal;
      font-weight: normal;
      line-height: 1;
      color: #69aa46;
      vertical-align: -2px;
    }

    &__brand-ace {
      color: #e64a4a;
    }

    &__brand-app {
      color: #fff;
    }

    &__box {
      padding: 24px 24px 16px;
      background: #fff;
      border: 1px solid #e3e9ef;
      border-radius: 6px;
      box-shadow: 0 10px 30px rgb(15 23 42 / 18%);
      // 复刻旧页 .widget-box 的切换动画: 隐藏态 scale(0,1) translate(-150px) → 显示态 0.3s ease
      animation: ace-box-in 0.3s ease;
      transform-origin: center;
    }

    &__box-title {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 0 0 20px;
      font-size: 18px;
      // 旧页是 <h4 class="lighter">（细体），按用户要求改为粗体
      font-weight: 550;
      color: #4b8ef7;
    }

    // 旧页标题前的咖啡杯是 Ace 的 fa-coffee 绿色图标
    &__coffee {
      display: inline-block;
      font-family: FontAwesomeLegacy, sans-serif;
      font-size: 18px;
      font-style: normal;
      font-weight: normal;
      line-height: 1;
      color: #69aa46;
    }

    &__alert {
      margin-bottom: 12px;
    }

    /* 提示文案 + 重新检查按钮同一行，按钮不换行 */
    &__alert-body {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }

    &__alert-retry {
      flex: 0 0 auto;
      white-space: nowrap;
    }

    &__row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 0 0 16px;
    }

    &__divider {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 24px 0 16px;
      font-size: 13px;
      color: #9aa4b2;

      &::before,
      &::after {
        flex: 1;
        height: 1px;
        content: '';
        background: #e3e9ef;
      }
    }

    &__social {
      display: flex;
      justify-content: center;
      gap: 10px;
    }

    &__social-btn {
      border: 1px solid #e3e9ef;
    }

    &__toolbar {
      display: flex;
      justify-content: space-between;
      margin-top: 20px;
      padding-top: 12px;
      border-top: 1px solid #edf1f6;
    }

    // 旧页这两条链接是粗体 + fa-arrow-left/right 粗箭头，颜色保持黑/灰黑
    &__link {
      --n-text-color: #333;
      --n-text-color-hover: #333;
      --n-text-color-pressed: #333;
      --n-text-color-focus: #333;

      font-size: 14px;
      font-weight: 700;
      color: #333;

      :deep(.n-button__content) {
        font-weight: 700;
      }
    }

    &__link-icon {
      margin: 0 4px;
    }

    // ---------- 旧页 #forgot-box（Retrieve Password）----------
    &__forgot-title {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 6px 0 16px;
      padding-bottom: 10px;
      font-size: 21px;
      font-weight: 400;
      color: #dd5a43;
      border-bottom: 1px solid #ecd9d0;
    }

    &__forgot-key {
      color: #dd5a43;
    }

    &__forgot-tip {
      margin: 0 0 14px;
      font-size: 14px;
      color: #5b6270;
    }

    &__forgot-actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 2px;
    }

    // 旧页 Send Me! 是红色 btn-sm，宽约 35%；配色按需求改为橙色
    &__send {
      min-width: 128px;
    }

    // 底部红色 toolbar 要贴着卡片左右下边缘（对应 .forgot-box .toolbar: #C16050 + 2px #976559 上边线）
    &__toolbar--danger {
      margin: 22px -24px -16px;
      padding: 11px 18px;
      border-top: 2px solid #976559;
      border-radius: 0 0 5px 5px;
      background: #c16050;
      justify-content: center;
    }

    // n-button 把 --n-text-color* 内联写在元素上，普通类规则压不住，只能 !important
    &__link--danger {
      --n-text-color: #fe9 !important;
      --n-text-color-hover: #fff !important;
      --n-text-color-pressed: #fff !important;
      --n-text-color-focus: #fff !important;

      color: #fe9 !important;

      &:hover {
        color: #fff !important;
      }
    }

    // ---------------- 注册（旧页 #signup-box） ----------------
    // 旧页配色都取自 ace.min.css：标题 .green #69AA46、图标 .blue #478FCA、
    // tab/Reset #ABBAC3、Register #87B87F、signup toolbar #76B774 + 上边线 #759759
    &__signup-title {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 0 0 8px;
      font-size: 18px;
      font-weight: 400;
      color: #69aa46;
    }

    &__users-icon {
      display: inline-block;
      font-family: FontAwesomeLegacy, sans-serif;
      font-size: 18px;
      font-style: normal;
      font-weight: normal;
      line-height: 1;
      color: #478fca;
    }

    &__wechat-icon {
      display: inline-block;
      font-family: FontAwesomeLegacy, sans-serif;
      font-size: 18px;
      font-style: normal;
      font-weight: normal;
      line-height: 1;
      color: #69aa46;
    }

    &__signup-tabs {
      display: flex;
      gap: 10px;
      justify-content: center;
      margin: 14px 0 16px;
    }

    &__signup-tabs :deep(.n-button) {
      --n-color: #abbac3 !important;
      --n-color-hover: #a0b1bc !important;
      --n-color-pressed: #a0b1bc !important;
      --n-color-focus: #abbac3 !important;
      --n-border: 1px solid #abbac3 !important;
      --n-border-hover: 1px solid #a0b1bc !important;
      --n-border-pressed: 1px solid #a0b1bc !important;
      --n-border-focus: 1px solid #abbac3 !important;
      --n-text-color: #fff !important;
      --n-text-color-hover: #fff !important;
      --n-text-color-pressed: #fff !important;
      --n-text-color-focus: #fff !important;
      // Ace 按钮是直角 + 白字，naive 的按钮变量内联，颜色必须 !important
      min-width: 96px;
      border-radius: 0;
    }

    &__signup-tabs :deep(.n-button.is-primary) {
      --n-color: #428bca !important;
      --n-color-hover: #3f85c0 !important;
      --n-color-pressed: #3f85c0 !important;
      --n-color-focus: #428bca !important;
      --n-border: 1px solid #428bca !important;
      --n-border-hover: 1px solid #3f85c0 !important;
      --n-border-pressed: 1px solid #3f85c0 !important;
      --n-border-focus: 1px solid #428bca !important;
    }

    &__signup-tip {
      margin: 0 0 12px;
      font-size: 14px;
      color: #3d4653;
    }

    &__signup-tip--center {
      text-align: center;
    }

    &__agree {
      display: flex;
      gap: 6px;
      align-items: center;
      margin: 2px 0 22px;
      font-size: 14px;
      color: #3d4653;
    }

    &__agree-link {
      color: #4b8ef7;
      text-decoration: none;
    }

    &__signup-actions {
      display: flex;
      gap: 16px;
      align-items: center;
      justify-content: space-between;
    }

    &__reset {
      --n-color: #abbac3 !important;
      --n-color-hover: #a0b1bc !important;
      --n-color-pressed: #a0b1bc !important;
      --n-color-focus: #abbac3 !important;
      --n-border: 0 !important;
      --n-border-hover: 0 !important;
      --n-border-pressed: 0 !important;
      --n-border-focus: 0 !important;
      --n-text-color: #fff !important;
      --n-text-color-hover: #fff !important;
      --n-text-color-pressed: #fff !important;
      --n-text-color-focus: #fff !important;

      flex: 0 0 30%;
      border-radius: 0;
      color: #fff !important;
    }

    &__reset--full {
      flex: 1 1 100%;
    }

    &__register {
      --n-color: #87b87f !important;
      --n-color-hover: #76b774 !important;
      --n-color-pressed: #6aa866 !important;
      --n-color-focus: #87b87f !important;
      --n-border: 0 !important;
      --n-border-hover: 0 !important;
      --n-border-pressed: 0 !important;
      --n-border-focus: 0 !important;
      --n-text-color: #fff !important;
      --n-text-color-hover: #fff !important;
      --n-text-color-pressed: #fff !important;
      --n-text-color-focus: #fff !important;

      flex: 0 0 62%;
      border-radius: 0;
      color: #fff !important;
      font-weight: 400;
    }

    &__register-arrow {
      margin-left: 4px;
      vertical-align: -2px;
    }

    &__wechat-qr {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 180px;
      text-align: center;

      img {
        width: 180px;
        height: 180px;
      }
    }

    &__wechat-error {
      font-size: 14px;
      color: #d15b47;
    }

    // signup-box 的 toolbar：绿色底 + 深绿上边线，文字仍是 #FE9
    &__toolbar--success {
      margin: 22px -24px -16px;
      padding: 11px 18px;
      border-top: 2px solid #759759;
      border-radius: 0 0 5px 5px;
      background: #76b774;
      justify-content: center;
    }

    // 旧页把主题切换放在右上角，且是浅蓝色，放在木纹上也能看清
    &__theme {
      position: absolute;
      top: 14px;
      right: 24px;
      z-index: 2;
      display: flex;
      gap: 6px;
      align-items: center;
      margin: 0;
      font-size: 13px;
      color: #6fa8dc;

      a {
        color: inherit;
        text-decoration: none;
        cursor: pointer;
      }
    }

    // 主题只改文字颜色：Dark → 白，Blur → 更浅的蓝，Light → 灰
    &--dark &__theme {
      color: #e8f1fb;
    }

    &--blur &__theme {
      color: #cfe6ff;
    }

    &--light &__theme {
      color: #8c96a5;
    }
  }

  // 旧页输入框是 icon 在右侧的 Ace 样式；naive 的 form-item 默认给反馈留白，这里收紧
  :deep(.n-form-item-feedback-wrapper) {
    min-height: 8px;
  }
</style>
