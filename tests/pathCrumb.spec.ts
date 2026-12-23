import { describe, expect, it } from 'vitest';
import { collapseCrumbs, type Crumb } from '@/utils/pathCrumb';

const crumbs: Crumb[] = [
  { label: 'garlam', path: '/garlam' },
  { label: 'docs', path: '/garlam/docs' },
  { label: 'project', path: '/garlam/docs/project' },
  { label: 'src', path: '/garlam/docs/project/src' },
  { label: 'vue', path: '/garlam/docs/project/src/vue' },
];

describe('collapseCrumbs', () => {
  it('完全放得下时全部显示，没有首段与省略', () => {
    const result = collapseCrumbs(crumbs, 5);
    expect(result.head).toBeNull();
    expect(result.hidden).toEqual([]);
    expect(result.tail).toHaveLength(5);
    expect(result.tail[0].label).toBe('garlam');
  });

  it('tailCount 大于段数也当作全部显示', () => {
    expect(collapseCrumbs(crumbs, 99).tail).toHaveLength(5);
  });

  it('收窄时保留首段 + 末尾 N 段，中间进省略', () => {
    const result = collapseCrumbs(crumbs, 2);
    expect(result.head?.label).toBe('garlam');
    expect(result.tail.map((c) => c.label)).toEqual(['src', 'vue']);
    expect(result.hidden.map((c) => c.label)).toEqual(['docs', 'project']);
  });

  it('首段不会被重复放进末尾段', () => {
    const result = collapseCrumbs(crumbs, 5);
    expect(result.tail[0].path).toBe('/garlam');
    expect(result.hidden).toEqual([]);
  });

  it('当前目录一定可见：tailCount 最小按 1 算', () => {
    const result = collapseCrumbs(crumbs, 0);
    expect(result.tail.map((c) => c.label)).toEqual(['vue']);
    expect(result.hidden.map((c) => c.label)).toEqual(['docs', 'project', 'src']);
  });

  it('只有一段时无论怎么收都只显示它', () => {
    const single: Crumb[] = [{ label: 'garlam', path: '/garlam' }];
    const result = collapseCrumbs(single, 0);
    expect(result.head).toBeNull();
    expect(result.tail).toHaveLength(1);
  });

  it('不改动传入数组', () => {
    const input = [...crumbs];
    collapseCrumbs(input, 2);
    expect(input).toEqual(crumbs);
  });
});
