// cube.ts — CubieCube model, facelet geometry, move derivation.
// All move tables are DERIVED from 3D facelet geometry (no hand-copied tables).
// Facelet order (Kociemba): U 0-8, R 9-17, F 18-26, D 27-35, L 36-44, B 45-53.
// Corner order: URF UFL ULB UBR DFR DLF DBL DRB. Edge order: UR UF UL UB DR DF DL DB FR FL BL BR.

export type CubieCube = { cp: number[]; co: number[]; ep: number[]; eo: number[] };

export const CORNER_FACELET: number[][] = [[8,9,20],[6,18,38],[0,36,47],[2,45,11],[29,26,15],[27,44,24],[33,53,42],[35,17,51]];
export const EDGE_FACELET: number[][] = [[5,10],[7,19],[3,37],[1,46],[32,16],[28,25],[30,43],[34,52],[23,12],[21,41],[50,39],[48,14]];
export const MOVE_NAMES: string[] = ["U","U2","U'","R","R2","R'","F","F2","F'","D","D2","D'","L","L2","L'","B","B2","B'"];

// ---- 3D geometry ----
type V3 = [number, number, number];
function faceletGeom(i: number): { pos: V3; nrm: V3 } {
  const face = Math.floor(i / 9), r = Math.floor((i % 9) / 3), c = (i % 9) % 3;
  switch (face) {
    case 0: return { pos: [c - 1, 1, r - 1], nrm: [0, 1, 0] };   // U
    case 1: return { pos: [1, 1 - r, 1 - c], nrm: [1, 0, 0] };   // R
    case 2: return { pos: [c - 1, 1 - r, 1], nrm: [0, 0, 1] };   // F
    case 3: return { pos: [c - 1, -1, 1 - r], nrm: [0, -1, 0] }; // D
    case 4: return { pos: [-1, 1 - r, c - 1], nrm: [-1, 0, 0] }; // L
    default: return { pos: [1 - c, 1 - r, -1], nrm: [0, 0, -1] };// B
  }
}
const FACE_AXIS: V3[] = [[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];

// Rotate vector v by -90 degrees about unit axis a (clockwise seen from outside the face).
function rotNeg90(v: V3, a: V3): V3 {
  // Rodrigues, cos=0, sin=-1: v' = -(a x v) + a (a.v)
  const cx = a[1]*v[2] - a[2]*v[1];
  const cy = a[2]*v[0] - a[0]*v[2];
  const cz = a[0]*v[1] - a[1]*v[0];
  const d = a[0]*v[0] + a[1]*v[1] + a[2]*v[2];
  return [-cx + a[0]*d, -cy + a[1]*d, -cz + a[2]*d];
}

const GEOM = Array.from({ length: 54 }, (_, i) => faceletGeom(i));
const GEOM_KEY = new Map<string, number>();
for (let i = 0; i < 54; i++) GEOM_KEY.set(GEOM[i].pos.join(",") + "|" + GEOM[i].nrm.join(","), i);

// Facelet permutation for a clockwise turn of `face` (0=U,1=R,2=F,3=D,4=L,5=B).
// result[i] = oldFacelets[perm[i]] (the sticker now at i came from perm[i]).
export function faceletPerm(face: number): number[] {
  const a = FACE_AXIS[face];
  const perm = new Array<number>(54);
  for (let i = 0; i < 54; i++) {
    const g = GEOM[i];
    const inLayer = g.pos[0]*a[0] + g.pos[1]*a[1] + g.pos[2]*a[2] === 1;
    const p2 = inLayer ? rotNeg90(g.pos, a) : g.pos;
    const n2 = inLayer ? rotNeg90(g.nrm, a) : g.nrm;
    const j = GEOM_KEY.get(p2.join(",") + "|" + n2.join(","))!;
    perm[j] = i;
  }
  return perm;
}

export function applyFaceletPerm(f: number[], perm: number[]): number[] {
  const out = new Array<number>(54);
  for (let i = 0; i < 54; i++) out[i] = f[perm[i]];
  return out;
}

export function solvedFacelets(): number[] {
  const f = new Array<number>(54);
  for (let i = 0; i < 54; i++) f[i] = Math.floor(i / 9);
  return f;
}

// ---- facelet <-> cubie conversion ----
const CORNER_COLORS: number[][] = CORNER_FACELET.map(cf => cf.map(fi => Math.floor(fi / 9)));
const EDGE_COLORS: number[][] = EDGE_FACELET.map(ef => ef.map(fi => Math.floor(fi / 9)));
function keyOf(colors: number[]): string { return [...colors].sort((a, b) => a - b).join(","); }
const CORNER_BY_COLORS = new Map(CORNER_COLORS.map((cc, i) => [keyOf(cc), i]));
const EDGE_BY_COLORS = new Map(EDGE_COLORS.map((ec, i) => [keyOf(ec), i]));

// Corner orientation: index (0/1/2) of the facelet holding the U/D color.
// Edge orientation (the kit's / Kociemba's definition, as the kit's
// generator/subject/cube.mjs fromFacelets reads it): o=0 iff the cubie's
// first colour (its name's first letter: U/D for a U/D cubie, F/B for a
// middle cubie) is on fl[0], the first facelet of the edge's position.
// This is a proper coordinate: it is exactly what the kit's checker and
// generator use, so a facelet string parsed here is the cube the kit drew.
export function faceletToCubie(f: number[]): CubieCube {
  const cp = new Array<number>(8), co = new Array<number>(8);
  const ep = new Array<number>(12), eo = new Array<number>(12);
  for (let i = 0; i < 8; i++) {
    const fl = CORNER_FACELET[i];
    const cols = [f[fl[0]], f[fl[1]], f[fl[2]]];
    cp[i] = CORNER_BY_COLORS.get(keyOf(cols))!;
    co[i] = (cols[0] === 0 || cols[0] === 3) ? 0 : (cols[1] === 0 || cols[1] === 3) ? 1 : 2;
  }
  for (let i = 0; i < 12; i++) {
    const fl = EDGE_FACELET[i];
    const c0 = f[fl[0]], c1 = f[fl[1]];
    ep[i] = EDGE_BY_COLORS.get(keyOf([c0, c1]))!;
    eo[i] = c0 === EDGE_COLORS[ep[i]][0] ? 0 : 1;
  }
  return { cp, co, ep, eo };
}

export function cubieToFacelet(c: CubieCube): number[] {
  const f = new Array<number>(54).fill(-1);
  for (let face = 0; face < 6; face++) f[face * 9 + 4] = face; // centers never move
  for (let i = 0; i < 8; i++) {
    const cubie = c.cp[i], o = c.co[i];
    const cols = CORNER_COLORS[cubie];
    const fl = CORNER_FACELET[i];
    f[fl[o]] = cols[0];
    f[fl[(o + 1) % 3]] = cols[1];
    f[fl[(o + 2) % 3]] = cols[2];
  }
  for (let i = 0; i < 12; i++) {
    const cubie = c.ep[i], o = c.eo[i];
    const cols = EDGE_COLORS[cubie];
    const fl = EDGE_FACELET[i];
    // Inverse of faceletToCubie's edge rule (and the kit's toFacelets):
    // o=0 puts the cubie's first colour on fl[0], o=1 the second.
    f[fl[0]] = o === 0 ? cols[0] : cols[1];
    f[fl[1]] = o === 0 ? cols[1] : cols[0];
  }
  return f;
}

// ---- moves ----
export function applyMove(c: CubieCube, m: CubieCube): CubieCube {
  const cp = new Array<number>(8), co = new Array<number>(8);
  const ep = new Array<number>(12), eo = new Array<number>(12);
  for (let i = 0; i < 8; i++) { cp[i] = c.cp[m.cp[i]]; co[i] = (c.co[m.cp[i]] + m.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = c.ep[m.ep[i]]; eo[i] = (c.eo[m.ep[i]] + m.eo[i]) % 2; }
  return { cp, co, ep, eo };
}

export function solvedCubie(): CubieCube {
  return { cp: [0,1,2,3,4,5,6,7], co: [0,0,0,0,0,0,0,0], ep: [0,1,2,3,4,5,6,7,8,9,10,11], eo: [0,0,0,0,0,0,0,0,0,0,0,0] };
}

export function isSolvedCubie(c: CubieCube): boolean {
  return c.cp.every((v, i) => v === i) && c.co.every(v => v === 0) &&
    c.ep.every((v, i) => v === i) && c.eo.every(v => v === 0);
}

function baseMove(face: number): CubieCube {
  return faceletToCubie(applyFaceletPerm(solvedFacelets(), faceletPerm(face)));
}

// All 18 moves, order U U2 U' R R2 R' F F2 F' D D2 D' L L2 L' B B2 B'.
export const MOVES: CubieCube[] = (() => {
  const out: CubieCube[] = [];
  for (let f = 0; f < 6; f++) {
    const m1 = baseMove(f);
    const m2 = applyMove(m1, m1);
    const m3 = applyMove(m2, m1);
    out.push(m1, m2, m3);
  }
  return out;
})();

export function parseMoves(s: string): number[] {
  const out: number[] = [];
  for (const tok of s.trim().split(/\s+/)) {
    if (!tok) continue;
    const idx = MOVE_NAMES.indexOf(tok);
    if (idx < 0) throw new Error("bad move token: " + tok);
    out.push(idx);
  }
  return out;
}

export function applyMoveIndices(c: CubieCube, moves: number[]): CubieCube {
  let cur = c;
  for (const m of moves) cur = applyMove(cur, MOVES[m]);
  return cur;
}

export function movesToString(moves: number[]): string {
  return moves.map(m => MOVE_NAMES[m]).join(" ");
}

// ---- facelet strings ----
const FACELET_LETTERS = "URFDLB";
export function parseFaceletString(s: string): number[] {
  const t = s.trim();
  if (t.length !== 54) throw new Error("facelet string must be 54 chars");
  const f = [...t].map(ch => {
    const v = FACELET_LETTERS.indexOf(ch);
    if (v < 0) throw new Error("bad facelet char: " + ch);
    return v;
  });
  for (let face = 0; face < 6; face++) {
    if (f.filter(v => v === face).length !== 9) throw new Error("facelet string must have 9 of each color");
  }
  return f;
}

export function faceletString(f: number[]): string {
  return f.map(v => FACELET_LETTERS[v]).join("");
}

// ---- scrambles ----
// Random face-turn scramble of `len` moves, no cancelling neighbours
// (never two moves of the same face in a row).
export function randomScramble(len: number, rand: () => number = Math.random): number[] {
  const moves: number[] = [];
  let prevFace = -1;
  while (moves.length < len) {
    const face = Math.floor(rand() * 6);
    if (face === prevFace) continue;
    const power = Math.floor(rand() * 3); // 0 single, 1 double, 2 prime
    moves.push(face * 3 + power);
    prevFace = face;
  }
  return moves;
}

export function invertMoves(moves: number[]): number[] {
  // Inverse of a move: same face, power p (0=single,1=double,2=prime) maps to
  // (2-p) mod 3 (single<->prime, double stays); reversed order.
  return moves.map(m => Math.floor(m / 3) * 3 + ((2 - (m % 3) + 3) % 3)).reverse();
}
