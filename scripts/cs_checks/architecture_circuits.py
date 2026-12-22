"""Recomputing the answers of architecture/circuits (called from a check's `expr`, scripts/verify_cs.py). Circuits are lists of
[wire, gate, input, input] in the order the signals run; flip-flops are run one clock at a time."""

import itertools

_GATES = {
    'AND': lambda a, b: a & b, 'OR': lambda a, b: a | b, 'XOR': lambda a, b: a ^ b,
    'NAND': lambda a, b: 1 - (a & b), 'NOR': lambda a, b: 1 - (a | b), 'XNOR': lambda a, b: 1 - (a ^ b),
}


def _run(circuit, wires):
    wires = dict(wires)
    for out, gate, a, b in circuit:
        wires[out] = _GATES[gate](wires[a], wires[b])
    return wires


def circuits_table(circuit, out):
    """The output for A B = 00, 01, 10, 11."""
    return [_run(circuit, {'A': a, 'B': b})[out] for a, b in itertools.product((0, 1), repeat=2)]


def circuits_gate_of(table):
    """The one gate whose outputs for A B = 00, 01, 10, 11 are `table`."""
    found = [name for name, gate in _GATES.items() if [gate(a, b) for a, b in itertools.product((0, 1), repeat=2)] == list(table)]
    if len(found) != 1:
        raise ValueError(f'{table}: {found}')
    return found[0]


def circuits_same_gate(circuit, out):
    """The one gate a circuit of two inputs is equal to."""
    return circuits_gate_of(circuits_table(circuit, out))


def _places(a, b, carry):
    """(sum, carry in, carry out) of each place, the ones place first, by a full adder a place."""
    out = []
    for x, y in zip(reversed(a), reversed(b)):
        total = int(x) + int(y) + carry
        out.append((total % 2, carry, total // 2))
        carry = total // 2
    return out


def circuits_carries(a, b, carry=0):
    """How many of the full adders send a carry up when the binary texts a and b are added."""
    return sum(place[2] for place in _places(a, b, carry))


def circuits_sum(a, b, carry=0):
    """The digits the adder shows (the carry out of the top is not among them)."""
    return ''.join(str(place[0]) for place in reversed(_places(a, b, carry)))


def circuits_full_adder_with(names):
    """Of the gates `names`, those that can join the two carries of a full adder's half adders for all eight inputs."""
    good = []
    for name in names:
        ok = True
        for a, b, c in itertools.product((0, 1), repeat=3):
            half, c1, c2 = a ^ b, a & b, (a ^ b) & c
            ok = ok and (half ^ c) + 2 * _GATES[name](c1, c2) == a + b + c
        if ok:
            good.append(name)
    return good


def circuits_edge(clock, d, q=0):
    """Q of a D flip-flop after each time step: D taken only where the clock goes from 0 to 1 (it is 0 before the first)."""
    out, before = [], 0
    for c, x in zip(clock, d):
        if before == '0' or before == 0:
            q = int(x) if c == '1' else q
        before = c
        out.append(q)
    return ''.join(map(str, out))


def circuits_sr(presses, q=0):
    """Q after S or R is pressed and let go, in turn ("SSR"); any other letter presses nothing."""
    out = []
    for press in presses:
        q = 1 if press == 'S' else 0 if press == 'R' else q
        out.append(q)
    return out
