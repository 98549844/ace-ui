<template>
  <div class="ace-page">
    <n-card :bordered="false" class="ace-card">
      <div class="page-header">
        <h1>
          <a href="#" class="title-link">Features</a>
        </h1>
      </div>

      <h2 class="features-title">Ace Application 技朮栈和功能介绍</h2>

      <div class="table-wrap">
        <table class="ace-table stack-table">
          <thead>
            <tr>
              <th class="col-key">⚙</th>
              <th>Stack | 技朮栈</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>前端</td>
              <td class="hidden-480">
                <a href="https://www.thymeleaf.org/" target="_blank">Thymeleaf</a>
                | Html | CSS | Javascript |
                <a href="https://jquery.com/" target="_blank">JQuery</a>
                | Ajax
              </td>
            </tr>
            <tr>
              <td>后端</td>
              <td class="hidden-480">
                Java |
                <a href="https://spring.io/projects/spring-boot" target="_blank">SpringBoot</a>
                |
                <a href="https://sa-token.cc/" target="_blank">Sa-Token</a>
              </td>
            </tr>
            <tr>
              <td>数据库</td>
              <td class="hidden-480">
                <a href="https://www.mysql.com/" target="_blank">Mysql</a>
                |
                <a href="https://www.mongodb.com/" target="_blank">MongoDB</a>
              </td>
            </tr>
            <tr>
              <td>中间件</td>
              <td class="hidden-480">
                <a href="https://redis.io/" target="_blank">Redis</a>
                |
                <a href="https://www.rabbitmq.com/" target="_blank">RabbitMQ</a>
                |
                <a href="https://kafka.apache.org/" target="_blank">Kafka</a>
              </td>
            </tr>
            <tr>
              <td>版本管理</td>
              <td class="hidden-480">
                <a href="https://git-scm.com/" target="_blank">Git</a>
                | SVN
              </td>
            </tr>
            <tr>
              <td>DevOps</td>
              <td class="hidden-480">
                <a href="https://www.docker.com/" target="_blank">Docker</a>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="table-wrap">
        <table class="ace-table function-table">
          <thead>
            <tr>
              <th>Component</th>
              <th>Stack | 技朮栈</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in components" :key="item.name">
              <td>
                <span class="comp-icon">{{ item.icon }}</span>
                <router-link :to="item.to" class="comp-name">{{ item.name }}</router-link>
              </td>
              <td class="hidden-480">{{ item.desc }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </n-card>
  </div>
</template>

<script lang="ts" setup>
  // 内容照抄旧页 ace/modules/features/index.html
  // 旧页每个组件名都是超链接, 指向对应功能页; 这里用 router-link 做同站跳转,
  // to 取各自路由模块里真实存在的路径(父路由重定向已确认):
  // /files、/gallery、/media、/users、/reports、/notifications→polling、/websocket、/recorder→playback
  const components = [
    {
      icon: '📂',
      name: 'Files 开发中',
      to: '/files',
      desc: '1. 树状文件列表 2. 文件上传 3. 文件下载 4. 文件分享 5. 文件搜索 6.文件预览',
    },
    {
      icon: '🖼',
      name: '相册 | Gallery',
      to: '/gallery',
      desc: '1. 相册列表 2. 相册上传 3. 相册下载 4. 相册预览',
    },
    {
      icon: '🎥',
      name: '影片 | Media',
      to: '/media',
      desc: '1. 影片列表 2. 影片上传 3. 影片下载 4. 影片切片缓存',
    },
    {
      icon: '👥',
      name: '用户管理',
      to: '/users',
      desc: '1. 用户列表 2. 权限控制 3. 角色列表 4. 权限列表 5. 菜单管理(未完成开发)',
    },
    {
      icon: '🐞',
      name: 'bug reports 开发中',
      to: '/reports',
      desc: '1. 报告列表 2. 新增报告 3. 编辑/更新报告 4. 删除报告',
    },
    {
      icon: '✉',
      name: 'Notifications | SSM',
      to: '/notifications',
      desc: '1. 定时推送消息 2. 实时推送消息',
    },
    { icon: '💬', name: 'WebSocket 开发中', to: '/websocket', desc: '1. IM 即时通讯' },
    { icon: '📷', name: 'Web Record', to: '/recorder/playback', desc: '1. 播放使用者页面活动' },
  ];
</script>

<style lang="less" scoped>
  @import url('@/views/ace/ace-page.less');

  .ace-page {
    .title-link {
      color: #438eb9;
    }

    .features-title {
      margin: 4px 0 16px;
      font-size: 22px;
      font-weight: 400;
      color: #3f4a56;
    }

    .col-key {
      width: 60px;
      text-align: center;
    }

    /* 第一列是分类名(两三个字), 不让它被挤成竖排 */
    .stack-table td:first-child {
      width: 90px;
      white-space: nowrap;
    }

    .ace-table a {
      color: #428bca;

      &:hover {
        text-decoration: underline;
      }
    }

    .comp-icon {
      margin-right: 8px;
    }

    .comp-name {
      color: #428bca;
    }

    .function-table {
      margin-top: 20px;
    }
  }
</style>
