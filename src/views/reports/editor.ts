import MarkdownIt from 'markdown-it';
import { getAuthToken, loadEditormd } from './editormd';

/** 旧页 detail.html 的 view mode 用 marked.js 渲染；这里用项目已有的 markdown-it，选项对齐 GFM 默认行为 */
const md = new MarkdownIt({ html: true, linkify: true, breaks: false });

/**
 * 旧页 markdown 里的图片地址是 /ace/image/get/{file}，受 HttpSession 保护，
 * SPA 里必须换成 /api/reports/image/{file} 才能显示。
 */
/**
 * 图片端点（/api/reports/image/**）现在要求登录态，但 `<img src>` 没法带 satoken 头，
 * 所以统一走 `?token=<satoken>` 兜底；没有 token 时原样返回（未登录会被后端 401）。
 */
export function withToken(url: string): string {
  if (url.includes('token=')) {
    return url;
  }
  const token = getAuthToken();
  if (!token) {
    return url;
  }
  return `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
}

/**
 * 旧页 markdown 里的图片地址是 /ace/image/get/{file}，受 HttpSession 保护，
 * SPA 里必须换成 /api/reports/image/{file} 才能显示（并补上 ?token=）。
 */
export function rewriteImageUrls(html: string): string {
  return html
    .replace(/\/ace\/image\/get\//g, '/api/reports/image/')
    .replace(/(src=")(\/api\/reports\/image\/[^"?]+)(")/g, (_m: string, head: string, url: string, tail: string) => `${head}${withToken(url)}${tail}`);
}

export function renderMarkdown(source: string): string {
  if (!source || !source.trim()) {
    return '';
  }
  // 旧页 store 的 markdown 以 [TOC] 开头（editor.md 的目录占位），渲染前去掉
  const cleaned = source.replace(/^\s*\[TOC\]\s*$/gim, '');
  return rewriteImageUrls(md.render(cleaned));
}

export interface ReportEditor {
  getMarkdown: () => string;
  setMarkdown: (value: string) => void;
  destroy: () => void;
}

/**
 * 按旧页 issue.html / detail.html 的 editor.md 配置挂载编辑器：
 * 100% 宽、高 768、单栏同步滚动、关闭 emoji、图片上传走 /api/reports/upload。
 */
export async function mountReportEditor(
  containerId: string,
  initialMarkdown: string,
  onReady?: () => void
): Promise<ReportEditor> {
  await loadEditormd();
  const factory = window.editormd;
  if (!factory) {
    throw new Error('editor.md 加载失败');
  }
  window.imageUploadedId = [];

  // editormd 的 cm 要等 onload 之后才可用，之前调 setMarkdown 会报 setValue undefined
  let markReady: () => void = () => {};
  const ready = new Promise<void>((resolve) => {
    markReady = resolve;
  });

   
  const editor: any = factory(containerId, {
    width: '100%',
    height: 768,
    syncScrolling: 'single',
    emoji: false,
    path: '/editor-assets/lib/',
    imageUpload: true,
    imageFormats: ['jpg', 'jpeg', 'gif', 'png', 'bmp', 'webp', 'mp4'],
    imageUploadURL: withToken('/api/reports/upload'),
    onload(this: any) {
      const textarea = this.cm?.getTextArea?.();
      if (textarea) {
        textarea.addEventListener('paste', (e: ClipboardEvent) => handlePasteImage(this, e));
      }
      // 编辑态预览用的是原始 markdown，旧的 /ace/image/get/ 会被 HttpSession 拦截成登录页，
      // 这里把预览区里的图片地址改成 /api/reports/image/（存储内容不动，旧站仍可用）
      const host = document.getElementById(containerId);
      if (host) {
        keepPreviewImagesLoadable(host);
      }
      markReady();
      onReady?.();
    },
  });

  // textarea 已带上初始内容；若编辑器初始化后内容为空则补写一次
  ready.then(() => {
    if (initialMarkdown && !editor.getMarkdown?.()) {
      editor.setMarkdown?.(initialMarkdown);
    }
  });

  return {
    getMarkdown: () => editor.getMarkdown?.() ?? '',    setMarkdown: (value: string) => {
      ready.then(() => editor.setMarkdown?.(value));
    },
    destroy: () => {
      try {
        editor?.destroy?.();
      } catch {
        // 编辑器未完全初始化时销毁会抛错，忽略即可
      }
    },
  };
}

/** 与旧页一致的粘贴图片上传：先插占位，上传成功后替换成 ![](url) */function handlePasteImage(editor: any, event: ClipboardEvent) {
  const data = event.clipboardData;
  if (!data || !editor?.cm) {
    return;
  }
  let file: File | null = null;
  for (let i = 0; i < data.items.length; i++) {
    const item = data.items[i];
    if (item.kind !== 'file') {
      continue;
    }
    const candidate = item.getAsFile();
    if (candidate && /^image\//i.test(candidate.type)) {
      file = candidate;
      break;
    }
  }
  if (!file) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();

  const pending = file;
  const name = pending.name || `paste-${Date.now()}.png`;
  const placeholder = `![${name}]()`;
  const hint = '```\n[上传中] ' + name + '\n```\n';
  editor.cm.replaceSelection('\n' + placeholder + '\n' + hint);

  const form = new FormData();
  form.append('editormd-image-file', pending);
  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/reports/upload', true);
  const token = getAuthToken();
  if (token) {
    xhr.setRequestHeader('satoken', token);
  }
  xhr.onload = () => {
    let payload: { success?: number; message?: string; url?: string } = {};
    try {
      payload = JSON.parse(xhr.responseText);
    } catch {
      payload = {};
    }
    const current = editor.getMarkdown() as string;
    if (payload.success === 1 && payload.url) {
      const next = current
        .split(placeholder)
        .join(`![${name}](${payload.url})`)
        .split(hint)
        .join('')
        .replace(/\n{3,}/g, '\n\n');
      editor.setMarkdown(next);
      editor.cm.focus();
    } else {
      const failed = '> [上传失败] ' + (payload.message || '未知错误');
      const next = current.split(placeholder).join(failed).split(hint).join('').replace(/\n{3,}/g, '\n\n');
      editor.setMarkdown(next);
    }
  };
  xhr.send(form);
}

/**
 * 编辑态预览里的图片修正：把 /ace/image/get/ 换成 /api/reports/image/。
 * editormd 预览直接吃原始 markdown，不经过 renderMarkdown，所以单独兜一层。
 */
function keepPreviewImagesLoadable(host: HTMLElement) {
  const rewrite = () => {
    host.querySelectorAll<HTMLImageElement>('img[src^="/ace/image/get/"]').forEach((img) => {
      const raw = img.getAttribute('src');
      if (raw) {
        img.setAttribute('src', withToken(raw.replace('/ace/image/get/', '/api/reports/image/')));
      }
    });
  };
  rewrite();
  const preview = host.querySelector('.editormd-preview-container');
  if (preview) {
    new MutationObserver(rewrite).observe(preview, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });
  }
}
