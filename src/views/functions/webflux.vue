<template>
  <!-- 旧页 ace/modules/functions/webflux.html：page-header + 32px 正文标题 +
       <p id="typing-text">，body onload 里用 EventSource 逐字符追加 -->
  <div class="functions-page">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)">WebFlux Typing Effect</a>
      </h1>
    </div>

    <div class="row">
      <div class="col-xs-12">
        <h1 class="content-title">响应式打字效果</h1>
        <p id="typing-text">{{ text }}</p>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { onBeforeUnmount, onMounted, ref } from 'vue';
  import { TYPING_SSE_URL } from '@/api/functions';

  defineOptions({ name: 'FunctionsWebflux' });

  const text = ref('');

  let source: EventSource | null = null;

  /**
   * 旧页 startTyping()：new EventSource('/rest/webflux/typing')，
   * onmessage 直接 innerHTML += event.data（服务端每 300ms 推一个字符）。
   */
  function startTyping(): void {
    source = new EventSource(TYPING_SSE_URL);
    source.onmessage = (event: MessageEvent) => {
      text.value += String(event.data ?? '');
    };
    source.onerror = () => {
      source?.close();
      source = null;
    };
  }

  onMounted(() => {
    startTyping();
  });

  onBeforeUnmount(() => {
    source?.close();
    source = null;
  });
</script>

<style lang="less" scoped>
  @import url('./functions.less');

  .functions-page {
    .row {
      margin: 0 -12px;
    }

    .col-xs-12 {
      padding: 0 12px;
    }
  }
</style>
