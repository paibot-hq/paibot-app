"""Recomputing the answers of the theory unit (called from a check's `expr`, scripts/verify_cs.py).

A machine is its transition table as a page shows it: rows [state, where the first letter leads, where the second does, ...]. The
letters are '01' unless `letters` says otherwise ('#' in it stands for any digit); a cell of a nondeterministic machine is a text of
one-letter states, '' for none.
"""

import itertools
import re


def _column(c, letters):
    return letters.index('#' if c not in letters and c.isdigit() and '#' in letters else c)


# theory/automata

def dfa_path(table, start, text, letters='01'):
    """The states a deterministic machine goes through, the start first."""
    moves, path = {row[0]: row[1:] for row in table}, [start]
    for c in text:
        path.append(moves[path[-1]][_column(c, letters)])
    return path


def dfa_end(table, start, text, letters='01'):
    return dfa_path(table, start, text, letters)[-1]


def dfa_accepted(table, start, accept, texts, letters='01'):
    """Which of the texts the machine accepts."""
    return [t for t in texts if dfa_end(table, start, t, letters) in accept]


def dfa_count(table, start, accept, length):
    """How many strings of 0 and 1 of this length the machine accepts, by trying them all."""
    return len(dfa_accepted(table, start, accept, [''.join(t) for t in itertools.product('01', repeat=length)]))


def dfa_fit(table, fills, accept, regex):
    """The blanks a, b, c, ... of a table filled with each candidate in turn (the start is the first row): the one whose machine
    accepts exactly the strings of up to ten letters that the regular expression matches, as "a：Z、b：X"."""
    texts = [''.join(t) for n in range(11) for t in itertools.product('01', repeat=n)]
    wanted = [t for t in texts if re.fullmatch(regex, t)]
    blanks = [c for row in table for c in row[1:] if c.islower()]
    good = []
    for fill in fills:
        put = dict(zip(blanks, fill))
        filled = [[row[0], *(put.get(c, c) for c in row[1:])] for row in table]
        if dfa_accepted(filled, table[0][0], accept, texts) == wanted:
            good.append('、'.join(f'{b}：{s}' for b, s in put.items()))
    if len(good) != 1:
        raise ValueError(f'{len(good)} fit')
    return good[0]


def nfa_end(table, start, text):
    """The states a nondeterministic machine can be in after reading the text, in the table's order."""
    moves, now = {row[0]: row[1:] for row in table}, {start}
    for c in text:
        now = {to for state in now for to in moves[state]['01'.index(c)]}
    return [row[0] for row in table if row[0] in now]


def remainder_walk(bits, m):
    """The remainder by m of a numeral read from its highest bit, one bit at a time."""
    r = 0
    for b in bits:
        r = (2 * r + int(b)) % m
    if r != int(bits, 2) % m:
        raise ValueError('the walk and the division disagree')
    return r


# theory/languages: a grammar is rows [variable, right side, right side, ...], the first variable the start, '' for ε

def regex_matched(regex, texts):
    """Which of the texts the regular expression matches as a whole."""
    return [t for t in texts if re.fullmatch(regex, t)]


def regex_of_dfa(table, start, accept, letters, regexes):
    """The one expression that matches just the strings of up to ten letters the machine accepts."""
    texts = [''.join(t) for n in range(11) for t in itertools.product(letters, repeat=n)]
    wanted = dfa_accepted(table, start, accept, texts, letters)
    good = [r for r in regexes if regex_matched(r, texts) == wanted]
    if len(good) != 1:
        raise ValueError(f'{good} fit')
    return good[0]


def _derivations(rules, longest):
    """Leftmost derivations, the shortest first: each string of the grammar of up to `longest` letters with the forms on the way."""
    sides, start = {row[0]: row[1:] for row in rules}, rules[0][0]
    todo, seen, made = [[start]], {start}, {}
    while todo:
        path = todo.pop(0)
        at = next((i for i, c in enumerate(path[-1]) if c in sides), None)
        if at is None:
            made[path[-1]] = path
            continue
        for side in sides[path[-1][at]]:
            form = path[-1][:at] + side + path[-1][at + 1:]
            if form not in seen and sum(c not in sides for c in form) <= longest and len(form) <= longest + 3:
                seen.add(form)
                todo.append([*path, form])
    return made


def cfg_made(rules, texts):
    """Which of the texts the grammar makes."""
    made = _derivations(rules, max(len(t) for t in texts))
    return [t for t in texts if t in made]


def cfg_derivation(rules, text):
    """The shortest leftmost derivation of a text, as "S ⇒ aSa ⇒ aba"."""
    return ' ⇒ '.join(_derivations(rules, len(text))[text])


def bracket_error_at(text):
    """The place (from 1) where a stack first finds the brackets wrong; one past the end if some stay open, 0 if all is well."""
    stack = []
    for at, c in enumerate(text, 1):
        if c in '([{':
            stack.append(c)
        elif not stack or '([{'.index(stack.pop()) != ')]}'.index(c):
            return at
    return len(text) + 1 if stack else 0


# theory/computability: a Turing machine is rows [state, read, write, 'R' | 'L' | 'N', next], '_' the blank, the first row's state the
# start, the state 'stop' the end

def _tm(rules, text, most=10_000):
    """(the tape without the blanks around it, steps), or None when a whole situation comes back: the machine never stops."""
    table = {(s, r): (w, m, n) for s, r, w, m, n in rules}
    tape, head, state, seen = dict(enumerate(text)), 0, rules[0][0], set()
    for steps in range(most):
        if state == 'stop':
            low, high = min(tape), max(tape)
            return ''.join(tape.get(i, '_') for i in range(low, high + 1)).strip('_'), steps
        now = (state, head, tuple(sorted((k, v) for k, v in tape.items() if v != '_')))
        if now in seen:
            return None
        seen.add(now)
        write, step, state = table[state, tape.get(head, '_')]
        tape[head] = write
        head += {'R': 1, 'L': -1, 'N': 0}[step]
    raise ValueError('undecided')


def tm_tape(rules, text):
    """What is on the tape when the machine stops."""
    return _tm(rules, text)[0]


def tm_result(rules, text):
    """The tape and the number of steps, as the lesson words them."""
    tape, steps = _tm(rules, text)
    return f'{tape} で、規則を使った回数は {steps} 回'


def tm_endless(rules, texts):
    """The texts on which the machine never stops."""
    return [t for t in texts if _tm(rules, t) is None]


# theory/complexity-classes: an edge is two letters

def same_group(edges, groups):
    """The edges whose two ends are in one group; groups[i] is the group of the i-th letter from A."""
    return [e for e in edges if groups[ord(e[0]) - 65] == groups[ord(e[1]) - 65]]


def valid_groups(edges, candidates):
    """The one candidate without a clash."""
    good = [c for c in candidates if not same_group(edges, c)]
    if len(good) != 1:
        raise ValueError(f'{good} are valid')
    return good[0]


def other_pairs(names, edges):
    """The pairs that are not edges: the complement graph."""
    have = {''.join(sorted(e)) for e in edges}
    return [a + b for a, b in itertools.combinations(names, 2) if ''.join(sorted(a + b)) not in have]


def least_cover(names, edges):
    """The size of the smallest vertex cover, by trying every set."""
    return next(k for k in range(len(names) + 1) if any(all(set(e) & set(c) for e in edges) for c in itertools.combinations(names, k)))


# theory/coding: bits are texts of 0 and 1; a Hamming word's places are 1-7 from the left, the check bits at 1, 2 and 4

def huffman_lengths(weights):
    """How many bits Huffman's method gives each weight (among equal weights, the one made earlier goes first)."""
    piles, lengths = [(w, [i]) for i, w in enumerate(weights)], [0] * len(weights)
    while len(piles) > 1:
        a, b = sorted(range(len(piles)), key=lambda i: piles[i][0])[:2]
        made = (piles[a][0] + piles[b][0], piles[a][1] + piles[b][1])
        for i in made[1]:
            lengths[i] += 1
        piles = [p for i, p in enumerate(piles) if i not in (a, b)] + [made]
    return lengths


def huffman_average(weights):
    """The average length in bits; it does not depend on how ties are broken."""
    return sum(w * n for w, n in zip(weights, huffman_lengths(weights))) / sum(weights)


def prefix_decode(codes, bits):
    """Reading bits with a prefix code: rows [letter, code]."""
    out, part, table = '', '', {code: letter for letter, code in codes}
    for b in bits:
        part += b
        if part in table:
            out, part = out + table[part], ''
    if part:
        raise ValueError(f'{part} is left over')
    return out


def prefix_letters(codes, bits):
    """The same as a list of letters."""
    return list(prefix_decode(codes, bits))


def parity_bit(bits):
    """The bit that makes the number of 1s even."""
    return str(bits.count('1') % 2)


def run_lengths(text):
    """"5白3黒" for the text 白白白白白黒黒黒."""
    return ''.join(f'{len(list(run))}{c}' for c, run in itertools.groupby(text))


def hamming_word(data):
    """The seven bits that carry four."""
    d3, d5, d6, d7 = map(int, data)
    return ''.join(map(str, [d3 ^ d5 ^ d7, d3 ^ d6 ^ d7, d3, d5 ^ d6 ^ d7, d5, d6, d7]))


def hamming_place(word):
    """The place the three checks point at, 0 for none: found by trying which one change gives a proper word."""
    if hamming_word(word[2] + word[4:]) == word:
        return 0
    for i in range(7):
        fixed = word[:i] + '10'[int(word[i])] + word[i + 1:]
        if hamming_word(fixed[2] + fixed[4:]) == fixed:
            return i + 1
    raise ValueError('no single change')


def hamming_data(word):
    """The four data bits after correcting one error at most."""
    at = hamming_place(word)
    if at:
        word = word[:at - 1] + '10'[int(word[at - 1])] + word[at:]
    return word[2] + word[4:]


def crc_remainder(bits, generator, append=True):
    """The remainder of the division without carries, after as many 0s as the generator's degree are added (or not)."""
    width, x = len(generator) - 1, int(bits, 2) << (len(generator) - 1 if append else 0)
    g = int(generator, 2)
    while x.bit_length() > width:
        x ^= g << (x.bit_length() - len(generator))
    return format(x, f'0{width}b')


def crc_sent(bits, generator):
    """The data with its CRC after it; dividing the whole leaves nothing."""
    sent = bits + crc_remainder(bits, generator)
    if int(crc_remainder(sent, generator, False), 2):
        raise ValueError('it does not divide')
    return sent
