"""Recomputing the answers of discrete/graphs (called from a check's `expr`, scripts/verify_cs.py). An undirected graph is a text of
its edges, "AB, BC, CD"; a directed one its adjacency matrix (rows: from)."""


def _edges(text):
    return [tuple(edge) for edge in text.replace(' ', '').split(',')]


def _degrees(edges):
    degrees = {}
    for edge in edges:
        for v in edge:
            degrees[v] = degrees.get(v, 0) + 1
    return degrees


def _trails(edges):
    """The (first, last) vertices of every walk along each edge exactly once, by trying them all."""
    ends = set()

    def walk(first, at, left):
        if not left:
            ends.add((first, at))
        for n, (a, b) in enumerate(left):
            for here, there in ((a, b), (b, a)):
                if here == at:
                    walk(first, there, left[:n] + left[n + 1:])

    for v in _degrees(edges):
        walk(v, v, edges)
    return ends


def trail_ends(text):
    """The vertices a drawing without lifting the pen can start from."""
    return sorted({first for first, _ in _trails(_edges(text))})


def open_trail_among(graphs):
    """Of the graphs, the one with a trail along every edge once, but none that comes back to its start."""
    good = [g for g in graphs if (ends := _trails(_edges(g))) and all(a != b for a, b in ends)]
    if len(good) != 1:
        raise ValueError(f'{len(good)} graphs fit')
    return good[0]


def regular_edges(vertices, degree):
    """The edges of a graph whose every vertex has the degree: built by joining each vertex to those nearest round a circle."""
    joined = set()
    for v in range(vertices):
        for k in range(1, degree // 2 + 1):
            joined.add(frozenset((v, (v + k) % vertices)))
        if degree % 2:
            if vertices % 2:
                raise ValueError('no such graph')
            joined.add(frozenset((v, (v + vertices // 2) % vertices)))
    return len(joined)


def largest_in_degree(names, matrix):
    totals = [sum(row[c] for row in matrix) for c in range(len(matrix))]
    if totals.count(max(totals)) != 1:
        raise ValueError('a tie')
    return names[totals.index(max(totals))]


def walks(matrix, first, last, length):
    """How many ways lead from vertex `first` to `last` (1 is the first) in `length` moves, by following every one."""
    if length == 0:
        return int(first == last)
    return sum(walks(matrix, there + 1, last, length - 1) for there, edge in enumerate(matrix[first - 1]) if edge)


def edges_to_cut(vertices, edges):
    """How many edges to take away from a connected graph, one of a cycle each time, until it is a tree: built and cut."""
    graph = [(v, v + 1) for v in range(vertices - 1)]
    graph += [(a, b) for a in range(vertices) for b in range(a + 2, vertices)][:edges - len(graph)]
    if len(graph) != edges:
        raise ValueError('no such simple graph')

    def connected(es):
        seen, todo = {0}, [0]
        while todo:
            at = todo.pop()
            for a, b in es:
                for here, there in ((a, b), (b, a)):
                    if here == at and there not in seen:
                        seen.add(there)
                        todo.append(there)
        return len(seen) == vertices

    cut = 0
    while spare := next((e for e in graph if connected([x for x in graph if x != e])), None):
        graph.remove(spare)
        cut += 1
    return cut
