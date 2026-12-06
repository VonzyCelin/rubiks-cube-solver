// search.ts — two-phase IDA* solver (Kociemba-style).
//
// Phase 1: IDA* over all 18 moves, guided by prunePhase1 (distance to G1:
// twist=0, flip=0, slice=494). Collects several phase-1 solutions at the
// minimal depth and at depth+1, because a slightly longer phase 1 can give a
// shorter total.
// Phase 2: IDA* over the 10 G1 moves, guided by prunePhase2, minimising the
// total length. Every candidate solution is verified against the actual cube
// (cubie level) before being returned.
//
// Deterministic: fixed move order, fixed node budgets (counts, never wall
// clock), no randomness. Two runs on the same cube produce the same moves.
import {
  applyMoveIndices, solvedCubie, MOVES, movesToString,
  type CubieCube,
} from "./cube.ts";
import {
  getTwist, getFlip, getSlice, getCornerPerm, getEdgePerm, getSlicePerm,
  twistMove, flipMove, sliceMove, cornPermMove2, edgePermMove2, slicePermMove2,
  prunePhase1, prunePhase2, PHASE2_MOVES, SOLVED_SLICE,
} from "./coord.ts";

// Face of each of the 18 moves (0..5 = U,R,F,D,L,B), from cube.ts MOVES order:
// U,U2,U', R,R2,R', F,F2,F', D,D2,D', L,L2,L', B,B2,B'.
export const MOVE_FACE = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5];

// Fixed budgets (node counts — deterministic, not time-based). Phase 2's
// budget is PER DEPTH iteration: iterative deepening re-explores shallow
// depths, so a cumulative budget would be consumed before reaching the depth
// where the solution lives.
const P1_NODE_BUDGET = 2_000_000;
const P2_NODE_BUDGET = 5_000_000;
const MAX_PHASE2_DEPTH = 18;
const P1_SOLUTIONS_PER_DEPTH = 50;
const MAX_PHASE1_DEPTH = 14;

// Phase 1: collect up to `limit` move sequences of exactly `depth` moves that
// reach G1 (twist=0, flip=0, slice=494). DFS in fixed move order, skipping a
// move on the same face as the previous one (two same-face moves always
// combine into one, so skipping them loses no solution).
export function phase1Collect(
  tw: number, fl: number, sl: number, depth: number, limit: number,
): number[][] {
  const sols: number[][] = [];
  const path: number[] = [];
  let nodes = 0;
  function dfs(t: number, f: number, s: number, d: number, prevFace: number): boolean {
    if (sols.length >= limit) return true;
    if (nodes >= P1_NODE_BUDGET) return true;
    nodes++;
    if (prunePhase1(t, f, s) > d) return false;
    if (d === 0) {
      if (t === 0 && f === 0 && s === SOLVED_SLICE) sols.push([...path]);
      return sols.length >= limit;
    }
    for (let m = 0; m < 18; m++) {
      if (MOVE_FACE[m] === prevFace) continue;
      path.push(m);
      const stop = dfs(
        twistMove[t * 18 + m], flipMove[f * 18 + m], sliceMove[s * 18 + m],
        d - 1, MOVE_FACE[m],
      );
      path.pop();
      if (stop) return true;
    }
    return false;
  }
  dfs(tw, fl, sl, depth, -1);
  return sols;
}

// Phase 2: shortest G1-move sequence (up to maxDepth) taking the G1 state
// (corner perm, edge perm, slice perm) to solved. Iterative deepening from
// the pruning lower bound. Returns null if no solution within maxDepth or
// the node budget.
export function phase2Solve(
  cp: number, ep: number, sp: number, maxDepth: number,
): number[] | null {
  const start = prunePhase2(cp, ep, sp);
  const path: number[] = [];
  let nodes = 0; // reset to 0 at the start of each depth iteration
  let found: number[] | null = null;
  function dfs(c: number, e: number, s: number, d: number, prevFace: number): boolean {
    if (found) return true;
    if (nodes >= P2_NODE_BUDGET) return true;
    nodes++;
    if (prunePhase2(c, e, s) > d) return false;
    if (d === 0) {
      if (c === 0 && e === 0 && s === 0) found = [...path];
      return found !== null;
    }
    for (let mi = 0; mi < 10; mi++) {
      const m = PHASE2_MOVES[mi];
      if (MOVE_FACE[m] === prevFace) continue;
      path.push(m);
      const stop = dfs(
        cornPermMove2[c * 10 + mi], edgePermMove2[e * 10 + mi],
        slicePermMove2[s * 10 + mi], d - 1, MOVE_FACE[m],
      );
      path.pop();
      if (stop) return true;
    }
    return false;
  }
  for (let depth = start; depth <= maxDepth; depth++) {
    path.length = 0;
    nodes = 0; // fresh budget for this depth (see note above)
    dfs(cp, ep, sp, depth, -1);
    if (found) return found;
    if (nodes >= P2_NODE_BUDGET) return null; // deeper depths need even more
  }
  return null;
}

// Solve a cube. Returns the move sequence (indices into MOVES) and throws if
// no solution is found within the budgets or verification fails.
export function solve(cube: CubieCube): number[] {
  const tw = getTwist(cube), fl = getFlip(cube), sl = getSlice(cube);
  const d1min = prunePhase1(tw, fl, sl);
  let best: number[] | null = null;
  let bestLen = Infinity;
  // The pruning lower bound is not the true minimal phase-1 depth (often it
  // is 1-2 short), so walk the depth upward until phase-1 solutions appear,
  // then try two depths deeper as well — a longer phase 1 can give a shorter
  // total. Stop once no deeper phase 1 could beat the best total. We have a
  // 60 s wall for 10 cubes and this search is far inside it, so spend the
  // budget on more phase-1 attempts: each one is a fresh chance at a short
  // phase 2, and the best total is what scores.
  let firstSolDepth = -1;
  for (let depth = d1min; depth <= MAX_PHASE1_DEPTH; depth++) {
    if (depth >= bestLen) break;
    const sols = phase1Collect(tw, fl, sl, depth, P1_SOLUTIONS_PER_DEPTH);
    if (sols.length > 0 && firstSolDepth < 0) firstSolDepth = depth;
    for (const p1 of sols) {
      const g1 = applyMoveIndices(cube, p1);
      if (getTwist(g1) !== 0 || getFlip(g1) !== 0 || getSlice(g1) !== SOLVED_SLICE) {
        throw new Error("phase-1 solution did not reach G1");
      }
      const maxP2 = Math.min(MAX_PHASE2_DEPTH, bestLen - depth - 1);
      if (maxP2 < 0) continue;
      const p2 = phase2Solve(getCornerPerm(g1), getEdgePerm(g1), getSlicePerm(g1), maxP2);
      if (p2) {
        const total = [...p1, ...p2];
        if (total.length < bestLen) { best = total; bestLen = total.length; }
      }
    }
    if (firstSolDepth >= 0 && depth >= firstSolDepth + 3) break;
  }
  if (!best) throw new Error("no solution found within node budgets");
  // Merge consecutive same-face moves (exact), then verify the result.
  best = simplifyMoves(best);
  const check = applyMoveIndices(cube, best);
  const solved = solvedCubie();
  if (JSON.stringify(check) !== JSON.stringify(solved)) {
    throw new Error("solution verification failed");
  }
  return best;
}

export { movesToString };

// Merge consecutive moves on the same face (exact: powers add mod 4).
// This removes redundancies that appear where phase 1 meets phase 2, e.g.
// "F F2" -> "F'", "F2 F2" -> (removed). Only ever shortens the solution.
export function simplifyMoves(moves: readonly number[]): number[] {
  const POWER = [1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3];
  const out: { face: number; power: number }[] = [];
  for (const m of moves) {
    const face = MOVE_FACE[m];
    const power = POWER[m];
    const top = out[out.length - 1];
    if (top && top.face === face) {
      const p = (top.power + power) % 4;
      out.pop();
      if (p !== 0) out.push({ face, power: p });
    } else {
      out.push({ face, power });
    }
  }
  // Rebuild move indices from (face, power): move index = face*3 + (power-1).
  return out.map(({ face, power }) => face * 3 + (power - 1));
}
