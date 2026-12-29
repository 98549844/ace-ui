import { Alova } from '@/utils/http/alova/index';
import { uploadWithProgress } from '@/utils/http/xhrUpload';

/**
 * Media 视频墙。后端出口是 `MediaApiController`（/api/media/*）。
 *
 * 存储方向与 Gallery 一致：原片落 SFTP `<userAccount>/media/`，缩略图落 `media/thumbs/`，
 * 不再依赖 `Files` 表；HLS 分片仍是后端本地缓存（可重建），由 Fragment 按钮触发。
 */
export interface MediaItem {
  /** 归属账号 */
  owner: string;
  /** 完整文件名（含后缀），Fragment / 删除都用它 */
  name: string;
  /** 去掉后缀的文件名，播放页的 playId */
  fileName: string;
  ext: string;
  size?: number;
  lastModified: number;
  /** fragment = 本地 HLS 缓存已就绪可播放；uploaded = 已上传未切片 */
  status: 'fragment' | 'uploaded';
}

export interface MediaPage {
  items: MediaItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface MediaOwner {
  owner: string;
  count: number;
  lastModified: number;
}

/** 分页取视频：owners 多选（逗号分隔）只看这些账号；keyword 按 userAccount like 模糊筛账号 */
export function getMediaVideos(
  page = 1,
  pageSize = 30,
  owners?: string[],
  keyword?: string,
  sort?: string
) {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (owners && owners.length) query.set('owners', owners.join(','));
  if (keyword) query.set('keyword', keyword);
  if (sort) query.set('sort', sort);
  // 与 gallery 一样关掉 GET 内存缓存：切完片/删完必须拿到最新列表
  return Alova.Get<MediaPage>(`/api/media/list?${query.toString()}`, { cacheFor: 0 });
}

/** ADMIN 的 owner 下拉首屏：DB 最近更新 100 个账号 ∪ SFTP 目录 ∪ 自己，带视频数 */
export function getMediaOwners() {
  return Alova.Get<MediaOwner[]>('/api/media/owners', { cacheFor: 0 });
}

/** 下拉打字搜索：本地没命中才调，userAccount like '%keyword%' */
export function searchMediaOwners(keyword: string) {
  const query = new URLSearchParams({ keyword });
  return Alova.Get<MediaOwner[]>(`/api/media/owners/search?${query.toString()}`, { cacheFor: 0 });
}

/** 上传单个视频。旧页 Dropzone 每个文件带一个 uuid，落到自己的 media 目录 */
export function uploadMedia(file: File, uuid: string, onProgress?: (percent: number) => void) {
  const form = new FormData();
  form.append('files', file);
  form.append('uuid', uuid);
  // 走 XHR 才能拿到上传进度（视频动辄几百 MB，只有转圈体验太差）
  return uploadWithProgress<string[]>('/api/media/upload', form, onProgress);
}

/** FFmpeg 切片（旧页的紫色 refresh 按钮）：SFTP 原片 -> 本地 HLS 缓存 + SFTP 缩略图 */
export function fragmentMedia(name: string, owner?: string, force = false) {
  const query = new URLSearchParams({ name });
  if (owner) query.set('owner', owner);
  // force=true: 先清掉本地 HLS 缓存再重切(缓存坏了/缩略图不对时的手动出口)
  if (force) query.set('force', 'true');
  return Alova.Get<MediaItem>(`/api/media/fragment?${query.toString()}`, {
    cacheFor: 0,
    timeout: 600000,
  });
}

/** 删除视频：SFTP 原片 + 缩略图 + 本地切片缓存 */
export function deleteMedia(name: string, owner?: string) {
  const query = new URLSearchParams({ name });
  if (owner) query.set('owner', owner);
  return Alova.Delete<boolean>(`/api/media/file?${query.toString()}`);
}

/** 删除某个账号 media 下的全部视频（ADMIN 必须指定 owner） */
export function deleteAllMedia(owner?: string) {
  const query = owner ? `?${new URLSearchParams({ owner }).toString()}` : '';
  return Alova.Delete<boolean>(`/api/media/all${query}`);
}

/** 缩略图地址：后端没有缩略图时会自己退回 default.jpg，前端不用分两种 URL */
export function mediaThumbnailUrl(name: string, owner: string, token: string, version?: number) {
  const query = new URLSearchParams({ name, owner, token });
  // v 只用于打破浏览器缓存：切片完成后缩略图内容会变，URL 不变会被 max-age 缓存住
  if (version) query.set('v', String(version));
  return `/api/media/thumbnail?${query.toString()}`;
}

/** 未切片视频的默认占位图（单独给 default 接口用，正常走 thumbnail 自动回退） */
export function mediaDefaultUrl(token: string) {
  return `/api/media/default?token=${token}`;
}

/** HLS 播放清单（清单里的 key / ts 都是相对路径，浏览器会解析到同目录） */
/** HLS 清单地址: 切片缓存按 owner 分目录(videoM3u8/<owner>/<uuid>), owner 必须带上 */
export function mediaPlaylistUrl(owner: string, uuid: string, token: string) {
  return `/api/media/stream/${encodeURIComponent(owner)}/${encodeURIComponent(uuid)}/ts/index.m3u8?token=${token}`;
}

/** 从文件名/路径取切片 uuid(去后缀), 与后端 MediaSftpService.baseName 一致 */
export function mediaUuid(name: string) {
  const base = name.split('/').pop() || name;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

/**
 * 切片是否就绪。Files 页双击视频前先问一次：
 * ready=true 用 mediaPlaylistUrl 播切片（HLS 秒开），否则回退 signedFileUrl 播原片。
 */
export function mediaFragmentStatus(name: string, owner?: string) {
  const query = new URLSearchParams({ name });
  if (owner) query.set('owner', owner);
  return Alova.Get<{ ready: boolean; owner: string }>(
    `/api/media/fragment/status?${query.toString()}`,
    { cacheFor: 0 }
  );
}
