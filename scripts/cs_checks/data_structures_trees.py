"""Recomputing the answers of data-structures/trees (called from a check's `expr`, scripts/verify_cs.py). A tree is
[key, left, right], 0 for no child."""


def tree_walk(tree, order):
    """The keys in "pre", "in" or "post" order."""
    if tree == 0:
        return []
    key, left, right = tree
    l, r = tree_walk(left, order), tree_walk(right, order)
    return [key, *l, *r] if order == 'pre' else [*l, key, *r] if order == 'in' else [*l, *r, key]


def tree_leaves(tree):
    """How many nodes have no child."""
    return 0 if tree == 0 else 1 if tree[1] == tree[2] == 0 else tree_leaves(tree[1]) + tree_leaves(tree[2])


def bst_build(keys):
    """The binary search tree the keys make, put in in this order."""
    def put(tree, x):
        if tree == 0:
            return [x, 0, 0]
        key, left, right = tree
        return [key, put(left, x), right] if x < key else [key, left, put(right, x)]
    tree = 0
    for x in keys:
        tree = put(tree, x)
    return tree


def bst_path(tree, x):
    """The keys compared with x when it is searched for."""
    path = []
    while tree != 0:
        path.append(tree[0])
        if x == tree[0]:
            break
        tree = tree[1] if x < tree[0] else tree[2]
    return path


def bst_missed(tree):
    """The keys that are in the tree but that a search does not find (none in a real binary search tree)."""
    return [x for x in tree_walk(tree, 'in') if bst_path(tree, x)[-1] != x]


def tree_from(pre, middle):
    """The tree with this pre-order and this in-order."""
    if not pre:
        return 0
    at = middle.index(pre[0])
    return [pre[0], tree_from(pre[1:at + 1], middle[:at]), tree_from(pre[at + 1:], middle[at + 1:])]


def bst_from_pre(pre):
    """The binary search tree with this pre-order (its in-order is ascending)."""
    return tree_from(pre, sorted(pre))


def tree_height_least(n):
    """The least height (edges from the root to the deepest node) of a binary tree of n nodes, filling level by level."""
    height, room = 0, 1
    while room < n:
        height += 1
        room += 2 ** height
    return height
