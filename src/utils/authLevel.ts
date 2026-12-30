/**
 * 角色级别的前端视图：真源是后端的 {@code roles.level}（数值越小权限越大），
 * 由后端 {@code constants.RoleLevels} 换算成 rank 后暴露出来。
 *
 * <h3>数值约定</h3>
 * <pre>
 *   DB level   rank    角色
 *   100        900     SYSTEM
 *   110        890     ADMIN
 *   120        880     MANAGER
 *   130        870     USER
 *   140        860     VIEWER
 *   —          0       NONE（没有任何角色）
 * </pre>
 * rank 越大权限越高 —— 与后端 {@code UserRoleLevel} 同一口径，
 * 所以页面里的比较写法（{@code myLevel >= ROLE_LEVEL.ADMIN}）不用改。
 *
 * <h3>为什么不写死</h3>
 * {@link ROLE_LEVEL} 只是"接口还没回来时的兜底值"。生产上改 {@code roles.level} 之后，
 * 页面靠 {@link setRoleLevels} 拿到的新 map 立即生效，不需要重新发版。
 *
 * <p>注意：前端只能做"少显示 / 少给入口"，真正的拦截永远在后端 {@code @SaCheckRole}
 * 与 {@code RolesService#updateRoleLevel} 的护栏上，不要用这里的结果替代接口鉴权。</p>
 */

/** 内置兜底 rank（= 1000 - DB 默认 level）。接口拿到真实值后会覆盖。 */
export const ROLE_LEVEL = {
  NONE: 0,
  VIEWER: 860,
  USER: 870,
  MANAGER: 880,
  ADMIN: 890,
  SYSTEM: 900,
} as const;

export type RoleLevel = (typeof ROLE_LEVEL)[keyof typeof ROLE_LEVEL];

/** 角色码（大写）→ rank；由 setRoleLevels 从接口填充 */
const dynamicRank: Record<string, number> = {};

/** rank 基准：后端 rank = 1000 - level，前端保持一致 */
const RANK_BASE = 1000;

/**
 * 用接口返回的 roles 刷新级别表。
 *
 * @param roles 形如 [{ roleCode: 'ADMIN', level: 110 }]；
 *              level 为空的行会被忽略（保留内置兜底）
 */
export function setRoleLevels(roles?: { roleCode: string; level?: number | null }[] | null): void {
  if (!roles || roles.length === 0) return;
  for (const role of roles) {
    if (!role?.roleCode || typeof role.level !== 'number' || role.level <= 0) continue;
    dynamicRank[role.roleCode.toUpperCase()] = RANK_BASE - role.level;
  }
}

/** 单个角色码 → rank；未知角色返回 0（比任何真实角色都低） */
export function rankOfRole(role?: string | null): number {
  if (!role) return ROLE_LEVEL.NONE;
  const key = String(role).toUpperCase();
  const dynamic = dynamicRank[key];
  if (typeof dynamic === 'number') return dynamic;
  const builtin = ROLE_LEVEL[key as keyof typeof ROLE_LEVEL];
  return typeof builtin === 'number' ? builtin : ROLE_LEVEL.NONE;
}

/** DB 的 level 值 → rank（用于"新 level 会不会比我高"这类判断） */
export function rankOfLevel(level?: number | null): number {
  return typeof level === 'number' && level > 0 ? RANK_BASE - level : ROLE_LEVEL.NONE;
}

/** 取 roles 里的最高级别；无角色返回 0（代表"什么都不是"） */
export function levelOfRoles(roles?: string[] | null): number {
  if (!roles || roles.length === 0) return ROLE_LEVEL.NONE;
  return roles.reduce((max, role) => Math.max(max, rankOfRole(role)), ROLE_LEVEL.NONE);
}

/** roles 是否达到 need 级及以上（ADMIN 能过 USER 的检查，反之不行） */
export function atLeastLevel(roles: string[] | null | undefined, need: number): boolean {
  return levelOfRoles(roles) >= need;
}
