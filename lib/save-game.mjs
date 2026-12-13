export const SAVE_GAME_SQL = "INSERT INTO games (user_id,id,name,tier,progress,next_action,sort_order,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET name=excluded.name,tier=excluded.tier,progress=excluded.progress,next_action=excluded.next_action,sort_order=excluded.sort_order,updated_at=excluded.updated_at";

const TIERS = new Set(["main", "secondary", "optional", "backlog", "future"]);

function requiredText(value, field, maximum) {
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const result = value.trim();
  if (!result || result.length > maximum) throw new Error(`${field} is required and must be at most ${maximum} characters.`);
  return result;
}

function optionalText(value, field, maximum, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const result = value.trim();
  if (result.length > maximum) throw new Error(`${field} must be at most ${maximum} characters.`);
  return result;
}

export function buildSaveGameMutation({ userId, id, name, tier, progress, next, sortOrder }, existing, timestamp) {
  if (typeof userId !== "string" || !userId) throw new Error("Authenticated user is required.");
  const stableId = requiredText(id, "Game ID", 120);
  if (!/^[A-Za-z0-9_-]+$/.test(stableId)) throw new Error("Game ID may contain only letters, numbers, underscores, and hyphens.");
  const gameName = requiredText(name, "Game name", 120);
  if (typeof tier !== "string" || !TIERS.has(tier)) throw new Error("tier must be one of: main, secondary, optional, backlog, future.");
  if (sortOrder !== undefined && !Number.isInteger(sortOrder)) throw new Error("sortOrder must be an integer.");
  const gameProgress = optionalText(progress, "progress", 500, String(existing?.progress ?? ""));
  const nextAction = optionalText(next, "next", 300, String(existing?.next_action ?? ""));
  const order = sortOrder ?? existing?.sort_order ?? 0;
  if (!timestamp || typeof timestamp !== "string") throw new Error("A valid update timestamp is required.");
  return {
    sql: SAVE_GAME_SQL,
    values: [userId, stableId, gameName, tier, gameProgress, nextAction, order, timestamp],
  };
}
