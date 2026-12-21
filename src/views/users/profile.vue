<template>
  <!-- 旧页 ace/modules/users/profile.html：
       左栏头像（上传/左右旋转）+ 角色带 + 关注统计，右栏统计按钮 + 资料条纹表 + Recent Activities。
       数据走 /naive/users/profile/{userId}，头像写操作同一出口，图片二进制仍取 /ace/users/avatar/get/* -->
  <n-config-provider :theme-overrides="aceDialogTheme">
    <div class="ace-profile">
      <div class="page-header">
        <h1>
          Profile:
          <small>
            <strong>[{{ user?.username || '' }}]</strong>
          </small>
        </h1>
      </div>

      <n-spin :show="loading">
        <template v-if="profile">
          <div class="profile-top">
            <!-- 旧页 pull-left alert alert-success：角色列表 + 关闭按钮 -->
            <div v-if="showRoles" class="roles-alert">
              <button type="button" class="close" @click="showRoles = false">
                <i class="ace-fa">&#xf00d;</i>
              </button>
              <i class="ace-fa umbrella">&#xf0e9;</i>
              Roles:
              <span v-for="r in profile.roles" :key="r.roleId">{{ r.roleName }} | </span>
            </div>

            <!-- 旧页 pull-right 的 Choose profile 1/2/3（三个变体里只有 1 有内容，保留成视觉开关） -->
            <div class="profile-chooser">
              <span class="chooser-label">Choose profile: &nbsp;</span>
              <div class="btn-group">
                <label
                  v-for="n in 3"
                  :key="n"
                  class="btn btn-sm btn-yellow"
                  :class="{ active: profileTab === n }"
                  @click="profileTab = n"
                >
                  <span class="bigger-110">{{ n }}</span>
                </label>
              </div>
            </div>
          </div>

          <div class="hr dotted"></div>

          <div class="user-profile">
            <!-- 左栏 col-xs-12 col-sm-3 -->
            <div class="profile-left">
              <div>
                <input
                  ref="fileInput"
                  type="file"
                  class="hidden-input"
                  accept=".jpg,.gif,.png,.jpeg"
                  @change="onFileChange"
                />
                <span class="profile-picture">
                  <ul class="ace-thumbnails clearfix">
                    <li class="avatar-cell">
                      <img
                        :src="avatarUrl"
                        width="250"
                        height="250"
                        alt="400x400"
                        @error="onAvatarError"
                      />
                      <div v-if="canEditAvatar" class="tools tools-bottom">
                        <a class="rotate" title="rotate left" @click.prevent="rotate('left')">
                          <i class="ace-fa">&#xf0e2;</i>
                        </a>
                        <a class="rotate" title="rotate right" @click.prevent="rotate('right')">
                          <i class="ace-fa">&#xf01e;</i>
                        </a>
                        <label class="upload-label" title="upload avatar" @click="pickFile">
                          <i class="ace-fa white">&#xf0ee;</i>
                        </label>
                      </div>
                    </li>
                  </ul>
                </span>

                <div class="space-4"></div>

                <!-- 旧页 label label-info label-xlg arrowed-in：名字 + 启用状态圆点 -->
                <div class="name-ribbon">
                  <i class="ace-fa ribbon-dot" :class="user?.enabled ? 'light-green' : 'light-red'">
                    &#xf111;
                  </i>
                  <span class="white">{{ user?.username }}</span>
                  <i class="ace-fa caret">&#xf0d7;</i>
                </div>
              </div>

              <div class="space-6"></div>

              <div class="profile-contact-info">
                <div class="profile-contact-links">
                  <a class="btn btn-link" href="#">
                    <i class="ace-fa bigger-120 green">&#xf055;</i>
                    Add as a friend
                  </a>
                  <a class="btn btn-link" href="#">
                    <i class="ace-fa bigger-120 pink">&#xf0e0;</i>
                    Send a message
                  </a>
                  <a class="btn btn-link" href="#">
                    <i class="ace-fa bigger-125 blue">&#xf0ac;</i>
                    www.alexdoe.com
                  </a>
                </div>

                <div class="space-6"></div>

                <div class="profile-social-links">
                  <a href="#" title="Visit my Facebook">
                    <i class="ace-fa fa-2x blue">&#xf082;</i>
                  </a>
                  <a href="#" title="Visit my Twitter">
                    <i class="ace-fa fa-2x light-blue">&#xf081;</i>
                  </a>
                  <a href="#" title="Visit my Pinterest">
                    <i class="ace-fa fa-2x red">&#xf0d3;</i>
                  </a>
                </div>
              </div>

              <div class="hr hr12 dotted"></div>

              <div class="followers-row">
                <div class="grid2">
                  <span class="bigger-175 blue">25</span>
                  <br />
                  Followers
                </div>
                <div class="grid2">
                  <span class="bigger-175 blue">12</span>
                  <br />
                  Following
                </div>
              </div>

              <div class="hr hr16 dotted"></div>
            </div>

            <!-- 右栏 col-xs-12 col-sm-9 -->
            <div class="profile-right">
              <div class="stats-row">
                <span v-for="s in stats" :key="s.label" class="btn btn-app btn-sm btn-light no-hover" :class="s.cls">
                  <span class="line-height-1 bigger-170" :class="s.valueCls">{{ s.value }}</span>
                  <br />
                  <span class="line-height-1 smaller-90">{{ s.label }}</span>
                </span>
              </div>

              <div class="space-12"></div>

              <div class="profile-user-info profile-user-info-striped">
                <div class="profile-info-row">
                  <div class="profile-info-name">Username</div>
                  <div class="profile-info-value">{{ user?.username }}</div>
                </div>
                <div class="profile-info-row">
                  <div class="profile-info-name">Location</div>
                  <div class="profile-info-value">
                    <i class="ace-fa pin light-orange bigger-110">&#xf041;</i>
                    {{ user?.ip }}
                  </div>
                </div>
                <div class="profile-info-row">
                  <div class="profile-info-name">Date of birth</div>
                  <div class="profile-info-value">{{ user?.dateOfBirth }}</div>
                </div>
                <div class="profile-info-row">
                  <div class="profile-info-name">Age</div>
                  <div class="profile-info-value">{{ user?.age }}</div>
                </div>
                <div class="profile-info-row">
                  <div class="profile-info-name">Joined</div>
                  <div class="profile-info-value">{{ user?.createdDate }}</div>
                </div>
                <div class="profile-info-row">
                  <div class="profile-info-name">Last Online</div>
                  <div class="profile-info-value">{{ user?.loginDateTime }}</div>
                </div>
                <div class="profile-info-row">
                  <div class="profile-info-name">About Me</div>
                  <div class="profile-info-value">{{ user?.roleGroup }}</div>
                </div>
              </div>

              <div class="space-20"></div>

              <!-- 旧页 Recent Activities：整块静态演示数据，原样保留 -->
              <div class="widget-box transparent">
                <div class="widget-header">
                  <h4 class="widget-title blue smaller">
                    <i class="ace-fa orange">&#xf09e;</i>
                    Recent Activities
                  </h4>
                  <div class="widget-toolbar">
                    <a href="#" title="reload"><i class="ace-fa blue">&#xf021;</i></a>
                    &nbsp;
                    <a href="#" class="pink"><i class="ace-fa">&#xf014;</i></a>
                  </div>
                </div>

                <div class="widget-body">
                  <div class="profile-feed">
                    <div v-for="(a, i) in activities" :key="i" class="profile-activity clearfix">
                      <div>
                        <img v-if="a.img" class="pull-left" :src="a.img" alt="avatar" />
                        <i v-else class="ace-fa pull-left thumbicon" :class="a.iconCls">{{ a.icon }}</i>
                        <a class="user" href="#">{{ a.user }}</a>
                        <span v-html="a.text"></span>

                        <div class="time">
                          <i class="ace-fa bigger-110">&#xf017;</i>
                          {{ a.time }}
                        </div>
                      </div>

                      <div class="tools">
                        <a href="#" class="blue"><i class="ace-fa bigger-125">&#xf040;</i></a>
                        <a href="#" class="red"><i class="ace-fa bigger-125">&#xf00d;</i></a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="hr hr2 hr-double"></div>

              <div class="space-6"></div>

              <div class="center">
                <button type="button" class="btn btn-sm btn-primary btn-white btn-round">
                  <i class="ace-fa bigger-150 middle orange2">&#xf09e;</i>
                  <span class="bigger-110">View more activities</span>
                  <i class="ace-fa on-right">&#xf061;</i>
                </button>
              </div>
            </div>
          </div>
        </template>

        <div v-else-if="!loading" class="load-error">{{ error || 'Profile not found' }}</div>
      </n-spin>

      <!-- 旧页 artDialog / 提示框 -->
      <n-modal v-model:show="showAlert" preset="card" class="ace-dialog" style="width: 430px" :title="alertTitle">
        <div class="ace-dialog-body">{{ alertContent }}</div>
        <template #footer>
          <div class="ace-dialog-actions">
            <n-button type="primary" @click="showAlert = false">OK</n-button>
          </div>
        </template>
      </n-modal>
    </div>
  </n-config-provider>
</template>

<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';
  import { useRoute } from 'vue-router';
  import {
    type AvatarFile,
    type UserProfileResult,
    avatarImageUrl,
    getUserProfile,
    rotateUserAvatar,
    uploadUserAvatar,
  } from '@/api/users';
  import { useUserStore } from '@/store/modules/user';

  defineOptions({ name: 'UsersProfilePage' });

  /** 弹窗还原 Bootstrap3（与 Users / Gallery / Media 同一份主题覆盖） */
  const aceDialogTheme = {
    Card: {
      borderRadius: '4px',
      borderColor: '#e5e5e5',
      titleTextColor: '#333',
      titleFontWeight: '700',
      titleFontSizeSmall: '16px',
      titleFontSizeMedium: '16px',
      titleFontSizeLarge: '16px',
      titleFontSizeHuge: '16px',
    },
    Button: {
      borderRadiusMedium: '4px',
      color: '#fff',
      colorHover: '#f5f5f5',
      colorPressed: '#ebebeb',
      border: '1px solid #ccc',
      borderHover: '1px solid #adadad',
      borderPressed: '1px solid #adadad',
      textColor: '#333',
      textColorHover: '#333',
      textColorPressed: '#333',
      textColorFocus: '#333',
      colorPrimary: '#3276b1',
      colorHoverPrimary: '#2a6496',
      colorPressedPrimary: '#285e8e',
      borderPrimary: '1px solid #285e8e',
      borderHoverPrimary: '1px solid #285e8e',
      borderPressedPrimary: '1px solid #285e8e',
      textColorPrimary: '#fff',
      textColorHoverPrimary: '#fff',
      textColorPressedPrimary: '#fff',
    },
  };

  const route = useRoute();
  const userId = computed(() => Number(route.params.userId));

  const loading = ref(false);
  const error = ref('');
  const profile = ref<UserProfileResult | null>(null);

  const user = computed(() => profile.value?.user);
  const canEditAvatar = computed(() => !!profile.value?.canEditAvatar);

  const showRoles = ref(true);
  /** 旧页 3 个 profile 变体，只有第 1 个有内容 */
  const profileTab = ref(1);

  /* ---------------- 头像 ---------------- */

  const DEFAULT_AVATAR = '/assets/images/avatars/user.jpg';
  const fileInput = ref<HTMLInputElement | null>(null);
  /** 上传/旋转后文件名会变，用本地覆盖避免整页重载 */
  const avatarOverride = ref<AvatarFile | null>(null);

  const avatarFile = computed<AvatarFile | null>(() => {
    if (avatarOverride.value) return avatarOverride.value;
    const list = profile.value?.avatars || [];
    // 一个账号名下有三条（原图 / avatar / icon），左栏大图只认 avatar
    return list.find((f) => f.fileName.includes('-avatar-')) || null;
  });

  const avatarFailed = ref(false);
  const avatarUrl = computed(() => {
    if (avatarFailed.value || !avatarFile.value) return DEFAULT_AVATAR;
    return avatarImageUrl(avatarFile.value.fileName, avatarFile.value.ext);
  });

  function onAvatarError() {
    avatarFailed.value = true;
  }

  function pickFile() {
    fileInput.value?.click();
  }

  const userStore = useUserStore();

  /**
   * 顶栏头像读的是 admin_info 的 icon（60px 那张），上传/旋转会连 icon 一起换名，
   * 旧文件已被删掉。这里把新 icon 写回 store，否则顶栏要等刷新页面才恢复。
   */
  function syncHeaderAvatar(payload: UserProfileResult) {
    if (payload?.icon) {
      userStore.setAvatar(avatarImageUrl(payload.icon));
    }
  }

  async function onFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      loading.value = true;
      profile.value = await uploadUserAvatar(userId.value, file);
      avatarOverride.value = null;
      avatarFailed.value = false;
      syncHeaderAvatar(profile.value);
    } catch (err: any) {
      alertDialog('Upload failed', err?.message || '头像上传失败');
    } finally {
      loading.value = false;
      input.value = '';
    }
  }

  async function rotate(direction: 'left' | 'right') {
    const target = avatarFile.value;
    if (!target) return;
    try {
      loading.value = true;
      profile.value = await rotateUserAvatar(userId.value, direction, target.fileName);
      avatarOverride.value = null;
      avatarFailed.value = false;
      syncHeaderAvatar(profile.value);
    } catch (err: any) {
      alertDialog('Rotate failed', err?.message || '头像旋转失败');
    } finally {
      loading.value = false;
    }
  }

  /* ---------------- 提示框 ---------------- */

  const showAlert = ref(false);
  const alertTitle = ref('');
  const alertContent = ref('');

  function alertDialog(title: string, content: string) {
    alertTitle.value = title;
    alertContent.value = content;
    showAlert.value = true;
  }

  /* ---------------- 静态内容（与旧页逐字一致） ---------------- */

  const stats = [
    { value: '1,411', label: 'Views', cls: 'btn-light', valueCls: 'blue' },
    { value: '32', label: 'Followers', cls: 'btn-yellow', valueCls: '' },
    { value: '4', label: 'Projects', cls: 'btn-pink', valueCls: '' },
    { value: '23', label: 'Reviews', cls: 'btn-grey', valueCls: '' },
    { value: '7', label: 'Albums', cls: 'btn-success', valueCls: '' },
    { value: '55', label: 'Contacts', cls: 'btn-primary', valueCls: '' },
  ];

  const activities = [
    {
      user: 'Alex Doe',
      img: '/assets/images/avatars/avatar5.png',
      icon: '',
      iconCls: '',
      text: 'changed his profile photo. <a href="#">Take a look</a>',
      time: 'an hour ago',
    },
    {
      user: 'Susan Smith',
      img: '/assets/images/avatars/avatar1.png',
      icon: '',
      iconCls: '',
      text: 'is now friends with Alex Doe.',
      time: '2 hours ago',
    },
    {
      user: 'Alex Doe',
      img: '',
      icon: '\uf00c',
      iconCls: 'btn-success no-hover',
      text: 'joined <a href="#">Country Music</a> group.',
      time: '5 hours ago',
    },
    {
      user: 'Alex Doe',
      img: '',
      icon: '\uf03e',
      iconCls: 'btn-info no-hover',
      text: 'uploaded a new photo. <a href="#">Take a look</a>',
      time: '5 hours ago',
    },
    {
      user: 'David Palms',
      img: '/assets/images/avatars/avatar4.png',
      icon: '',
      iconCls: '',
      text: "left a comment on Alex's wall.",
      time: '8 hours ago',
    },
    {
      user: 'Alex Doe',
      img: '',
      icon: '\uf044',
      iconCls: 'btn-pink no-hover',
      text: 'published a new blog post. <a href="#">Read now</a>',
      time: '11 hours ago',
    },
    {
      user: 'Alex Doe',
      img: '/assets/images/avatars/avatar5.png',
      icon: '',
      iconCls: '',
      text: 'upgraded his skills.',
      time: '12 hours ago',
    },
    {
      user: 'Alex Doe',
      img: '',
      icon: '\uf084',
      iconCls: 'btn-info no-hover',
      text: 'logged in.',
      time: '12 hours ago',
    },
    {
      user: 'Alex Doe',
      img: '',
      icon: '\uf011',
      iconCls: 'btn-inverse no-hover',
      text: 'logged out.',
      time: '16 hours ago',
    },
  ];

  async function load() {
    loading.value = true;
    error.value = '';
    try {
      profile.value = await getUserProfile(userId.value);
    } catch (err: any) {
      error.value = err?.message || 'Profile not found';
      profile.value = null;
    } finally {
      loading.value = false;
    }
  }

  onMounted(load);
</script>

<style lang="less" scoped>
  .ace-profile {
    padding: 0 12px 12px;

    .page-header {
      margin: 12px 0 10px;
      padding-bottom: 9px;
      border-bottom: 1px solid #e5e5e5;

      h1 {
        margin: 0;
        font-family: 'Open Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif;
        font-size: 32px;
        font-weight: 400;
        line-height: 35.2px;
        color: #393939;

        small {
          font-size: 18px;
          color: #777;
        }

        strong {
          font-weight: 700;
        }
      }
    }

    .profile-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      min-height: 34px;
    }

    /* alert alert-success */
    .roles-alert {
      position: relative;
      box-sizing: border-box;
      padding: 8px 12px;
      border: 1px solid #c6d880;
      border-radius: 4px;
      background: #dff0d8;
      font-size: 13px;
      line-height: 18px;
      color: #468847;

      .close {
        position: absolute;
        top: 4px;
        right: 6px;
        padding: 0 4px;
        border: 0;
        background: transparent;
        font-size: 14px;
        color: #468847;
        opacity: 0.6;
        cursor: pointer;

        &:hover {
          opacity: 1;
        }
      }

      .umbrella {
        margin-right: 4px;
        color: #428bca;
      }
    }

    .profile-chooser {
      display: flex;
      align-items: center;
      margin-left: auto;

      .chooser-label {
        margin-right: 6px;
        font-size: 13px;
        font-weight: 700;
        color: #68a300;
      }

      .btn-group {
        display: inline-flex;
      }

      .btn {
        box-sizing: border-box;
        min-width: 34px;
        padding: 5px 10px;
        border: 1px solid #e2b21f;
        background: #ffb752;
        font-size: 13px;
        color: #fff;
        text-align: center;
        cursor: pointer;

        &:first-child {
          border-radius: 3px 0 0 3px;
        }

        &:last-child {
          border-radius: 0 3px 3px 0;
        }

        & + .btn {
          border-left: 0;
        }

        &.active {
          background: #e59729;
          box-shadow: inset 0 3px 5px rgb(0 0 0 / 12.5%);
        }

        .bigger-110 {
          font-size: 13px;
        }
      }
    }

    .hr {
      height: 0;
      margin: 16px 0;
      border: 0;
      border-top: 1px solid #e3e3e3;
      opacity: 0.6;

      &.dotted {
        border-top-style: dotted;
      }

      &.hr12 {
        margin: 12px 0;
      }

      &.hr16 {
        margin: 16px 0;
      }

      &.hr2 {
        margin: 2px 0;
      }

      &.hr-double {
        border-top: 3px double #e3e3e3;
      }
    }

    .space-4 {
      height: 4px;
    }

    .space-6 {
      height: 6px;
    }

    .space-12 {
      height: 12px;
    }

    .space-20 {
      height: 20px;
    }

    .user-profile {
      display: flex;
      flex-wrap: wrap;
    }

    /* 左栏 col-sm-3 */
    .profile-left {
      box-sizing: border-box;
      width: 25%;
      min-width: 230px;
      padding: 0 12px;
      text-align: center;
    }

    .hidden-input {
      display: none;
    }

    .profile-picture {
      display: inline-block;
    }

    .ace-thumbnails {
      margin: 0;
      padding: 0;
      list-style: none;

      .avatar-cell {
        position: relative;
        display: inline-block;
        overflow: hidden;
        border: 1px solid #ccc;
        border-radius: 2px;
        background: #fff;

        img {
          display: block;

          /* 旧页 loadImages(): 桌面 250、移动端(<768) 100 */
          width: 250px;
          height: 250px;
          object-fit: cover;

          @media (width <= 767px) {
            width: 100px;
            height: 100px;
          }
        }

        .tools {
          position: absolute;
          right: 0;
          bottom: 0;
          left: 0;
          padding: 3px 0;
          background: rgb(0 0 0 / 60%);
          text-align: center;
          opacity: 0;
          transition: opacity 0.15s;

          a,
          .upload-label {
            display: inline-block;
            margin: 0 4px;
            font-size: 14px;
            color: #fff;
            cursor: pointer;
          }
        }

        &:hover .tools {
          opacity: 1;
        }
      }

      .white {
        color: #fff;
      }
    }

    /* label label-info arrowed-in-right */
    .name-ribbon {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: 80%;
      margin: 12px auto 0;
      padding: 6px 12px 7px;
      border-radius: 3px;
      background: #3a87ad;
      font-size: 15px;
      line-height: 18.2px;
      color: #fff;

      .ribbon-dot {
        margin-right: 6px;
        font-size: 11px;

        &.light-green {
          color: #b5e28a;
        }

        &.light-red {
          color: #f09797;
        }
      }

      .caret {
        margin-left: 6px;
        font-size: 12px;
        opacity: 0.8;
      }
    }

    .profile-contact-info {
      text-align: left;

      .profile-contact-links {
        display: flex;
        flex-direction: column;
        gap: 6px;

        .btn-link {
          padding: 0;
          border: 0;
          background: transparent;
          font-size: 13px;
          color: #428bca;
          text-align: left;
          text-decoration: none;
          cursor: pointer;

          &:hover {
            color: #2a6496;
            text-decoration: underline;
          }
        }

        .ace-fa {
          margin-right: 4px;
        }
      }

      .profile-social-links {
        display: flex;
        justify-content: center;
        gap: 14px;
        padding: 4px 0 8px;

        a {
          color: #428bca;
          text-decoration: none;
          opacity: 0.85;

          &:hover {
            opacity: 1;
          }
        }

        .fa-2x {
          font-size: 22px;
        }
      }
    }

    .followers-row {
      display: flex;
      justify-content: space-around;
      padding-bottom: 6px;

      .grid2 {
        width: 50%;
        font-size: 13px;
        color: #777;
      }

      .bigger-175 {
        font-size: 22px;
      }
    }

    /* 右栏 col-sm-9 */
    .profile-right {
      box-sizing: border-box;
      width: 75%;
      flex: 1 1 60%;
      min-width: 320px;
      padding: 0 12px;
    }

    .stats-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;

      /* .btn.btn-app */
      .btn-app {
        box-sizing: border-box;
        min-width: 84px;
        padding: 8px 6px 6px;
        border: 1px solid #ddd;
        border-radius: 4px;
        background: #f5f5f5;
        font-size: 12px;
        line-height: 1.4;
        color: #666;
        text-align: center;

        .line-height-1 {
          line-height: 1.1;
        }

        .bigger-170 {
          font-size: 19px;
        }

        .smaller-90 {
          font-size: 11px;
        }

        &.btn-light {
          border-color: #e6e6e6;
          background: #fcfcfc;
        }

        &.btn-yellow {
          border-color: #e8b923;
          background: #ffb752;
          color: #fff;
        }

        &.btn-pink {
          border-color: #d6487e;
          background: #d6487e;
          color: #fff;
        }

        &.btn-grey {
          border-color: #a0a0a0;
          background: #a0a0a0;
          color: #fff;
        }

        &.btn-success {
          border-color: #82af6f;
          background: #87b87f;
          color: #fff;
        }

        &.btn-primary {
          border-color: #2a6496;
          background: #428bca;
          color: #fff;
        }

        .blue {
          color: #2e8fd6 !important;
        }
      }
    }

    .profile-user-info {
      border-top: 1px dotted #e1e8ed;

      .profile-info-row {
        display: flex;
        border-bottom: 1px dotted #e1e8ed;
        font-size: 13px;

        &:nth-child(odd) {
          background: #f9f9f9;
        }
      }

      .profile-info-name {
        box-sizing: border-box;
        width: 140px;
        flex: 0 0 140px;
        padding: 8px 10px;
        background: #edf3f4;
        text-align: right;
        color: #336199;
      }

      .profile-info-value {
        flex: 1 1 auto;
        padding: 8px 4px 8px 12px;
        color: #393939;
        overflow-wrap: break-word;
      }

      .pin {
        margin-right: 4px;
        color: #ffb752;
        font-size: 14px;
      }
    }

    /* widget-box transparent */
    .widget-box {
      border: 0;
      background: transparent;

      .widget-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 0 6px;

        .widget-title {
          margin: 0;
          font-size: 14px;
          font-weight: 400;
          color: #428bca;

          .ace-fa {
            margin-right: 4px;
            color: #ff892a;
          }
        }

        .widget-toolbar {
          font-size: 13px;

          a {
            color: #428bca;
            text-decoration: none;

            &.pink {
              color: #d6487e;
            }
          }
        }
      }
    }

    .profile-feed {
      .profile-activity {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        margin-bottom: 10px;
        font-size: 13px;
        color: #666;

        img.pull-left {
          float: left;
          width: 40px;
          height: 40px;
          margin-right: 10px;
          border-radius: 50%;
          object-fit: cover;
        }

        .thumbicon {
          float: left;
          width: 40px;
          height: 40px;
          margin-right: 10px;
          border-radius: 2px;
          font-size: 18px;
          line-height: 40px;
          color: #fff;
          text-align: center;

          &.btn-success {
            background: #87b87f;
          }

          &.btn-info {
            background: #6fb3e0;
          }

          &.btn-pink {
            background: #d6487e;
          }

          &.btn-inverse {
            background: #444;
          }
        }

        .user {
          font-weight: 700;
          color: #428bca;
          text-decoration: none;
        }

        a {
          color: #428bca;
          text-decoration: none;

          &:hover {
            text-decoration: underline;
          }
        }

        .time {
          margin-top: 4px;
          font-size: 12px;
          color: #999;

          .ace-fa {
            margin-right: 4px;
          }
        }

        .tools {
          flex: 0 0 auto;
          margin-left: 10px;
          white-space: nowrap;

          a {
            margin-left: 6px;

            &.blue {
              color: #428bca;
            }

            &.red {
              color: #d15b47;
            }
          }
        }
      }
    }

    .center {
      text-align: center;

      .btn-round {
        border-radius: 18px;
        background: #fff;
        border: 1px solid #ccc;
        color: #428bca;
        font-size: 13px;

        .orange2 {
          color: #f89406;
          margin-right: 6px;
        }

        .on-right {
          margin-left: 6px;
        }
      }
    }

    .load-error {
      padding: 40px 0;
      font-size: 14px;
      color: #d15b47;
      text-align: center;
    }

    .ace-dialog {
      :deep(.ace-dialog-body) {
        font-size: 13px;
        color: #333;
      }

      .ace-dialog-actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
    }

    /* 图标色板：与 Bootstrap3 / Ace 主题里的语义类对齐 */
    .blue {
      color: #428bca;
    }

    .light-blue {
      color: #6fb3e0;
    }

    .red {
      color: #d15b47;
    }

    .pink {
      color: #d6487e;
    }

    .green {
      color: #82af6f;
    }

    .orange {
      color: #ff892a;
    }

    .white {
      color: #fff;
    }

    .bigger-110 {
      font-size: 14px;
    }

    .bigger-120 {
      font-size: 15px;
    }

    .bigger-125 {
      font-size: 15px;
    }

    .bigger-175 {
      font-size: 22px;
    }

    /* 窄屏按 col-xs-12 堆叠 */
    @media (max-width: 767px) {
      .user-profile {
        display: block;
      }

      .profile-left,
      .profile-right {
        width: 100%;
        min-width: 0;
      }

      .profile-right {
        margin-top: 16px;
      }

      .profile-chooser {
        margin-top: 8px;
      }
    }

    /* 暗色: 页头/头像框/资料表/按钮都是硬编码的 light 配色 */
    body.ace-dark & {
      .page-header {
        border-bottom-color: var(--ace-border);

        h1 {
          color: var(--ace-text);
        }

        h1 small {
          color: var(--ace-text-weak);
        }
      }

      .ace-thumbnails .avatar-cell {
        background: var(--ace-surface);
        border-color: var(--ace-border);
      }

      .btn-apps .btn-app {
        background: var(--ace-head-bg);
        border-color: var(--ace-border);
        color: var(--ace-text);

        &.btn-light {
          background: var(--ace-surface);
          border-color: var(--ace-border);
        }
      }

      .profile-user-info {
        border-top-color: var(--ace-border);

        .profile-info-row {
          border-bottom-color: var(--ace-border);

          &:nth-child(odd) {
            background: var(--ace-head-bg);
          }
        }

        .profile-info-name {
          background: var(--ace-head-bg);
          color: var(--ace-link);
        }

        .profile-info-value {
          color: var(--ace-text);
        }
      }

      .btn-round {
        background: transparent;
        border-color: var(--ace-border);
      }

      .ace-dialog :deep(.ace-dialog-body) {
        color: var(--ace-text);
      }
    }
  }
</style>