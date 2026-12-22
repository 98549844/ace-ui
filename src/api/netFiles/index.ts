import { Alova } from '@/utils/http/alova/index';
import { useUser } from '@/store/modules/user';
import { useGlobSetting } from '@/hooks/setting';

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

/** 挂载点 */
export interface RemoteMount {
  name: string;
  rootDir: string;
  default: boolean;
  liveSessions: number;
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
}

/** 复制/移动的结果：成功条数 + 失败明细（单条失败不影响其它条目） */
export interface TransferResult {
  copied?: number;
  moved?: number;
  failed: Array<{ path: string; code: string; message: string }>;
}

/**
 * 裸对象契约：关掉统一解包(cacheFor 关掉内存缓存，文件操作后必须拿最新列表)。
 * 注意这些自定义字段必须放在 meta 里 —— alova 只把 config.meta 透传给响应拦截器，
 * 平铺在 config 顶层是取不到的。
 * showError=false：错误提示由页面自己按业务语义出（比如"重名了"），避免全局再弹一条。
 */
const rawMeta = { cacheFor: 0, meta: { isTransformResponse: false, showError: false } } as const;

export function getMounts() {
  return Alova.Get<RemoteMount[]>('/rest/net/files/mounts', { ...rawMeta });
}

/** 进入文件管理页先调这个：后端按 users.user_account 定位 挂载根/<account>，不存在自动建 */
export function getCurrentUser(mount?: string) {
  return Alova.Get<CurrentUser>('/rest/net/files/currentUser', { ...rawMeta, params: mount ? { mount } : {} });
}

export function listFiles(params: {
  mount?: string;
  path: string;
  page?: number;
  pageSize?: number;
  keyword?: string;
}) {
  return Alova.Get<SftpPage>('/rest/net/files/list', { ...rawMeta, params });
}

export function previewFile(params: { mount?: string; path: string; maxBytes?: number }) {
  return Alova.Get<PreviewResult>('/rest/net/files/preview', { ...rawMeta, params });
}

export function makeDirectory(params: { mount?: string; path: string }) {
  return Alova.Post<{ success: boolean }>('/rest/net/files/mkdir', params, { ...rawMeta });
}

export function renamePath(params: { mount?: string; from: string; to: string }) {
  return Alova.Post<{ success: boolean }>('/rest/net/files/rename', params, { ...rawMeta });
}

export function deletePaths(params: { mount?: string; paths: string[] }) {
  return Alova.Post<DeleteResult>('/rest/net/files/delete', params, { ...rawMeta });
}

export function uploadFile(file: File, params: { mount?: string; path: string; overwrite?: boolean }) {
  const form = new FormData();
  form.append('file', file);
  if (params.mount) form.append('mount', params.mount);
  form.append('path', params.path);
  form.append('overwrite', String(params.overwrite ?? false));
  return Alova.Post<SftpFileItem>('/rest/net/files/upload', form, { ...rawMeta });
}

/** 新建文件；content 省略就是空文件，overwrite 默认 false（同名返回 409） */
export function createFile(params: { mount?: string; path: string; content?: string; overwrite?: boolean }) {
  return Alova.Post<SftpFileItem>('/rest/net/files/createFile', params, { ...rawMeta });
}

/** 保存文本编辑器的内容（覆盖写） */
export function saveText(params: { mount?: string; path: string; content: string }) {
  return Alova.Post<SftpFileItem>('/rest/net/files/saveText', params, { ...rawMeta });
}

/** 复制到目录；同名且 overwrite=false 时后端自动改名成 name (1).ext */
export function copyItems(params: { mount?: string; sources: string[]; targetDir: string; overwrite?: boolean }) {
  return Alova.Post<TransferResult>('/rest/net/files/copy', params, { ...rawMeta });
}

/** 移动到目录：剪贴板"剪切粘贴"与拖拽移动走这里 */
export function moveItems(params: { mount?: string; sources: string[]; targetDir: string }) {
  return Alova.Post<TransferResult>('/rest/net/files/move', params, { ...rawMeta });
}

/** 单个条目的属性，右键"属性/show info"用 */
export function statPath(params: { mount?: string; path: string }) {
  return Alova.Get<SftpFileItem>('/rest/net/files/stat', { ...rawMeta, params });
}

/** 从 Content-Disposition 里取文件名（后端已按 RFC 5987 给了 filename*） */
function fileNameFromDisposition(header: string | null): string {
  if (!header) return '';
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      return utf8[1];
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain?.[1] ?? '';
}

/**
 * 下载：走浏览器原生 fetch（后端要 satoken 请求头，a 标签带不上），拿到 blob 再触发保存。
 * 大文件会整块进内存，后续要断点/秒开再改成直链 + token 查询参数。
 */
export async function downloadFile(params: { mount?: string; path: string }) {
  const { apiUrl, urlPrefix } = useGlobSetting();
  const token = useUser().getToken;
  const query = new URLSearchParams({ path: params.path });
  if (params.mount) query.set('mount', params.mount);
  const response = await fetch(`${apiUrl}${urlPrefix}/rest/net/files/download?${query.toString()}`, {
    headers: token ? { satoken: token } : {},
  });
  if (!response.ok) {
    throw new Error(`下载失败 (HTTP ${response.status})`);
  }
  const blob = await response.blob();
  const name =
    fileNameFromDisposition(response.headers.get('Content-Disposition')) ||
    params.path.split('/').pop() ||
    'download';
  saveBlob(blob, name);
  return name;
}

/**
 * 打包下载：目录递归 / 多选（文件+目录混合）都用它，后端边读边打 zip。
 */
export async function downloadZip(params: { mount?: string; paths: string[] }) {
  const { apiUrl, urlPrefix } = useGlobSetting();
  const token = useUser().getToken;
  const query = new URLSearchParams();
  if (params.mount) query.set('mount', params.mount);
  params.paths.forEach((path) => query.append('paths', path));
  const response = await fetch(`${apiUrl}${urlPrefix}/rest/net/files/downloadZip?${query.toString()}`, {
    headers: token ? { satoken: token } : {},
  });
  if (!response.ok) {
    throw new Error(`打包下载失败 (HTTP ${response.status})`);
  }
  const blob = await response.blob();
  const name = fileNameFromDisposition(response.headers.get('Content-Disposition')) || 'files.zip';
  saveBlob(blob, name);
  return name;
}

/**
 * 取一个可以直接放进 <n-image src> 的 blob URL（图片预览用）。
 * 调用方负责在不需要时 URL.revokeObjectURL。
 */
export async function fetchBlobUrl(params: { mount?: string; path: string }) {
  const { apiUrl, urlPrefix } = useGlobSetting();
  const token = useUser().getToken;
  const query = new URLSearchParams({ path: params.path });
  if (params.mount) query.set('mount', params.mount);
  const response = await fetch(`${apiUrl}${urlPrefix}/rest/net/files/download?${query.toString()}`, {
    headers: token ? { satoken: token } : {},
  });
  if (!response.ok) {
    throw new Error(`读取文件失败 (HTTP ${response.status})`);
  }
  return URL.createObjectURL(await response.blob());
}

function saveBlob(blob: Blob, name: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}
