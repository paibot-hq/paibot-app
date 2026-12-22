"""Recomputing the answers of algorithms/graph-algorithms (called from a check's `expr`, scripts/verify_cs.py). An undirected graph is a
list of edges ["A", "B"] or ["A", "B", 7]; neighbours are taken in the order of their names."""


def _near(edges):
    near = {}
    for a, b, *w in edges:
        near.setdefault(a, []).append((b, w[0] if w else 1))
        near.setdefault(b, []).append((a, w[0] if w else 1))
    return {v: sorted(xs) for v, xs in near.items()}


def graph_bfs_order(edges, start):
    near, order = _near(edges), [start]
    for v in order:
        order += [u for u, _ in near[v] if u not in order]
    return order


def graph_dfs_order(edges, start):
    near, order = _near(edges), []

    def go(v):
        order.append(v)
        for u, _ in near[v]:
            if u not in order:
                go(u)
    go(start)
    return order


def graph_shortest(edges, start, goal):
    """The least sum of weights (Bellman-Ford: not the way the lesson teaches)."""
    near = _near(edges)
    dist = {v: float('inf') for v in near} | {start: 0}
    for _ in near:
        for v in near:
            for u, w in near[v]:
                dist[u] = min(dist[u], dist[v] + w)
    return dist[goal]


def graph_join_cost(edges, joined=()):
    """The least total weight that joins every vertex, some pairs being joined already (every choice of edges tried)."""
    names = sorted({v for a, b, *_ in [*edges, *joined] for v in (a, b)})

    def whole(chosen):
        seen, todo = {names[0]}, [names[0]]
        while todo:
            v = todo.pop()
            for a, b, *_ in chosen:
                for x, y in ((a, b), (b, a)):
                    if x == v and y not in seen:
                        seen.add(y)
                        todo.append(y)
        return len(seen) == len(names)

    best = float('inf')
    for mask in range(1 << len(edges)):
        chosen = [e for k, e in enumerate(edges) if mask >> k & 1]
        cost = sum(e[2] for e in chosen)
        if cost < best and whole([*chosen, *joined]):
            best = cost
    return best
