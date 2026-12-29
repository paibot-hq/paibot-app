"""Recomputing the answers of data-structures/graph-representation (called from a check's `expr`, scripts/verify_cs.py). Vertices
are numbered from 1."""


def graph_edges(matrix):
    """The number of edges of an undirected graph (no loops) given by its adjacency matrix, counted pair by pair."""
    n = len(matrix)
    if any(len(row) != n for row in matrix) or any(matrix[i][j] != matrix[j][i] for i in range(n) for j in range(n)) or any(matrix[i][i] for i in range(n)):
        raise ValueError('not the matrix of a simple undirected graph')
    return sum(1 for i in range(n) for j in range(i) if matrix[i][j])


def graph_degree(edges, v):
    """The degree of a vertex in an undirected graph."""
    return sum((a == v) + (b == v) for a, b in edges)


def graph_in_degree(edges, v):
    """The number of directed edges that enter a vertex."""
    return sum(b == v for _, b in edges)


def graph_break_even(n, matrix_bytes, entry_bytes):
    """The number of undirected edges for which a matrix (matrix_bytes a cell) and lists (entry_bytes for each number and for each
    vertex's head) take the same memory, by trying."""
    edges = 0
    step = n * n
    while step:
        while (n + 2 * (edges + step)) * entry_bytes <= n * n * matrix_bytes:
            edges += step
        step //= 2
    if (n + 2 * edges) * entry_bytes != n * n * matrix_bytes:
        raise ValueError('no whole number of edges makes them equal')
    return edges
