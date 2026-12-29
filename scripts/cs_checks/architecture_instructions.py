"""Recomputing the answers of architecture/instructions (called from a check's `expr`, scripts/verify_cs.py): the little computer of
three-digit instructions, and an assembly of one register A and an index register X, run as the problems describe them."""

import re


def instr_machine(memory, address):
    """Run the machine code in `memory` (its cells numbered from 1) from cell 1 until HALT; then what cell `address` holds (0: A)."""
    m, pc, a = [0, *memory], 1, 0
    for _ in range(10_000):
        op, at = divmod(m[pc], 100)
        pc += 1
        if op == 1:
            a = m[at]
        elif op == 2:
            a += m[at]
        elif op == 3:
            m[at] = a
        elif op == 4:
            a -= m[at]
        elif op == 5:
            pc = at if a != 0 else pc
        else:
            return m[address] if address else a
    raise ValueError('it does not stop')


def _effective(operand, memory, x):
    """The address an operand means: 5, (5), 5[X]; None for #5."""
    if operand.startswith('#'):
        return None
    if m := re.fullmatch(r'\((\d+)\)', operand):
        return memory.get(int(m.group(1)), 0)
    if m := re.fullmatch(r'(\d+)\[X\]', operand):
        return int(m.group(1)) + x
    return int(operand)


def instr_value(operand, cells, x=0):
    """The value an operand gives; `cells` is [[address, content], ...]."""
    memory = {k: v for k, v in cells}
    at = _effective(operand, memory, x)
    return int(operand[1:]) if at is None else memory[at]


def instr_run(program, cells, address=0):
    """Run lines like "LOOP: ADD 100[X]" (LOAD ADD SUB STORE JNZ JMP HALT, LDX DECX INCX JXNZ); then what `address` holds (0: A)."""
    labels, code = {}, []
    for line in program:
        label, _, rest = line.rpartition(':')
        if label:
            labels[label.strip()] = len(code)
        code.append((rest.split() + [''])[:2])
    memory, a, x, at = {k: v for k, v in cells}, 0, 0, 0
    for _ in range(10_000):
        name, operand = code[at]
        at += 1
        if name == 'HALT':
            return memory[address] if address else a
        if name in ('JNZ', 'JXNZ', 'JMP'):
            at = labels[operand] if name == 'JMP' or (a if name == 'JNZ' else x) != 0 else at
            continue
        if name in ('DECX', 'INCX'):
            x += 1 if name == 'INCX' else -1
            continue
        where = _effective(operand, memory, x)
        if name == 'STORE':
            memory[where] = a
            continue
        value = int(operand[1:]) if where is None else memory.get(where, 0)
        if name == 'LDX':
            x = value
        elif name in ('LOAD', 'ADD', 'SUB'):
            a = value if name == 'LOAD' else a + value if name == 'ADD' else a - value
        else:
            raise ValueError(f'no such instruction: {name}')
    raise ValueError('it does not stop')


def instr_fill(program, cells, operands, want, address=0):
    """Of `operands`, the one that put for ? in the program makes it end with `want`."""
    good = [o for o in operands if instr_run([line.replace('?', o) for line in program], cells, address) == want]
    if len(good) != 1:
        raise ValueError(f'{good} give {want}')
    return good[0]


def instr_bits(kinds):
    """The bits it takes to tell `kinds` things apart."""
    return (kinds - 1).bit_length()
