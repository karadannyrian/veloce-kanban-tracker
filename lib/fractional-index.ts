import { POSITION_STEP } from "@/lib/constants";

/**
 * Fractional ordering for Kanban columns.
 *
 * A card's `position` is a Float. To place a card between two neighbours we
 * take the midpoint, so a move rewrites exactly ONE row. Doubles run out of
 * precision after ~50 consecutive bisections of the same gap, so the server
 * calls `needsRebalance` and renumbers the column when the gap gets too small.
 */

/** Below this gap the midpoint is no longer safely distinguishable. */
export const MIN_GAP = 1e-6;

/**
 * Position for a card that will sit between `prev` (above) and `next` (below).
 * `null` means "no neighbour on that side".
 */
export function calculatePosition(prev: number | null, next: number | null): number {
  if (prev === null && next === null) return POSITION_STEP;
  if (prev === null) return (next as number) - POSITION_STEP;
  if (next === null) return prev + POSITION_STEP;
  return (prev + next) / 2;
}

/** True when a card can no longer be safely inserted between prev and next. */
export function needsRebalance(prev: number | null, next: number | null): boolean {
  if (prev === null || next === null) return false;
  if (!(next - prev > MIN_GAP)) return true; // tiny gap, equal, or inverted
  const mid = (prev + next) / 2;
  return !(mid > prev && mid < next);
}

/** Evenly spaced positions (STEP, 2*STEP, …) for an ordered list of ids. */
export function rebalance(orderedIds: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  orderedIds.forEach((id, index) => out.set(id, (index + 1) * POSITION_STEP));
  return out;
}

/** Inserts `id` right after `afterId` (or at the front when `afterId` is null). */
export function insertAfter(orderedIds: readonly string[], id: string, afterId: string | null): string[] {
  const without = orderedIds.filter((x) => x !== id);
  if (afterId === null) return [id, ...without];
  const index = without.indexOf(afterId);
  if (index === -1) return [...without, id];
  return [...without.slice(0, index + 1), id, ...without.slice(index + 1)];
}
