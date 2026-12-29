"""Recomputing the answers of databases/relational: relational algebra over relations given as lists of rows (a set: no row twice).
Columns are given by their positions, from 0."""


def _distinct(rows):
    seen = []
    for row in rows:
        if list(row) not in seen:
            seen.append(list(row))
    return seen


def ra_size(rows):
    """How many tuples a relation has."""
    return len(_distinct(rows))


def ra_project(rows, columns):
    """The projection onto the columns: equal tuples become one."""
    return _distinct([[row[c] for c in columns] for row in rows])


def ra_select(rows, column, low, high):
    """The selection of the tuples whose column is from low to high (the same value twice for an equality)."""
    return [list(row) for row in rows if low <= row[column] <= high]


def ra_join(left, i, right, j):
    """The equijoin: the pairs of the Cartesian product whose columns i (left) and j (right) agree, both columns kept."""
    return [list(a) + list(b) for a in left for b in right if a[i] == b[j]]


def ra_column(rows):
    """A relation of one attribute as a plain list."""
    return [value for (value,) in _distinct(rows)]


def ra_divide(rows, needed):
    """The division, by the projections, the product and the differences the lesson writes it with."""
    everyone = ra_column(ra_project(rows, [0]))
    missing = [x for x in everyone for s in needed if [x, s] not in [list(row) for row in rows]]
    return [x for x in everyone if x not in missing]


def ra_natural_join_shape(rows_r, columns_r, rows_s, columns_s):
    """The size of R natural-joined with S on one shared column, a foreign key of R (the last column) to S's key (the first): built, then counted."""
    r = [[f'r{n}'] * (columns_r - 1) + [n % rows_s] for n in range(rows_r)]
    s = [[n] + [f's{n}'] * (columns_s - 1) for n in range(rows_s)]
    joined = [row[:columns_r] + row[columns_r + 1:] for row in ra_join(r, columns_r - 1, s, 0)]
    return f'{len(joined)}行{len(joined[0])}列'
