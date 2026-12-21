<template>
  <div class="elfinder-page">
    <div class="error-well">
      <h1 class="error-title">
        <span class="error-code">
          <n-icon :size="32"><git-network-outline /></n-icon>
          404
        </span>
        Page Not Found
      </h1>

      <hr />

      <h4 class="muted">Exception:</h4>
      <h4 class="muted">Elfinder 页面在原版就没有实现，这里只保留静态占位页。</h4>

      <hr />

      <h3 class="muted working">
        But we are working <span class="wrench">🔧</span> on it!
      </h3>

      <div class="space"></div>

      <div>
        <h4 class="muted">Meanwhile, try one of the following:</h4>
        <ul class="tips">
          <li><i class="tip-arrow">☞</i> Read the faq</li>
          <li><i class="tip-arrow">☞</i> Give us more info on how this specific error occurred!</li>
        </ul>
      </div>

      <hr />

      <div class="error-actions">
        <n-button class="btn-grey" @click="goBack">Go Back</n-button>
        <n-button class="btn-primary" @click="goDashboard">Dashboard</n-button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { useRouter } from 'vue-router';
  import { GitNetworkOutline } from '@vicons/ionicons5';

  const router = useRouter();

  // 旧页是 javascript:history.back() / Dashboard 链接
  const goBack = () => window.history.back();
  const goDashboard = () => router.push('/index');
</script>

<style lang="less" scoped>
  /* 照旧 Ace error.html 的 .error-container > .well 卡片 */
  .elfinder-page {
    .error-well {
      padding: 19px;
      background: #fff;
      border: 1px solid #e3e9ee;
      border-radius: 4px;
      box-shadow: 0 1px 1px rgb(0 0 0 / 4%);
    }

    .error-title {
      margin: 8px 0;
      font-size: 32px;
      font-weight: 300;
      color: #999;

      .error-code {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-right: 10px;
        font-size: 40px;
        color: #428bca;
      }
    }

    .muted {
      margin: 10px 0;
      font-size: 15px;
      font-weight: 300;
      color: #777;
    }

    .working {
      font-size: 19px;
    }

    .wrench {
      font-size: 20px;
    }

    hr {
      margin: 18px 0;
      border: 0;
      border-top: 1px solid #eee;
    }

    .space {
      height: 8px;
    }

    .tips {
      margin: 10px 0 0;
      padding-left: 4px;
      list-style: none;

      li {
        margin-bottom: 8px;
        font-size: 15px;
        color: #777;
      }

      .tip-arrow {
        margin-right: 8px;
        font-style: normal;
        color: #428bca;
      }
    }

    .error-actions {
      display: flex;
      justify-content: center;
      gap: 10px;
      padding-bottom: 10px;

      :deep(.n-button) {
        height: 34px;
        padding: 0 14px;
        border-radius: 4px;
        font-size: 14px;
        font-weight: 400;
      }

      /* naive 把主题变量写在元素 inline style 上, 只能直接压属性 */
      :deep(.btn-grey) {
        background-color: #999 !important;
        border: 1px solid #8c8c8c !important;
        color: #fff !important;
      }

      :deep(.btn-grey:hover) {
        background-color: #8c8c8c !important;
      }

      :deep(.btn-primary) {
        background-color: #428bca !important;
        border: 1px solid #357ebd !important;
        color: #fff !important;
      }

      :deep(.btn-primary:hover) {
        background-color: #357ebd !important;
      }
    }

    /* 暗色: well 卡片与说明文字原本是 light 配色 */
    body.ace-dark & {
      .error-well {
        background: var(--ace-surface);
        border-color: var(--ace-border);
      }

      .error-title,
      .muted,
      .tips li {
        color: var(--ace-text-weak);
      }

      hr {
        border-top-color: var(--ace-border);
      }
    }
  }
</style>
