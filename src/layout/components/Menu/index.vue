<template>
  <div class="ace-sidebar-shortcuts" :class="{ 'is-collapsed': collapsed }">
    <div class="ace-shortcuts-large">
      <button type="button" class="ace-shortcut success"><i class="ace-fa">&#xf012;</i></button>
      <button type="button" class="ace-shortcut info"><i class="ace-fa">&#xf040;</i></button>
      <!-- 旧站用 artDialog 在 mouseover 时提示"录影器"(common-script.html:303-313)，这里换成 naive 的 tooltip -->
      <n-tooltip placement="right" :delay="200">
        <template #trigger>
          <button type="button" class="ace-shortcut warning" @click="openRecorderDialog">
            <i class="ace-fa">&#xf008;</i>
          </button>
        </template>
        录影器
      </n-tooltip>
      <button type="button" class="ace-shortcut danger"><i class="ace-fa">&#xf085;</i></button>
    </div>
    <div class="ace-shortcuts-mini">
      <span class="success"></span>
      <span class="info"></span>
      <span class="warning"></span>
      <span class="danger"></span>
    </div>
  </div>
  <NMenu
    :options="menus"
    :inverted="inverted"
    :mode="mode"
    :collapsed="collapsed"
    :collapsed-width="64"
    :collapsed-icon-size="20"
    :indent="24"
    :expanded-keys="openKeys"
    :value="getSelectedKeys"
    @update:value="clickMenuItem"
    @update:expanded-keys="menuExpanded"
  />
  <!-- 录影确认框不用 useDialog：DialogProvider 关闭后偶尔残留全屏 .n-modal-body-wrapper 挡住点击 -->
  <n-modal
    v-model:show="recorderDialogVisible"
    preset="dialog"
    :type="recorderDialogType"
    title="录影器"
    :positive-text="recorderDialogPositiveText"
    :negative-text="recorderDialogNegativeText"
    :positive-button-props="recorderDialogPositiveProps"
    @positive-click="onRecorderDialogPositive"
  >
    <div v-if="recorderDialogMode === 'start'">
      <div>是否开始录制</div>
      <div style="margin-top: 6px">录制期间, 请勿跳转其他页面 !</div>
    </div>
    <div v-else-if="recorderDialogMode === 'stop'">确定停止录制 ?</div>
    <div v-else>当前账号已由系统自动录影，无需手动开启。</div>
  </n-modal>
</template>

<script lang="ts">
  import {
    defineComponent,
    ref,
    onMounted,
    reactive,
    computed,
    watch,
    toRefs,
    unref,
    type PropType,
  } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { useAsyncRouteStore } from '@/store/modules/asyncRoute';
  import { generatorMenu, generatorMenuMix } from '@/utils';
  import { aceIcon } from '@/utils/aceIcon';
  import { useProjectSettingStore } from '@/store/modules/projectSetting';
  import { useUserStore } from '@/store/modules/user';
  import { useProjectSetting } from '@/hooks/setting/useProjectSetting';
  import { useLocaleStore } from '@/store/modules/locale';
  import { useRrwebRecorder } from '@/hooks/useRrwebRecorder';

  export default defineComponent({
    name: 'AppMenu',
    components: {},
    props: {
      mode: {
        // 菜单模式
        type: String as PropType<'vertical' | 'horizontal'>,
        default: 'vertical',
      },
      collapsed: {
        // 侧边栏菜单是否收起
        type: Boolean,
      },
      //位置
      location: {
        type: String,
        default: 'left',
      },
    },
    emits: ['update:collapsed', 'clickMenuItem'],
    setup(props, { emit }) {
      // 当前路由
      const currentRoute = useRoute();
      const router = useRouter();
      const asyncRouteStore = useAsyncRouteStore();
      const settingStore = useProjectSettingStore();
      const localeStore = useLocaleStore();
      const { recording, autoRecording, start: startRecording, stop: stopRecording } =
        useRrwebRecorder();
      const userStore = useUserStore();
      const menus = ref<any[]>([]);
      const selectedKeys = ref<string>(currentRoute.name as string);
      const headerMenuSelectKey = ref<string>('');

      const recorderDialogVisible = ref(false);
      const recorderDialogMode = ref<'start' | 'stop' | 'auto'>('start');
      const recorderDialogType = computed(() =>
        recorderDialogMode.value === 'stop' ? 'warning' : 'info'
      );
      const recorderDialogPositiveText = computed(() =>
        recorderDialogMode.value === 'start' ? '开始' : recorderDialogMode.value === 'stop' ? '停止' : '知道了'
      );
      const recorderDialogNegativeText = computed(() =>
        recorderDialogMode.value === 'auto' ? undefined : '取消'
      );
      const recorderDialogPositiveProps = computed(() =>
        recorderDialogMode.value === 'start' ? { type: 'success' as const } : undefined
      );

      const { navMode } = useProjectSetting();

      // 获取当前打开的子菜单
      const matched = currentRoute.matched;

      const getOpenKeys: string[] =
        matched && matched.length ? matched.map((item) => String(item.name)) : [];

      const state = reactive({
        openKeys: getOpenKeys,
      });

      const inverted = computed(() => {
        return ['dark', 'header-dark'].includes(settingStore.navTheme);
      });

      const getSelectedKeys = computed(() => {
        const location = props.location;
        return location === 'left' || (location === 'header' && unref(navMode) === 'horizontal')
          ? unref(selectedKeys)
          : unref(headerMenuSelectKey);
      });

      // 监听分割菜单
      watch(
        () => settingStore.menuSetting.mixMenu,
        () => {
          updateMenu();
          if (props.collapsed) {
            emit('update:collapsed', !props.collapsed);
          }
        }
      );

      // 监听菜单收缩状态
      // watch(
      //   () => props.collapsed,
      //   (newVal) => {
      //   }
      // );

      // 跟随页面路由变化，切换菜单选中状态
      watch(
        () => currentRoute.fullPath,
        () => {
          updateMenu();
        }
      );

      // 语言切换后重新生成菜单，让菜单标题同步翻译
      watch(
        () => localeStore.locale,
        () => {
          updateMenu();
        }
      );

      function updateSelectedKeys() {
        const matched = currentRoute.matched;
        state.openKeys = matched.map((item) => String(item.name));
        const activeMenu: string = (currentRoute.meta?.activeMenu as string) || '';
        selectedKeys.value = activeMenu ? (activeMenu as string) : (currentRoute.name as string);
      }

      /**
       * 旧站 nav-list.html 在 Functions 菜单和 Dashboard 之间有一个 ADMIN 专属的
       * 演示用假菜单项：<i class="fa fa-cogs"></i> ------------------ （href="#"）。
       * 它不是路由，这里作为 disabled 菜单项插到 functions 之后，点击无跳转。
       */
      function withAceDemoDivider(list: any[]) {
        const index = list.findIndex((item) => item.key === 'functions');
        if (index === -1) return list;
        const divider = {
          key: 'ace_demo_divider',
          label: '------------------',
          title: '------------------',
          icon: aceIcon('\uf085'),
          disabled: true,
        };
        return [...list.slice(0, index + 1), divider, ...list.slice(index + 1)];
      }

      function updateMenu() {
        if (!settingStore.menuSetting.mixMenu) {
          menus.value = withAceDemoDivider(generatorMenu(asyncRouteStore.getMenus));
        } else {
          //混合菜单
          const firstRouteName: string = (currentRoute.matched[0].name as string) || '';
          menus.value = withAceDemoDivider(
            generatorMenuMix(asyncRouteStore.getMenus, firstRouteName, props.location)
          );
          const activeMenu: string = currentRoute?.matched[0].meta?.activeMenu as string;
          headerMenuSelectKey.value = (activeMenu ? activeMenu : firstRouteName) || '';
        }
        updateSelectedKeys();
      }

      // 点击菜单
      function clickMenuItem(key: string) {
        if (/http(s)?:/.test(key)) {
          window.open(key);
        } else {
          router.push({ name: key });
        }
        emit('clickMenuItem' as any, key);
      }

      //展开菜单
      function menuExpanded(openKeys: string[]) {
        if (!openKeys) return;
        const latestOpenKey = openKeys.find((key) => state.openKeys.indexOf(key) === -1);
        const isExistChildren = findChildrenLen(latestOpenKey as string);
        state.openKeys = isExistChildren ? (latestOpenKey ? [latestOpenKey] : []) : openKeys;
      }

      //查找是否存在子路由
      function findChildrenLen(key: string) {
        if (!key) return false;
        const subRouteChildren: string[] = [];
        for (const { children, key } of unref(menus)) {
          if (children && children.length) {
            subRouteChildren.push(key as string);
          }
        }
        return subRouteChildren.includes(key);
      }

      /**
       * 旧站 sidebar-shortcuts 黄色录影键：开始/停止都要先弹确认框，
       * 开始后录制当前页面行为，按 1MB 切片 POST 到 /rest/rrweb/save.html。
       */
      function openRecorderDialog() {
        if (autoRecording.value) {
          recorderDialogMode.value = 'auto';
        } else if (recording.value) {
          recorderDialogMode.value = 'stop';
        } else {
          recorderDialogMode.value = 'start';
        }
        recorderDialogVisible.value = true;
      }

      function onRecorderDialogPositive() {
        if (recorderDialogMode.value === 'start') {
          startRecording({
            recorder: String(userStore.getUserInfo?.userAccount || 'system'),
          });
        } else if (recorderDialogMode.value === 'stop') {
          stopRecording();
        }
      }

      onMounted(() => {
        updateMenu();
      });

      return {
        ...toRefs(state),
        inverted,
        menus,
        selectedKeys,
        headerMenuSelectKey,
        getSelectedKeys,
        clickMenuItem,
        menuExpanded,
        recording,
        openRecorderDialog,
        recorderDialogVisible,
        recorderDialogMode,
        recorderDialogType,
        recorderDialogPositiveText,
        recorderDialogNegativeText,
        recorderDialogPositiveProps,
        onRecorderDialogPositive,
      };
    },
  });
</script>

<style scoped lang="less">
  /* 复刻旧站 pb-pages/sidebar-shortcuts.html：品牌下方四个方形快捷按钮 */
  .ace-sidebar-shortcuts {
    min-height: 40px;

    /* 跟随侧栏/菜单底色，深色主题下即深蓝 */
    background-color: inherit;
    text-align: center;
    overflow: hidden;
  }

  .ace-shortcuts-large {
    line-height: 37px;
  }

  .ace-shortcut {
    display: inline-block;
    width: 41px;
    height: 32px;
    margin: 0 1px;
    padding: 0;
    border: 0;
    border-radius: 0;
    color: #fff;
    font-size: 16px;
    line-height: 32px;
    text-align: center;
    vertical-align: middle;
    cursor: pointer;

    &.success {
      background-color: #87b87f;
    }

    &.info {
      background-color: #6fb3e0;
    }

    &.warning {
      background-color: #ffb752;
    }

    &.danger {
      background-color: #d15b47;
    }

    .ace-fa {
      font-size: 16px;
    }
  }

  .ace-shortcuts-mini {
    display: none;
    width: 42px;
    margin: 0 auto;
    padding: 2px 0;
    font-size: 0;
    background: transparent;

    span {
      display: inline-block;
      width: 10px;
      height: 10px;
      margin: 1px;
      opacity: 0.85;

      &.success {
        background-color: #87b87f;
      }

      &.info {
        background-color: #6fb3e0;
      }

      &.warning {
        background-color: #ffb752;
      }

      &.danger {
        background-color: #d15b47;
      }
    }
  }

  .ace-sidebar-shortcuts.is-collapsed {
    .ace-shortcuts-large {
      display: none;
    }

    .ace-shortcuts-mini {
      display: block;
    }
  }
</style>
