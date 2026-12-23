"""Check the mocks of calculation and code (mock1.py, mock2.py, mock3.py) and write src/tools/ai-ds/mock/problems.json.

Every calculation is recomputed, the wrong choices too (each is the result of the mistake its explanation names). Every code
problem is run once per choice: only the right one may pass. Needs PyTorch, so it is not part of CI; run it after a change:

    uv run --no-project --with torch==2.14.1 --with numpy python scripts/ai-ds-mock/build.py [--check]

--check compares the file instead of writing it. src/tools/ai-ds/mock/mock.test.mjs checks the file's shape and its formulas.
"""

import contextlib
import hashlib
import io
import json
import math
import re
import sys
from pathlib import Path

import mock1  # noqa: F401  (each file adds its problems to PROBLEMS)
import mock2  # noqa: F401
import mock3  # noqa: F401
from common import AREAS, PROBLEMS

OUT = Path(__file__).resolve().parents[2] / 'src' / 'tools' / 'ai-ds' / 'mock' / 'problems.json'
BLANK = '【あ】'
errors = []


def shown_numbers(text):
    """The numbers a choice shows, each with half a unit of its last digit as the tolerance."""
    plain = re.sub(r'\\frac\{(-?\d+)\}\{(\d+)\}', lambda m: repr(int(m[1]) / int(m[2])), text).replace('{,}', '').replace('−', '-')
    out = []
    for number in re.findall(r'-?\d+(?:\.\d+)?', plain):
        digits = len(number.split('.')[1]) if '.' in number else 0
        out.append((float(number), 0.5 * 10 ** -min(digits, 12) + 1e-9 if digits else 1e-9))
    return out


def check_calc(name, p):
    keys = []
    for text, why, value in [p['right'], *p['wrong']]:
        got = value()
        got = tuple(float(x) for x in (got if isinstance(got, (tuple, list)) else (got,)))
        shown = shown_numbers(text)
        if len(shown) != len(got) or any(abs(a - b) > tol for (a, tol), b in zip(shown, got)):
            errors.append(f'{name}: 「{text}」 shows {[a for a, _ in shown]}, computed {got}')
        keys.append(got)
    for at, key in enumerate(keys[1:], 1):
        if all(math.isclose(a, b, abs_tol=1e-9) for a, b in zip(key, keys[0])):
            errors.append(f'{name}: wrong choice {at} equals the answer')


def fill(source, choice):
    """The code with a choice in its blank; a choice of several lines keeps the blank's indentation."""
    out = []
    for line in source.split('\n'):
        if BLANK in line and '\n' in choice:
            indent = line[:len(line) - len(line.lstrip())]
            out += [line.replace(BLANK, choice.split('\n')[0])] + [indent + rest for rest in choice.split('\n')[1:]]
        else:
            out.append(line.replace(BLANK, choice))
    return '\n'.join(out)


def run(p, choice):
    source = '\n'.join(b['text'] for b in p['body'] if b['kind'] == 'code')
    assert source.count(BLANK) == 1
    space = {}
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            exec(p['setup'] + '\n' + fill(source, choice), space)
            exec(p['test'], space)
    except AssertionError as error:
        return 'value', str(error)
    except Exception as error:
        return 'error', f'{type(error).__name__}: {error}'.split('\n')[0][:160]
    return 'pass', ''


def check_code(name, p, verbose):
    result, message = run(p, p['right'][0])
    if result != 'pass':
        errors.append(f'{name}: the right choice does not pass: {message}')
    for text, why, expected in p['wrong']:
        result, message = run(p, text)
        if verbose:
            print(f'{name} [{result}] {text!r}\n    {message}\n    {why}')
        if result != expected:
            errors.append(f'{name}: 「{text}」 gives {result} ({message}), expected {expected}')


def order(name, p, at):
    """The choices as shown. Numbers go from the smallest up; the rest are shuffled by the problem's name, the answer in turn."""
    entries = [(p['right'], True), *((w, False) for w in p['wrong'])]
    if p['kind'] == 'calc' and all(len(shown_numbers(e[0][0])) == 1 for e in entries):
        return sorted(entries, key=lambda e: shown_numbers(e[0][0])[0][0])
    rest = sorted(entries[1:], key=lambda e: hashlib.sha256((name + e[0][0]).encode()).hexdigest())
    return rest[:at] + [entries[0]] + rest[at:]


def main():
    verbose = '--verbose' in sys.argv
    mocks = []
    for number, problems in PROBLEMS.items():
        problems = sorted(problems, key=lambda p: AREAS.index(p['area']))
        out, turn = [], number
        for n, p in enumerate(problems, 1):
            name = f'mock{number}-{n:02d}'
            texts = [p['right'][0], *(w[0] for w in p['wrong'])]
            if len(texts) != 4 or len(set(texts)) != 4:
                errors.append(f'{name}: needs four different choices')
            check_calc(name, p) if p['kind'] == 'calc' else check_code(name, p, verbose)
            shown = order(name, p, (turn * 7 + turn // 4) % 4)
            turn += 1
            explanation = {'point': p['point'], 'steps': p['steps'], 'why': [e[0][1] for e in shown]}
            if p['note']:
                explanation['note'] = p['note']
            out.append({'id': name, 'kind': p['kind'], 'area': p['area'], 'topic': p['topic'], 'lesson': p['lesson'], 'body': p['body'],
                        'choices': [e[0][0] for e in shown], 'answerIndex': [e[1] for e in shown].index(True), 'explanation': explanation})
        mocks.append({'id': str(number), 'problems': out})
        kinds = [p['kind'] for p in out]
        answers = [p['answerIndex'] for p in out]
        print(f"mock {number}: {len(out)} problems, {kinds.count('calc')} calc, {kinds.count('code')} code, "
              f"areas {[sum(p['area'] == a for p in out) for a in AREAS]}, answers {[answers.count(i) for i in range(4)]}")
    for error in errors:
        print('NG', error)
    if errors:
        sys.exit(1)
    text = json.dumps({'mocks': mocks}, ensure_ascii=False, indent=1) + '\n'
    if '--check' in sys.argv:
        if OUT.read_text(encoding='utf8') != text:
            sys.exit(f'{OUT} is not what these files make: run build.py')
    else:
        OUT.parent.mkdir(exist_ok=True)
        OUT.write_text(text, encoding='utf8')


if __name__ == '__main__':
    main()
