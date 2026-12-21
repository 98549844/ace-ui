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
      <div class="play-col-9">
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
  import { mediaPlaylistUrl } from '@/api/media';

  defineOptions({ name: 'MediaPlayPage' });

  const route = useRoute();
  const router = useRouter();
  const userStore = useUser();
  const token = computed(() => userStore.getToken);

  const videoEl = ref<HTMLVideoElement | null>(null);
  const error = ref('');
  let hls: Hls | null = null;

  const playId = computed(() => String(route.query.playId || ''));

  function backToMedia() {
    router.push('/media');
  }

  onMounted(() => {
    if (!playId.value) {
      error.value = 'missing playId';
      return;
    }
    const url = mediaPlaylistUrl(playId.value, token.value);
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

    .play-row {
      display: flex;
      flex-wrap: wrap;
      margin: 0 -12px;
    }

    /* 旧页 #dplayer 是 col-sm-9 / height: 540px */
    .play-col-9 {
      flex: 0 0 75%;
      max-width: 75%;
      padding: 0 12px;
    }

    @media (max-width: 767px) {
      .play-col-9 {
        flex: 0 0 100%;
        max-width: 100%;
      }
    }

    .dplayer {
      position: relative;
      height: 540px;
      background-color: #000;
    }

    .dplayer-video {
      width: 100%;
      height: 100%;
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
