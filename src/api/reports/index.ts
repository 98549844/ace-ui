import { Alova } from '@/utils/http/alova/index';

/**
 * 问题单（旧 ace/modules/reports/*）的数据接口。
 * 后端 ReportsApiController（/api/reports/*），返回 RespResult，alova 拦截器已解出 data。
 */
export interface ReportRow {
  reportId: number;
  subReportId: number;
  subject: string;
  content: string;
  level: string;
  status: string;
  reporter: string;
  reportDate: string | null;
  updateDate: string | null;
  createdDate: string | null;
}

export interface ReportDetail {
  report: ReportRow;
  canEdit: boolean;
}

export interface ReportPayload {
  subject: string;
  level: string;
  content: string;
}

/** 列表 / 搜索：level 过滤 + criteria 空格分词 OR 模糊匹配，都空则全部 */
export function getReportList(level = '', criteria = '') {
  return Alova.Get<ReportRow[]>('/api/reports/list', {
    params: { level, criteria },
    cacheFor: 0,
  });
}

/** 单条明细 + 当前登录人是否 reporter 本人 */
export function getReportDetail(reportId: number) {
  return Alova.Get<ReportDetail>(`/api/reports/${reportId}`, { cacheFor: 0 });
}

/** 新建问题单（status 置 NEW，reporter 由后端取当前登录账号） */
export function createReport(payload: ReportPayload) {
  return Alova.Post<ReportRow>('/api/reports', payload);
}

/** 更新问题单（仅 reporter 本人） */
export function updateReport(reportId: number, payload: ReportPayload) {
  return Alova.Put<ReportRow>(`/api/reports/${reportId}`, payload);
}

/** 删除问题单 */
export function deleteReport(reportId: number) {
  return Alova.Delete<boolean>(`/api/reports/${reportId}`);
}
