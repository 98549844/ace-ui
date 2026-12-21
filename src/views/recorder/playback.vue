<template>
  <!-- 旧页 ace/modules/rrweb/list.html：回放列表 + Playback 标签弹窗播放 + 删除 -->
  <div class="ace-recorder">
    <div class="page-header">
      <h1 id="playback-list">Playback List</h1>
      <br />
      <h5 class="red2">注意: 若影片图片不能显示, 表示图片已被删除, 非系统故障</h5>
    </div>

    <div class="row">
      <div class="col-xs-12">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>帐号</th>
                <th>用户名</th>
                <th>
                  <i class="ace-fa">&#xf017;</i>
                  记录时间
                </th>
                <th>
                  <i class="ace-fa">&#xf04b;</i>
                  播放
                </th>
                <th>记录人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in events" :key="item.uuid">
                <td>{{ item.userAccount }}</td>
                <td>{{ item.userName }}</td>
                <td>{{ item.createdDate }}</td>
                <td>
                  <a href="#" @click.prevent="openPlayer(item)">
                    <span class="label-info">Playback</span>
                  </a>
                </td>
                <td>{{ item.recorder }}</td>
                <td>
                  <button
                    v-if="userStore.isAdmin"
                    class="btn-delete"
                    title="删除"
                    @click="confirmDelete(item)"
                  >
                    <i class="ace-fa">&#xf014;</i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <n-modal
      v-model:show="showPlayer"
      preset="card"
      title="回放"
      :bordered="false"
      style="width: 1072px; max-width: 96vw"
      @before-leave="cancelPendingRequest"
      @after-leave="destroyPlayer"
    >
      <div
        v-if="loading"
        style="padding: 40px 0; text-align: center; font-size: 14px; color: #888"
      >
        回放数据加载中，请稍候…
      </div>
      <div v-show="!loading" ref="playerEl" class="rrweb-player-host" style="width: 100%; min-height: 656px"></div>
    </n-modal>

    <div v-if="deleteShow" class="ace-confirm-mask" @click.self="cancelDelete">
      <div class="ace-confirm-dialog" role="dialog" aria-modal="true" aria-label="删除">
        <div class="ace-confirm-header">
          <span class="ace-confirm-icon">!</span>
          <span class="ace-confirm-title">删除</span>
          <button type="button" class="ace-confirm-close" :disabled="deleting" @click="cancelDelete">
            ×
          </button>
        </div>
        <div class="ace-confirm-content">确定删除影片 ?</div>
        <div class="ace-confirm-actions">
          <button type="button" class="ace-confirm-btn" :disabled="deleting" @click="cancelDelete">
            取消
          </button>
          <button
            type="button"
            class="ace-confirm-btn ace-confirm-btn-danger"
            :disabled="deleting"
            @click="doDelete"
          >
            {{ deleting ? '删除中…' : '确定' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { nextTick, onBeforeUnmount, ref } from 'vue';
  import { useMessage } from 'naive-ui';
  import rrwebPlayer from 'rrweb-player';
  import 'rrweb-player/dist/style.css';
  import { useUserStore } from '@/store/modules/user';
  import { deletePlayback, fetchPlaybackEvents, getPlaybackEvents, type PlaybackEvent } from '@/api/recorder';

  defineOptions({ name: 'RecorderPlayback' });

  const message = useMessage();
  const userStore = useUserStore();

  const events = ref<PlaybackEvent[]>([]);
  const showPlayer = ref(false);
  const loading = ref(false);
  const playerEl = ref<HTMLElement | null>(null);
  let player: any = null;
  let requestSeq = 0;
  let requestController: AbortController | null = null;

  const deleteShow = ref(false);
  const deleteTarget = ref<PlaybackEvent | null>(null);
  const deleting = ref(false);

  async function loadEvents() {
    try {
      events.value = await getPlaybackEvents();
    } catch {
      message.error('加载回放列表失败');
    }
  }

  /** 关闭弹窗/切换影片时取消上一笔还没回来的请求，避免旧请求覆盖新回放 */
  function cancelPendingRequest() {
    requestSeq += 1;
    requestController?.abort();
    requestController = null;
  }

  /** 旧页点 Playback -> fetch 事件流 -> new rrwebPlayer({ target, props: { events } }) */
  async function openPlayer(item: PlaybackEvent) {
    cancelPendingRequest();
    const seq = requestSeq;
    const controller = new AbortController();
    requestController = controller;

    showPlayer.value = true;
    loading.value = true;
    try {
      const records = await fetchPlaybackEvents(item.userAccount, item.uuid, controller.signal);
      if (seq !== requestSeq || !showPlayer.value) return;
      if (!records || records.length === 0) {
        message.warning('该回放没有可播放数据');
        showPlayer.value = false;
        return;
      }
      // 先让容器显示出来(隐藏容器里 rrweb-player 量不到尺寸)，再等下个 tick 挂载
      loading.value = false;
      await nextTick();
      if (seq !== requestSeq || !showPlayer.value) return;
      destroyPlayer();
      if (!playerEl.value) {
        showPlayer.value = false;
        return;
      }
      player = new rrwebPlayer({
        target: playerEl.value,
        props: { events: records },
      });
    } catch (error) {
      if (seq !== requestSeq || (error as Error)?.name === 'AbortError') return;
      console.error('playback failed:', error);
      message.error('回放加载失败');
      showPlayer.value = false;
    } finally {
      if (seq === requestSeq) {
        loading.value = false;
        requestController = null;
      }
    }
  }

  function destroyPlayer() {
    if (player) {
      try {
        player.$destroy?.();
      } catch {
        /* 组件已卸载 */
      }
      player = null;
    }
    if (playerEl.value) playerEl.value.innerHTML = '';
  }

  /** 旧页 artDialog 二次确认「确定删除影片 ?」，删除成功重新加载列表 */
  function confirmDelete(item: PlaybackEvent) {
    deleteTarget.value = item;
    deleteShow.value = true;
  }

  function cancelDelete() {
    if (deleting.value) return;
    deleteShow.value = false;
    deleteTarget.value = null;
  }

  async function doDelete() {
    const target = deleteTarget.value;
    if (!target || deleting.value) return;
    deleting.value = true;
    try {
      const ok = await deletePlayback(target.uuid);
      if (!ok) {
        message.error('删除失败');
        return;
      }
      deleteShow.value = false;
      deleteTarget.value = null;
      await loadEvents();
    } catch {
      message.error('删除失败');
    } finally {
      deleting.value = false;
    }
  }

  onBeforeUnmount(() => {
    cancelPendingRequest();
    destroyPlayer();
  });

  void loadEvents();
</script>

<style lang="less" scoped>
  @import url('./recorder.less');

  /* 旧页 artDialog 的删除确认；不用 Naive Modal，避免关闭动画卡住后残留全屏遮罩 */
  .ace-confirm-mask {
    position: fixed;
    inset: 0;
    z-index: 2000;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgb(0 0 0 / 25%);
  }

  .ace-confirm-dialog {
    width: 420px;
    max-width: 92vw;
    overflow: hidden;
    background: #fff;
    border-radius: 4px;
    box-shadow: 0 8px 30px rgb(0 0 0 / 25%);
  }

  .ace-confirm-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 16px;
    background: #f7f7f7;
    border-bottom: 1px solid #e5e5e5;
  }

  .ace-confirm-icon {
    display: inline-flex;
    flex: 0 0 20px;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    color: #fff;
    font-weight: bold;
    background: #f0a020;
    border-radius: 50%;
  }

  .ace-confirm-title {
    flex: 1;
    color: #333;
    font-weight: bold;
  }

  .ace-confirm-close {
    padding: 0;
    color: #999;
    font-size: 20px;
    line-height: 1;
    background: transparent;
    border: 0;
    cursor: pointer;
  }

  .ace-confirm-content {
    padding: 22px 24px;
    color: #333;
    font-size: 14px;
  }

  .ace-confirm-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    padding: 10px 16px;
    background: #f7f7f7;
    border-top: 1px solid #e5e5e5;
  }

  .ace-confirm-btn {
    min-width: 64px;
    padding: 5px 14px;
    color: #333;
    font-size: 13px;
    background: #fff;
    border: 1px solid #ccc;
    border-radius: 3px;
    cursor: pointer;

    &:hover:not(:disabled) {
      background: #f2f2f2;
    }

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  }

  .ace-confirm-btn-danger {
    color: #fff;
    background: #d9534f;
    border-color: #d43f3a;

    &:hover:not(:disabled) {
      background: #c9302c;
    }
  }

  /* 暗色: 自绘确认框的白底/浅灰条 */
  body.ace-dark .ace-confirm-dialog {
    background: var(--ace-surface);

    .ace-confirm-header,
    .ace-confirm-actions {
      background: var(--ace-head-bg);
    }

    .ace-confirm-actions {
      border-top-color: var(--ace-border);
    }

    .ace-confirm-title,
    .ace-confirm-content {
      color: var(--ace-text);
    }

    .ace-confirm-close {
      color: var(--ace-text-weak);
    }

    .ace-confirm-btn {
      color: var(--ace-text);
      background: transparent;
      border-color: var(--ace-border);

      &:hover:not(:disabled) {
        background: var(--ace-hover);
      }
    }
  }
</style>


