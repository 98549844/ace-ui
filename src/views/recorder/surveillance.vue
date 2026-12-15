<template>
  <!-- 旧页 ace/modules/rrweb/surveillance.html：帐号 / 用户名 / 记录(开关)，自己那行不显示开关 -->
  <div class="ace-recorder">
    <div class="page-header">
      <h1>Surveillance List</h1>
    </div>

    <div class="row">
      <div class="col-xs-12">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>帐号</th>
                <th>用户名</th>
                <th>
                  <i class="ace-fa">&#xf008;</i>
                  记录
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in users" :key="user.userId">
                <td>{{ user.userAccount }}</td>
                <td>{{ user.username }}</td>
                <td>
                  <span :id="`record-${user.userId}`">
                    <strong :class="user.record ? 'green' : 'red'">{{ user.record ? '开启' : '关闭' }}</strong>
                  </span>
                  <span
                    v-if="user.userId !== currentUserId"
                    class="ace-switch"
                    :class="{ off: !user.record, pending: pendingIds.includes(user.userId) }"
                    role="switch"
                    :aria-checked="user.record"
                    :aria-busy="pendingIds.includes(user.userId)"
                    @click="onToggle(user)"
                  >
                    <span class="switch-yes">YES</span>
                    <span class="switch-no">NO</span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';
  import { useMessage } from 'naive-ui';
  import { useUserStore } from '@/store/modules/user';
  import { getSurveillanceUsers, toggleUserRecord, type SurveillanceUser } from '@/api/recorder';

  defineOptions({ name: 'RecorderSurveillance' });

  const message = useMessage();
  const userStore = useUserStore();
  const users = ref<SurveillanceUser[]>([]);
  const pendingIds = ref<number[]>([]);
  const currentUserId = computed(() => Number(userStore.getUserInfo?.userId || 0));

  async function loadUsers() {
    try {
      users.value = await getSurveillanceUsers();
    } catch {
      message.error('加载被记录者列表失败');
    }
  }

  /** 旧页点开关 -> GET /rest/rrweb/updateIsRecord -> 用返回的布尔值更新这一行 */
  async function onToggle(user: SurveillanceUser) {
    if (pendingIds.value.includes(user.userId)) return;
    pendingIds.value = [...pendingIds.value, user.userId];
    try {
      const record = await toggleUserRecord(user.userId);
      user.record = record;
    } catch {
      message.error('切换记录状态失败');
    } finally {
      pendingIds.value = pendingIds.value.filter((id) => id !== user.userId);
    }
  }

  onMounted(loadUsers);
</script>

<style lang="less" scoped>
  @import url('./recorder.less');
</style>
