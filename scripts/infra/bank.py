"""Move the practice problems of the Linux book (or, with --book network, cloud or containers first, of that book) between their drafts and the banks
(src/tools/infra/<book>/data/<unit>.json).

A draft is .infra-work/<unit>/<item>.json (.infra-work/<book>/<unit>/<item>.json): {"problems": [five of {tier, question, blocks?, choices, answerIndex, explanation, check?}]}.

    python3 scripts/infra/bank.py put unit/item ...       write the drafts into the bank as set 1 (ids by the catalog's order), unpublished
    python3 scripts/infra/bank.py blind unit/item ...     print the problems as a solver sees them: no answers, explanations or checks
    python3 scripts/infra/bank.py grade unit/item 1,3,2,4,1   compare a blind solver's choices (1-4, in order) with the bank's
    python3 scripts/infra/bank.py publish unit/item ...   after the review: mark the problems and the lesson as reviewed today
"""

import datetime
import fcntl
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
NAME = sys.argv.pop(2) if sys.argv[1:2] == ['--book'] else 'linux'
if sys.argv[1:2] == ['--book']:
    sys.argv.pop(1)
BOOK = ROOT / 'src' / 'tools' / 'infra' / NAME
DRAFTS = ROOT / '.infra-work' / ('' if NAME == 'linux' else NAME)
CATALOG = (BOOK / 'catalog.ts').read_text(encoding='utf-8')
ITEMS = {m.group(1): re.findall(r"item\('([a-z0-9-]+)'", m.group(2)) for m in re.finditer(r"\{ id: '([a-z-]+)', items: \[(.*?)\] \}", CATALOG, re.S)}
FIELDS = ('id', 'item', 'setId', 'position', 'tier', 'published', 'reviewedAt', 'question', 'blocks', 'choices', 'answerIndex', 'explanation', 'check')


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def bank_of(unit):
    path = BOOK / 'data' / f'{unit}.json'
    return path, json.loads(path.read_text(encoding='utf-8'))


def main():
    command, args = sys.argv[1], sys.argv[2:]
    keys = args[:1] if command == 'grade' else args
    with open(ROOT / '.infra-work' / 'lock', 'a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        for key in keys:
            unit, item = key.split('/')
            number = ITEMS[unit].index(item)
            path, bank = bank_of(unit)
            mine = sorted((p for p in bank['problems'] if p['item'] == item), key=lambda p: (p['setId'], p['position']))
            if command == 'put':
                drafts = json.loads((DRAFTS / unit / f'{item}.json').read_text(encoding='utf-8'))['problems']
                if len(drafts) != 5:
                    sys.exit(f'{key}: {len(drafts)} problems, not 5')
                new = [{**d, 'id': f'{unit}-{number * 5 + n:03d}', 'item': item, 'setId': '1', 'position': n, 'published': False} for n, d in enumerate(drafts, 1)]
                for p in new:
                    p.pop('reviewedAt', None)
                    if set(p) - set(FIELDS):
                        sys.exit(f'{key}: unknown fields {set(p) - set(FIELDS)}')
                bank['problems'] = sorted([p for p in bank['problems'] if p['item'] != item] + [{f: p[f] for f in FIELDS if f in p} for p in new], key=lambda p: p['id'])
                dump(path, bank)
                print(f'{key}: 5 problems in {path.name}')
            elif command == 'blind':
                for p in mine:
                    print(f'\n### {p["id"]} (tier {p["tier"]})\n{p["question"]}')
                    for b in p.get('blocks') or []:
                        print('\n'.join(f'{i:3} {line}' for i, line in enumerate(b['code'].split('\n'), 1)) if 'code' in b else '\n'.join(' | '.join(row) for row in b['table']))
                    print('\n'.join(f'  {i}. {c}' for i, c in enumerate(p['choices'], 1)))
            elif command == 'grade':
                given = [int(x) for x in args[1].split(',')]
                if len(given) != len(mine):
                    sys.exit(f'{len(given)} choices for {len(mine)} problems')
                for p, g in zip(mine, given):
                    print(p['id'], 'same' if g == p['answerIndex'] + 1 else f'DIFFERENT: you chose {g}, the bank says {p["answerIndex"] + 1}')
            elif command == 'publish':
                today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date().isoformat()
                for p in mine:
                    p.update(published=True, reviewedAt=today)
                bank['problems'] = [{f: p[f] for f in FIELDS if f in p} for p in bank['problems']]
                dump(path, bank)
                lesson_path = BOOK / 'lessons' / unit / f'{item}.json'
                lesson = json.loads(lesson_path.read_text(encoding='utf-8'))
                lesson['reviewedAt'] = today
                dump(lesson_path, lesson)
                print(f'{key}: published')
            else:
                sys.exit(f'unknown command {command}')


if __name__ == '__main__':
    main()
