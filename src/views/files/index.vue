<template>
  <div class="files-page">
    <div class="page-header">
      <h1>
        Files
        <small>
          <i class="ace-icon">&#187;&#187;</i>
          List
        </small>
      </h1>
    </div>

    <div class="files-row">
      <!-- 左: 目录树（旧页是 ztree 静态假数据，没有后端） -->
      <div class="files-col files-col--left">
        <div class="widget-box">
          <div class="widget-header">
            <h4 class="widget-title">[{{ username }}]'s directories</h4>
          </div>
          <div class="widget-body">
            <div class="widget-main">
              <n-tree
                block-line
                :data="treeData"
                :default-expanded-keys="['pictures']"
                :default-selected-keys="['pictures']"
                selectable
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 右: 静态内容演示 -->
      <div class="files-col files-col--right">
        <div class="widget-box">
          <div class="widget-header">
            <h4 class="widget-title">contents</h4>
          </div>
          <div class="widget-body">
            <div class="widget-main">
              <div class="contents-row">
                <div class="contents-col">
                  <ul>
                    <li>Unordered List Item</li>
                    <li><small>List Item in small tag</small></li>
                    <li><b>List Item in bold tag</b></li>
                    <li><i>List Item in italics tag</i></li>
                    <li>
                      <ul class="list-unstyled">
                        <li><i class="caret-right">›</i> Nested List Item</li>
                        <li><i class="caret-right">›</i> Nested List Item</li>
                        <li><i class="caret-right">›</i> Nested List Item</li>
                      </ul>
                    </li>
                    <li>Unordered List Item which is a longer item and may break into more lines.</li>
                    <li><strong>List Item in strong tag</strong></li>
                    <li><em>List Item in emphasis tag</em></li>
                  </ul>
                </div>

                <div class="contents-col">
                  <ol>
                    <li>Ordered List Item</li>
                    <li class="text-primary">.text-primary Ordered List Item</li>
                    <li class="text-danger">.text-danger Ordered List Item</li>
                    <li class="text-success"><b>.text-success</b> Ordered List Item</li>
                    <li class="text-warning">.text-warning Ordered List Item</li>
                    <li class="text-muted">.text-muted Ordered List Item</li>
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed } from 'vue';
  import { useUserStore } from '@/store/modules/user';

  const userStore = useUserStore();
  // 旧页标题是 [(${currentUser.username})]'s directories
  const username = computed(() => userStore.getUserInfo?.username || '');

  interface TreeNode {
    key: string;
    label: string;
    children?: TreeNode[];
    // n-tree 的 TreeOption 要求可索引
    [key: string]: unknown;
  }

  const files = (ext: string, prefix: string, count: number): TreeNode[] =>
    Array.from({ length: count }, (_, i) => ({
      key: `${prefix}${i + 1}`,
      label: `${prefix}${i + 1}.${ext}`,
    }));

  // 照旧 files.html 里 initiateDemoData() 的 tree_data_2，原样搬过来
  const treeData: TreeNode[] = [
    {
      key: 'pictures',
      label: 'Pictures',
      children: [
        {
          key: 'wallpapers',
          label: 'Wallpapers',
          children: files('jpg', 'wallpaper', 4),
        },
        {
          key: 'camera',
          label: 'Camera',
          children: files('jpg', 'photo', 6),
        },
      ],
    },
    { key: 'music', label: 'Music', children: files('ogg', 'song', 5) },
    { key: 'video', label: 'Video', children: files('avi', 'movie', 5) },
    {
      key: 'documents',
      label: 'Documents',
      children: [
        { key: 'document1', label: 'document1.pdf' },
        { key: 'document2', label: 'document2.doc' },
        { key: 'document3', label: 'document3.doc' },
        { key: 'document4', label: 'document4.pdf' },
        { key: 'document5', label: 'document5.doc' },
      ],
    },
    { key: 'backup', label: 'Backup', children: files('zip', 'backup', 4) },
    { key: 'readme', label: 'ReadMe.txt' },
    { key: 'manual', label: 'Manual.html' },
  ];
</script>

<style lang="less" scoped>
  /* 照旧 Ace 的 page-header + widget-box 卡片 */
  .files-page {
    .page-header {
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e3e9ee;

      h1 {
        margin: 0;
        font-size: 26px;
        font-weight: 400;
        color: #438eb9;

        small {
          margin-left: 6px;
          font-size: 15px;
          color: #808695;
        }

        .ace-icon {
          margin-right: 4px;
          font-style: normal;
          color: #808695;
        }
      }
    }

    .files-row {
      display: flex;
      margin: 0 -15px;
    }

    .files-col {
      padding: 0 15px;

      &--left {
        width: 16.6667%;
      }

      &--right {
        width: 83.3333%;
      }
    }

    .widget-box {
      background: #fff;
      border: 1px solid #ccc;
      border-radius: 4px;
      box-shadow: 0 1px 1px rgb(0 0 0 / 4%);
    }

    .widget-header {
      padding: 9px 12px;
      background: #f7f7f7;
      border-bottom: 1px solid #ddd;
      border-radius: 3px 3px 0 0;
    }

    .widget-title {
      margin: 0;
      font-size: 14px;
      font-weight: 400;
      color: #669fc7;
    }

    .widget-main {
      padding: 10px 12px;
    }

    .contents-row {
      display: flex;
      margin: 0 -15px;
    }

    .contents-col {
      width: 50%;
      padding: 0 15px;
      font-size: 14px;
      color: #333;

      ul,
      ol {
        margin: 0;
        padding-left: 22px;
      }

      li {
        margin: 4px 0;
        line-height: 1.6;
      }

      .list-unstyled {
        padding-left: 4px;
        list-style: none;
      }

      .caret-right {
        margin-right: 4px;
        font-style: normal;
        color: #428bca;
      }

      .text-primary {
        color: #428bca;
      }

      .text-danger {
        color: #d9534f;
      }

      .text-success {
        color: #5cb85c;
      }

      .text-warning {
        color: #f0ad4e;
      }

      .text-muted {
        color: #999;
      }
    }

    /* 暗色: 卡片/表头/正文都是硬编码的 light 配色 */
    body.ace-dark & {
      .page-header {
        border-bottom-color: var(--ace-border);

        h1 small,
        h1 .ace-icon {
          color: var(--ace-text-weak);
        }
      }

      .widget-box {
        background: var(--ace-surface);
        border-color: var(--ace-border);
      }

      .widget-header {
        background: var(--ace-head-bg);
        border-bottom-color: var(--ace-border);
      }

      .contents-col {
        color: var(--ace-text);

        .text-muted {
          color: var(--ace-text-weak);
        }
      }
    }
  }
</style>
