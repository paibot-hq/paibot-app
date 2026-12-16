"""verify_ds.py refuses wrong keys, unsafe expressions and choices that do not show their values."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
import verify_ds as v  # noqa: E402

ITEMS = {'entropy', 'descriptive'}


def problem(**over):
    p = {'id': 'info-001', 'item': 'entropy', 'setId': '1', 'position': 1, 'tier': 1, 'published': False,
         'question': '確率が $0.5, 0.5$ の分布のエントロピー（ビット）は？', 'choices': ['0.5', '1', '1.5', '2'], 'answerIndex': 1,
         'explanation': '$-2 \\times 0.5 \\log_2 0.5 = 1$', 'check': {'expr': 'entropy([0.5, 0.5])', 'values': [0.5, 1, 1.5, 2]}}
    p.update(over)
    return p


def errors(**over):
    return v.problems_of('info', [problem(**over)], ITEMS)


assert errors() == [], errors()
assert any('not answerIndex' in e for e in errors(answerIndex=0)), 'a wrong key is caught'
assert any('2 choices' in e for e in errors(check={'expr': 'entropy([0.5, 0.5])', 'values': [1, 1, 1.5, 2]}, choices=['1', '1.0', '1.5', '2'])), 'two right choices are caught'
assert any('fails' in e for e in errors(check={'expr': "__import__('os')", 'values': [0.5, 1, 1.5, 2]})), 'unknown names are refused'
assert any('fails' in e for e in errors(check={'expr': 'entropy.__class__', 'values': [0.5, 1, 1.5, 2]})), 'attributes are refused'
assert any('shows 3.0 but its value is 2' in e for e in errors(choices=['0.5', '1', '1.5', '3'])), 'a choice must show its value'
assert any('unknown item' in e for e in errors(item='nope'))
assert v.shown_number('$\\frac{1}{4}$') == 0.25 and v.shown_number('約 $0.47$ ビット') == 0.47 and v.shown_number('$2.5 \\times 10^{-3}$') == 0.0025
assert errors(choices=['50%', '100%', '150%', '200%']) == [], 'percentages count as their value / 100'
assert abs(v.evaluate('f1(8, 2, 4)') - 2 * 0.8 * (8 / 12) / (0.8 + 8 / 12)) < 1e-12
assert v.evaluate('conv_out(32, 3, 1, 1)') == 32 and v.evaluate('conv_out(28, 2, 0, 2)') == 14
assert abs(v.evaluate('auc([0.9, 0.8, 0.3, 0.1], [1, 0, 1, 0])') - 0.75) < 1e-12

def lesson(**over):
    step = {'heading': '驚きの大きさ', 'paragraphs': ['確率 $p$ の出来事の情報量は $-\\log_2 p$ です。'], 'demo': None,
            'quick': {'q': '確率 $1/2$ の出来事の情報量は？', 'choices': ['1 ビット', '2 ビット'], 'answer': '1 ビット', 'why': '$-\\log_2 0.5 = 1$ です。'}}
    data = {
        'hook': {'title': '天気予報の驚き', 'lead': ['めずらしい知らせほど驚きます。']},
        'steps': [step, {**step, 'demo': {'id': 'info/entropy:surprise', 'spec': '確率を動かすと情報量が変わる。'}},
                  {**step, 'demo': {'id': 'site:info/entropy', 'spec': '既存デモ。'}}],
        'formal': [{'heading': '情報量とは', 'fold': None, 'paragraphs': ['確率 $p$ の出来事の情報量は $-\\log_2 p$ です。']},
                   {'heading': '平均の情報量', 'fold': 'derivation', 'paragraphs': ['平均したものがエントロピーです。'], 'formulas': ['H = -\\sum p \\log_2 p']}],
        'examples': [{'prompt': '表と裏が半々の硬貨のエントロピーは？', 'steps': ['$-2 \\times 0.5 \\log_2 0.5$ を計算します。'], 'answer': '1 ビット',
                      'check': {'expr': 'entropy([0.5, 0.5])', 'value': 1}},
                     {'prompt': 'いつも表が出る硬貨は？', 'steps': ['不確かさがありません。'], 'answer': '0 ビットです。'}],
        'summary': ['一つ目。', '二つ目。', '三つ目。'],
        'reviewedAt': '2026-12-16',
    }
    data.update(over)
    return v.lesson_errors('info/entropy', data, {'info': {'entropy'}})


def with_step(**over):
    return lesson(steps=[{'heading': 'a', 'paragraphs': ['b'], 'demo': None, 'quick': {'q': 'q', 'choices': None, 'answer': '1', 'why': 'w'}, **over}] * 3)


assert lesson() == [], lesson()
assert any('not the value' in e for e in lesson(examples=[{'prompt': 'a', 'steps': ['b'], 'answer': '2 ビット', 'check': {'expr': 'entropy([0.5, 0.5])', 'value': 2}}] * 2)), 'a wrong example value is caught'
assert any('does not show' in e for e in lesson(examples=[{'prompt': 'a', 'steps': ['b'], 'answer': '2 ビット', 'check': {'expr': 'entropy([0.5, 0.5])', 'value': 1}}] * 2)), 'the answer must show the value'
assert any('3-7 steps' in e for e in lesson(steps=[])), 'steps are required'
assert any('2-12 formal' in e for e in lesson(formal=[])), 'formal sections are required'
assert any('first formal section' in e for e in lesson(formal=[{'heading': 'a', 'fold': 'advanced', 'paragraphs': ['b']}] * 2))
assert any('without $' in e for e in lesson(formal=[{'heading': 'a', 'fold': None, 'paragraphs': ['b'], 'formulas': ['$x$']}] * 2))
assert any('unbalanced' in e for e in lesson(formal=[{'heading': 'a', 'fold': None, 'paragraphs': ['$x']}] * 2))
assert any('exactly 3' in e for e in lesson(summary=['a', 'b']))
assert any('not one of the choices' in e for e in with_step(quick={'q': 'q', 'choices': ['a', 'b'], 'answer': 'c', 'why': 'w'}))
assert any('sentences' in e for e in with_step(paragraphs=['一。二。三。四。五。']))
assert any('avoid' in e for e in with_step(paragraphs=['上の図を見てください。']))
assert any('Markdown' in e for e in with_step(paragraphs=['**太字**']))
assert any('demo id' in e for e in with_step(demo={'id': 'eigen-circle', 'spec': 's'}))
assert any('its own item' in e for e in with_step(demo={'id': 'info/kl:bars', 'spec': 's'}))
assert any('no such item for the demo' in e for e in with_step(demo={'id': 'site:info/nope', 'spec': 's'}))
assert any('no such item' in e for e in v.lesson_errors('info/nope', {}, {'info': {'entropy'}}))
assert 0.25 in v.numbers_in('答えは 25% です') and 0.5 in v.numbers_in('$\\frac{1}{2}$')
print('PASS: verify_ds.py rejects wrong keys, unsafe expressions and choices that do not show their values')
