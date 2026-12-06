// main.ts — Rubik's Cube solver entry (Node 22, type-stripping).
//
// I/O contract (kit RULES.txt): a set holds 10 instances, i001..i010; each
// instance's cube is /input/<id>/cube.txt (a 54-letter facelet string in
// Kociemba order, faces U,R,F,D,L,B); this program writes its answer as
// /output/<id>/solution.txt (UTF-8, moves separated by spaces, half-turn
// metric), creating /output/<id>/ itself. MAKEFUN_INPUT_DIR and
// MAKEFUN_OUTPUT_DIR override the directories (used by grade-local).
//
// The solver is a deterministic two-phase IDA* (Kociemba-style): phase 1
// reaches G1 (twist=0, flip=0, slice=494), phase 2 solves within G1, and
// consecutive same-face moves are merged. Fixed node budgets (counts, never
// the wall clock) and a fixed move order make two runs byte-identical.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { faceletToCubie, parseFaceletString } from "./cube.ts";
import { solve, movesToString } from "./search.ts";

const I = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const O = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, "cube.txt"), "utf8").trim();
  let solution = "";
  try {
    const cube = faceletToCubie(parseFaceletString(facelets));
    solution = movesToString(solve(cube));
  } catch (e) {
    // Never let one cube sink the whole set: leave it unanswered (0 points)
    // but keep the other nine. This path is deterministic (empty answer).
    console.error(id + ": " + (e as Error).message);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, "solution.txt"), solution + "\n");
}
