<template>
  <!-- 旧页 ace/modules/notifications/polling.html：page-header + <strong><h3 id="data">，
       脚本每收到一条就 append(data + '<br/>')，然后立刻发起下一次轮询 -->
  <div class="ace-notifications">
    <div class="page-header">
      <h1>定时推送消息</h1>
    </div>

    <div class="row">
      <div class="col-xs-12">
        <strong>
          <h3 id="data">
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
  import { fetchPollingMessage } from '@/api/notifications';

  defineOptions({ name: 'NotificationsPolling' });

  const lines = ref<string[]>([]);

  let stopped = false;
  let controller: AbortController | null = null;

  /**
   * 旧页是「成功回调里再调自己」的串行轮询：一次请求返回后才发下一次，
   * 所以页面上的行是严格按返回顺序追加的。这里保持同样的串行语义。
   * 旧页出错就停止轮询，这里也停止，避免后端挂掉时刷屏。
   */
  async function poll(): Promise<void> {
    if (stopped) return;
    controller = new AbortController();
    try {
      const message = await fetchPollingMessage(controller.signal);
      if (stopped) return;
      if (message) lines.value.push(message);
      void poll();
    } catch (error) {
      if (stopped) return;
      console.error('[notifications] polling stopped:', error);
    }
  }

  onMounted(() => {
    void poll();
  });

  onBeforeUnmount(() => {
    stopped = true;
    controller?.abort();
  });
</script>

<style lang="less" scoped>
  @import url('./notifications.less');
</style>
