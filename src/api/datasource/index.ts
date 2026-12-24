import { Alova } from '@/utils/http/alova/index';

/**
 * Database 页（旧 ace/modules/datasource/*）的数据接口。
 * 后端 DatasourceApiController（/api/datasource/*），返回 RespResult，alova 拦截器已解出 data。
 */
export interface CsvBackupRow {
  id: number;
  fileName: string;
  location: string;
  size: number | null;
  createdDate: string | null;
  url: string;
  username: string;
  password: string;
}

export interface ConnectionPayload {
  url: string;
  username: string;
  password: string;
}

export interface ConnectionResult {
  url: string;
  userName: string;
  connectionStatus: boolean;
}

export interface CsvPayload extends ConnectionPayload {
  sql: string;
}

/** 临时连接测试，对应旧页 POST /rest/datasource/getDatasource（失败由页面自己弹 artDialog，不弹全局 toast） */
export function testConnection(payload: ConnectionPayload) {
  return Alova.Post<ConnectionResult>('/api/datasource/connection', payload, {
    meta: { showError: false },
  });
}

/** 当前账号的 CSV 备份列表，对应旧页 csvBackUp.html 的 ${files} */
export function getCsvList() {
  return Alova.Get<CsvBackupRow[]>('/api/datasource/csv/list', { cacheFor: 0 });
}

/** 按 SQL 导出 CSV，对应旧页 POST /rest/datasource/toCsv */
export function createCsv(payload: CsvPayload) {
  return Alova.Post<CsvBackupRow>('/api/datasource/csv', payload, {
    meta: { showError: false },
  });
}

/** 删除某个 CSV 备份（文件 + files 记录），对应旧页 GET /rest/datasource/deleteCsv/{fileName} */
export function deleteCsv(fileName: string) {
  return Alova.Delete<boolean>(`/api/datasource/csv/${fileName}`);
}

/** 下载地址（浏览器直接跳转，带 token 才能过 sa-token） */
export function csvDownloadUrl(fileId: number) {
  return `/api/datasource/csv/download/${fileId}`;
}
