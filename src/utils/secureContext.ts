/**
 * 非安全上下文（insecure context）的 API 补齐。
 *
 * 背景：浏览器把「https 或 localhost」称为安全上下文，`Crypto.randomUUID()`、
 * `navigator.clipboard` 这类 API 只在安全上下文里存在。开发时手机通过
 * `http://<局域网IP>:8888` 打开 Vite，就是非安全上下文 —— 这些 API 直接是
 * `undefined`，一调用就抛 TypeError。
 *
 * 最坑的是它在 async 回调里抛：调用方（例如 naive-ui 的 n-upload 的 customUpload）
 * 既收不到 onFinish 也收不到 onError，界面表现成「进度永远停在 0、不报错、
 * 刷新后也没有结果」，从后端日志完全看不出问题，因为请求根本没发出去。
 *
 * 所以在入口（main.ts）最前面统一补齐，任何页面、以后新写的代码都不用再管：
 *   - crypto.randomUUID()        -> 用 crypto.getRandomValues() 拼 v4 uuid
 *   - navigator.clipboard.writeText() -> 退到 document.execCommand('copy')
 *
 * 真上线到 https 时这些 polyfill 会自动让位（只在缺失时定义）。
 */

/** 32 位十六进制随机串（去掉连字符的 uuid v4），用作上传文件名 */
function uuidV4NoDash(): string {
  const bytes = new Uint8Array(16);
  const c = globalThis.crypto;
  if (typeof c?.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** 带连字符的标准 uuid v4 字符串 */
function uuidV4(): string {
  const s = uuidV4NoDash();
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** 老浏览器/非安全上下文的复制兜底：临时 textarea + execCommand */
function legacyCopy(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  // 不能 display:none，否则选不中
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  const active = document.activeElement as HTMLElement | null;
  let ok = false;
  try {
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(ta);
    active?.focus?.();
  }
  return ok;
}

/** 只补缺失的成员，不覆盖浏览器原生实现 */
function defineIfMissing(target: any, key: string, value: unknown): void {
  if (!target) return;
  if (target[key]) return;
  try {
    Object.defineProperty(target, key, {
      value,
      configurable: true,
      writable: true,
      enumerable: false,
    });
  } catch {
    // 个别环境 crypto/navigator 属性不可写，忽略即可，调用处自己有兜底
  }
}

export function installSecureContextPolyfills(): void {
  if (typeof window === 'undefined') return;

  // 1) crypto.randomUUID（Secure context only）
  defineIfMissing(globalThis.crypto, 'randomUUID', uuidV4);

  // 2) navigator.clipboard.writeText（Secure context only）
  const nav: any = navigator;
  if (!nav.clipboard || typeof nav.clipboard.writeText !== 'function') {
    const clipboard = nav.clipboard || {};
    defineIfMissing(clipboard, 'writeText', async (text: string) => {
      if (!legacyCopy(String(text ?? ''))) {
        throw new Error('当前环境不支持自动复制，请手动选中后复制');
      }
    });
    defineIfMissing(nav, 'clipboard', clipboard);
  }
}

/** 供不依赖全局补丁的调用点直接生成上传文件名 */
export function randomHexId(): string {
  return uuidV4NoDash();
}
