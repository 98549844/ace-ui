<template>
  <!-- 旧页 ace/modules/pdf/index.html 只有一个 page-header，正文 col-xs-12 里是空的 -->
  <div class="ace-pdf">
    <div class="page-header">
      <h1>
        <a href="javascript:void(0)">PDF tools</a>
      </h1>
    </div>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'PdfPage' });
</script>

<style lang="less" scoped>
  /* 数值取自旧页 http://localhost:8088/ace/pdf.html 的 computed style */
  .ace-pdf {
    .page-header {
      margin-bottom: 12px;
      padding-bottom: 16px;
      border-bottom: 1px dotted #e2e2e2;

      h1 {
        margin: 0 8px;
        font-size: 24px;
        font-weight: 100;
        line-height: 26.4px;
        color: #2679b5;

        a {
          font-size: 24px;
          font-weight: 100;
          color: #337ab7;
          text-decoration: none;
        }
      }
    }

    /* 暗色: 分割线原本是浅灰 */
    body.ace-dark & {
      .page-header {
        border-bottom-color: var(--ace-border);
      }
    }
  }
</style>
