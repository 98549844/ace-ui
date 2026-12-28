<template>
  <div class="ace-play">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)" @click="backToMedia">Media Player</a>
        <small>
          <i class="ace-fa icon-double-angle">&#xf101;</i>
          Streaming
        </small>
      </h1>
    </div>

    <div class="play-row">
      <!-- 高度按"窗口高 - 本页页头 - 底部留白"实时算, 视频用 object-fit: contain 保持比例,
           既铺满内容区又不遮住左侧菜单(仍在正常文档流里, 不是全屏浮层) -->
      <div ref="stageEl" class="play-stage" :style="stageStyle">
        <div class="dplayer">
          <!-- 旧页用 DPlayer + hls.js; 这里保留同一套控制条能力(播放/音量/倍速/全屏)直接交给原生 video -->
          <video ref="videoEl" class="dplayer-video" controls autoplay playsinline />
          <div v-if="error" class="play-error">{{ error }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import Hls from 'hls.js';
  import { useUser } from '@/store/modules/user';
  import { mediaPlaylistUrl, mediaUuid } from '@/api/media';

  defineOptions({ name: 'MediaPlayPage' });

  const route = useRoute();
  const router = useRouter();
  const userStore = useUser();
  const token = computed(() => userStore.getToken);

  const videoEl = ref<HTMLVideoElement | null>(null);
  const stageEl = ref<HTMLElement | null>(null);
  const stageHeight = ref(0);
  const stageStyle = computed(() => (stageHeight.value ? { height: `${stageHeight.value}px` } : {}));
  const error = ref('');
  let hls: Hls | null = null;

  const playId = computed(() => String(route.query.playId || ''));
  /** 切片缓存按 owner 分目录, 播放地址要带上 owner */
  const owner = computed(() => String(route.query.owner || ''));

  /** 页头往下到窗口底部就是可用高度; 留 10px 底边, 最小 240px 防止窗口过矮时控件被压扁 */
  function updateStageHeight() {
    const el = stageEl.value;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    stageHeight.value = Math.max(240, Math.round(window.innerHeight - top - 10));
  }

  /** 键盘 ←/Backspace 返回列表: Backspace 和浏览器"后退"直觉一致, 页面内优先自己处理 */
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Backspace') return;
    const target = event.target as HTMLElement | null;
    // 光标在输入框/可编辑区域里时让给输入框, 不要劫持删除键
    const tag = target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
    event.preventDefault();
    backToMedia();
  }

  function backToMedia() {
    router.push('/media');
  }

  onMounted(() => {
    updateStageHeight();
    window.addEventListener('resize', updateStageHeight);
    window.addEventListener('keydown', onKeydown);
    // 页头/标签栏渲染完高度可能还在变, 再量一次
    requestAnimationFrame(updateStageHeight);
    if (!playId.value) {
      error.value = 'missing playId';
      return;
    }
    const url = mediaPlaylistUrl(owner.value, mediaUuid(playId.value), token.value);
    const video = videoEl.value;
    if (!video) return;

    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: false });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        // 清单/分片 401 或缺失时给一句人话，不要静默黑屏
        if (data.fatal) {
          error.value = `播放失败: ${data.type} / ${data.details}`;
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
    } else {
      error.value = 'current browser does not support HLS';
    }
  });

  onBeforeUnmount(() => {
    window.removeEventListener('resize', updateStageHeight);
    window.removeEventListener('keydown', onKeydown);
    hls?.destroy();
    hls = null;
  });
</script>

<style lang="less" scoped>
  .ace-play {
    .page-header {
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e3e9ee;

      h1 {
        margin: 0;
        font-size: 24px;
        font-weight: 100;
        color: #2679b5;

        a {
          color: #2679b5;
        }

        small {
          margin-left: 6px;
          font-size: 14px;
          color: #8089a0;
        }

        .icon-double-angle {
          margin-right: 4px;
          font-style: normal;
          font-size: 14px;
          color: #8089a0;
        }
      }
    }

    /* 播放区铺满内容区宽度(不含左侧菜单)，高度由 JS 按窗口实量，见 stageStyle */
    .play-row {
      display: block;
      margin: 0;
    }

    .play-stage {
      width: 100%;
      min-width: 0;
    }

    .dplayer {
      position: relative;
      width: 100%;
      height: 100%;
      background-color: #000;
    }

    /* contain 而不是 cover: 竖屏/宽屏片源都按原比例完整显示，多出来的地方留黑边 */
    .dplayer-video {
      width: 100%;
      height: 100%;
      object-fit: contain;
      background-color: #000;
    }

    .play-error {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      padding: 6px 10px;
      color: #fff;
      font-size: 13px;
      background-color: rgb(209 91 71 / 85%);
    }

    /* 暗色: 分割线与页头副标题原本是浅灰 */
    body.ace-dark & {
      .page-header {
        border-bottom-color: var(--ace-border);

        h1 small,
        h1 .icon-double-angle {
          color: var(--ace-text-weak);
        }
      }
    }
  }
</style>
