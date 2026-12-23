import { describe, expect, it } from 'vitest';
import { formatBytes, formatBytesCompact, formatEpochSecond } from '@/utils/format';

describe('formatBytes', () => {
  it('0 与空值都给 0 B', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(null)).toBe('0 B');
    expect(formatBytes(undefined)).toBe('0 B');
  });

  it('小于 1KB 不带小数', () => {
    expect(formatBytes(999)).toBe('999 B');
  });

  it('按 1024 进制换算并保留一位小数', () => {
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(8192)).toBe('8.0 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.5 MB');
    expect(formatBytes(1024 ** 3)).toBe('1.0 GB');
  });
});

describe('formatBytesCompact', () => {
  it('空值返回空串（用于拼句子，不显示 0）', () => {
    expect(formatBytesCompact(0)).toBe('');
    expect(formatBytesCompact(undefined)).toBe('');
  });

  it('1MB 以上用 MB，不足用 KB 且最少 1KB', () => {
    expect(formatBytesCompact(1024 * 1024)).toBe('1.0MB');
    expect(formatBytesCompact(1024 * 1024 * 3.24)).toBe('3.2MB');
    expect(formatBytesCompact(10 * 1024)).toBe('10KB');
    expect(formatBytesCompact(100)).toBe('1KB');
  });
});

describe('formatEpochSecond', () => {
  it('空值给 -', () => {
    expect(formatEpochSecond(0)).toBe('-');
    expect(formatEpochSecond(null)).toBe('-');
  });

  it('输出 YYYY-MM-DD HH:mm（不显示秒，月日补零）', () => {
    // 用本地时间构造，避免测试机时区影响
    const epoch = Math.floor(new Date(2026, 0, 5, 9, 7, 30).getTime() / 1000);
    expect(formatEpochSecond(epoch)).toBe('2026-01-05 09:07');
  });
});
