import { Alova } from '@/utils/http/alova/index';
import { uploadWithProgress } from '@/utils/http/xhrUpload';

/**
 * Gallery 图片墙。后端出口是 `GalleryApiController`（/api/gallery/*）。
 *
 * 2026-12 起图片不再存数据库、不再放容器本地目录，而是直接落在 SFTP：
 * `挂载根/<userAccount>/gallery/`，所以接口一律以 owner + 文件名 定位图片。
 * 权限：普通用户只能读写自己目录，ADMIN 可读全部、也可操作他人图片。
 */
export interface GalleryItem {
  /** 图片所属账号（SFTP 下的一级目录） */
  owner: string;
  /** 完整文件名，含后缀，如 3f2a...c1.jpg */
  name: string;
  /** 去后缀的文件名 */
  fileName: string;
  /** 后缀，带点，如 .jpg */
  ext: string;
  size?: number;
  /** 秒级时间戳，前端拼在图片 URL 的 v= 上破缓存 */
  lastModified?: number;
  /** 缩略图自己的秒级时间戳；rotate 时缩略图先转、原图后台转，所以缩略图要用它做 v= */
  thumbModified?: number;
  /** 这张图当前排队/执行中的旋转次数（>1 表示刚点的那次是追加在队列后面） */
  pending?: number;
}

export interface GalleryPage {
  items: GalleryItem[];
  page: number;
  pageSize: number;
  /** 命中范围内的图片总数，用来判断还有没有下一页 */
  total: number;
}

/**
 * 分页取图（SFTP 侧列目录后按修改时间倒序再切片）。
 * owners 可多选（逗号拼给后端）；ADMIN 不传 owners 时后端返回全部账号；
 * keyword 走后端 userAccount like（模糊、不区分大小写），输入 "ali" 也能命中 "im-alice"。
 */
export function getGalleryImages(
  page: number,
  pageSize = 30,
  owners?: string[],
  keyword?: string,
  sort?: string
) {
  // cacheFor: 0 关掉 GET 内存缓存：上传/旋转/删除后必须拿到最新列表，否则图墙不刷新
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (owners && owners.length) query.set('owners', owners.join(','));
  if (keyword) query.set('keyword', keyword);
  if (sort) query.set('sort', sort);
  return Alova.Get<GalleryPage>(`/api/gallery/list?${query.toString()}`, { cacheFor: 0 });
}

/**
 * 批量取缩略图：一次请求拿回整页图墙的图片（后端返回 { "owner/name": dataURI }）。
 * 替代「每张图一个 /api/gallery/image 请求」——一页 30 张曾经就是 30 次往返。
 */
export function getGalleryThumbs(items: string[]) {
  if (!items.length) return Promise.resolve<Record<string, string>>({});
  const query = new URLSearchParams({ items: items.join(',') });
  return Alova.Get<Record<string, string>>(`/api/gallery/thumbs?${query.toString()}`, { cacheFor: 0 });
}

/** 账号列表（给 ADMIN 的 owner 多选下拉；普通用户调用后端返回 403） */
export interface GalleryOwner {  owner: string;
  count: number;
  lastModified?: number;
}

/**
 * 下拉首屏账号：DB 最近更新的 100 个 userAccount ∪ SFTP 根目录 ∪ 自己。
 * 不把整张 users 表拉给前端（几百条塞进下拉既危险也没必要）。
 */
export function getGalleryOwners() {
  return Alova.Get<GalleryOwner[]>('/api/gallery/owners', { cacheFor: 0 });
}

/** 下拉按需搜索：本地列表里没有命中时才调，后端 userAccount like 取前 100 条 */
export function searchGalleryOwners(keyword: string) {
  const query = new URLSearchParams({ keyword });
  return Alova.Get<GalleryOwner[]>(`/api/gallery/owners/search?${query.toString()}`, { cacheFor: 0 });
}

/**
 * 上传单张图片。文件名沿用调用方传入的 uuid（与旧 Dropzone 一致），
 * owner 不传即上传到自己的 gallery 目录。
 */
export function uploadGalleryImage(
  file: File,
  uuid: string,
  onProgress?: (percent: number) => void,
  owner?: string
) {
  const form = new FormData();
  form.append('files', file);
  form.append('uuid', uuid);
  if (owner) form.append('owner', owner);
  // 走 XHR 才能拿到上传进度（alova 的 fetch 适配器没有 onUploadProgress）
  return uploadWithProgress<string[]>('/api/gallery/upload', form, onProgress);
}

/** 删除单张图片，参数是完整文件名（含后缀） */
export function deleteGalleryImage(name: string, owner?: string) {
  const query = new URLSearchParams({ name });
  if (owner) query.set('owner', owner);
  return Alova.Delete<boolean>(`/api/gallery/file?${query.toString()}`);
}

/** 批量删除（图墙多选）：names 逗号分隔，全部走同一个 owner */
export function deleteGalleryImages(names: string[], owner?: string) {
  const query = new URLSearchParams({ names: names.join(',') });
  if (owner) query.set('owner', owner);
  return Alova.Delete<string[]>(`/api/gallery/files?${query.toString()}`);
}

/** 删除某个账号 gallery 下的全部图片，不传 owner 即删自己的 */
export function deleteAllGalleryImages(owner?: string) {
  const query = owner ? `?owner=${encodeURIComponent(owner)}` : '';
  return Alova.Delete<boolean>(`/api/gallery/all${query}`);
}

/**
 * 旋转图片，direction 取 left / right；文件名不变，返回新的 lastModified / thumbModified 用于刷新缓存。
 * cacheFor: 0 + t=时间戳：这是一次「写」操作（GET 只是历史遗留），同一张图同方向连点时 URL 原本完全一样，
 * 会被请求层当成同一请求合并/缓存，导致第二次旋转根本发不出去，后端也就不会排队。
 */
export function rotateGalleryImage(name: string, direction: 'left' | 'right', owner?: string) {
  const query = new URLSearchParams({ name, t: String(Date.now()) });
  if (owner) query.set('owner', owner);
  return Alova.Get<GalleryItem>(`/api/gallery/rotate/${direction}?${query.toString()}`, {
    cacheFor: 0,
  });
}
