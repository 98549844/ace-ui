/**
 * 展示层格式化。三个文件页（files / gallery / media）都要把字节数、epoch 秒换成
 * 人能看的文本，以前各写一份，口径还不一样（files 用 `1.2 MB`，gallery 用 `1.2MB`），
 * 现在统一在这里，页面只决定用哪个精度。
 */

/** 字节数 → `1.2 MB`（files 页的表格用；0 与非法值给 `0 B`） */
export function formatBytes(size?: number | null): string {
  if (!size) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = size;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

/**
 * 字节数 → `1.2MB` / `512KB`（提示语里嵌在句子中，不要空格）
 * 上传失败提示要能看懂，所以不足 1MB 也按 KB 显示，不给 `0KB`。
 */
export function formatBytesCompact(bytes?: number | null): string {
  if (!bytes) return '';
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)}MB`
    : `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

/** epoch 秒 → `2026-12-24 10:05`（秒级精度，不显示秒；空值给 `-`） */
export function formatEpochSecond(epochSecond?: number | null): string {
  if (!epochSecond) return '-';
  const date = new Date(epochSecond * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
