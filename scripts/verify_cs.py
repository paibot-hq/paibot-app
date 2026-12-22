"""Recompute the answers of the computer science practice (src/tools/cs/): the problems (data/<unit>.json) and the lessons
(lessons/<unit>/<item>.json). The shapes and the wording are checked by verify_ds.py's own functions (the two books share their
pages); the answers here, by what a problem's `check` says. Whatever the kind, the answer is worked out afresh and must be one choice's
value and no other's: the one at answerIndex.

    {"expr": "to_base(45, 2)"}                          (kind "calc") an expression over the functions of scripts/verify_ds.py and
                                                        scripts/cs_checks/*.py; numbers, texts and lists. "values": what each choice
                                                        stands for (numbers or texts; default: the choices themselves). "tol" for numbers
    {"kind": "run", "main": "f(5) を出力する"}           the pseudocode the problem shows (its first block with lang "pseudo") is run
                                                        by scripts/pseudo.py, then `main`; what is printed, joined by ", ", is the
                                                        answer ("calls": "f" asks how many times f was called instead). "classes"
    {"kind": "fill", "tests": [{"main", "out"}]}        the program's blanks ［ a ］ are filled with each choice ("fills" when a
                                                        choice is not the text itself): only the answer's gives `out` every time
    {"kind": "sql", "setup": "...", "query": "..."}     the query (default: the block with lang "sql") run on SQLite; rows are joined
                                                        by " / ", columns by ", ". "setup" is SQL, or comes from "tables"
    {"kind": "sql-choice", "setup", "expect": "..."}    the choices (or "queries") are the SQL: only the answer's gives `expect`.
                                                        "probe": a query run after each choice, when the choices change the tables.
                                                        "expect": "error" when only the answer fails (a broken constraint)
    {"kind": "machine", "dfa"|"nfa"|"regex"|"cfg": ..., "accepts": true}   only the answer's choice (a string; "strings" otherwise)
                                                        is accepted (or, with false, rejected); see `accepts`
    {"kind": "regex-choice", "yes": [...], "no": [...]} the choices are regular expressions: only the answer matches these and not those

A lesson's worked example (`check` with `value`, or `text` for a result that is not a number) and quick check (`check`, compared with
its `answer`) take "expr" or "run"; a program there is `code`, or the first pseudocode block of the example or of the step.

    python3 scripts/verify_cs.py                        everything, exit 1 on a problem
    python3 scripts/verify_cs.py unit unit/item ...     only these
"""

import ast
import copy
import importlib.util
import json
import re
import sqlite3
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pseudo  # noqa: E402
import verify_ds  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
BOOK = ROOT / 'src' / 'tools' / 'cs'
verify_ds.CATALOG = BOOK / 'catalog.ts'


def load_functions():
    """The functions of verify_ds.py and those of scripts/cs_checks/*.py (one file per unit; a leading _ keeps a helper out)."""
    functions, errors = dict(verify_ds.FUNCTIONS), []
    for path in sorted((ROOT / 'scripts' / 'cs_checks').glob('*.py')):
        spec = importlib.util.spec_from_file_location(f'cs_checks_{path.stem}', path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        for name, value in vars(module).items():
            if callable(value) and not name.startswith('_') and getattr(value, '__module__', '') == module.__name__:
                if name in functions:
                    errors.append(f'{path.name}: {name} is defined twice')
                functions[name] = value
    return functions, errors


FUNCTIONS, LOAD_ERRORS = load_functions()
ALLOWED = (*verify_ds.ALLOWED, ast.Compare, ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE, ast.Slice, ast.Dict)


def compute(expr):
    """The value of an expression: only the listed functions, numbers, texts and lists."""
    tree = ast.parse(expr, mode='eval')
    for node in ast.walk(tree):
        if not isinstance(node, ALLOWED):
            raise ValueError(f'not allowed: {type(node).__name__}')
        if isinstance(node, ast.Name) and node.id not in FUNCTIONS and node.id not in verify_ds.CONSTANTS:
            raise ValueError(f'unknown name: {node.id}')
        if isinstance(node, ast.Call) and not (isinstance(node.func, ast.Name) and node.func.id in FUNCTIONS):
            raise ValueError('only the listed functions can be called')
        if isinstance(node, ast.Constant) and not isinstance(node.value, (int, float, str)):
            raise ValueError('only numbers and texts')
    return eval(compile(tree, '<check>', 'eval'), {'__builtins__': {}}, {**FUNCTIONS, **verify_ds.CONSTANTS})  # noqa: S307 - names checked above


def number(expr):
    value = compute(expr)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f'the answer must be a number, got {value!r}')
    return float(value)


verify_ds.evaluate = number


def text_of(value):
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if isinstance(value, (list, tuple)):
        return ', '.join(text_of(x) for x in value)
    return str(value)


def norm(text):
    """A text without what does not count: TeX's marks, spaces, brackets around the whole, the width of letters."""
    t = str(text).replace('−', '-').replace('－', '-')
    t = re.sub(r'\\(?:text|mathrm|texttt)\{([^{}]*)\}', r'\1', t)
    t = re.sub(r'_\{?(?:\(?\d+\)?)\}?$', '', t.strip().strip('$'))
    t = unicodedata.normalize('NFKC', t).replace('、', ',').replace('→', ',').replace('->', ',')
    t = re.sub(r'[$\\\s「」"\']', '', t)
    return t.strip('{}[]()').rstrip('。')


def first_block(holder, lang):
    for block in holder.get('blocks') or []:
        if block.get('lang') == lang and 'code' in block:
            return block['code']
    return None


def rows_text(rows):
    return ' / '.join(', '.join('NULL' if x is None else text_of(x) for x in row) for row in rows)


def setup_sql(check):
    out = [check.get('setup', '')]
    for name, (columns, *rows) in (check.get('tables') or {}).items():
        out.append(f'CREATE TABLE {name} ({", ".join(columns)});')
        for row in rows:
            out.append(f'INSERT INTO {name} VALUES ({", ".join("NULL" if x is None else repr(x) for x in row)});')
    return '\n'.join(out)


def run_sql(check, query, probe=None):
    db = sqlite3.connect(':memory:')
    db.execute('PRAGMA foreign_keys = ON')
    db.executescript(setup_sql(check))
    db.execute('PRAGMA foreign_keys = ON')
    rows = []
    for statement in [s for s in re.split(r';\s*', query) if s.strip()]:
        rows = db.execute(statement).fetchall()
    if probe:
        rows = db.execute(probe).fetchall()
    return rows_text(rows)


def run_pseudo(check, holder):
    code = check.get('code') or first_block(holder, 'pseudo')
    if code is None:
        raise ValueError('no pseudocode to run (a block with lang "pseudo", or code)')
    result = pseudo.run(code, check.get('main', ''), check.get('classes'))
    if check.get('calls'):
        return str(result.calls[check['calls']])
    return ', '.join(result.output)


def cfg_generates(rules, start, text):
    """Whether a context-free grammar {"S": ["aSb", ""]} (capitals are the variables) generates the text: CYK-like, memoised."""
    memo = {}
    busy = set()

    def symbols(seq, i, j):
        if not seq:
            return i == j
        head, rest = seq[0], seq[1:]
        if head not in rules:
            return i < j and text[i] == head and symbols(rest, i + 1, j)
        return any(derives(head, i, k) and symbols(rest, k, j) for k in (range(i, j + 1) if rest else [j]))

    def derives(variable, i, j):
        key = (variable, i, j)
        if key in memo:
            return memo[key]
        if key in busy:
            return False
        busy.add(key)
        found = any(symbols(rhs, i, j) for rhs in rules[variable])
        busy.discard(key)
        # A "no" found while an outer call of the same key is open may be premature: only keep it when nothing is open.
        if found or not busy:
            memo[key] = found
        return found

    return derives(start, 0, len(text))


def accepts(check, text):
    """dfa / nfa: {"start": "A", "accept": ["B"], "delta": {"A": {"0": "A", "1": ["A", "B"], "": "C"}}} ("" is an ε move)
    regex: a regular expression of the theory (| * + ? ( )); cfg: {"start": "S", "rules": {"S": ["aSb", ""]}}"""
    text = '' if text in ('ε', '空文字列', '空列') else text
    if 'regex' in check:
        return re.fullmatch(check['regex'], text) is not None
    if 'cfg' in check:
        return cfg_generates(check['cfg']['rules'], check['cfg'].get('start', 'S'), text)
    m = check.get('dfa') or check.get('nfa')
    as_list = lambda x: x if isinstance(x, list) else [x]

    def closure(states):
        todo, seen = list(states), set(states)
        while todo:
            for n in as_list(m['delta'].get(todo.pop(), {}).get('', [])):
                if n not in seen:
                    seen.add(n)
                    todo.append(n)
        return seen

    states = closure([m['start']])
    for c in text:
        states = closure({n for s in states for n in as_list(m['delta'].get(s, {}).get(c, []))})
        if 'dfa' in check and len(states) != 1:
            raise ValueError(f'the DFA has no single move on {c!r}')
    return bool(states & set(m['accept']))


def problem_errors(p):
    """What is wrong with a problem's check (its shape is verify_ds.problems_of's to say)."""
    key, check = p.get('id', '?'), p.get('check')
    choices = p.get('choices')
    if check is None or not isinstance(choices, list) or len(choices) != 4:
        return []
    kind = check.get('kind', 'calc')
    values = check.get('values', choices)
    if not isinstance(values, list) or len(values) != 4:
        return [f'{key}: check.values needs four values']
    try:
        if kind in ('calc', 'run', 'sql'):
            if kind == 'calc':
                answer = compute(check['expr'])
                if isinstance(answer, (int, float)) and not isinstance(answer, bool) and all(isinstance(v, (int, float)) for v in values):
                    return verify_ds.problems_of(key.rsplit('-', 1)[0], [{**p, 'check': {k: check[k] for k in ('expr', 'values', 'tol') if k in check}}], None)
                answer = text_of(answer)
            elif kind == 'run':
                answer = run_pseudo(check, p)
            else:
                answer = run_sql(check, check.get('query') or first_block(p, 'sql') or '')
            hits = [i for i, v in enumerate(values) if norm(text_of(v)) == norm(answer)]
            said = f'the answer is {answer!r}'
            if 'values' in check:
                for i, v in enumerate(values):
                    if norm(text_of(v)) not in norm(choices[i]):
                        return [f'{key}: choice {i} ({choices[i]!r}) does not show its value {v!r}']
        elif kind == 'fill':
            code = check.get('code') or first_block(p, 'pseudo')
            hits, said = [], ''
            for i, blanks in enumerate(check.get('fills', choices)):
                try:
                    program = pseudo.fill(code, blanks)
                    if all(', '.join(pseudo.run(program, t.get('main', ''), check.get('classes'), 50_000).output) == t['out'] for t in check['tests']):
                        hits.append(i)
                except pseudo.PseudoError as error:
                    said += f' [{i}: {error}]'
        elif kind == 'sql-choice':
            hits, said = [], ''
            for i, query in enumerate(check.get('queries', choices)):
                try:
                    got = run_sql(check, query, check.get('probe'))
                except sqlite3.Error as error:
                    got = 'error'
                    said += f' [{i}: {error}]'
                said += f' [{i}: {got}]'
                if norm(got) == norm(check['expect']):
                    hits.append(i)
        elif kind == 'machine':
            strings = check.get('strings', [c.strip('$「」') for c in choices])
            hits = [i for i, s in enumerate(strings) if accepts(check, s) == check['accepts']]
            said = ''
        elif kind == 'regex-choice':
            regexes = check.get('regexes', [c.strip('$') for c in choices])
            hits = [i for i, r in enumerate(regexes) if all(re.fullmatch(r, s) for s in check['yes']) and not any(re.fullmatch(r, s) for s in check['no'])]
            said = ''
        else:
            return [f'{key}: unknown check.kind {kind!r}']
    except Exception as error:  # noqa: BLE001 - reported per problem
        return [f'{key}: the check fails: {type(error).__name__}: {error}']
    if hits != [p.get('answerIndex')]:
        return [f'{key}: the check finds choices {hits}, answerIndex is {p.get("answerIndex")}. {said}']
    return []


def text_errors(where, text, code=False):
    errors = []
    if not isinstance(text, str):
        return errors
    if text.count('$') % 2:
        errors.append(f'{where}: unbalanced $ in {text[:40]!r}')
    if not code and ('\n' in text or verify_ds.MARKDOWN.search(text)):
        errors.append(f'{where}: a line break or Markdown in {text[:40]!r}')
    return errors


LANGS = {'pseudo', 'sql', 'text', 'asm', 'c', 'python', 'java', 'html', 'bnf', 'shell'}


def block_errors(where, blocks):
    """Blocks: {"code": "...", "lang": "pseudo", "caption"?} or {"table": [[...], ...], "head"?: true, "caption"?}."""
    errors = []
    if blocks is None:
        return errors
    if not isinstance(blocks, list) or not blocks:
        return [f'{where}: blocks must be a list']
    for block in blocks:
        if 'code' in block:
            if block.get('lang') not in LANGS:
                errors.append(f'{where}: a code block needs a lang of {sorted(LANGS)}')
            wide = max(sum(2 if unicodedata.east_asian_width(c) in 'WF' else 1 for c in line) for line in block['code'].split('\n'))
            if wide > 76:
                errors.append(f'{where}: a line of code is {wide} columns wide (76 at most)')
            if '\t' in block['code'] or block['code'] != block['code'].strip('\n'):
                errors.append(f'{where}: tabs or blank lines around the code')
            if block.get('lang') == 'pseudo':
                try:
                    pseudo.Program(pseudo.BLANK.sub('1', block['code']))
                except pseudo.PseudoError as error:
                    # A blank can stand for a whole statement or condition; `fragment` marks code that is not a whole program.
                    if not block.get('fragment') and not pseudo.BLANK.search(block['code']):
                        errors.append(f'{where}: the pseudocode cannot be read: {error}')
        elif 'table' in block:
            rows = block['table']
            if not rows or any(len(row) != len(rows[0]) or not all(isinstance(c, str) for c in row) for row in rows):
                errors.append(f'{where}: a table is rows of texts, all as long')
            else:
                errors += [e for row in rows for c in row for e in text_errors(where, c)]
        else:
            errors.append(f'{where}: a block has code or a table')
        if set(block) - {'code', 'lang', 'caption', 'table', 'head', 'fragment'}:
            errors.append(f'{where}: unknown field in a block: {sorted(block)}')
        errors += text_errors(where, block.get('caption'))
    return errors


def lesson_check_errors(where, check, holder, answer):
    """A check of a worked example or a quick check: what it gives must be what the text says."""
    try:
        if check.get('kind') == 'run':
            got = run_pseudo(check, holder)
        else:
            got = compute(check['expr'])
    except Exception as error:  # noqa: BLE001
        return [f'{where}: the check fails: {type(error).__name__}: {error}']
    want = check.get('text', answer)
    if isinstance(got, (int, float)) and not isinstance(got, bool) and 'text' not in check:
        if any(abs(x - got) <= check.get('tol', 1e-9) + 1e-9 * max(1, abs(got)) for x in verify_ds.numbers_in(want)):
            return []
        return [f'{where}: the check gives {got}, the text says {want!r}']
    if norm(text_of(got)) != norm(want):
        return [f'{where}: the check gives {text_of(got)!r}, not {want!r}']
    if norm(want) not in norm(answer):
        return [f'{where}: the answer does not show {want!r}']
    return []


def lesson_errors(key, lesson, units):
    lesson = copy.deepcopy(lesson)
    errors = []
    for n, step in enumerate(lesson.get('steps') or []):
        where = f'{key}: steps[{n}]'
        errors += block_errors(where, step.get('blocks'))
        quick = step.get('quick') or {}
        if quick.get('check'):
            errors += lesson_check_errors(f'{where} quick', quick['check'], step, quick.get('answer', ''))
        if quick.get('choices') is None and not re.fullmatch(r'-?[\d.,/]+%?', str(quick.get('answer', ''))):
            errors.append(f'{where}: a typed answer is a number, not {quick.get("answer")!r}')
        if set(step) - {'heading', 'paragraphs', 'blocks', 'demo', 'quick'}:
            errors.append(f'{where}: unknown field: {sorted(step)}')
    for n, section in enumerate(lesson.get('formal') or []):
        errors += block_errors(f'{key}: formal[{n}]', section.get('blocks'))
        if set(section) - {'heading', 'fold', 'paragraphs', 'formulas', 'blocks', 'after'}:
            errors.append(f'{key}: formal[{n}]: unknown field: {sorted(section)}')
    for n, example in enumerate(lesson.get('examples') or []):
        where = f'{key}: examples[{n}]'
        errors += block_errors(where, example.get('blocks'))
        check = example.get('check')
        if check and ('kind' in check or 'text' in check or 'value' not in check):
            errors += lesson_check_errors(where, check, example, example.get('answer', ''))
            del example['check']
    return errors + verify_ds.lesson_errors(key, lesson, units)


def main():
    wanted = sys.argv[1:]
    units = verify_ds.item_ids()
    for name in wanted:
        unit, _, item = name.partition('/')
        if unit not in units or (item and item not in units[unit]):
            sys.exit(f'no such unit or item: {name}')
    want = lambda unit, item: not wanted or unit in wanted or f'{unit}/{item}' in wanted
    errors = list(LOAD_ERRORS)
    problems = checked = lessons = 0
    for path in sorted((BOOK / 'data').glob('*.json')):
        bank = [p for p in json.loads(path.read_text(encoding='utf-8'))['problems'] if want(path.stem, p.get('item'))]
        problems += len(bank)
        checked += sum(1 for p in bank if p.get('check'))
        errors += verify_ds.problems_of(path.stem, [{k: v for k, v in p.items() if k != 'check'} for p in bank], units.get(path.stem))
        for p in bank:
            errors += problem_errors(p) + block_errors(p.get('id', '?'), p.get('blocks'))
            for field in ('question', 'explanation', *()):
                errors += text_errors(f'{p.get("id")}: {field}', p.get(field))
            for c in p.get('choices') or []:
                errors += text_errors(f'{p.get("id")}: a choice', c)
    for path in sorted((BOOK / 'lessons').glob('*/*.json')):
        if want(path.parent.name, path.stem):
            lessons += 1
            errors += lesson_errors(f'{path.parent.name}/{path.stem}', json.loads(path.read_text(encoding='utf-8')), units)
    for error in errors:
        print(f'FAIL: {error}')
    if errors:
        sys.exit(1)
    print(f'PASS: {problems} computer science problems ({checked} answers recomputed or run), {lessons} lessons')


if __name__ == '__main__':
    main()
