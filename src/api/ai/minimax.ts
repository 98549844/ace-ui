import { useUser } from '@/store/modules/user';

/**
 * MiniMax 对话接口。
 * <p>
 * 旧页（ace/modules/ai/minimax/index.html + minimax-chat.js）直接用 fetch 请求
 * `/rest/ace/ai/minimax/*`，靠 cookie 认证；SPA 是跨域/无 cookie 的形态，必须显式带
 * `satoken` 请求头，所以这里统一在 fetch 层加鉴权头，不经过 alova：
 * 流式响应（text/event-stream）和 multipart 上传都不适合走普通 JSON 拦截器。
 */

const BASE = '/rest/ace/ai/minimax';

/** 后端返回的模型列表 */
export interface MiniMaxModels {
  models: string[];
  current: string;
  /** 后端是否配置了 MINIMAX_API_KEY */
  configured: boolean;
  /** 能力开关: 是否支持联网搜索 */
  capabilities?: { webSearch: boolean };
}

/** 服务端解析出来的文档（PDF / Word / Excel / CSV / TXT） */
export interface MiniMaxDocument {
  id: number;
  name: string;
  kind: string;
  summary: string;
  text: string;
  pages: Array<{ page: number; url: string }>;
  stats: Record<string, number | boolean>;
}

/** 已上传到 MiniMax Files API 的视频引用 */
export interface MiniMaxVideo {
  id: number;
  name: string;
  size: number;
  /** 形如 mm_file://467237526172175 */
  url: string;
}

/** 一条对话历史（只带文字，附件不重传） */
export interface MiniMaxHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

/** 本轮携带的多模态内容块，字段与后端 MiniMaxContentPart 对齐 */
export type MiniMaxPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; imageUrl: { url: string; detail: string } }
  | { type: 'video_url'; videoUrl: { url: string; detail: string; fps: number } };

/** 一轮流式回复的增量帧 */
export interface MiniMaxChunk {
  content?: string;
  reasoning?: string;
  totalTokens?: number;
}

interface RespResult<T> {
  ok?: boolean;
  code?: number;
  message?: string;
  data?: T;
}

/** 请求头：sa-token 的 token-name 是 satoken，必须用这个键 */
function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const userStore = useUser();
  const token = userStore.getToken;
  const headers: Record<string, string> = { ...extra };
  if (token) {
    headers.satoken = token;
  }
  return headers;
}

/** 从错误响应里取后端文案（RespResult.message），拿不到就用 HTTP 状态 */
async function extractError(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const json = JSON.parse(text);
    if (json && json.message) {
      return json.message;
    }
  } catch {
    // 不是 JSON，用原文
  }
  return text || `HTTP ${response.status}`;
}

/** 解包 RespResult，失败时抛出后端文案 */
function unwrap<T>(payload: RespResult<T> | null, fallback: string): T {
  if (!payload || payload.ok !== true || !payload.data) {
    throw new Error(payload?.message || fallback);
  }
  return payload.data;
}

/** GET 模型列表 */
export async function getMiniMaxModels(): Promise<MiniMaxModels> {
  const response = await fetch(`${BASE}/models`, {
    headers: authHeaders({ Accept: 'application/json' }),
  });
  if (!response.ok) {
    throw new Error(await extractError(response));
  }
  return unwrap<MiniMaxModels>(await response.json(), '模型列表获取失败');
}

/** 上传文档，由服务端解析成正文 + 页面截图 */
export async function uploadMiniMaxDocument(file: File): Promise<MiniMaxDocument> {
  const form = new FormData();
  form.append('file', file, file.name);
  const response = await fetch(`${BASE}/upload`, {
    method: 'POST',
    headers: authHeaders({ Accept: 'application/json' }),
    body: form,
  });
  if (!response.ok) {
    throw new Error(await extractError(response));
  }
  return unwrap<MiniMaxDocument>(await response.json(), '文档解析失败');
}

/** 上传视频，换回一个 mm_file:// 引用 */
export async function uploadMiniMaxVideo(
  file: File
): Promise<{ name: string; url: string; bytes: number }> {
  const form = new FormData();
  form.append('file', file, file.name);
  const response = await fetch(`${BASE}/video/upload`, {
    method: 'POST',
    headers: authHeaders({ Accept: 'application/json' }),
    body: form,
  });
  if (!response.ok) {
    throw new Error(await extractError(response));
  }
  return unwrap<{ name: string; url: string; bytes: number }>(
    await response.json(),
    '视频上传失败'
  );
}

/**
 * 解析 fetch 的 SSE 字节流：按空行切帧，把 event/data 交给回调。
 * <p>
 * 与旧页 consumeSse 一致，多行 data 用 \n 拼接。
 */
async function consumeSse(
  response: Response,
  onEvent: (event: string, data: string) => void
): Promise<void> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
   
  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      if (buffer.trim()) dispatchFrame(buffer, onEvent);
      return;
    }
    buffer += decoder.decode(value, { stream: true });
    buffer = buffer.replace(/\r\n/g, '\n');
    let index = buffer.indexOf('\n\n');
    while (index !== -1) {
      const frame = buffer.substring(0, index);
      buffer = buffer.substring(index + 2);
      dispatchFrame(frame, onEvent);
      index = buffer.indexOf('\n\n');
    }
  }
}

/** 把一帧 `event:` / `data:` 文本拆成事件名和载荷 */
function dispatchFrame(frame: string, onEvent: (event: string, data: string) => void): void {
  let event = 'message';
  const dataLines: string[] = [];
  frame.split('\n').forEach((line) => {
    if (!line || line.charAt(0) === ':') return;
    const separator = line.indexOf(':');
    const field = separator === -1 ? line : line.substring(0, separator);
    let value = separator === -1 ? '' : line.substring(separator + 1);
    if (value.charAt(0) === ' ') value = value.substring(1);
    if (field === 'event') event = value;
    else if (field === 'data') dataLines.push(value);
  });
  if (!dataLines.length) return;
  onEvent(event, dataLines.join('\n'));
}

interface ChatParams {
  message: string;
  model: string;
  history: MiniMaxHistoryItem[];
  parts: MiniMaxPart[];
  /** 是否启用联网搜索 (MiniMax 服务端工具) */
  webSearch?: boolean;
  signal: AbortSignal;
  onChunk: (chunk: MiniMaxChunk) => void;
  onError: (message: string) => void;
}

/** POST 流式对话，返回的 Promise 在流结束时 resolve */
export async function streamMiniMaxChat(params: ChatParams): Promise<void> {
  const { message, model, history, parts, webSearch, signal, onChunk, onError } = params;
  const payload: Record<string, unknown> = { message, model, history };
  if (parts.length) payload.parts = parts;
  if (typeof webSearch === 'boolean') payload.webSearch = webSearch;

  const response = await fetch(`${BASE}/chat`, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    }),
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    throw new Error(await extractError(response));
  }

  await consumeSse(response, (event, data) => {
    if (event === 'chunk') {
      try {
        onChunk(JSON.parse(data) as MiniMaxChunk);
      } catch {
        // 非法 JSON 直接跳过这一帧
      }
    } else if (event === 'error') {
      onError(data);
    }
  });
}
