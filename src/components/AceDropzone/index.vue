<template>
  <!--
    旧站 Dropzone 的拖拽上传区（gallery / media 两页原先各写一份，模板和样式逐字相同）。
    行为全部透传给 n-upload：multiple / accept / max-file-size / custom-request / v-model:file-list
    都在使用方传进来，这里只负责那副 Bootstrap3 的“大灰框”外观。
  -->
  <n-upload v-bind="$attrs" class="ace-dropzone">
    <n-upload-dragger>
      <div class="dz-message">
        <span class="dz-drop">
          <n-icon :size="36" color="#dd5a43"><i class="ace-fa">&#xf0da;</i></n-icon>
          {{ title }}
        </span>
        to upload
        <span class="dz-hint">(or click)</span>
        <br />
        <n-icon class="dz-cloud" :size="72" color="#478fca"><i class="ace-fa">&#xf0ee;</i></n-icon>
      </div>
    </n-upload-dragger>
  </n-upload>
</template>

<script lang="ts" setup>
  import { NIcon, NUpload, NUploadDragger } from 'naive-ui';

  defineOptions({ name: 'AceDropzone', inheritAttrs: true });

  withDefaults(defineProps<{ title?: string }>(), { title: 'Drop files' });
</script>

<style lang="less" scoped>
  .ace-dropzone {
    display: block;

    /* 旧页 .well 的 margin: 0 0 20px */
    margin-bottom: 20px;

    :deep(.n-upload-trigger) {
      display: block;
    }

    /* 旧页 .dropzone.well：20px 内边距、#f5f5f5 底、1px #e3e3e3 实线、10px 圆角、最小 150px */
    :deep(.n-upload-dragger) {
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      min-height: 150px;
      padding: 20px;
      background-color: #f5f5f5;
      border: 1px solid #e3e3e3;
      border-radius: 10px;
    }
  }

  /* 旧页 .dz-message 实测：24px/#393939、行高 32px */
  .dz-message {
    font-size: 24px;
    line-height: 32px;
    color: #393939;
    text-align: center;

    .dz-drop {
      font-size: 36px;
      font-weight: 700;
      color: #555;
    }

    .dz-hint {
      font-size: 19.2px;
      color: #777;
    }

    .dz-cloud {
      margin-top: 4px;
    }
  }

  :global(body.ace-dark) .ace-dropzone {
    :deep(.n-upload-dragger) {
      background-color: var(--ace-head-bg);
      border-color: var(--ace-border);
    }
  }

  :global(body.ace-dark) .dz-message {
    color: var(--ace-text);

    .dz-drop,
    .dz-hint {
      color: var(--ace-text-weak);
    }
  }
</style>
