<template>
  <div class="ace-page">
    <n-card :bordered="false" class="ace-card">
      <div class="page-header">
        <h1>
          <a href="#" class="title-link">INTRODUCTION</a>
          <small>
            <i class="ace-icon">››</i>
          </small>
        </h1>
      </div>

      <h1 class="intro-title">Introduction</h1>

      <h3 class="intro-text">
        I am a professional proficient in Java web application development, with 13 years’
        experience application and infrastructure. Proficient in JSP, Thymeleaf, and JavaBeans.
      </h3>
      <h3 class="intro-text">
        Proficient in frameworks such as SpringBoot and Springframework, able to design
        multi-layered architecture applications.
      </h3>
      <h3 class="intro-text">
        Front end technologies include HTML, CSS, and JavaScript. In short, I am a comprehensive
        and experienced Java Web developer. Thank you!
      </h3>

      <br />
      <h3 class="text-info">
        <router-link to="/index">More about my technical stack</router-link>
      </h3>

      <!-- 旧页: currentUser.roleGroup 含 ADMIN 才显示简历下载 -->
      <h4 v-if="userStore.isAdmin" class="resume">
        <a href="/naive/resume">download my resume</a>
      </h4>
    </n-card>
  </div>
</template>

<script lang="ts" setup>
  import { useUserStore } from '@/store/modules/user';

  const userStore = useUserStore();
</script>

<style lang="less" scoped>
  @import url('@/views/ace/ace-page.less');

  .ace-page {
    .title-link {
      color: #438eb9;
    }

    .intro-title {
      margin: 4px 0 12px;
      font-size: 24px;
      font-weight: 400;
      color: #438eb9;
    }

    .intro-text {
      margin: 12px 0;
      font-size: 18px;
      font-weight: 400;
      line-height: 1.6;
      color: #3f4a56;
    }

    .resume a {
      color: #428bca;
      font-size: 14px;
    }

    /* 暗色: 正文深灰换成变量, 否则在深色卡片上几乎不可读 */
    body.ace-dark & {
      .intro-text {
        color: var(--ace-text);
      }
    }
  }
</style>
