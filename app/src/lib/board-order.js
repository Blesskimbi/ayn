/**
 * Ordering for the Board of Directors.
 *
 * The board is not alphabetical and must not look it: a reader scanning the
 * section should meet the organisation's leadership in the order AYN itself
 * recognises. The data arrives from two places — published rows in
 * public.leadership, and the fallback list in data/content.js — so the rule
 * lives here and both go through it. Anywhere the board is rendered gets the
 * same sequence.
 *
 * To add a position, put a pattern in the right place in RANKS. Nothing else
 * needs touching, and an unrecognised title simply falls to the end rather
 * than disappearing or breaking the sort.
 */

/**
 * Most specific first. Each entry is tested with a fresh anchored match
 * against the lower-cased role title, so "Vice President" cannot be caught by
 * the "President" rule and "Vice Secretary General" cannot be caught by
 * "Secretary General".
 */
const RANKS = [
  /^president\b/,                       // President, President & Founder
  /^(vice|deputy)[\s-]+president\b/,
  /^secretary[\s-]+general\b/,
  /^(vice|deputy|assistant)[\s-]+secretary[\s-]+general\b/,
  /^(treasurer|financial?[\s-]+secretary)\b/,
  /^secretary\b/,                       // a plain Secretary, below the SG line
  /^director\b/,                        // Director of Programmes, of Communications
  /^(head|manager)\b|manager$/,         // Human Resource Manager
  /^(coordinator|officer|lead)\b/,
];

/** Where a role title sits. Unknown titles sort last, in their original order. */
export function boardRank(roleTitle) {
  const role = String(roleTitle ?? '').trim().toLowerCase();
  if (!role) return RANKS.length;

  const index = RANKS.findIndex((pattern) => pattern.test(role));
  return index === -1 ? RANKS.length : index;
}

/**
 * Sort members by position, keeping the source order inside each rank.
 *
 * Array.prototype.sort is stable, so members sharing a rank stay in the order
 * they arrived — sort_order for a published row, array order for the fallback
 * list — which leaves an administrator free to fine-tune within a tier.
 *
 * `roleOf` extracts the title, because the two sources name the field
 * differently (`role_title` in the database, `role` in content.js).
 */
export function sortBoard(members, roleOf) {
  return [...(members ?? [])].sort((a, b) => boardRank(roleOf(a)) - boardRank(roleOf(b)));
}
