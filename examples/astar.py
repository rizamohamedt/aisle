"""Run from the repo root with node cli.js cases | python3 examples/astar.py | node cli.js score."""

import json
import sys
from collections import defaultdict, deque
from heapq import heappop, heappush
from itertools import product
from math import inf

MOVES = (("U", 0, -1), ("R", 1, 0), ("D", 0, 1), ("L", -1, 0), (".", 0, 0))


def distances(edges, dock):
    """Shortest distances to one dock on the undirected grid with all gates open."""
    distance = {dock: 0}
    queue = deque([dock])
    while queue:
        cell = queue.popleft()
        for _, neighbor in edges[cell]:
            if neighbor not in distance:
                distance[neighbor] = distance[cell] + 1
                queue.append(neighbor)
    return distance


def solve(case):
    grid = {(x, y): tile for y, row in enumerate(case["rows"])
            for x, tile in enumerate(row) if tile != "#"}
    markers = {tile: cell for cell, tile in grid.items() if tile != "."}
    edges = {(x, y): [(move, (x + dx, y + dy)) for move, dx, dy in MOVES
                      if (x + dx, y + dy) in grid] for x, y in grid}
    blocked = defaultdict(set)
    for event in case.get("closures", []):
        for tick in range(event["from"], event["to"] + 1):
            blocked[tick].add((event["x"], event["y"]))
    last = max(blocked, default=0)

    dock_a, dock_b = markers["a"], markers["b"]
    da, db = distances(edges, dock_a), distances(edges, dock_b)
    start = (markers["A"], markers["B"], 0)
    if start[0] not in da or start[1] not in db:
        return None

    # Each distance drops by at most one per tick, so their maximum is consistent.
    def estimate(a, b):
        return max(da[a], db[b])

    def options(cell, dock, closed):
        if cell == dock:
            return [(".", cell)]
        return [(move, dest) for move, dest in edges[cell] if dest not in closed]

    best = {start: 0}
    parent = {}
    queue = [(estimate(start[0], start[1]), 0, start)]
    while queue:
        _, tick, state = heappop(queue)
        if tick != best[state]:
            continue
        a, b, _ = state
        if (a, b) == (dock_a, dock_b):
            plan = []
            while state != start:
                state, action = parent[state]
                plan.append(action)
            return plan[::-1]

        arrival = tick + 1
        closed = blocked.get(arrival, ())
        choices = options(a, dock_a, closed), options(b, dock_b, closed)
        for (ma, x), (mb, y) in product(*choices):
            if x == y or (x, y) == (b, a):
                continue
            # After the last closure, an earlier arrival dominates every later one.
            successor = (x, y, min(arrival, last))
            if arrival < best.get(successor, inf):
                best[successor] = arrival
                parent[successor] = (state, ma + mb)
                heappush(queue, (arrival + estimate(x, y), arrival, successor))
    return None


if __name__ == "__main__":
    cases = json.load(sys.stdin)
    print(json.dumps({case["id"]: solve(case) for case in cases}))
