"""Reads the practice devices' show commands with ntc-templates, the published templates for the real devices' output: a line they do
not know, or a table they find nothing in, is an error. Needs `pip install ntc-templates` (not a dependency of the site).

    node scripts/infra/net/formats.mjs | python3 scripts/infra/net/formats.py [-v]
"""
import json
import sys

from ntc_templates.parse import parse_output

bad = read = 0
for name, command, text in json.load(sys.stdin):
    try:
        rows = parse_output(platform='cisco_ios', command=command, data=text)
        if not rows:
            raise ValueError('nothing read')
        read += 1
        if '-v' in sys.argv:
            print(name, command, '\n  ' + '\n  '.join(json.dumps(row, ensure_ascii=False) for row in rows[:3]))
    except Exception as error:
        bad += 1
        print(f'x {name}# {command}: {str(error)[:400]}')
print(f'{read} read, {bad} not')
sys.exit(1 if bad else 0)
