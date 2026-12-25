"""Put the topics' translations that the writers left in .infra-work/containers/names/<unit>__<item>.json ({"en", "zh"}) into messages/{en,zh}.json."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent.parent
FILES = sorted((ROOT / '.infra-work' / 'containers' / 'names').glob('*__*.json'))
for locale in ('en', 'zh'):
    path = ROOT / 'messages' / f'{locale}.json'
    messages = json.loads(path.read_text(encoding='utf-8'))
    units = messages['App']['infraContainers']['units']
    for file in FILES:
        unit, item = file.stem.split('__')
        units[unit]['items'][item]['topics'] = json.loads(file.read_text(encoding='utf-8'))[locale]
    path.write_text(json.dumps(messages, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'{len(FILES)} items')
