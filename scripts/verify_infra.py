"""Check the shape and the wording of the Linux, network, cloud and containers books (src/tools/infra/{linux,network,cloud,containers}/): lessons, labs' words and
problems. Whether what they say happens is scripts/infra/verify.mjs's, scripts/infra/net/verify.mjs's and scripts/infra/cloud/verify.mjs's
to check, by running it.

    python3 scripts/verify_infra.py [--book network|cloud|containers] [unit | unit/item ...]

`exam` in place of a unit: the tasks of the containers book's hands-on test (containers/exam/tasks/*.json).
"""

import copy
import json
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import verify_ds  # noqa: E402

NAME = 'linux'
if sys.argv[1:2] == ['--book']:
    NAME = sys.argv[2]
    del sys.argv[1:3]
BOOK = Path(__file__).resolve().parent.parent / 'src' / 'tools' / 'infra' / NAME
CATALOG = (BOOK / 'catalog.ts').read_text(encoding='utf-8')
ITEMS = {m.group(1): re.findall(r"item\('([a-z0-9-]+)', '([a-z]+)'", m.group(2)) for m in re.finditer(r"\{ id: '([a-z-]+)', items: \[(.*?)\] \}", CATALOG, re.S)}
UNITS = {unit: {item for item, _ in items} for unit, items in ITEMS.items()}
LANGS = {'shell', 'text', 'bash', 'ini', 'conf', 'yaml'} | ({'json'} if NAME == 'cloud' else set())
FORMAL = ('LPI', 'LinuC', 'LPIC', '過去問', '本試験', 'CCNA', '200-301', 'シスコ')
if NAME == 'cloud':
    FORMAL = ('CLF-', 'SAA-C', 'プラクティショナー', 'Cloud Practitioner', 'アソシエイト', '過去問', '本試験', '認定試験')
if NAME == 'containers':
    LANGS |= {'json', 'dockerfile'}
    FORMAL = ('KCNA', 'CKA', 'CKAD', '過去問', '本試験', '認定試験')
CODE = re.compile(r'`[^`]+`')
# Code and TeX aside, what must not stand bare in running text: a command's marks are easy to misread there.
BARE = re.compile(r'(?<![A-Za-z0-9])(?:-{1,2}[a-z][a-z-]*|/etc/|/var/|/usr/|~/)')


def without_code(value):
    """The text with `code` taken out, for verify_ds.py's rules (no Markdown, balanced $)."""
    if isinstance(value, str):
        return CODE.sub('コード', value)
    if isinstance(value, list):
        return [without_code(x) for x in value]
    if isinstance(value, dict):
        return {k: v if k in ('blocks', 'id') else without_code(v) for k, v in value.items()}
    return value


def width(line):
    return sum(2 if unicodedata.east_asian_width(c) in 'WF' else 1 for c in line)


def block_errors(where, blocks):
    errors = []
    for block in blocks or []:
        extra = set(block) - {'code', 'lang', 'caption', 'table', 'head', 'run'}
        if extra:
            errors.append(f'{where}: unknown field in a block: {sorted(extra)}')
        if 'code' in block:
            if block.get('lang') not in LANGS:
                errors.append(f'{where}: a code block needs a lang of {sorted(LANGS)}')
            wide = max(width(line) for line in block['code'].split('\n'))
            if wide > 80:
                errors.append(f'{where}: a line of code is {wide} columns wide (80 at most)')
            if '\t' in block['code'] or block['code'] != block['code'].strip('\n'):
                errors.append(f'{where}: tabs or blank lines around the code')
        elif 'table' in block:
            rows = block['table']
            if not rows or any(len(row) != len(rows[0]) or not all(isinstance(c, str) for c in row) for row in rows):
                errors.append(f'{where}: a table is rows of texts, all as long')
        else:
            errors.append(f'{where}: a block has code or a table')
    return errors


def word_errors(where, text):
    errors = []
    if not isinstance(text, str):
        return errors
    if text.count('`') % 2:
        errors.append(f'{where}: an unclosed ` in {text[:40]!r}')
    for word in (*verify_ds.AVOID, *FORMAL):
        if word in text:
            errors.append(f'{where}: avoid 「{word}」 in {text[:40]!r}')
    bare = BARE.search(CODE.sub('', text))
    if bare:
        errors.append(f'{where}: write {bare.group(0)!r} as `code` in {text[:50]!r}')
    return errors


def strings(value, where=''):
    """Every text of a lesson, a lab or a problem that a learner reads, with where it stands."""
    if isinstance(value, dict):
        for k, v in value.items():
            if k in ('blocks', 'check', 'demo', 'setup', 'answer_', 'run', 'unreal', 'ignore', 'id', 'reviewedAt', 'user', 'cwd', 'machine', 'topologies', 'topology', 'start', 'drills', 'set', 'want', 'policies', 'kind', 'cluster'):
                continue
            yield from strings(v, f'{where}.{k}')
    elif isinstance(value, list):
        for n, v in enumerate(value):
            yield from strings(v, f'{where}[{n}]')
    elif isinstance(value, str):
        yield where, value


def lesson_errors(key, lesson):
    errors = []
    for part in ('steps', 'formal', 'examples'):
        for n, x in enumerate(lesson.get(part) or []):
            errors += block_errors(f'{key}: {part}[{n}]', x.get('blocks'))
    for where, text in strings(lesson):
        errors += word_errors(f'{key}: {where.lstrip(".")}', text)
    bare = without_code(copy.deepcopy(lesson))
    for part in ('steps', 'formal', 'examples'):
        for x in bare.get(part) or []:
            x.pop('blocks', None)
            x.pop('check', None)
            if isinstance(x.get('quick'), dict):
                x['quick'].pop('check', None)
                # Choices that differ only inside their code are different.
                x['quick']['choices'] = [f'{i}{c}' for i, c in enumerate(x['quick']['choices'])] if x['quick'].get('choices') else x['quick'].get('choices')
    for n, x in enumerate(bare.get('steps') or []):
        quick, real = x.get('quick') or {}, (lesson['steps'][n].get('quick') or {})
        if quick.get('choices') and real.get('answer') in real['choices']:
            quick['answer'] = quick['choices'][real['choices'].index(real['answer'])]
        if real.get('choices') is None and not re.fullmatch(r'-?[\d.,/]+%?', str(real.get('answer', ''))):
            errors.append(f'{key}: steps[{n}]: a typed answer is a number, not {real.get("answer")!r}')
    return errors + verify_ds.lesson_errors(key, bare, UNITS)


def task_errors():
    errors = []
    for path in sorted((BOOK / 'exam' / 'tasks').glob('*.json')):
        for task in json.loads(path.read_text(encoding='utf-8'))['tasks']:
            read = {'title': task['title'], 'ask': task['ask'], 'needs': task['needs'], 'checks': [check['what'] for check in task['checks']], 'why': task['why']}
            for where, text in strings(read):
                errors += word_errors(f'exam/{task["id"]}: {where.lstrip(".")}', text)
            for text in (task['ask'], *task['needs'], task['why']):
                if '\n' in text or not text.endswith(('。', '）')):
                    errors.append(f'exam/{task["id"]}: whole sentences, on one line: {text[:40]!r}')
    return errors


def main():
    wanted = sys.argv[1:]
    for name in wanted:
        if NAME == 'containers' and name == 'exam':
            continue
        unit, _, item = name.partition('/')
        if unit not in UNITS or (item and item not in UNITS[unit]):
            sys.exit(f'no such unit or item: {name}')
    errors, lessons, problems = [], 0, 0
    for unit, items in ITEMS.items():
        bank = json.loads((BOOK / 'data' / f'{unit}.json').read_text(encoding='utf-8'))['problems']
        for item, kind in items:
            key = f'{unit}/{item}'
            if wanted and unit not in wanted and key not in wanted:
                continue
            path = BOOK / 'lessons' / unit / f'{item}.json'
            labs_path = BOOK / 'labs' / unit / f'{item}.json'
            labs = json.loads(labs_path.read_text(encoding='utf-8')) if labs_path.exists() else {'demos': {}}
            if path.exists():
                lessons += 1
                errors += lesson_errors(key, json.loads(path.read_text(encoding='utf-8')))
            elif wanted:
                errors.append(f'{key}: no lesson')
            for where, text in strings(labs):
                if '.answer' not in where:
                    errors += word_errors(f'{key}: labs{where}', text)
            if (kind in ('shell', 'lab', 'cluster') or NAME == 'cloud') and path.exists() and not labs.get('drill'):
                errors.append(f'{key}: needs a drill')
            mine = [p for p in bank if p.get('item') == item]
            problems += len(mine)
            errors += verify_ds.problems_of(unit, [{k: v for k, v in p.items() if k != 'check'} | {'question': without_code(p.get('question')), 'explanation': without_code(p.get('explanation'))} for p in mine], UNITS[unit])
            for p in mine:
                errors += block_errors(p['id'], p.get('blocks'))
                for where, text in strings({k: p.get(k) for k in ('question', 'choices', 'explanation')}):
                    errors += word_errors(f'{p["id"]}: {where.lstrip(".")}', text)
            if len(mine) == 5 and kind in ('shell', 'lab', 'cluster', *(('calc', 'model') if NAME == 'cloud' else ())) and sum(1 for p in mine if p.get('check')) < 3:
                errors.append(f'{key}: at least 3 of the 5 problems carry a check')
    if NAME == 'containers' and (not wanted or 'exam' in wanted):
        errors += task_errors()
    for error in errors:
        print('✗', error)
    print(f'{lessons} lessons, {problems} problems: ' + (f'{len(errors)} errors' if errors else 'PASS'))
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
