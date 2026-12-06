# Rubik's Cube Solver — make.fun bounty

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/VonzyCelin/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/VonzyCelin/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

A deterministic two-phase (Kociemba-style) solver for the 3×3×3 cube,
written in TypeScript for Node 22 (type-stripping, erasable syntax only).
Built for make.fun's "Build the best Rubik's Cube solver, 6 December 2026"
bounty (`rubiks-cube-solver-01-run-20261206`).

## I/O contract (kit `RULES.txt`)

- The grader runs `node /bot/main.ts` (Node 22) with a read-only `/input`,
  a writable `/output`, no network, 1 CPU, 512 MB, one 60 s wall budget for
  the whole set.
- A set holds 10 instances, `i001`–`i010`. Each instance's cube is
  `/input/<id>/cube.txt`: a 54-letter facelet string in Kociemba order
  (faces U, R, F, D, L, B).
- The program writes `/output/<id>/solution.txt` (UTF-8, at most 1,024
  bytes): the solving moves separated by spaces, half-turn metric
  (`U`, `U2`, `U'` each count one move), creating `/output/<id>/` itself.
- `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the directories
  (used by the kit's `grade-local`).

## How it solves

- `cube.ts` — cubie model (cp/co/ep/eo), facelet↔cubie conversion in
  Kociemba order, and all 18 moves derived from 3D facelet geometry.
  Edge orientation follows the kit's `generator/subject/cube.mjs`
  definition (a cubie's first colour on the edge's first facelet).
- `coord.ts` — two-phase coordinates (twist, flip, slice, corner/edge/
  slice permutations), move tables, and BFS pruning tables (all computed
  at run time from the moves; nothing is stored).
- `search.ts` — two-phase IDA*: phase 1 reaches G1 (twist=0, flip=0,
  slice=494) over all 18 moves; phase 2 solves within G1 over its 10
  moves. It tries many phase-1 solutions at the minimal depth and a few
  depths deeper, keeps the shortest total, merges consecutive same-face
  moves, and verifies every solution against the actual cube before
  returning it.
- `main.ts` — reads the 10 cubes, solves each, writes the solutions.

Deterministic: fixed move order and fixed node budgets (counts, never the
wall clock), no randomness, no clock reads. Two runs on the same set
produce byte-identical outputs.

## Results (kit practice set)

- Score **605,154** (house baseline two-phase 1.0.0: 585,405), all 10
  instances answered, mean solution **21.3 moves**.
- Wall time ~2.4 s of the 60 s budget for the set (grade-local,
  `--driver process`).

## License

MIT — see `LICENSE`.
