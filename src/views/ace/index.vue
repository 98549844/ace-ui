<template>
  <div class="ace-page">
    <n-card :bordered="false" class="ace-card">
      <div class="page-header">
        <h1>
          Index
          <small>
            <i class="fa-angle-double-right ace-icon">››</i>
            overview &amp; stats
          </small>
        </h1>
      </div>

      <h3 class="text-info">
        <router-link to="/introduction">My introduction</router-link>
      </h3>

      <h3 class="text-info">
        <router-link to="/features">更多Ace Application介绍</router-link>
      </h3>

      <div class="table-wrap">
        <table class="ace-table">
          <thead>
          <tr>
            <th>Domain</th>
            <th>Technical Knowledge and Skill Set</th>
          </tr>
          </thead>
          <tbody>
          <tr v-for="row in skills" :key="row.domain">
            <td>{{ row.domain }}</td>
            <td>{{ row.skills }}</td>
          </tr>
          </tbody>
        </table>
      </div>

      <!-- 旧页: currentUser.roleGroup 含 ADMIN 才显示简历下载 -->
      <label v-if="userStore.isAdmin" class="resume">
        <a href="/naive/resume">download my resume</a>
      </label>
    </n-card>
  </div>
</template>

<script lang="ts" setup>
import {useUserStore} from '@/store/modules/user';

const userStore = useUserStore();

// 内容照抄旧页 ace/index.html 的技能表
const skills = [
  {domain: 'Language', skills: 'Java | Javascript | Html | CSS'},
  {
    domain: 'Familiar framework',
    skills: 'SpringFramework | Springboot | JPA (Hibernate) | Mybatis | Junit',
  },
  {domain: 'Render engineer', skills: 'Thymeleaf | Jsp | Jsf'},
  {domain: 'Database', skills: 'Oracle pl/sql | Mysql | Sql Server | MongoDB'},
  {domain: 'Front-end', skills: 'JQuery | Ajax | Vue'},
  {domain: 'Middleware', skills: 'Redis | Kafka | RabbitMQ'},
  {domain: 'Source control', skills: 'Git | Svn'},
  {domain: 'Build tools', skills: 'Maven | Gradle'},
  {domain: 'DevOps', skills: 'Docker'},
  {domain: 'Other', skills: 'Xml | RestfulApi | Jstl | Json | Websocket | Ccna'},
  {domain: 'Web container', skills: 'Tomcat | Jboss | Nginx | Undertow'},
  {domain: 'Development tools', skills: 'JetBrains intellij | Eclipse'},
];
</script>

<style lang="less" scoped>
@import url('@/views/ace/ace-page.less');
</style>
