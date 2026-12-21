<template>
  <div class="ai-minimax-page" :class="{ 'mm-dark': isDark }">
    <div class="mm-app">
      <div class="mm-panel">
        <!-- 顶栏 -->
        <header class="mm-topbar">
          <div class="mm-brand">
            <span class="mm-logo">M</span>
            <span class="mm-title">MiniMax</span>
            <span class="mm-model-badge">{{ currentModel }}</span>
          </div>
          <div class="mm-topbar-actions">
            <select v-model="currentModel" class="mm-select" title="选择模型">
              <option v-for="item in modelList" :key="item" :value="item">{{ item }}</option>
            </select>
            <button
              v-if="capabilities.webSearch"
              class="mm-tool-btn"
              :class="{ 'is-on': webSearch }"
              type="button"
              :title="webSearch ? '联网搜索已开启 (每次请求 $0.01)' : '联网搜索已关闭'"
              @click="webSearch = !webSearch"
            >
              联网
            </button>
            <button
              class="mm-icon-btn"
              type="button"
              :title="isDark ? '切换浅色' : '切换深色'"
              @click="toggleTheme"
            >
              <n-icon :size="15">
                <SunnyOutline v-if="isDark" />
                <MoonOutline v-else />
              </n-icon>
            </button>
            <button class="mm-icon-btn" type="button" title="清空对话" @click="clearAll">
              <n-icon :size="15"><TrashOutline /></n-icon>
            </button>
          </div>
        </header>

        <!-- 消息区 -->
        <div ref="threadRef" class="mm-body" @scroll="onThreadScroll">
          <!-- 欢迎页 -->
          <div v-if="!messages.length" class="mm-welcome">
            <div class="mm-welcome-logo">M</div>
            <h2 class="mm-welcome-title">MiniMax Chat</h2>
            <p class="mm-welcome-sub">有什么可以帮你的？</p>
            <div class="mm-suggestions">
              <button
                v-for="chip in suggestions"
                :key="chip.title"
                class="mm-chip"
                type="button"
                @click="sendMessage(chip.prompt)"
              >
                <span class="mm-chip-title">{{ chip.title }}</span>
                {{ chip.desc }}
              </button>
            </div>
          </div>

          <!-- 消息列表 -->
          <div
            v-for="(msg, index) in messages"
            :key="msg.id"
            class="mm-msg"
            :class="msg.role === 'user' ? 'mm-msg-user' : 'mm-msg-ai'"
          >
            <div class="mm-avatar" :class="{ 'mm-avatar-user': msg.role === 'user' }">
              {{ msg.role === 'user' ? '我' : 'M' }}
            </div>

            <div class="mm-msg-main">
              <!-- 用户气泡 -->
              <template v-if="msg.role === 'user'">
                <div class="mm-bubble mm-bubble-user">
                  <div v-if="msg.text" class="mm-bubble-text">{{ msg.text }}</div>

                  <div v-if="msg.docs?.length" class="mm-doc-list">
                    <div
                      v-for="doc in msg.docs"
                      :key="`doc-${doc.id}`"
                      class="mm-doc mm-doc-sent"
                    >
                      <n-icon class="mm-doc-icon" :size="20">
                        <component :is="documentIcon(doc.kind)" />
                      </n-icon>
                      <div class="mm-doc-body">
                        <div class="mm-doc-name">{{ doc.name }}</div>
                        <div class="mm-doc-meta">{{ describeDocument(doc) }}</div>
                      </div>
                    </div>
                  </div>

                  <div v-if="msg.videos?.length" class="mm-doc-list">
                    <div
                      v-for="video in msg.videos"
                      :key="`video-${video.id}`"
                      class="mm-doc mm-doc-sent"
                    >
                      <n-icon class="mm-doc-icon" :size="20"><VideocamOutline /></n-icon>
                      <div class="mm-doc-body">
                        <div class="mm-doc-name">{{ video.name }}</div>
                        <div class="mm-doc-meta">视频 · {{ formatSize(video.size) }}</div>
                      </div>
                    </div>
                  </div>

                  <div v-if="msg.images?.length" class="mm-gallery">
                    <a
                      v-for="image in msg.images"
                      :key="`image-${image.id}`"
                      class="mm-gallery-item"
                      :href="image.dataUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      :title="image.name || '查看大图'"
                    >
                      <img :src="image.dataUrl" :alt="image.name || '图片'" />
                    </a>
                  </div>
                </div>
              </template>

              <!-- AI 气泡 -->
              <template v-else>
                <div class="mm-bubble mm-bubble-ai">
                  <details v-if="msg.reasoning" class="mm-thinking">
                    <summary>思考过程</summary>
                    <div class="mm-thinking-body" v-html="renderMarkdown(msg.reasoning)"></div>
                  </details>

                  <div
                    v-if="msg.text"
                    class="mm-content"
                    v-html="renderAssistant(msg)"
                  ></div>
                  <div v-else-if="msg.streaming" class="mm-typing">
                    <i></i><i></i><i></i>
                  </div>

                  <div v-if="msg.error" class="mm-bubble mm-bubble-error">
                    出错了: {{ msg.error }}
                  </div>
                </div>

                <div v-if="!msg.streaming" class="mm-actions">
                  <button class="mm-action-btn" type="button" @click="copyText(msg)">
                    <n-icon :size="13">
                      <CheckmarkOutline v-if="copiedId === msg.id" />
                      <CopyOutline v-else />
                    </n-icon>
                    {{ copiedId === msg.id ? '已复制' : '复制' }}
                  </button>
                  <button
                    v-if="canRegenerate(index)"
                    class="mm-action-btn"
                    type="button"
                    @click="regenerate(msg)"
                  >
                    <n-icon :size="13"><RefreshOutline /></n-icon>
                    重新生成
                  </button>
                  <div v-if="msg.totalTokens" class="mm-usage">tokens: {{ msg.totalTokens }}</div>
                </div>
              </template>
            </div>
          </div>
        </div>

        <!-- 输入区 -->
        <div
          class="mm-composer-wrap"
          :class="{ 'mm-dragover': dragOver }"
          @dragover.prevent="dragOver = true"
          @dragleave="dragOver = false"
          @drop.prevent="onDrop"
        >
          <div v-if="alertText" class="mm-alert" :class="{ 'mm-alert-danger': alertDanger }">
            {{ alertText }}
          </div>

          <!-- 待发送附件 -->
          <div v-if="hasPending" class="mm-attachments">
            <div class="mm-attachments-head">
              <span class="mm-attachments-title">
                待发送图片 <span>{{ pendingImages.length + pendingDocs.length + pendingVideos.length }}</span>
              </span>
              <label class="mm-detail-label">
                精细度
                <select v-model="imageDetail" class="mm-select mm-detail-select" title="图片精细度">
                  <option value="low">低 (省 token)</option>
                  <option value="default">标准</option>
                  <option value="high">高 (看细节)</option>
                </select>
              </label>
              <button class="mm-link-btn" type="button" @click="clearAttachments">全部清除</button>
            </div>

            <div class="mm-attachments-list">
              <div v-for="video in pendingVideos" :key="`pv-${video.id}`" class="mm-doc">
                <n-icon class="mm-doc-icon" :size="20"><VideocamOutline /></n-icon>
                <div class="mm-doc-body">
                  <div class="mm-doc-name">{{ video.name }}</div>
                  <div class="mm-doc-meta">视频 · {{ formatSize(video.size) }}</div>
                </div>
                <button
                  class="mm-attachment-remove mm-doc-remove"
                  type="button"
                  title="移除这个视频"
                  @click="removePending('video', video.id)"
                >
                  <n-icon :size="10"><CloseOutline /></n-icon>
                </button>
              </div>

              <div v-for="doc in pendingDocs" :key="`pd-${doc.id}`" class="mm-doc">
                <n-icon class="mm-doc-icon" :size="20">
                  <component :is="documentIcon(doc.kind)" />
                </n-icon>
                <div class="mm-doc-body">
                  <div class="mm-doc-name">{{ doc.name }}</div>
                  <div class="mm-doc-meta">{{ describeDocument(doc) }}</div>
                </div>
                <button
                  class="mm-attachment-remove mm-doc-remove"
                  type="button"
                  title="移除这个文档"
                  @click="removePending('doc', doc.id)"
                >
                  <n-icon :size="10"><CloseOutline /></n-icon>
                </button>
              </div>

              <div v-for="image in pendingImages" :key="`pi-${image.id}`" class="mm-attachment">
                <img class="mm-attachment-img" :src="image.dataUrl" :alt="image.name" />
                <button
                  class="mm-attachment-remove"
                  type="button"
                  title="移除这张图片"
                  @click="removePending('image', image.id)"
                >
                  <n-icon :size="10"><CloseOutline /></n-icon>
                </button>
                <span class="mm-attachment-name">
                  {{ image.name || '图片' }} · {{ formatSize(image.size) }}
                </span>
              </div>
            </div>
          </div>

          <div class="mm-composer">
            <button
              class="mm-icon-btn mm-attach-btn"
              type="button"
              title="添加图片或文档 (PDF / Word / Excel / CSV / TXT, 也可以直接粘贴)"
              :disabled="streaming"
              @click="openFilePicker"
            >
              <n-icon :size="15"><AttachOutline /></n-icon>
            </button>

            <textarea
              ref="inputRef"
              v-model="draft"
              class="mm-input"
              rows="1"
              placeholder="给 MiniMax 发消息..."
              @input="autoGrow"
              @keydown.enter="onEnter"
              @paste="onPaste"
            ></textarea>

            <button
              v-if="!streaming"
              class="mm-send"
              type="button"
              title="发送 (Enter)"
              @click="sendMessage()"
            >
              <n-icon :size="15"><ArrowUpOutline /></n-icon>
            </button>
            <button
              v-else
              class="mm-send mm-stop"
              type="button"
              title="停止生成"
              @click="stopStreaming"
            >
              <n-icon :size="15"><StopOutline /></n-icon>
            </button>
          </div>

          <!-- 选文件用的隐藏 input（不能 display:none，否则程序化 click 打不开选择器） -->
          <input
            ref="fileInputRef"
            type="file"
            :accept="ACCEPT_TYPES"
            multiple
            style="position: absolute; width: 0; height: 0; opacity: 0; overflow: hidden"
            @change="onFileInputChange"
          />

          <div class="mm-footnote">
            Enter 发送 · Shift+Enter 换行 · 支持图片与 PDF · 内容由 AI 生成, 请自行核实
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue';
  import { NIcon } from 'naive-ui';
  import {
    ArrowUpOutline,
    AttachOutline,
    CheckmarkOutline,
    CloseOutline,
    CopyOutline,
    DocumentOutline,
    DocumentTextOutline,
    GridOutline,
    MoonOutline,
    RefreshOutline,
    StopOutline,
    SunnyOutline,
    TrashOutline,
    VideocamOutline,
  } from '@vicons/ionicons5';
  import MarkdownIt from 'markdown-it';
  import hljs from 'highlight.js';
  import {
    getMiniMaxModels,
    streamMiniMaxChat,
    uploadMiniMaxDocument,
    uploadMiniMaxVideo,
    type MiniMaxChunk,
    type MiniMaxDocument,
    type MiniMaxHistoryItem,
    type MiniMaxPart,
    type MiniMaxVideo,
  } from '@/api/ai/minimax';

  /** 待发送的图片（浏览器内读成 data URL） */
  interface PendingImage {
    id: number;
    name: string;
    type: string;
    size: number;
    dataUrl: string;
  }

  /** 一条消息（用户消息保留附件，重新生成时才能把它们放回去） */
  interface ChatMessage {
    id: number;
    role: 'user' | 'assistant';
    text: string;
    reasoning: string;
    images?: PendingImage[];
    docs?: MiniMaxDocument[];
    videos?: MiniMaxVideo[];
    streaming: boolean;
    totalTokens: number | null;
    error: string;
  }

  // 跟服务端 ace.minimax 的限制保持一致
  const MAX_IMAGE_COUNT = 10;
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
  const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
  const ALLOWED_VIDEO_TYPES = ['mp4', 'avi', 'mov', 'mkv'];
  const VIDEO_FPS = 2;
  const THEME_KEY = 'ace.minimax.theme';
  const DEFAULT_MODELS = ['MiniMax-M4', 'MiniMax-M3.1-Flash', 'MiniMax-M3'];
  const ACCEPT_TYPES =
    'image/png,image/jpeg,image/gif,image/webp,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,text/plain,.mp4,.avi,.mov,.mkv,video/*';

  // ---------------- Markdown ----------------
  const md = new MarkdownIt({
    breaks: true,
    linkify: true,
    highlight(str: string, lang: string) {
      try {
        if (lang && hljs.getLanguage(lang)) {
          return hljs.highlight(str, { language: lang }).value;
        }
        return hljs.highlightAuto(str).value;
      } catch {
        return '';
      }
    },
  });
  // 外链统一新窗口打开（与旧页一致）
  md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
    tokens[idx].attrSet('target', '_blank');
    tokens[idx].attrSet('rel', 'noopener noreferrer');
    return self.renderToken(tokens, idx, options);
  };

  function renderMarkdown(text: string): string {
    return md.render(text || '');
  }

  // ---------------- 状态 ----------------
  const messages = ref<ChatMessage[]>([]);
  const history = ref<MiniMaxHistoryItem[]>([]);
  const draft = ref('');
  const streaming = ref(false);
  const currentModel = ref(DEFAULT_MODELS[0]);
  const modelList = ref<string[]>([...DEFAULT_MODELS]);
  // 工具开关: 默认开, 后端返回的 capabilities 说了不算的能力会被隐藏
  const webSearch = ref(true);
  const capabilities = ref<{ webSearch: boolean }>({ webSearch: true });
  const imageDetail = ref<'low' | 'default' | 'high'>('default');
  const isDark = ref(false);
  const alertText = ref('');
  const alertDanger = ref(false);
  const dragOver = ref(false);
  const copiedId = ref<number | null>(null);
  const uploading = ref(0);

  const pendingImages = ref<PendingImage[]>([]);
  const pendingDocs = ref<MiniMaxDocument[]>([]);
  const pendingVideos = ref<MiniMaxVideo[]>([]);
  const hasPending = computed(
    () => pendingImages.value.length + pendingDocs.value.length + pendingVideos.value.length > 0
  );

  const threadRef = ref<HTMLElement | null>(null);
  const inputRef = ref<HTMLTextAreaElement | null>(null);
  const fileInputRef = ref<HTMLInputElement | null>(null);

  const abortController = shallowRef<AbortController | null>(null);
  let seq = 0;
  let imageSeq = 0;
  let docSeq = 0;
  let videoSeq = 0;
  let alertTimer: number | null = null;
  let scrollScheduled = false;
  let userPinnedToBottom = true;

  const suggestions = [
    {
      title: '讲讲 Spring Boot 自动配置',
      desc: '三句话讲清楚自动配置的原理',
      prompt: '用三句话解释一下什么是 Spring Boot 的自动配置。',
    },
    {
      title: '写一段 Java 工具方法',
      desc: '把 List<User> 按 name 分组成 Map',
      prompt:
        '帮我写一个 Java 工具方法，把 List<User> 按 name 字段分组，返回 Map<String, List<User>>。',
    },
    {
      title: 'Docker 多阶段构建',
      desc: 'Spring Boot 应用的 Dockerfile 示例',
      prompt: '给我一份 Docker 多阶段构建 Dockerfile 示例，用来打包 Spring Boot 应用。',
    },
    {
      title: '生成对比表格',
      desc: '用表格对比 InnoDB 与 MyISAM',
      prompt: '用 Markdown 表格对比 MySQL 的 InnoDB 和 MyISAM 引擎的差异。',
    },
  ];

  // ---------------- 工具函数 ----------------
  function formatSize(bytes: number): string {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  function describeDocument(doc: MiniMaxDocument): string {
    if (doc.summary) return doc.summary;
    const stats = doc.stats || {};
    const parts: string[] = [];
    if (stats.totalPages) parts.push(`${stats.totalPages} 页`);
    if (stats.textChars) parts.push(`正文 ${stats.textChars} 字`);
    else parts.push('无文字层');
    if (stats.imagePages) parts.push(`附 ${stats.imagePages} 页截图`);
    if (stats.textTruncated) parts.push('正文已截断');
    return parts.join(' · ');
  }

  const ICON_MAP: Record<string, unknown> = {
    excel: GridOutline,
    csv: GridOutline,
    word: DocumentTextOutline,
    txt: DocumentTextOutline,
    video: VideocamOutline,
  };

  function documentIcon(kind: string) {
    return ICON_MAP[kind] || DocumentOutline;
  }

  function setAlert(text: string, options: { danger?: boolean; timeout?: number } = {}) {
    if (alertTimer) {
      window.clearTimeout(alertTimer);
      alertTimer = null;
    }
    alertText.value = text;
    alertDanger.value = !!options.danger;
    if (options.timeout) {
      alertTimer = window.setTimeout(() => {
        alertText.value = '';
        alertTimer = null;
      }, options.timeout);
    }
  }

  function hideAlert() {
    setAlert('');
  }

  // ---------------- 滚动 ----------------
  function onThreadScroll() {
    const el = threadRef.value;
    if (!el) return;
    userPinnedToBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  function scrollToBottom(force = false) {
    const el = threadRef.value;
    if (!el) return;
    if (force || userPinnedToBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }

  function scheduleScroll() {
    if (scrollScheduled) return;
    scrollScheduled = true;
    window.requestAnimationFrame(() => {
      scrollScheduled = false;
      scrollToBottom();
    });
  }

  // ---------------- 主题 ----------------
  function applyTheme(dark: boolean) {
    isDark.value = dark;
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // 隐私模式下 localStorage 可能不可用
    }
  }

  function toggleTheme() {
    applyTheme(!isDark.value);
  }

  // ---------------- 渲染 ----------------
  function renderAssistant(msg: ChatMessage): string {
    const html = renderMarkdown(msg.text);
    return msg.streaming ? `${html}<span class="mm-cursor"></span>` : html;
  }

  function canRegenerate(index: number): boolean {
    return index === messages.value.length - 1;
  }

  // ---------------- 复制 ----------------
  async function copyText(msg: ChatMessage) {
    const text = msg.text;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    copiedId.value = msg.id;
    window.setTimeout(() => {
      if (copiedId.value === msg.id) copiedId.value = null;
    }, 1500);
  }

  // ---------------- 附件 ----------------
  function isImageType(type: string): boolean {
    return !!type && type.toLowerCase().indexOf('image/') === 0;
  }

  function isDocumentFile(file: File): boolean {
    const name = (file.name || '').toLowerCase();
    if (/\.(pdf|doc|docx|xls|xlsx|csv|txt)$/.test(name)) return true;
    const type = (file.type || '').toLowerCase();
    return (
      type.indexOf('application/pdf') === 0 ||
      type.indexOf('application/vnd.openxmlformats') === 0 ||
      type.indexOf('application/vnd.ms-excel') === 0 ||
      type.indexOf('application/msword') === 0 ||
      type.indexOf('text/csv') === 0 ||
      type.indexOf('text/plain') === 0
    );
  }

  function isVideoFile(file: File): boolean {
    const name = (file.name || '').toLowerCase();
    const dot = name.lastIndexOf('.');
    if (dot < 0) return false;
    return ALLOWED_VIDEO_TYPES.indexOf(name.slice(dot + 1)) >= 0;
  }

  function readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(file);
    });
  }

  async function addImages(files: File[]) {
    const rejected: string[] = [];
    const accepted: File[] = [];
    files.forEach((file) => {
      const type = (file.type || '').toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.includes(type)) {
        rejected.push(`${file.name || '图片'} (不支持的格式)`);
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        rejected.push(`${file.name || '图片'} (超过 ${formatSize(MAX_IMAGE_BYTES)})`);
        return;
      }
      if (pendingImages.value.length + accepted.length >= MAX_IMAGE_COUNT) {
        rejected.push(`${file.name || '图片'} (一次最多 ${MAX_IMAGE_COUNT} 张)`);
        return;
      }
      accepted.push(file);
    });

    // 串行读取，免得一次选很多张时同时开一堆 FileReader
    for (const file of accepted) {
      try {
        const dataUrl = await readFileAsDataUrl(file);
        pendingImages.value.push({
          id: ++imageSeq,
          name: file.name || '粘贴的图片',
          type: (file.type || '').toLowerCase(),
          size: file.size,
          dataUrl,
        });
      } catch {
        rejected.push(`${file.name || '图片'} (读取失败)`);
      }
    }
    if (rejected.length) {
      setAlert(`部分图片未添加: ${rejected.join('; ')}`, { danger: true, timeout: 4000 });
    }
  }

  async function uploadDocuments(files: File[]) {
    const rejected: string[] = [];
    const accepted: File[] = [];
    files.forEach((file) => {
      if (file.size > MAX_DOCUMENT_BYTES) {
        rejected.push(`${file.name || '文档'} (超过 ${formatSize(MAX_DOCUMENT_BYTES)})`);
      } else {
        accepted.push(file);
      }
    });
    if (!accepted.length) {
      if (rejected.length) setAlert(`文档未上传: ${rejected.join('; ')}`, { danger: true, timeout: 4000 });
      return;
    }

    uploading.value += accepted.length;
    setAlert(`正在解析 ${accepted.length} 个文档...`);
    for (const file of accepted) {
      try {
        const doc = await uploadMiniMaxDocument(file);
        pendingDocs.value.push({
          ...doc,
          id: ++docSeq,
          name: doc.name || file.name,
          kind: doc.kind || 'pdf',
          summary: doc.summary || '',
          text: doc.text || '',
          pages: doc.pages || [],
          stats: doc.stats || {},
        });
      } catch (error) {
        rejected.push(`${file.name || '文档'} (${(error as Error).message || '解析失败'})`);
      } finally {
        uploading.value = Math.max(0, uploading.value - 1);
      }
    }
    if (rejected.length) {
      setAlert(`部分文档未添加: ${rejected.join('; ')}`, { danger: true, timeout: 4000 });
    } else {
      hideAlert();
    }
  }

  async function uploadVideos(files: File[]) {
    const rejected: string[] = [];
    const accepted: File[] = [];
    files.forEach((file) => {
      if (file.size > MAX_VIDEO_BYTES) {
        rejected.push(`${file.name || '视频'} (超过 ${formatSize(MAX_VIDEO_BYTES)})`);
      } else {
        accepted.push(file);
      }
    });
    if (!accepted.length) {
      if (rejected.length) setAlert(`视频未上传: ${rejected.join('; ')}`, { danger: true, timeout: 4000 });
      return;
    }

    uploading.value += accepted.length;
    setAlert(`正在上传 ${accepted.length} 个视频...`);
    for (const file of accepted) {
      try {
        const video = await uploadMiniMaxVideo(file);
        pendingVideos.value.push({
          id: ++videoSeq,
          name: video.name || file.name,
          size: video.bytes || file.size,
          url: video.url,
        });
      } catch (error) {
        rejected.push(`${file.name || '视频'} (${(error as Error).message || '上传失败'})`);
      } finally {
        uploading.value = Math.max(0, uploading.value - 1);
      }
    }
    if (rejected.length) {
      setAlert(`部分视频未上传: ${rejected.join('; ')}`, { danger: true, timeout: 4000 });
    } else {
      hideAlert();
    }
  }

  function addFiles(fileList: FileList | File[] | null) {
    if (!fileList) return;
    const files = Array.from(fileList);
    const imageFiles: File[] = [];
    const docFiles: File[] = [];
    const videoFiles: File[] = [];
    files.forEach((file) => {
      if (isImageType(file.type)) imageFiles.push(file);
      else if (isVideoFile(file)) videoFiles.push(file);
      else if (isDocumentFile(file)) docFiles.push(file);
    });
    if (imageFiles.length) void addImages(imageFiles);
    if (docFiles.length) void uploadDocuments(docFiles);
    if (videoFiles.length) void uploadVideos(videoFiles);
  }

  function removePending(kind: 'image' | 'doc' | 'video', id: number) {
    if (kind === 'image') pendingImages.value = pendingImages.value.filter((item) => item.id !== id);
    else if (kind === 'doc') pendingDocs.value = pendingDocs.value.filter((item) => item.id !== id);
    else pendingVideos.value = pendingVideos.value.filter((item) => item.id !== id);
  }

  function clearAttachments() {
    pendingImages.value = [];
    pendingDocs.value = [];
    pendingVideos.value = [];
  }

  function openFilePicker() {
    fileInputRef.value?.click();
  }

  function onFileInputChange(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length) {
      addFiles(input.files);
    }
    // 清空，否则连续选同一个文件不会再触发 change
    input.value = '';
  }

  function onPaste(event: ClipboardEvent) {
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const files: File[] = [];
    if (clipboard.items && clipboard.items.length) {
      for (let i = 0; i < clipboard.items.length; i++) {
        const item = clipboard.items[i];
        if (item.kind !== 'file' || !isImageType(item.type)) continue;
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (!files.length && clipboard.files && clipboard.files.length) {
      for (let j = 0; j < clipboard.files.length; j++) {
        const file = clipboard.files[j];
        if (file && isImageType(file.type)) files.push(file);
      }
    }
    if (!files.length) return;
    event.preventDefault();
    void addImages(files);
  }

  function onDrop(event: DragEvent) {
    dragOver.value = false;
    const dataTransfer = event.dataTransfer;
    if (dataTransfer && dataTransfer.files && dataTransfer.files.length) {
      addFiles(dataTransfer.files);
    }
  }

  // ---------------- 组装 parts ----------------
  function buildParts(
    images: PendingImage[],
    docs: MiniMaxDocument[],
    videos: MiniMaxVideo[]
  ): MiniMaxPart[] {
    const parts: MiniMaxPart[] = [];
    const detail = imageDetail.value;
    docs.forEach((doc) => {
      if (doc.text) parts.push({ type: 'text', text: doc.text });
      doc.pages.forEach((page) => {
        parts.push({ type: 'image_url', imageUrl: { url: page.url, detail } });
      });
    });
    images.forEach((image) => {
      parts.push({ type: 'image_url', imageUrl: { url: image.dataUrl, detail } });
    });
    videos.forEach((video) => {
      parts.push({
        type: 'video_url',
        videoUrl: { url: video.url, detail, fps: VIDEO_FPS },
      });
    });
    return parts;
  }

  // ---------------- 发送 / 流式 ----------------
  function finishReply(msg: ChatMessage, errorMessage = '') {
    if (msg.streaming === false) return;
    msg.streaming = false;
    if (errorMessage) msg.error = errorMessage;
    if (msg.text) {
      history.value.push({ role: 'assistant', content: msg.text });
    }
    streaming.value = false;
    abortController.value = null;
    inputRef.value?.focus();
  }

  async function sendMessage(
    text?: string,
    presetImages?: PendingImage[],
    presetDocs?: MiniMaxDocument[],
    presetVideos?: MiniMaxVideo[]
  ) {
    if (streaming.value) return;
    if (uploading.value > 0) {
      setAlert('文件还在上传 / 解析中, 请稍候', { timeout: 2000 });
      return;
    }
    const message = (text !== undefined && text !== null ? String(text) : draft.value).trim();
    const images = presetImages ? presetImages.slice() : pendingImages.value.slice();
    const docs = presetDocs ? presetDocs.slice() : pendingDocs.value.slice();
    const videos = presetVideos ? presetVideos.slice() : pendingVideos.value.slice();
    if (!message && !images.length && !docs.length && !videos.length) {
      setAlert('请输入消息内容', { timeout: 2000 });
      inputRef.value?.focus();
      return;
    }

    hideAlert();
    draft.value = '';
    nextTick(autoGrow);

    messages.value.push({
      id: ++seq,
      role: 'user',
      text: message,
      reasoning: '',
      images,
      docs,
      videos,
      streaming: false,
      totalTokens: null,
      error: '',
    });
    history.value.push({ role: 'user', content: message });
    clearAttachments();
    userPinnedToBottom = true;

    const reply: ChatMessage = {
      id: ++seq,
      role: 'assistant',
      text: '',
      reasoning: '',
      streaming: true,
      totalTokens: null,
      error: '',
    };
    messages.value.push(reply);
    await nextTick();
    scrollToBottom(true);

    streaming.value = true;
    const controller = new AbortController();
    abortController.value = controller;

    const payloadHistory = history.value.slice(0, -1);
    const parts = buildParts(images, docs, videos);

    try {
      await streamMiniMaxChat({
        message,
        model: currentModel.value,
        history: payloadHistory,
        parts,
        webSearch: webSearch.value,
        signal: controller.signal,
        onChunk(chunk: MiniMaxChunk) {
          if (chunk.reasoning) reply.reasoning += chunk.reasoning;
          if (chunk.content) reply.text += chunk.content;
          if (typeof chunk.totalTokens === 'number') reply.totalTokens = chunk.totalTokens;
          scheduleScroll();
        },
        onError(messageText: string) {
          reply.error = messageText;
        },
      });
      finishReply(reply);
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        finishReply(reply);
      } else {
        finishReply(reply, (error as Error).message || '请求失败');
      }
    }
  }

  function stopStreaming() {
    abortController.value?.abort();
  }

  async function regenerate(msg: ChatMessage) {
    if (streaming.value) return;
    const index = messages.value.findIndex((item) => item.id === msg.id);
    if (index < 1) return;
    const userMsg = messages.value[index - 1];
    if (!userMsg || userMsg.role !== 'user') return;
    // 与旧页一致: 连同这条回复和对应的用户气泡一起移除, 再重发一次
    messages.value.splice(index - 1, 2);
    // 用剩余消息重建 history: 被停止的回复没有正文, 直接 splice(-2,2) 会误删上一轮问答
    history.value = messages.value
      .filter((item) => item.role === 'user' || (item.role === 'assistant' && item.text && !item.error))
      .map((item) => ({ role: item.role, content: item.text }));
    await sendMessage(userMsg.text, userMsg.images, userMsg.docs, userMsg.videos);
  }

  function clearAll() {
    abortController.value?.abort();
    messages.value = [];
    history.value = [];
    clearAttachments();
    draft.value = '';
    hideAlert();
    nextTick(() => {
      autoGrow();
      inputRef.value?.focus();
    });
  }

  // ---------------- 输入 ----------------
  function autoGrow() {
    const el = inputRef.value;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  function onEnter(event: KeyboardEvent) {
    // 中文输入法组字过程中的 Enter 不能当成发送
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  // ---------------- 模型列表 ----------------
  async function loadModels() {
    try {
      const data = await getMiniMaxModels();
      if (data.models?.length) {
        modelList.value = data.models;
        if (!data.models.includes(currentModel.value)) {
          currentModel.value = data.models[0];
        }
      }
      if (data.current) currentModel.value = data.current;
      if (data.capabilities) {
        capabilities.value = data.capabilities;
        webSearch.value = data.capabilities.webSearch;
      }
      if (data.configured === false) {
        setAlert('尚未配置 MiniMax API Key, 请设置环境变量 MINIMAX_API_KEY 后重启服务', {
          danger: true,
        });
      }
    } catch {
      // 模型列表拿不到不影响聊天
    }
  }

  onMounted(() => {
    try {
      isDark.value = localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      isDark.value = false;
    }
    autoGrow();
    void loadModels();
    inputRef.value?.focus();
  });

  onUnmounted(() => {
    abortController.value?.abort();
    if (alertTimer) window.clearTimeout(alertTimer);
  });
</script>

<style lang="less">
  @import url('./minimax.less');
</style>
