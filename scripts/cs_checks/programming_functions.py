"""Recomputing the answers of programming/functions (called from a check's `expr`, scripts/verify_cs.py)."""

import pseudo as _pseudo


class _Env(dict):
    """The variables of a call, where a parameter passed by reference is another name for the caller's variable."""

    def __init__(self, own, alias):
        super().__init__(own)
        self.alias = alias

    def __contains__(self, name):
        return name in self.alias or super().__contains__(name)

    def __getitem__(self, name):
        if name in self.alias:
            scope, target = self.alias[name]
            return scope[target]
        return super().__getitem__(name)

    def __setitem__(self, name, value):
        if name in self.alias:
            scope, target = self.alias[name]
            scope[target] = value
        else:
            super().__setitem__(name, value)


class _Machine(_pseudo.Machine):
    def __init__(self, program, refs):
        super().__init__(program)
        self.refs = refs

    def ev(self, node, env):
        if node[0] != 'call' or node[1] not in self.p.functions:
            return super().ev(node, env)
        params, body = self.p.functions[node[1]]
        own, alias = {}, {}
        for name, arg in zip(params, node[2], strict=True):
            if name in self.refs:
                if arg[0] != 'var':
                    raise _pseudo.PseudoError('only a variable can be passed by reference')
                alias[name] = (env if arg[1] in env else self.globals, arg[1])
            else:
                own[name] = self.ev(arg, env)
        try:
            self.run(body, _Env(own, alias))
        except _pseudo.Return as done:
            return done.value
        return _pseudo.UNDEF


def run_by_reference(code, refs):
    """What the pseudocode prints when the parameters named in `refs` ("x y") are passed by reference and the others by value."""
    program = _pseudo.Program(code)
    machine = _Machine(program, set(refs.split()))
    machine.run(program.body, machine.globals)
    return ', '.join(machine.output)


def charge_interleaved(calls, order):
    """charge(price, point) with its work in one global variable: the lines work ← price － point, work ← work × 110 ÷ 100 の商 and
    return work, run by task A (calls[0]) and task B (calls[1]) in the order "ABBA...". What each returns."""
    work, at, returned = None, {'A': 0, 'B': 0}, {}
    for task in order:
        price, point = calls['AB'.index(task)]
        if at[task] == 0:
            work = price - point
        elif at[task] == 1:
            work = work * 110 // 100
        else:
            returned[task] = work
        at[task] += 1
    return [returned['A'], returned['B']]
