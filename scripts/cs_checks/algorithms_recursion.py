"""Recomputing the answers of algorithms/recursion (called from a check's `expr`, scripts/verify_cs.py): the calls are made."""


def hanoi_moves(n):
    """How many moves the recursive program makes for n discs."""
    return 0 if n == 0 else hanoi_moves(n - 1) + 1 + hanoi_moves(n - 1)


def fib_calls_with(n, k):
    """How many times fib(k) is called in working out fib(n) without remembering anything."""
    return (n == k) + (fib_calls_with(n - 1, k) + fib_calls_with(n - 2, k) if n > 1 else 0)


def fib_values(n):
    """How many different fib(k) working out fib(n) needs."""
    seen, todo = set(), [n]
    while todo:
        k = todo.pop()
        if k not in seen:
            seen.add(k)
            todo += [k - 1, k - 2] if k > 1 else []
    return len(seen)


def the_endless_call(arguments, step):
    """The one call among f(n) that never reaches n = 0 when each call hands on n - step."""
    def ends(n):
        while n > 0:
            n -= step
        return n == 0
    (n,) = [n for n in arguments if not ends(n)]
    return f'f({n})'
