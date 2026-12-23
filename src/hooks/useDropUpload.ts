import { ref, type Ref } from 'vue';
import { useMessage, type UploadFileInfo } from 'naive-ui';
import { formatBytesCompact } from '@/utils/format';
import { randomHexId } from '@/utils/secureContext';

export interface UseDropUploadOptions {
  /** 单文件上限（字节），同时给 `n-upload` 的 max-file-size 用 */
  maxBytes: number;
  /** 超限提示里那句限制文案，例如 `单张 200MB` / `单个视频 200MB` */
  limitText: string;
  /** 真正上传：file 是原始文件，fileName 是本端生成的 uuid 文件名，onPercent 喂给 n-upload */
  upload: (file: File, fileName: string, onPercent: (percent: number) => void) => Promise<string[] | undefined>;
  /** 当前登录账号（上传只落到自己目录，ADMIN 也一样） */
  owner: () => string;
  /** 一批传完之后刷新列表与 owner 计数（20 张图不要触发 40 次全量扫 SFTP） */
  reload: () => Promise<unknown>;
  /** 从上传列表删掉一项时，连带删掉服务端已落盘的文件 */
  removeRemote: (target: { name: string; owner: string }) => Promise<unknown>;
}

/**
 * gallery / media 两个图墙页共用的 n-upload 自定义上传流程。
 *
 * 两页原先各自抄了一份 customUpload + handleRemove：超限拦截、uuid 文件名、
 * 并发计数（一批传完只刷一次列表）、失败提示带上文件名与大小、从上传列表删除 = 删服务端文件。
 * 这些和"图片还是视频"无关，差别只有上传接口和文案，于是收在这里。
 */
export function useDropUpload(options: UseDropUploadOptions) {
  const message = useMessage();
  const fileList = ref<UploadFileInfo[]>([]) as Ref<UploadFileInfo[]>;
  /** fileId → 服务端文件名与归属，用于"从上传列表删掉 = 删服务端文件" */
  const uploaded = new Map<string, { name: string; owner: string }>();
  let inFlight = 0;

  async function customUpload({ file, onProgress, onFinish, onError }: any) {
    const raw = file.file as File;
    // 超限先在本页拦掉，直接说清"哪个文件、多大、上限多少"，不要只留一个红字
    if (raw && raw.size > options.maxBytes) {
      message.error(`「${raw.name}」${formatBytesCompact(raw.size)}，超过 ${options.limitText} 上限`, { duration: 6000 });
      onError();
      return;
    }
    // 文件名生成放在 try 里：crypto.randomUUID() 只在安全上下文存在，手机用 http://<局域网IP>
    // 打开时是 undefined，抛错后 n-upload 既没有 onFinish 也没有 onError，表现成"进度永远停在 0"
    inFlight += 1;
    try {
      const fileName = randomHexId();
      const names = await options.upload(raw, fileName, (percent) => onProgress({ percent }));
      const name = names?.[0];
      if (name) uploaded.set(file.id, { name, owner: options.owner() });
      onFinish({ file });
    } catch (error: any) {
      // 拦截器已把 413/502 翻成人话，这里补上"哪个文件、多大"
      const reason = error?.message || '上传失败';
      message.error(`「${raw?.name || '文件'}」${formatBytesCompact(raw?.size)} 上传失败：${reason}`, { duration: 6000 });
      onError();
    } finally {
      inFlight -= 1;
      if (inFlight === 0) await options.reload();
    }
  }

  /** 旧页 Dropzone 的 removedfile：删掉上传列表里的一项，连带删掉服务端文件 */
  async function handleRemove({ file }: { file: UploadFileInfo }) {
    const target = uploaded.get(file.id);
    fileList.value = fileList.value.filter((item) => item.id !== file.id);
    if (target) {
      uploaded.delete(file.id);
      await options.removeRemote(target);
      await options.reload();
    }
    return true;
  }

  /** 清空上传列表（Delete All 之后用，服务端文件由调用方统一清） */
  function reset() {
    uploaded.clear();
    fileList.value = [];
  }

  return { fileList, customUpload, handleRemove, reset, maxBytes: options.maxBytes };
}
