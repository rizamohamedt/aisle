# Aisle

**What does it cost to plan one warehouse robot at a time?**

Aisle is a small, deterministic test bench for two-robot routing. Compare a planner with an exact solution, pinpoint the first illegal move in a route, or generate a layout where assigning priority breaks down.

[Compare routes in your browser](https://rizamohamedt.github.io/aisle/) · [Test a planner](#test-a-planner) · [The math](#the-math) · [Find a counterexample](#find-a-counterexample)

[![Short Cut. Joint search routes both robots through the upper aisle in 11 ticks. Priority planning sends one robot around the lower aisle and takes 13 ticks.](assets/compare.svg)](https://rizamohamedt.github.io/aisle/#short-cut)

On **Short Cut**, robot B can step into a passing bay to let A through. Committing to either robot's shortest solo route first costs two ticks, even after trying both priority orders.

## Quick start

Node.js 20 or later. No install, services, keys or runtime dependencies.

```sh
git clone https://github.com/rizamohamedt/aisle.git
cd aisle
node cli.js bench
node cli.js solve lockstep
node cli.js check examples/bay.json "RL R. DL UL R."
```

Run `node serve.js` to open the local viewer at [127.0.0.1:4173](http://127.0.0.1:4173/). Pick a case, scrub the shared clock, or paste a route under **Test your plan**. [Manual control](https://rizamohamedt.github.io/aisle/lab.html) lets you move both robots one tick at a time.

## A counterexample in six cells

```text
Ab.aB
##.##
```

Uppercase letters mark the two starts. Lowercase letters mark the matching docks. The bottom cell is the only place to pass.

Both robots need three horizontal moves. They must reverse their left-to-right order, so one must also leave the aisle and come back. That adds two moves to one route. The earliest possible finish is therefore at least five ticks.

| Tick | Command | Top row | Bay |
| ---: | :---: | :---: | :---: |
| 0 | — | `A...B` | empty |
| 1 | `RL` | `.A.B.` | empty |
| 2 | `R.` | `..AB.` | empty |
| 3 | `DL` | `..B..` | A |
| 4 | `UL` | `.BA..` | empty |
| 5 | `R.` | `.B.A.` | empty |

This five-tick plan attains the lower bound. Yet if either robot takes its shortest solo route, it occupies the middle cell on tick 2 and parks on the other robot's side on tick 3. The second robot cannot reach the bay in time. Try `node cli.js solve examples/bay.json --priority`. The baseline returns no plan.

## Test a planner

Pipe the benchmark through the [independent Python A* example](examples/astar.py) or replace the middle command with your own executable.

```sh
node cli.js cases | python3 examples/astar.py | node cli.js score
```

The example needs only the Python standard library. A planner reads an array of maps from standard input and returns one JSON object keyed by case ID. Each value is a complete array of moves, or `null` if the planner found no route. For example, one entry looks like this.

```json
{
  "passing-bay": ["RL", "RL", "RU", "RD", "RL", "RL", ".L", ".L"]
}
```

Each pair contains A's move followed by B's. Both execute simultaneously. Commands are `U`, `R`, `D`, `L` and `.` for wait. The scorer replays every move, rejects unfinished plans and moves after completion, then compares valid finish times with the optimum.

- `node cli.js score plans.json --json` returns per-case verdicts, reasons and a summary. Omitted cases count as missing.
- `node cli.js check <id|file.json> "<moves>" --json` checks one plan.
- `node cli.js solve <id|file.json> --json` returns a shortest plan. Add `--priority` to use the baseline.
- `node cli.js list` prints the ten cases. `node cli.js --help` lists all commands.

Exit status is `0` for a valid result, `1` for a missing, unsolved or invalid route, and `2` for input or usage errors. A valid slower plan passes validation. In CI, check `summary.optimal` as well if every solution must be shortest.

## Results

These are route lengths in synchronized ticks on the [ten bundled layouts](src/levels.js). Reproduce them with `node cli.js bench`. The cases are hand-built to exercise particular behaviors, so the scores describe this suite only.

| Case | Joint BFS | Priority | Excess ticks |
| :--- | ---: | ---: | ---: |
| [Passing Bay](https://rizamohamedt.github.io/aisle/#passing-bay) | 8 | 8 | 0 |
| [Cross Traffic](https://rizamohamedt.github.io/aisle/#cross-traffic) | 9 | 9 | 0 |
| [Convoy](https://rizamohamedt.github.io/aisle/#convoy) | 8 | 8 | 0 |
| [Split Shift](https://rizamohamedt.github.io/aisle/#split-shift) | 14 | 14 | 0 |
| [Overtake](https://rizamohamedt.github.io/aisle/#overtake) | 8 | 8 | 0 |
| [Short Cut](https://rizamohamedt.github.io/aisle/#short-cut) | 11 | 13 | +2 |
| [Last Call](https://rizamohamedt.github.io/aisle/#last-call) | 11 | 11 | 0 |
| [Staggered](https://rizamohamedt.github.io/aisle/#staggered) | 14 | 14 | 0 |
| [Lockstep](https://rizamohamedt.github.io/aisle/#lockstep) | 11 | No plan | — |
| [Night Shift](https://rizamohamedt.github.io/aisle/#night-shift) | 19 | 20 | +1 |

Priority planning solves 9 of 10 cases and matches the optimum on 7. The three excess ticks are counted only across solved cases. The failed case stays visible as a separate outcome.

## The math

This is a finite instance of [multi-agent pathfinding](https://arxiv.org/abs/1906.08291) with two labeled agents, unit-duration actions, temporary closures and permanent parking. The objective is **makespan**, the tick when the last robot docks.

Let $G=(V,E)$ be the graph of walkable cells joined by horizontal and vertical edges. Agent $i$ starts at $s_i$, docks at $g_i$ and occupies $p_i(t)$ at tick $t$. Write $C_t$ for the cells closed on arrival at tick $t$.

$$
T^\star = \min_{p_A,p_B} \max_{i \in \lbrace A,B\rbrace} \min\lbrace t \ge 0 \mid p_i(t)=g_i\rbrace
$$

From $p_i(0)=s_i$, a robot can wait or move to an open neighbor. At its own dock the only action is wait.

$$
p_i(t+1)\in \bigl(N_G(p_i(t))\cup\lbrace p_i(t)\rbrace\bigr)\setminus C_{t+1}
$$

The [transition function](src/engine.js) forbids vertex collisions and simultaneous head-on swaps. Following a robot into a tile it vacates is legal.

$$
p_A(t)\ne p_B(t),\qquad
(p_A(t+1),p_B(t+1))\ne(p_B(t),p_A(t))
$$

### Why the search terminates

Let $H$ be the last blocked tick, or zero for a static map. [Joint BFS](src/solve.js) visits each state using this key.

$$
q_t=\bigl(p_A(t),p_B(t),\min(t,H)\bigr)
$$

Earlier arrivals and later arrivals can have different continuations while gates change. At and after $H$, every future move sees the same static floor. Given the same two positions, any continuation from a later arrival works from the earlier one. Keeping only the earliest visit to that pair therefore preserves the optimum.

With $n=|V|$, there are at most $(H+1)n(n-1)$ distinct keys and at most $5^2=25$ candidate action pairs per key. Every transition costs one tick, so the first BFS layer containing the two goals gives $T^\star$. The implementation uses dense parent arrays indexed by the whole rectangle, including racks. For $m$ total grid cells their memory bound is $O((H+1)m^2)$.

### Two ways to compare

**Prioritized planning** fixes one shortest solo path for the leader, reserves its trajectory including its parked position, then finds the follower's shortest compatible path. It tries both orders and keeps the better feasible result. Ties within a search layer favor moves closer to the dock by Manhattan distance, then `U R D L .`. Other choices among equally short leader paths can change the baseline.

**A\*** uses static reverse shortest-path distances with all gates open. The slower individual trip bounds the remaining joint time from below.

$$
h(q)=\max\lbrace d_G(p_A,g_A),d_G(p_B,g_B)\rbrace\le T^\star_{\mathrm{remaining}}(q)
$$

Each distance can decrease by at most one in a tick. Their maximum is consistent, so the Python solver can use it to prioritize promising joint states while preserving optimality.

## Find a counterexample

```sh
node examples/search.js 13 > case.json
node cli.js solve case.json --json
node cli.js solve case.json --priority --json
```

Seed `13` gives 9 versus 12 ticks. Seed `42` produces a solvable layout on which the baseline fails. The [generator](examples/search.js) tries up to 1,000 layouts per seed and prints the first counterexample. A search without a hit exits with status 1.

To author a case, save a JSON file like this one.

```json
{
  "rows": ["A.a", "B.b"],
  "closures": [{ "x": 1, "y": 0, "from": 1, "to": 2 }]
}
```

Grid coordinates in JSON are zero-based from the upper left. `#` means rack and `.` means floor. Closures cover both endpoints and can only occupy floor cells. The CLI accepts up to 16 columns, 12 rows, 96 walkable cells and a final blocked tick of 32.

## Verification and scope

Run `node --test`. The [independent reachability test](test/solve.test.js) enumerates all 360 placements of the four markers on a 3×2 grid under three different obstacle or closure configurations. It compares solution lengths and unreachable results on all 1,080 instances. The [case tests](test/cases.test.js) reproduce the benchmark table and counterexamples.

Aisle models point robots on a known map. It omits acceleration, turning radii, sensing errors and physical clearance. Use it for testing discrete routing algorithms. Real machines require separate validation.

Small counterexamples are especially welcome. Include the raw map, the proposed route, and what changes when you remove a tile or shorten a closure. Run `node scripts/render.js` if a planner change affects the README replay.

[MIT license](LICENSE)
