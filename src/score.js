import { parse, replay } from './engine.js';
import { levels } from './levels.js';
import { solve } from './solve.js';

function evaluate(raw, plan) {
  const level = parse(raw);
  const optimal = solve(level).length;
  const ticks = plan?.length ?? null;
  const result = { id: raw.id, optimal, ticks, gap: null };
  if (plan === undefined) return { ...result, verdict: 'missing', reason: 'No submission.' };
  if (plan === null) return { ...result, verdict: 'unsolved', reason: 'Planner returned null.' };
  try {
    replay(level, plan);
  } catch (error) {
    return { ...result, verdict: 'invalid', reason: error.message };
  }
  const gap = ticks - optimal;
  return { ...result, gap, verdict: gap === 0 ? 'optimal' : 'suboptimal', reason: null };
}

export function score(submissions) {
  if (!submissions || typeof submissions !== 'object' || Array.isArray(submissions)) {
    throw new Error('Expected a JSON object mapping case IDs to plans.');
  }
  for (const [id, plan] of Object.entries(submissions)) {
    if (!levels.some(level => level.id === id)) throw new Error(`Unknown case ID "${id}".`);
    if (plan !== null && !Array.isArray(plan)) throw new Error(`Expected an array or null for "${id}".`);
  }

  const cases = levels.map(raw => evaluate(raw, submissions[raw.id]));
  const solved = cases.filter(row => row.gap !== null);
  const summary = {
    total: cases.length,
    solved: solved.length,
    optimal: solved.filter(row => row.gap === 0).length,
    extra: solved.reduce((sum, row) => sum + row.gap, 0),
  };
  return { summary, cases };
}
