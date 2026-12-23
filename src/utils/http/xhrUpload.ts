import { useGlobSetting } from '@/hooks/setting';
import { useUser } from '@/store/modules/user';

/**
 * 带上传进度的 POST（multipart）。
 *
 * 为什么不用 alova：项目里的 alova 走 `adapterFetch`（fetch），fetch 没有上传进度事件，
 * 所以 n-upload 的 progress 永远停在 0 —— 传一个几百 MB 的视频时用户只能看到转圈。
 * 这里手写 XHR，只为了拿到 `upload.onprogress`；错误文案、satoken 头、
 * 以及后端 `RespResult{ok,code,message,data}` 的成败判定与 alova 拦截器保持一致。
 */
export function uploadWithProgress<T>(
  url: string,
  form: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  const { apiUrl, urlPrefix } = useGlobSetting();
  const token = useUser().getToken;
  const fullUrl = `${apiUrl || ''}${urlPrefix || ''}${url}`;

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', fullUrl, true);
    if (token) xhr.setRequestHeader('satoken', token);

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          // 只报 1~99：100 留给"服务端落盘/生成缩略图"，否则大文件会显示 100% 卡很久
          const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      let body: any = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        body = null;
      }
      if (xhr.status >= 400) {
        const detail =
          body?.message ||
          body?.error ||
          (xhr.status === 413 ? '文件过大（HTTP 413），超过服务器允许的上传大小' : '') ||
          `上传失败（HTTP ${xhr.status}）`;
        reject(new Error(detail));
        return;
      }
      // 后端业务失败同样是 HTTP 200 + ok:false，必须看 ok/code
      if (body && typeof body === 'object' && 'ok' in body && body.ok !== true && body.code !== 0) {
        reject(new Error(body.message || '上传失败'));
        return;
      }
      onProgress?.(100);
      resolve((body && 'data' in body ? body.data : body) as T);
    };
    xhr.onerror = () => reject(new Error('网络中断，上传失败'));
    xhr.ontimeout = () => reject(new Error('上传超时'));
    xhr.send(form);
  });
}
