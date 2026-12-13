/**
 * COZMC Discord guide-owner roles (founder, 29 Nov 2026, §7): PREPARED, NOT CONNECTED. Nothing here talks to Discord.
 * When the founder approves the integration, a server job calls planDiscordRoles() for a linked customer and applies the
 * result with the bot (docs/DISCORD_INTEGRATION.md).
 *
 * Rules:
 * - Only roles this system manages (the general guide-owner role and the per-guide roles) are ever added or removed.
 *   Every other role a member has (existing COZMC roles, moderators, boosters) is left exactly as it is.
 * - A revoked or refunded guide loses its per-guide role; the general role goes only when no guide is owned.
 * - Discord is optional: owning a guide never depends on any of this.
 */
export interface DiscordRoleMap {
  /** Role every guide owner gets (e.g. "Guide Owner"). null = not created yet, so nothing is assigned. */
  guideOwner: string | null;
  /** Role per guide id (e.g. gta-vi → "GTA VI Guide Owner"). Missing = not created yet. */
  perGuide: Record<string, string>;
}

export interface DiscordRolePlan { add: string[]; remove: string[]; configured: boolean }

const SNOWFLAKE = /^\d{17,20}$/;

export function planDiscordRoles(input: { ownedGuides: readonly string[]; currentRoleIds: readonly string[]; roles: DiscordRoleMap }): DiscordRolePlan {
  const { roles } = input;
  const managed = new Set([roles.guideOwner, ...Object.values(roles.perGuide)].filter((r): r is string => !!r && SNOWFLAKE.test(r)));
  const want = new Set<string>();
  for (const g of input.ownedGuides) { const r = roles.perGuide[g]; if (r && managed.has(r)) want.add(r); }
  if (input.ownedGuides.length > 0 && roles.guideOwner && managed.has(roles.guideOwner)) want.add(roles.guideOwner);
  const have = new Set(input.currentRoleIds);
  return {
    add: [...want].filter((r) => !have.has(r)).sort(),
    remove: [...have].filter((r) => managed.has(r) && !want.has(r)).sort(),
    configured: managed.size > 0,
  };
}
