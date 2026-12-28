<template>
  <n-grid cols="2 s:2 m:2 l:3 xl:3 2xl:3" responsive="screen">
    <n-grid-item>
      <n-form :label-width="80" :model="formValue" :rules="rules" ref="formRef">
        <n-form-item label="昵称" path="name">
          <n-input v-model:value="formValue.name" placeholder="请输入昵称" />
        </n-form-item>

        <n-form-item label="邮箱" path="email">
          <n-input placeholder="请输入邮箱" v-model:value="formValue.email" />
        </n-form-item>

        <n-form-item label="联系电话" path="mobile">
          <n-input placeholder="请输入联系电话" v-model:value="formValue.mobile" />
        </n-form-item>

        <n-form-item label="联系地址" path="address">
          <n-input v-model:value="formValue.address" type="textarea" placeholder="请输入联系地址" />
        </n-form-item>

        <div>
          <n-space>
            <n-button type="primary" @click="formSubmit">更新基本信息</n-button>
          </n-space>
        </div>
      </n-form>
    </n-grid-item>
  </n-grid>
</template>

<script lang="ts" setup>
  import { onMounted, reactive, ref } from 'vue';
  import { useMessage } from 'naive-ui';
  import { useUserStore } from '@/store/modules/user';

  const rules = {
    name: {
      required: true,
      message: '请输入昵称',
      trigger: 'blur',
    },
    email: {
      required: true,
      message: '请输入邮箱',
      trigger: 'blur',
    },
    mobile: {
      required: true,
      message: '请输入联系电话',
      trigger: 'input',
    },
  };
  const formRef: any = ref(null);
  const message = useMessage();
  const userStore = useUserStore();

  const formValue = reactive({
    name: '',
    mobile: '',
    email: '',
    address: '',
  });

  /** users 表里的 username / email / mobile / region 回填到基本设置 */
  function fillForm(info: Record<string, any> | null | undefined) {
    if (!info) return;
    formValue.name = info.username || info.userAccount || '';
    formValue.email = info.email || '';
    formValue.mobile = info.mobile || '';
    formValue.address = info.region || '';
  }

  onMounted(async () => {
    const cached = userStore.getUserInfo;
    fillForm(cached);
    // 本地缓存可能是加字段前登录留下的（没有 mobile），再取一次最新 currentUserInfo
    if (!cached?.mobile) {
      try {
        const response = await fetch(`/api/currentUserInfo?t=${Date.now()}`, {
          headers: { satoken: userStore.getToken },
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!response.ok) return;
        const payload = await response.json();
        if (payload?.data) {
          userStore.setUserInfo(payload.data);
          fillForm(payload.data);
        }
      } catch {
        /* 拉取失败就保留缓存值 */
      }
    }
  });

  function formSubmit() {
    formRef.value.validate((errors) => {
      if (!errors) {
        message.success('验证成功');
      } else {
        message.error('验证失败，请填写完整信息');
      }
    });
  }
</script>
