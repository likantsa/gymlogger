import { PATTERN_FAMILY } from './seed/exercises.js';

const overlap = (a = [], b = []) => a.filter((x) => b.includes(x));

/**
 * Rank substitutes for `target`. Order of importance:
 *   1. same movement pattern (related pattern counts a little)
 *   2. overlap in primary muscles and joint actions
 *   3. overlap in secondary muscles
 */
export function rankSubstitutes(target, all, { equipment = null } = {}) {
  const out = [];
  for (const e of all) {
    if (e.id === target.id) continue;
    if (equipment && equipment.length && !equipment.includes(e.equipment)) continue;
    const samePattern = e.pattern === target.pattern;
    const related = !samePattern && PATTERN_FAMILY[e.pattern] && PATTERN_FAMILY[e.pattern] === PATTERN_FAMILY[target.pattern];
    const prim = overlap(target.primary, e.primary);
    const primAsAny = overlap(target.primary, [...e.primary, ...e.secondary]);
    const joints = overlap(target.joints, e.joints);
    const sec = overlap(target.secondary, e.secondary);
    if (!samePattern && !related && prim.length === 0) continue;

    const score =
      (samePattern ? 1000 : related ? 300 : 0) +
      prim.length / Math.max(target.primary.length, 1) * 100 +
      (primAsAny.length - prim.length) * 15 +
      joints.length / Math.max(target.joints.length, 1) * 60 +
      sec.length / Math.max(target.secondary.length, 1) * 20 +
      (e.equipment === target.equipment ? 3 : 0) +
      (e.unilateral === target.unilateral ? 2 : 0);

    const why = [];
    why.push(samePattern ? 'Same pattern' : related ? 'Related pattern' : 'Different pattern');
    if (prim.length === target.primary.length && e.primary.length === target.primary.length) why.push('same prime movers');
    else if (prim.length) why.push('shares ' + prim.join(', '));
    else if (primAsAny.length) why.push(primAsAny.join(', ') + ' as helper');
    why.push(e.equipment === target.equipment ? 'same equipment' : e.equipment);
    if (e.unilateral !== target.unilateral) why.push(e.unilateral ? 'one side at a time' : 'both sides together');
    out.push({ exercise: e, score, why: why.join(' · ') });
  }
  return out.sort((a, b) => b.score - a.score);
}
