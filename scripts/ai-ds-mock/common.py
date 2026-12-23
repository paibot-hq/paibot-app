"""How a mock's problems are written (mock1.py, mock2.py, mock3.py) and what build.py reads from them."""

AREAS = ('math', 'ml', 'basics', 'apps', 'ops')
PROBLEMS = {1: [], 2: [], 3: []}


def T(text):
    return {'kind': 'text', 'text': text}


def CODE(text):
    return {'kind': 'code', 'text': text.strip('\n')}


def TABLE(head, rows, caption=None):
    table = {'kind': 'table', 'head': head, 'rows': rows}
    if caption:
        table['caption'] = caption
    return table


def calc(mock, area, topic, lesson, body, right, wrong, point, steps, note=None):
    """A calculation. `right` and each of `wrong` is (text, why, value): the value is recomputed here, from the numbers in the
    question, and must be what the text shows: for a wrong choice, by the mistake its `why` names. `value` is a function; a
    choice that is not one number gives a tuple of them, in the order the text shows."""
    PROBLEMS[mock].append(dict(kind='calc', area=area, topic=topic, lesson=lesson, body=body, right=right, wrong=wrong,
                               point=point, steps=steps, note=note))


def code(mock, area, topic, lesson, body, right, wrong, setup, test, point, steps, note=None):
    """A blank (【あ】) in code. Every choice is put in the blank and run: `setup`, the code, then `test`, which must pass for
    `right` and fail for each of `wrong`. `right` and each of `wrong` is (text, why); a wrong one adds what must happen to it:
    'error' (it raises) or 'value' (it runs, and an assert of the test catches it)."""
    PROBLEMS[mock].append(dict(kind='code', area=area, topic=topic, lesson=lesson, body=body, right=right, wrong=wrong,
                               setup=setup, test=test, point=point, steps=steps, note=note))
