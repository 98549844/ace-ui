<template>
  <!-- 旧页 ace/modules/functions/ratelimiter.html：page-header + 32px 标题 +
       发送请求按钮 + #alertPlaceholder。旧脚本给按钮绑了 100 个 click，
       点一次会并发打 100 次 /rest/rateLimiter/tryAcquire，用来触发限流 -->
  <div class="functions-page">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)">Rate Limiter</a>
      </h1>
    </div>

    <div class="row">
      <div class="col-xs-12">
        <h1 class="content-title">API 限流器 - 多人同时发送请求, 触发限流器</h1>
        <button id="rateLimiterButton" type="button" class="btn btn-primary" @click="sendRequests">
          发送请求
        </button>
        <div id="alertPlaceholder">
          <div v-for="(line, index) in lines" :key="index">{{ line }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';
  import { tryAcquire } from '@/api/functions';

  defineOptions({ name: 'FunctionsRateLimiter' });

  /** 旧页循环 100 次绑定 click，等价于一次点击发 100 个并发请求 */
  const REQUESTS_PER_CLICK = 100;

  const lines = ref<string[]>([]);

  /**
   * 旧页 showAlert()：把 `${message.message} || ${message.data}` 追加成一行，
   * 成功和限流拒绝都会走 success 回调（HTTP 状态都是 200）。
   */
  function appendResult(message: string, data: unknown): void {
    lines.value.push(`${message} || ${data}`);
  }

  function sendOne(): void {
    void tryAcquire()
      .then((result) => appendResult(result.message, result.data))
      .catch((error: unknown) => appendResult(String(error), undefined));
  }

  function sendRequests(): void {
    for (let i = 0; i < REQUESTS_PER_CLICK; i++) {
      sendOne();
    }
  }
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

    /* 旧页 alertPlaceholder 是紧贴按钮的块级 div，每行没有额外样式 */
    #alertPlaceholder {
      display: block;
      font-size: 13px;
      line-height: 19.5px;
      color: #393939;
    }
  }
</style>
