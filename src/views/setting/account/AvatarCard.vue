<template>
  <div class="avatar-card">
    <!-- 旧站 users/profile 左侧头像卡：profile-picture 白框 + ace-thumbnails 内框 + 蓝色姓名绶带 -->
    <div class="profile-picture">
      <div class="ace-thumbnail">
        <img :src="avatarSrc" :alt="displayName" @click="pickFile" @error="broken = true" />
        <div class="tools">
          <a href="javascript:void(0);" title="向左旋转" @click="rotate('left')">
            <i class="ace-fa">&#xf0e2;</i>
          </a>
          <a href="javascript:void(0);" title="向右旋转" @click="rotate('right')">
            <i class="ace-fa">&#xf01e;</i>
          </a>
          <a href="javascript:void(0);" title="上传新头像" @click="pickFile">
            <i class="ace-fa">&#xf0ee;</i>
          </a>
        </div>
      </div>
    </div>
    <div class="avatar-ribbon">
      <i class="ace-fa dot">&#xf111;</i>
      <span class="name">{{ displayName }}</span>
    </div>
    <input
      ref="fileInput"
      type="file"
      accept=".jpg,.gif,.png,.jpeg"
      style="display: none"
      @change="onFileChange"
    />
  </div>
</template>

<script lang="ts" setup>
  import { computed, ref } from 'vue';
  import { useMessage } from 'naive-ui';
  import { useUserStore } from '@/store/modules/user';
  // 默认头像与旧站一致：后端 static/assets/images/avatars/user.jpg（public 下是同一份文件）
  const defaultAvatar = '/assets/images/avatars/user.jpg';

  const message = useMessage();
  const userStore = useUserStore();

  const fileInput = ref<HTMLInputElement | null>(null);
  const uploading = ref(false);
  const rotating = ref(false);
  const broken = ref(false);

  const avatarSrc = computed(() => {
    if (broken.value) return defaultAvatar;
    return userStore.getAvatar || defaultAvatar;
  });
  const displayName = computed(
    () => userStore.getNickname || userStore.getUserInfo?.username || userStore.getUserInfo?.userAccount || '',
  );

  function pickFile() {
    if (uploading.value || rotating.value) return;
    fileInput.value?.click();
  }

  /**
   * 旧站头像旋转: GET /ace/users/avatar/rotate/{left|right}/{avatarFileName}，
   * 后端会把原图、avatar、icon 三份一起转 90° 并换新文件名，转完再拉一次 admin_info。
   */
  async function rotate(direction: 'left' | 'right') {
    if (uploading.value || rotating.value) return;
    // avatar 是 /ace/users/avatar/get/garlam-icon-xxx.jpg，先取文件名再拆账号和 uuid
    const fileName = (userStore.getAvatar || '').split('/').pop() || '';
    const match = /^(.*)-(?:icon|avatar)-([0-9a-f]{6,})/i.exec(fileName);
    if (!match) {
      message.warning('还没有上传头像，无法旋转');
      return;
    }
    const avatarFileName = `${match[1]}-avatar-${match[2]}`;
    rotating.value = true;
    try {
      const response = await fetch(`/ace/users/avatar/rotate/${direction}/${avatarFileName}`, {
        headers: { satoken: userStore.getToken },
        credentials: 'same-origin',
      });
      if (!response.ok) throw new Error(`rotate -> HTTP ${response.status}`);
      await refreshUserAvatar();
      broken.value = false;
    } catch {
      message.error('头像旋转失败');
    } finally {
      rotating.value = false;
    }
  }

  async function onFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      message.error('只能上传图片文件');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      message.error('图片不能超过 5MB');
      return;
    }

    const formData = new FormData();
    formData.append('files', file);
    uploading.value = true;
    try {
      const response = await fetch('/ace/users/avatar/uploads.html', {
        method: 'POST',
        headers: { satoken: userStore.getToken },
        credentials: 'same-origin',
        body: formData,
      });
      if (!response.ok) throw new Error(`upload -> HTTP ${response.status}`);
      await refreshUserAvatar();
      broken.value = false;
      message.success('头像已更新');
    } catch {
      message.error('头像上传失败');
    } finally {
      uploading.value = false;
    }
  }

  /** getInfo() 会被浏览器缓存住旧 avatar，这里 no-store 直取 admin_info */
  async function refreshUserAvatar() {
    const response = await fetch(`/naive/admin_info?t=${Date.now()}`, {
      headers: { satoken: userStore.getToken },
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`admin_info -> HTTP ${response.status}`);
    const payload = await response.json();
    const data = payload?.data;
    if (!data) throw new Error('admin_info empty');
    userStore.setUserInfo(data);
    userStore.setAvatar(data.avatar || '');
  }
</script>

<style lang="less" scoped>
  .avatar-card {
    padding: 4px 0 14px;
    text-align: center;
  }

  /* 旧站 .profile-picture：1px #CCC 外框 + 4px 白色卡纸 + 淡阴影 */
  .profile-picture {
    display: inline-block;
    max-width: 100%;
    padding: 4px;
    background-color: #fff;
    border: 1px solid #ccc;
    box-sizing: border-box;
    box-shadow: 1px 1px 1px rgb(0 0 0 / 15%);
  }

  /* 旧站 .ace-thumbnails > li：1px #CCC + 3px 内边距，悬停浮出半透明工具条 */
  .ace-thumbnail {
    position: relative;
    overflow: hidden;
    max-width: 100%;
    padding: 3px;
    border: 1px solid #ccc;
    background: #fff;

    img {
      display: block;
      width: 200px;
      max-width: 100%;
      height: auto;
      aspect-ratio: 1 / 1;
      object-fit: cover;
      cursor: pointer;
    }

    .tools {
      position: absolute;
      right: 3px;
      bottom: -30px;
      left: 3px;
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: rgb(0 0 0 / 55%);
      transition: all 0.2s ease;

      a {
        display: inline-block;
        padding: 0 4px;
        color: #fff;
        font-size: 18px;
        line-height: 28px;

        &:hover {
          color: #c9e2ea;
        }
      }
    }

    &:hover .tools {
      bottom: 3px;
    }
  }

  /* 旧站 .label.label-info.label-xlg.arrowed-in.arrowed-in-right，宽 80%，两端内凹箭头 */
  .avatar-ribbon {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 80%;
    height: 28px;
    margin: 4px auto 0;
    padding: 0.3em 0.7em 0.4em;
    background-color: #3a87ad;
    color: #fff;
    font-size: 14px;
    line-height: 1.3;
    box-sizing: border-box;

    &::before,
    &::after {
      content: '';
      position: absolute;
      top: 0;
      z-index: -1;
      border: solid transparent;
      border-width: 14px 7px;
    }

    /* arrowed-in */
    &::before {
      left: -7px;
      border-color: #3a87ad #3a87ad #3a87ad transparent;
    }

    /* arrowed-in-right */
    &::after {
      right: -7px;
      border-color: #3a87ad transparent #3a87ad #3a87ad;
    }

    .dot {
      margin-right: 4px;
      color: #87b87f;
      font-size: 12px;
    }

    .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
</style>
