<template>
  <NConfigProvider
    v-if="!isLock"
    :locale="componentLocale"
    :theme="getDarkTheme"
    :theme-overrides="getThemeOverrides"
    :date-locale="componentDateLocale"
  >
    <NGlobalStyle />
    <AppProvider>
      <RouterView />
    </AppProvider>
  </NConfigProvider>

  <transition v-if="isLock && $route.name !== 'login'" name="slide-up">
    <LockScreen />
  </transition>
</template>

<script lang="ts" setup>
  import { computed, onMounted, onUnmounted, watch, watchEffect } from 'vue';
  import { darkTheme, NGlobalStyle } from 'naive-ui';
  import { useStorage } from '@vueuse/core';
  import { LockScreen } from '@/components/Lockscreen';
  import { AppProvider } from '@/components/Application';
  import { useScreenLockStore } from '@/store/modules/screenLock.js';
  import { useRoute } from 'vue-router';
  import { useDesignSettingStore } from '@/store/modules/designSetting';
  import { useLocaleStore } from '@/store/modules/locale';
  import { componentLocales } from '@/locales';
  import { DEFAULT_LOCALE } from '@/locales/types';
  import { lighten } from '@/utils/index';

  const route = useRoute();
  const useScreenLock = useScreenLockStore();
  const designStore = useDesignSettingStore();
  const localeStore = useLocaleStore();

  // naive-ui 语言包跟随当前语言切换
  const componentLocale = computed(() => componentLocales[localeStore.locale ?? DEFAULT_LOCALE].locale);
  const componentDateLocale = computed(
    () => componentLocales[localeStore.locale ?? DEFAULT_LOCALE].dateLocale
  );
  const isLock = computed(() => useScreenLock.isLocked);
  const lockTime = computed(() => useScreenLock.lockTime);

  /**
   * @type import('naive-ui').GlobalThemeOverrides
   */
  const getThemeOverrides = computed(() => {
    const appTheme = designStore.appTheme;
    const lightenStr = lighten(designStore.appTheme, 6);
    return {
      common: {
        primaryColor: appTheme,
        primaryColorHover: lightenStr,
        primaryColorPressed: lightenStr,
        primaryColorSuppl: appTheme,
      },
      LoadingBar: {
        colorLoading: appTheme,
      },
      // 深色侧栏菜单图标统一纯白: 侧栏 n-menu 走 inverted, 必须覆盖 *Inverted 系列变量
      Menu: {
        itemIconColorInverted: '#fff',
        itemIconColorHoverInverted: '#fff',
        itemIconColorActiveInverted: '#fff',
        itemIconColorActiveHoverInverted: '#fff',
        itemIconColorChildActiveInverted: '#fff',
        itemIconColorChildActiveHoverInverted: '#fff',
        itemIconColorCollapsedInverted: '#fff',
      },
    };
  });

  const getDarkTheme = computed(() => (designStore.darkTheme ? darkTheme : undefined));

  let timer: number | undefined;

  const timekeeping = () => {
    if (timer) clearInterval(timer);
    if (route.name == 'login' || isLock.value) return;
    // 设置不锁屏
    useScreenLock.setLock(false);
    // 重置锁屏时间
    useScreenLock.setLockTime();
    timer = window.setInterval(() => {
      // 锁屏倒计时递减
      useScreenLock.setLockTime(lockTime.value - 1);
      if (lockTime.value <= 0) {
        // 设置锁屏
        useScreenLock.setLock(true);
        if (timer) clearInterval(timer);
      }
    }, 1000);
  };

  onMounted(() => {
    document.addEventListener('mousedown', timekeeping);
  });

  onUnmounted(() => {
    document.removeEventListener('mousedown', timekeeping);
  });

  // 主题记忆: 用 @vueuse/core 的 useStorage 落 localStorage, 刷新/重开浏览器后仍保持上次选择
  const storedDarkTheme = useStorage('ace-dark-theme', designStore.darkTheme);
  designStore.darkTheme = storedDarkTheme.value;
  watch(
    () => designStore.darkTheme,
    (value) => {
      storedDarkTheme.value = value;
    }
  );

  // 内容区暗色: 迁移页里硬编码的 light 配色靠 body.ace-dark 统一换色(见 styles/ace-dark.less)
  watchEffect(() => {
    document.body.classList.toggle('ace-dark', designStore.darkTheme);
  });
</script>

