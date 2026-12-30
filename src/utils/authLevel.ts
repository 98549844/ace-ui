/**
 * 与后端 constants.UserRoleLevel 一一对应的五级权限模型（DISABLE 算第 0 级）。
 *
 * <p>后端 StpInterfaceConfig#getRoleList 会把角色"向下展开"（ADMIN 同时拥有 MANAGER/USER/VIEWER），
 * 所以这里只需要取 roles 里的最高级别，再跟需要的级别比大小。</p>
 *
 * <p>注意：前端只能做"少显示/少给入口"，真正的拦截永远在后端 {@code @SaCheckRole} 上，
 * 不要用这里的结果去替代接口鉴权。</p>
 */
export const ROLE_LEVEL = {
  DISABLE: 0,
  VIEWER: 1,
  USER: 2,
  MANAGER: 3,
  ADMIN: 4,
  SYSTEM: 5,
} as const;

export type RoleLevel = (typeof ROLE_LEVEL)[keyof typeof ROLE_LEVEL];

/** 取 roles 里的最高级别；无角色返回 -1（比 DISABLE 更低，代表"什么都不是"）。 */
export function levelOfRoles(roles?: string[] | null): number {
  if (!roles || roles.length === 0) return -1;
  return roles.reduce((max, role) => {
    const level = ROLE_LEVEL[String(role).toUpperCase() as keyof typeof ROLE_LEVEL];
    return typeof level === 'number' ? Math.max(max, level) : max;
  }, -1);
}

/** roles 是否达到 need 级及以上（ADMIN 能过 USER 的检查，反之不行）。 */
export function atLeastLevel(roles: string[] | null | undefined, need: number): boolean {
  return levelOfRoles(roles) >= need;
}
