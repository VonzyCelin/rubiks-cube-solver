// coord.ts — Kociemba two-phase coordinates, move tables, pruning tables.
// All tables are derived from the cubie moves in cube.ts (no hand-copied data).
import { MOVES, solvedCubie, applyMove, type CubieCube } from "./cube.ts";

// Phase-2 moves (the G1 generators): U U2 U' D D2 D' R2 F2 L2 B2.
export const PHASE2_MOVES: number[] = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

// ---------- small combinatorics ----------
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function Cnk(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}
// Lehmer code of a permutation (0..n!-1).
export function permToIndex(p: number[]): number {
  let idx = 0;
  const n = p.length;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) c++;
    idx += c * FACT[n - 1 - i];
  }
  return idx;
}
export function indexToPerm(idx: number, n: number): number[] {
  const out: number[] = [];
  const avail: number[] = Array.from({ length: n }, (_, i) => i);
  let r = idx;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const c = Math.floor(r / f);
    r -= c * f;
    out.push(avail.splice(c, 1)[0]);
  }
  return out;
}

// ---------- coordinates ----------
// twist: corner orientation as a base-3 number over co[0..6].
export function getTwist(c: CubieCube): number {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + c.co[i];
  return t;
}
export function setTwist(c: CubieCube, t: number): CubieCube {
  const co = new Array<number>(8).fill(0);
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = t % 3; sum += co[i]; t = Math.floor(t / 3); }
  co[7] = (3 - (sum % 3)) % 3;
  return { cp: [...c.cp], co, ep: [...c.ep], eo: [...c.eo] };
}
// flip: edge orientation as a base-2 number over eo[0..10].
export function getFlip(c: CubieCube): number {
  let f = 0;
  for (let i = 0; i < 11; i++) f = f * 2 + c.eo[i];
  return f;
}
export function setFlip(c: CubieCube, f: number): CubieCube {
  const eo = new Array<number>(12).fill(0);
  let sum = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = f % 2; sum += eo[i]; f = Math.floor(f / 2); }
  eo[11] = sum % 2;
  return { cp: [...c.cp], co: [...c.co], ep: [...c.ep], eo };
}
// slice: colex rank of the 4 positions holding the UD-slice edges (ep >= 8).
// Solved state (slice edges at positions 8,9,10,11) has rank 494.
export function getSlice(c: CubieCube): number {
  const pos: number[] = [];
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) pos.push(i);
  return Cnk(pos[0], 1) + Cnk(pos[1], 2) + Cnk(pos[2], 3) + Cnk(pos[3], 4);
}
export function setSlice(c: CubieCube, s: number): CubieCube {
  // Unrank: find p0<p1<p2<p3 with C(p0,1)+C(p1,2)+C(p2,3)+C(p3,4) = s.
  const pos: number[] = [];
  let rest = s;
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (Cnk(p + 1, k) <= rest) p++;
    pos.unshift(p);
    rest -= Cnk(p, k);
  }
  const ep = new Array<number>(12);
  // Place slice edges 8..11 at pos[], other edges fill the rest in order.
  const sliceSet = new Set(pos);
  const nonSlice = [0, 1, 2, 3, 4, 5, 6, 7];
  let oi = 0;
  for (let i = 0; i < 12; i++) {
    if (sliceSet.has(i)) ep[i] = 8 + pos.indexOf(i);
    else ep[i] = nonSlice[oi++];
  }
  return { cp: [...c.cp], co: [...c.co], ep, eo: [...c.eo] };
}
// corner permutation (Lehmer code of cp).
export function getCornerPerm(c: CubieCube): number { return permToIndex(c.cp); }
export function setCornerPerm(c: CubieCube, v: number): CubieCube {
  return { cp: indexToPerm(v, 8), co: [...c.co], ep: [...c.ep], eo: [...c.eo] };
}
// UD-edge permutation: Lehmer code of ep[0..7] (valid only inside G1).
export function getEdgePerm(c: CubieCube): number { return permToIndex(c.ep.slice(0, 8)); }
export function setEdgePerm(c: CubieCube, v: number): CubieCube {
  const ep = [...c.ep];
  const p = indexToPerm(v, 8);
  for (let i = 0; i < 8; i++) ep[i] = p[i];
  return { cp: [...c.cp], co: [...c.co], ep, eo: [...c.eo] };
}
// Slice-edge permutation: Lehmer code of (ep[8..11] - 8).
export function getSlicePerm(c: CubieCube): number {
  return permToIndex(c.ep.slice(8, 12).map(x => x - 8));
}
export function setSlicePerm(c: CubieCube, v: number): CubieCube {
  const ep = [...c.ep];
  const p = indexToPerm(v, 4);
  for (let i = 0; i < 4; i++) ep[8 + i] = p[i] + 8;
  return { cp: [...c.cp], co: [...c.co], ep, eo: [...c.eo] };
}

export const SOLVED_SLICE = 494;

// ---------- move tables ----------
function buildCoordMove(
  n: number, nMoves: number, moves: number[],
  setFn: (c: CubieCube, v: number) => CubieCube,
  getFn: (c: CubieCube) => number,
): Uint16Array {
  const tab = new Uint16Array(n * nMoves);
  for (let v = 0; v < n; v++) {
    const base = setFn(solvedCubie(), v);
    for (let mi = 0; mi < nMoves; mi++) {
      tab[v * nMoves + mi] = getFn(applyMove(base, MOVES[moves[mi]]));
    }
  }
  return tab;
}

export const ALL18: number[] = Array.from({ length: 18 }, (_, i) => i);
export const twistMove = buildCoordMove(2187, 18, ALL18, setTwist, getTwist);
export const flipMove = buildCoordMove(2048, 18, ALL18, setFlip, getFlip);
export const sliceMove = buildCoordMove(495, 18, ALL18, setSlice, getSlice);
export const cornPermMove2 = buildCoordMove(40320, 10, PHASE2_MOVES, setCornerPerm, getCornerPerm);
export const edgePermMove2 = buildCoordMove(40320, 10, PHASE2_MOVES, setEdgePerm, getEdgePerm);
export const slicePermMove2 = buildCoordMove(24, 10, PHASE2_MOVES, setSlicePerm, getSlicePerm);

// ---------- pruning tables (BFS from the solved state) ----------
function bfsPrune(
  nA: number, nB: number,
  tabA: Uint16Array, tabB: Uint16Array, nMoves: number,
  startA: number, startB: number,
): Uint8Array {
  const size = nA * nB;
  const prun = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  let head = 0, tail = 0;
  const start = startA * nB + startB;
  prun[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const s = queue[head++];
    const d = prun[s];
    const a = Math.floor(s / nB), b = s % nB;
    const baseA = a * nMoves, baseB = b * nMoves;
    for (let m = 0; m < nMoves; m++) {
      const ns = tabA[baseA + m] * nB + tabB[baseB + m];
      if (prun[ns] === 255) { prun[ns] = d + 1; queue[tail++] = ns; }
    }
  }
  return prun;
}

export const sliceTwistPrun = bfsPrune(495, 2187, sliceMove, twistMove, 18, SOLVED_SLICE, 0);
export const sliceFlipPrun = bfsPrune(495, 2048, sliceMove, flipMove, 18, SOLVED_SLICE, 0);
export const cornSlicePrun = bfsPrune(40320, 24, cornPermMove2, slicePermMove2, 10, 0, 0);
export const edgeSlicePrun = bfsPrune(40320, 24, edgePermMove2, slicePermMove2, 10, 0, 0);

// Pruning values: admissible lower bounds on remaining moves.
export function prunePhase1(twist: number, flip: number, slice: number): number {
  const a = sliceTwistPrun[slice * 2187 + twist];
  const b = sliceFlipPrun[slice * 2048 + flip];
  return a > b ? a : b;
}
export function prunePhase2(cornPerm: number, edgePerm: number, slicePerm: number): number {
  const a = cornSlicePrun[cornPerm * 24 + slicePerm];
  const b = edgeSlicePrun[edgePerm * 24 + slicePerm];
  return a > b ? a : b;
}
