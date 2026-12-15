<template>
  <!-- 旧页 ace/modules/notifications/ssePolling.html：
       关闭按钮 + <strong><h3 id="message">，历史消息走 /serverSentMessage，
       之后用 EventSource 订阅 /connect/{userId} -->
  <div class="ace-notifications">
    <div class="page-header">
      <h1>实时推送消息</h1>
    </div>

    <div class="row">
      <div class="col-xs-12">
        <button type="button" class="btn btn-bold btn-danger" @click="close">关闭连接</button>
        <br />
        <strong>
          <h3 id="message">
            <template v-for="(line, index) in lines" :key="index">
              {{ line }}<br />
            </template>
          </h3>
        </strong>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { onBeforeUnmount, onMounted, ref } from 'vue';
  import { useUserStore } from '@/store/modules/user';
  import { closeSseConnection, fetchSseHistory, sseConnectUrl } from '@/api/notifications';

  defineOptions({ name: 'NotificationsSse' });

  const userStore = useUserStore();
  const userId = String(userStore.getUserInfo?.userId ?? '');

  const lines = ref<string[]>([]);

  let source: EventSource | null = null;
  let closed = false;

  /** 对应旧页 setMessageInnerHTML：每次追加一行，<br/> 由模板渲染 */
  function append(line: string): void {
    lines.value.push(line);
  }

  function connect(): void {
    if (!window.EventSource) {
      append('你的浏览器不支持SSE');
      return;
    }

    append('连接用户=' + userId);
    source = new EventSource(sseConnectUrl(userId));

    // 旧页的 open / message / error 三个监听一一对应
    source.addEventListener('open', () => {
      append('建立连接......');
    });

    source.addEventListener('message', (event: MessageEvent) => {
      append(String(event.data ?? ''));
    });

    source.addEventListener('error', () => {
      if (!source) return;
      if (source.readyState === EventSource.CLOSED) {
        append('连接关闭');
      } else {
        // 旧页这里只 console.log，EventSource 会自动重连
        console.warn('[notifications] sse error, readyState =', source.readyState);
      }
    });
  }

  /** 旧页在 ready 时先拉一次未接收消息，服务端取完即删 */
  async function loadHistory(): Promise<void> {
    try {
      const history = await fetchSseHistory(userId);
      history.forEach((message) => append(message));
    } catch (error) {
      console.error('[notifications] load sse history failed:', error);
    }
  }

  /** 旧页 closeSse()：关客户端连接 + 通知服务端移除 SseEmitter */
  function close(): void {
    if (closed) return;
    closed = true;
    source?.close();
    source = null;
    if (userId) void closeSseConnection(userId).catch(() => undefined);
  }

  /** 页面卸载时静默清理，避免服务端残留连接（旧页挂在 window.onbeforeunload 上） */
  function closeQuietly(): void {
    if (closed) return;
    closed = true;
    source?.close();
    source = null;
    if (userId) void closeSseConnection(userId).catch(() => undefined);
  }

  onMounted(() => {
    connect();
    void loadHistory();
    window.addEventListener('beforeunload', closeQuietly);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', closeQuietly);
    closeQuietly();
  });
</script>

<style lang="less" scoped>
  @import url('./notifications.less');
</style>
