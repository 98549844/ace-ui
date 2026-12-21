<template>
  <!-- 旧页 ace/modules/permissions/permissions.html 正文只有一个 <h1>permissions</h1>，其余为空 -->
  <div class="ace-permissions">
    <h1>permissions</h1>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'PermissionsPage' });
</script>

<style lang="less" scoped>
  /* 旧页 .page-content h1 的 computed style */
  .ace-permissions {
    h1 {
      margin: 20px 0 10px;
      font-family: 'Open Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif;
      font-size: 32px;
      font-weight: 400;
      line-height: 35.2px;
      color: #393939;
    }

    /* 暗色: 标题深灰在深色底上不可读 */
    body.ace-dark & {
      h1 {
        color: var(--ace-text);
      }
    }
  }
</style>
