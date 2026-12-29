import { Alova } from '@/utils/http/alova/index';
import { useUser } from '@/store/modules/user';
import { useGlobSetting } from '@/hooks/setting';
import { triggerDownload } from '@/utils/domUtils';

/**
 * 网络文件管理（后端 `NetFilesRestController`，/rest/net/files/*，当前实现是 SFTP）。
 *
 * 注意两件事：
 * 1. 这一组接口返回**裸对象**（不是 RespResult），所以每个请求都带 `isTransformResponse: false`
 *    关掉统一解包，否则 alova 会按 ok/code 判断成失败；
 * 2. 文件操作后必须拿到最新列表，GET 全部关掉内存缓存（cacheFor: 0）。
 */

/** 单个文件/目录，对应后端 com.ace.entities.SftpFile */
export interface SftpFileItem {
  fileName: string;
  name?: string;
  extension: string;
  fileType: string;
  directory: boolean;
  symbolicLink: boolean;
  size: number;
  permissions?: string;
  /** 相对挂载根的路径，前端拿它当唯一 key 和后续操作的 path */
  remotePath: string;
  fullPath?: string;
  lastModified?: string;
  lastModifiedEpochSecond: number;
  linkTarget?: string;
}

/** 分页结果，对应后端 com.ace.entities.SftpFiles */
export interface SftpPage {
  mount: string;
  path: string;
  items: SftpFileItem[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/** 当前用户的根目录（后端首次访问时自动创建） */
export interface CurrentUser {
  mount: string;
  account: string;
  /** 相对挂载根的路径，例如 /garlam */
  path: string;
  rootDir: string;
}

export interface PreviewResult {
  text: string;
  truncated: boolean;
  size: number;
}

export interface DeleteResult {
  deleted: number;
  failed: Array<{ path: string; code: string; message: string }>;
  /** false = 进了回收站(可还原), true = 直接删掉 */
  permanent?: boolean;
}

/** 同名冲突：后端不再静默覆盖，冲突项原样返回给前端问用户 */
export interface ConflictItem {
  path: string;
  target: string;
  name: string;
}

/** 复制/移动的结果：成功条数 + 失败明细（单条失败不影响其它条目）+ 同名冲突 */
export interface TransferResult {
  copied?: number;
  moved?: number;
  failed: Array<{ path: string; code: string; message: string }>;
  conflicts: ConflictItem[];
}

/** 覆盖 / 保留两者 —— 不传就是遇到同名直接报冲突 */
export interface TransferOptions {
  overwrite?: boolean;
  keepBoth?: boolean;
}

/**
 * 裸对象契约：关掉统一解包(cacheFor 关掉内存缓存，文件操作后必须拿最新列表)。
 * 注意这些自定义字段必须放在 meta 里 —— alova 只把 config.meta 透传给响应拦截器，
 * 平铺在 config 顶层是取不到的。
 * showError=false：错误提示由页面自己按业务语义出（比如"重名了"），避免全局再弹一条。
 */
const rawMeta = { cacheFor: 0, meta: { isTransformResponse: false, showError: false } } as const;

/**
 * rawMeta 关掉了解包，所以业务错误(409/ALREADY_EXISTS 等)会作为正常返回值回来。
 * 统一在这里转成异常，页面就能用 try/catch 按业务语义处理 ——
 * 否则"重命名撞名"会被当成成功，静默改错。
 */
async function guard<T>(request: Promise<T>): Promise<T> {
  const data = await request;
  if (data && typeof data === 'object' && typeof (data as { code?: unknown }).code === 'string') {
    const payload = data as unknown as { code: string; message?: string };
    const error = new Error(payload.message || payload.code) as Error & { code?: string };
    error.code = payload.code;
    throw error;
  }
  return data;
}

/** 进入文件管理页先调这个：后端按 users.user_account 定位 挂载根/<account>，不存在自动建 */
export function getCurrentUser(mount?: string) {
  return guard(Alova.Get<CurrentUser>('/rest/net/files/currentUser', { ...rawMeta, params: mount ? { mount } : {} }));
}

export function listFiles(params: {
  mount?: string;
  path: string;
  page?: number;
  pageSize?: number;
  keyword?: string;
}) {
  return guard(Alova.Get<SftpPage>('/rest/net/files/list', { ...rawMeta, params }));
}

export function previewFile(params: { mount?: string; path: string; maxBytes?: number }) {
  return guard(Alova.Get<PreviewResult>('/rest/net/files/preview', { ...rawMeta, params }));
}

export function makeDirectory(params: { mount?: string; path: string }) {
  return guard(Alova.Post<{ success: boolean; path?: string }>('/rest/net/files/mkdir', params, { ...rawMeta }));
}

export function renamePath(params: { mount?: string; from: string; to: string } & TransferOptions) {
  return guard(Alova.Post<{ success: boolean; path?: string }>('/rest/net/files/rename', params, { ...rawMeta }));
}

export function deletePaths(params: { mount?: string; paths: string[]; permanent?: boolean }) {
  return guard(Alova.Post<DeleteResult>('/rest/net/files/delete', params, { ...rawMeta }));
}

export function uploadFile(file: File, params: { mount?: string; path: string; overwrite?: boolean }) {
  const form = new FormData();
  form.append('file', file);
  if (params.mount) form.append('mount', params.mount);
  form.append('path', params.path);
  form.append('overwrite', String(params.overwrite ?? false));
  return guard(Alova.Post<SftpFileItem>('/rest/net/files/upload', form, { ...rawMeta }));
}

/* ============================================================
 *  分片上传（大文件）：4MB 一片，顺序送，最后 finish 合并
 *  用 XHR 而不是 alova：只有 XHR 的 upload.onprogress 能给出每片的上传进度
 * ============================================================ */

export interface ChunkUploadParams {
  mount?: string;
  /** 目标目录 */
  path: string;
  fileName: string;
  /** 一次上传的标识，别用中文/斜杠：后端会把它拼进临时文件名 */
  uploadId: string;
  index: number;
  chunk: Blob;
  onProgress?: (loadedBytes: number) => void;
}

function errorMessageOf(text: string, fallback: string) {
  try {
    const parsed = JSON.parse(text) as { message?: string; code?: string };
    return parsed.message ? `${parsed.message}` : fallback;
  } catch {
    return fallback;
  }
}

export function uploadChunk(params: ChunkUploadParams) {
  const { apiUrl, urlPrefix } = useGlobSetting();
  const token = useUser().getToken;
  const form = new FormData();
  form.append('fileName', params.fileName);
  form.append('uploadId', params.uploadId);
  form.append('index', String(params.index));
  form.append('path', params.path);
  if (params.mount) form.append('mount', params.mount);
  form.append('chunk', params.chunk, `${params.uploadId}-${params.index}.part`);
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${apiUrl}${urlPrefix}/rest/net/files/uploadChunk`);
    if (token) xhr.setRequestHeader('satoken', token);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) params.onProgress?.(event.loaded);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress?.(params.chunk.size);
        resolve();
        return;
      }
      reject(new Error(errorMessageOf(xhr.responseText, `分片上传失败 (HTTP ${xhr.status})`)));
    };
    xhr.onerror = () => reject(new Error('分片上传失败: 网络错误'));
    xhr.onabort = () => reject(new Error('分片上传已取消'));
    xhr.send(form);
  });
}

/** 合并分片：后端校验总大小后改名成正式文件 */
export function finishUpload(params: {
  mount?: string;
  path: string;
  fileName: string;
  uploadId: string;
  size: number;
  overwrite?: boolean;
}) {
  return guard(Alova.Post<SftpFileItem>('/rest/net/files/finishUpload', { ...params }, { ...rawMeta }));
}

/** 新建文件；content 省略就是空文件，overwrite 默认 false（同名返回 409） */
export function createFile(params: { mount?: string; path: string; content?: string; overwrite?: boolean }) {
  return guard(Alova.Post<SftpFileItem>('/rest/net/files/createFile', params, { ...rawMeta }));
}

/** 保存文本编辑器的内容（覆盖写） */
export function saveText(params: { mount?: string; path: string; content: string }) {
  return guard(Alova.Post<SftpFileItem>('/rest/net/files/saveText', params, { ...rawMeta }));
}

/** 复制到目录；同名且 overwrite=false 时后端自动改名成 name (1).ext */
export function copyItems(params: { mount?: string; sources: string[]; targetDir: string } & TransferOptions) {
  return guard(Alova.Post<TransferResult>('/rest/net/files/copy', params, { ...rawMeta }));
}

/** 移动到目录：剪贴板"剪切粘贴"与拖拽移动走这里 */
export function moveItems(params: { mount?: string; sources: string[]; targetDir: string } & TransferOptions) {
  return guard(Alova.Post<TransferResult>('/rest/net/files/move', params, { ...rawMeta }));
}

/** 单个条目的属性，右键"属性/show info"用 */
export function statPath(params: { mount?: string; path: string }) {
  return guard(Alova.Get<SftpFileItem>('/rest/net/files/stat', { ...rawMeta, params }));
}

/** 递归搜索(后端限制 300 条/深度 6, 够用); 临时文件与回收站不会出现在结果里 */
export function searchFiles(params: { mount?: string; path: string; keyword: string; limit?: number; maxDepth?: number }) {
  return guard(Alova.Get<SftpFileItem[]>('/rest/net/files/search', { ...rawMeta, params }));
}

/** 回收站条目 */
export interface TrashItem {
  id: string;
  name: string;
  path: string;
  deletedAt: number;
  size: number;
  directory: boolean;
}

/** 回收站列表分页结构（按删除时间倒序） */
export interface TrashPage {
  items: TrashItem[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export function listTrash(params: { mount?: string; page?: number; pageSize?: number } = {}) {
  return guard(Alova.Get<TrashPage>('/rest/net/files/trash', { ...rawMeta, params }));
}

export function restoreTrash(params: { mount?: string; ids: string[] }) {
  return guard(
    Alova.Post<{ restored: number; failed: Array<{ id: string; message: string }>; conflicts: ConflictItem[] }>(
      '/rest/net/files/trash/restore',
      params,
      { ...rawMeta },
    ),
  );
}

export function emptyTrash(params: { mount?: string } = {}) {
  return guard(Alova.Post<{ removed: number }>('/rest/net/files/trash/empty', params, { ...rawMeta }));
}

/** 彻底删除回收站里的指定项（不可恢复） */
export function deleteTrashItems(params: { mount?: string; ids: string[] }) {
  return guard(
    Alova.Post<{ deleted: number; failed: Array<{ path: string; code: string; message: string }> }>(
      '/rest/net/files/trash/delete',
      params,
      { ...rawMeta },
    ),
  );
}

/** 换一张下载票据: 浏览器原生下载带不上 header, 票据放 URL 上, 15 分钟有效 */
function createTicket(paths: string[]) {
  return Alova.Post<{ ticket: string; expiresIn: number }>('/rest/net/files/ticket', { paths }, { ...rawMeta });
}

function baseUrl() {
  const { apiUrl, urlPrefix } = useGlobSetting();
  return `${apiUrl}${urlPrefix}/rest/net/files`;
}

/** 下载单个文件(先换票据再交给浏览器) */
export async function downloadFile(params: { mount?: string; path: string }) {
  const { ticket } = await createTicket([params.path]);
  const query = new URLSearchParams({ ticket });
  if (params.mount) query.set('mount', params.mount);
  triggerDownload(`${baseUrl()}/download?${query.toString()}`);
  return params.path.split('/').pop() || 'download';
}

/** 打包下载: 目录递归 / 多选(文件+目录混合) */
export async function downloadZip(params: { mount?: string; paths: string[] }) {
  const { ticket } = await createTicket(params.paths);
  const query = new URLSearchParams({ ticket });
  if (params.mount) query.set('mount', params.mount);
  triggerDownload(`${baseUrl()}/downloadZip?${query.toString()}`);
  const name = params.paths.length === 1 ? `${params.paths[0].split('/').pop()}.zip` : `files-${params.paths.length}.zip`;
  return name;
}

/**
 * 批量换一张"缩略图票据", 覆盖一组路径。
 * 一个目录只 POST 一次, 不必每张图各换一次票。
 */
export async function thumbTicket(paths: string[]) {
  const { ticket } = await createTicket(paths);
  return ticket;
}

/**
 * 缩略图地址: 直接放进 <img src>, 后端即时生成(不落盘)。
 * w 只接受 96/160/200/400/1600(后端会夹到最近一档); 生成不出来时后端返回 4xx,
 * 由前端回落到文件图标。
 */
export function thumbUrl(params: { mount?: string; path: string; ticket: string; width?: number }) {
  const query = new URLSearchParams({ ticket: params.ticket, path: params.path, w: String(params.width ?? 200) });
  if (params.mount) query.set('mount', params.mount);
  return `${baseUrl()}/thumb?${query.toString()}`;
}

/**
 * 全屏预览用的大图地址: 后端按最大边 1600 重编码成 JPEG。
 * 手机原图(3000+ 边长)直接当 <img> 在部分浏览器里不绘制, 走这张更稳也更省流量。
 * 后端做不出来(格式不支持、原图过大)时返回 4xx, 由调用方退回原图地址。
 */
export async function previewImageUrl(params: { mount?: string; path: string }) {
  const ticket = await thumbTicket([params.path]);
  return thumbUrl({ mount: params.mount, path: params.path, ticket, width: 1600 });
}

/**
 * 取一个可以直接放进 <n-image src> / <iframe src> 的地址(票据在 query 上)。
 * 不再走 blob: 大图不会整块进内存, 也不会因为 revoke 时机踩浏览器差异。
 * inline=true 时后端返回 Content-Disposition: inline + 按扩展名的 Content-Type,
 * 这样 <iframe> 会直接渲染(PDF), 而不是触发下载。
 * 注意票据 15 分钟过期, 过期后需要重新打开文件。
 */
export async function signedFileUrl(params: { mount?: string; path: string; inline?: boolean }) {
  const { ticket } = await createTicket([params.path]);
  const query = new URLSearchParams({ ticket });
  if (params.mount) query.set('mount', params.mount);
  if (params.inline) query.set('inline', '1');
  return `${baseUrl()}/download?${query.toString()}`;
}

/** 分片上传断点: 远端临时文件已收到多少字节(没有就 0) */
export function uploadStat(params: { mount?: string; path: string; fileName: string; uploadId: string }) {
  return guard(Alova.Get<{ received: number }>('/rest/net/files/uploadStat', { ...rawMeta, params }));
}
