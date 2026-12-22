"""pseudo.py runs the exams' pseudocode, and verify_cs.py catches wrong keys of every kind of check."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
import pseudo  # noqa: E402
import verify_cs as v  # noqa: E402

SEARCH = '''○整数型: search(整数型の配列: data, 整数型: target)
  整数型: low, high, middle
  low ← 1
  high ← dataの要素数
  while (low ≦ high)
    middle ← (low ＋ high) ÷ 2 の商
    if (data[middle] ＜ target)
      low ← middle ＋ 1
    elseif (data[middle] ＞ target)
      high ← middle － 1
    else
      return middle
    endif
  endwhile
  return －1  // なし'''
FIB = '''○整数型: fib(整数型: n)
  if (n ≦ 1)
    return n
  endif
  return fib(n － 1) ＋ fib(n － 2)'''

out = lambda code, main='', **over: pseudo.run(code, main, **over).output
assert out(SEARCH, 'search({1, 3, 5, 7, 9}, 7) を出力する\nsearch({1, 3}, 4) を出力する') == ['4', '-1']
assert pseudo.run(FIB, 'fib(5) を出力する').calls['fib'] == 15
assert out('整数型: i ← 0\ndo\n  i ← i ＋ 1\n  while (i mod 2 ≠ 0)\n    i ← i ＋ 1\n  endwhile\nwhile (i ＜ 5)\ni を出力する') == ['6'], 'a while loop inside do-while'
assert out('整数型の配列: a ← {3, 1}\nfor (i を aの要素数 から 1 まで 1 ずつ減らす)\n  a[i] を出力する\nendfor\n7 ÷ 2 を出力する\n7 ÷ 2 の余り を出力する') == ['1', '3', '3.5', '1']
assert out('Cell: p ← Cell(1)\np.next ← Cell(2)\np.next.val を出力する\np.next.next ＝ 未定義の値 を出力する', classes={'Cell': ['val', 'next']}) == ['2', 'true']
assert out('大域: 整数型: n ← 0\n○f()\n  n ← n ＋ 1', 'f()\nf()\nn を出力する') == ['2'], 'a function changes a global'
assert out(pseudo.fill('整数型: x ← ［ a ］\nx を出力する', '3 × 4')) == ['12']
for bad in ('整数型: i ← 1\nwhile (i ＞ 0)\n  i ← i ＋ 1\nendwhile', '整数型の配列: a ← {1}\na[2] を出力する', 'x を出力する', 'if (1)\nendif', '整数型: x ← 0\n1 ≦ x ≦ 3 を出力する', '○整数型: f(整数型: a,\n  整数型: b)\n  return a', '－7 ÷ 2 の商 を出力する'):
    try:
        pseudo.run(bad, limit=5000)
    except pseudo.PseudoError:
        continue
    raise AssertionError(f'should fail: {bad!r}')


def problem(**over):
    return {'id': 'algorithms-001', 'question': 'q', 'choices': ['4', '5', '9', '15'], 'answerIndex': 3, 'explanation': 'e', **over}


RUN = {'kind': 'run', 'main': 'fib(5) を出力する', 'calls': 'fib'}
BLOCKS = [{'lang': 'pseudo', 'code': FIB}]
assert v.problem_errors(problem(blocks=BLOCKS, check=RUN)) == []
assert v.problem_errors(problem(blocks=BLOCKS, check=RUN, answerIndex=1)), 'a wrong key is caught'
FILL = dict(blocks=[{'lang': 'pseudo', 'code': FIB.replace('n ≦ 1', '［ a ］')}], choices=['n ≦ 1', 'n ＝ 1', 'n ≦ 2', 'n ≧ 1'],
            check={'kind': 'fill', 'tests': [{'main': 'fib(6) を出力する\nfib(0) を出力する', 'out': '8, 0'}]})
assert v.problem_errors(problem(**FILL, answerIndex=0)) == [], v.problem_errors(problem(**FILL, answerIndex=0))
assert v.problem_errors(problem(**FILL, answerIndex=2))
SQL = {'kind': 'sql', 'tables': {'t': [['name', 'n'], ['a', 1], ['b', None]]}, 'query': 'SELECT COUNT(*), COUNT(n) FROM t'}
assert v.problem_errors(problem(choices=['2, 1', '2, 2', '1, 1', '1, 2'], check=SQL, answerIndex=0)) == []
EXPECT = {**SQL, 'kind': 'sql-choice', 'expect': 'b'}
QUERIES = ['SELECT name FROM t WHERE n IS NULL', 'SELECT name FROM t WHERE n = NULL', 'SELECT name FROM t', 'SELECT nome FROM t']
assert v.problem_errors(problem(choices=QUERIES, check=EXPECT, answerIndex=0)) == []
DFA = {'start': 'A', 'accept': ['B'], 'delta': {'A': {'0': 'A', '1': 'B'}, 'B': {'0': 'A', '1': 'B'}}}
assert v.problem_errors(problem(choices=['10', '110', '01', '0'], check={'kind': 'machine', 'dfa': DFA, 'accepts': True}, answerIndex=2)) == []
assert v.accepts({'nfa': {'start': 'S', 'accept': ['B'], 'delta': {'S': {'': ['A']}, 'A': {'a': ['A', 'B']}}}}, 'aa') and not v.accepts({'regex': '(ab)*'}, 'aba')
CFG = {'cfg': {'start': 'S', 'rules': {'S': ['aSb', 'SS', '']}}}
assert v.accepts(CFG, 'aabbab') and v.accepts(CFG, 'ε') and not v.accepts(CFG, 'abba')
assert v.problem_errors(problem(choices=['1', '2', '3', '4'], check={'expr': 'max([1, 4])'})) == []
assert v.block_errors('x', [{'lang': 'pseudo', 'code': 'if (x)'}]) and v.block_errors('x', [{'table': [['a'], ['b', 'c']]}])
print('PASS: pseudocode and verify_cs')
