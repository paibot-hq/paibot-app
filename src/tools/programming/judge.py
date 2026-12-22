# Judges a Python exercise of the programming lessons, inside the learner's browser (Pyodide) and in scripts/verify_programming.py.
# The learner's code and the reference answer run side by side in names of their own, and what they give is compared:
#   out    what they print (spaces at line ends, full-width forms and 12 against 12.0 do not matter)
#   set    the same again with the values given at the top of the code replaced, so an answer that fits only them is found
#   tests  expressions worked out in both (a variable, a call of the function asked for)
# so any way of writing it that gives the right results is right. judge(code, spec) returns the report (CheckReport) as JSON.
import ast
import contextlib
import copy
import io
import json
import math
import re
import unicodedata


def _number(text):
    try:
        return float(text)
    except ValueError:
        return None


def _lines(text):
    lines = [" ".join(unicodedata.normalize("NFKC", line).split()) for line in text.split("\n")]
    while lines and not lines[-1]:
        lines.pop()
    while lines and not lines[0]:
        lines.pop(0)
    return lines


def same_text(want, got):
    a, b = _lines(want), _lines(got)
    if a == b:
        return True
    if len(a) != len(b):
        return False
    number = re.compile(r"[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?")
    for x, y in zip(a, b):
        if number.sub("#", x) != number.sub("#", y):
            return False
        for p, q in zip(number.findall(x), number.findall(y)):
            if not math.isclose(float(p), float(q), rel_tol=1e-9, abs_tol=1e-12):
                return False
    return True


def _kind(value):
    name = type(value).__module__.split(".")[0]
    return name if name in ("numpy", "pandas") else ""


def same(want, got):
    if _kind(want) == "pandas" or _kind(got) == "pandas":
        return _same_pandas(want, got)
    if _kind(want) == "numpy" or _kind(got) == "numpy":
        import numpy as np
        if want is None or got is None:
            return want is got
        try:
            a, b = np.asarray(want), np.asarray(got)
        except ValueError:
            return False
        if a.shape != b.shape:
            return False
        if a.dtype.kind in "biuf" and b.dtype.kind in "biuf":
            return bool(np.allclose(a.astype(float), b.astype(float), rtol=1e-6, atol=1e-9, equal_nan=True))
        return bool(np.array_equal(a, b))
    if want is None or got is None:
        return want is got
    if isinstance(want, (int, float)) and isinstance(got, (int, float)):
        if isinstance(want, float) and math.isnan(want):
            return isinstance(got, float) and math.isnan(got)
        return math.isclose(want, got, rel_tol=1e-6, abs_tol=1e-9)
    if isinstance(want, (list, tuple)) and isinstance(got, (list, tuple)):
        return len(want) == len(got) and all(same(a, b) for a, b in zip(want, got))
    if isinstance(want, dict) and isinstance(got, dict):
        return want.keys() == got.keys() and all(same(want[k], got[k]) for k in want)
    return bool(want == got)


def _same_pandas(want, got):
    import numpy as np
    import pandas as pd
    if isinstance(want, pd.DataFrame) != isinstance(got, pd.DataFrame):
        return False
    if isinstance(want, pd.DataFrame):
        if set(want.columns) != set(got.columns) or len(want) != len(got) or not _same_index(want.index, got.index):
            return False
        return all(_same_cells(want[c], got[c]) for c in want.columns)
    if isinstance(want, pd.Series) and isinstance(got, pd.Series):
        return len(want) == len(got) and _same_index(want.index, got.index) and _same_cells(want, got)
    if isinstance(want, (pd.Series, pd.Index)):
        return isinstance(got, (list, tuple, np.ndarray, pd.Series, pd.Index)) and same(list(want), list(got))
    if isinstance(got, (pd.Series, pd.Index)):
        return isinstance(want, (list, tuple, np.ndarray)) and same(list(want), list(got))
    return bool(want == got)


# Row numbers do not matter (a sort or a filter keeps the old ones, reset_index makes new ones); names used as an index do.
def _same_index(a, b):
    if a.dtype.kind in "iu" and b.dtype.kind in "iu" and a.nlevels == b.nlevels == 1 and not a.name and not b.name:
        return True
    return same(list(a), list(b))


def _same_cells(a, b):
    import pandas as pd
    return all((pd.isna(x) and pd.isna(y)) if (pd.isna(x) or pd.isna(y)) else same(x, y) for x, y in zip(a.tolist(), b.tolist()))


# The code with the value of a name given at its top replaced; None when the learner's code no longer gives it.
def replace_values(code, values):
    tree = ast.parse(code)
    lines = code.split("\n")
    for name, value in values.items():
        for node in tree.body:
            if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name) and node.targets[0].id == name:
                lines[node.lineno - 1] = f"{name} = {value}"
                for at in range(node.lineno, node.end_lineno):
                    lines[at] = ""
                break
        else:
            return None
    return "\n".join(lines)


def run(code):
    names = {"__name__": "__main__"}
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        exec(compile(code, "main.py", "exec"), names)
    return names, out.getvalue()


def show(value, limit=600):
    text = value if isinstance(value, str) else repr(value)
    return text if len(text) <= limit else text[:limit] + " …"


def _repr(value):
    if _kind(value) == "numpy" and hasattr(value, "item") and getattr(value, "ndim", 1) == 0:
        return repr(value.item())
    return repr(value) if _kind(value) != "pandas" else str(value)


def _error(error):
    return f"{type(error).__name__}: {error}"


def judge(code, spec):
    # What the functions asked for print while they are tried is not the learner's output.
    with contextlib.redirect_stdout(io.StringIO()):
        return _judge(code, spec)


# A table by group as {group: value}, whichever way it was made: a Series, a table with the groups as its index, or as a column.
def _by(key, table):
    if hasattr(table, "columns"):
        table = (table.set_index(key) if key in table.columns else table).iloc[:, -1]
    return dict(table)


def _judge(code, spec):
    spec = json.loads(spec)
    items = []
    note = None
    names, out = run(code)
    answer, answer_out = run(spec["solution"])

    def add(label, ok, want, got):
        items.append({"label": label, "ok": ok, "want": {"text": want or "（何も出ない）"}, "got": {"text": got or "（何も出ていない）"}})

    if spec.get("out"):
        ok = same_text(answer_out, out)
        add("画面に出る文字", ok, show(answer_out.rstrip("\n")), show(out.rstrip("\n")))
        if not ok and not out.strip():
            note = "何も表示されていません。print( ) で表示しましたか？"
        elif not ok and same_text("".join(answer_out.split(" ")), "".join(out.split(" "))):
            note = "空白の入れ方だけが違います。print( ) に , でならべると、間に空白が入ります。"
    for expression in spec.get("tests", []):
        want = eval(expression, answer, {"_by": _by})
        label = re.sub(r"^_by\(\"\w+\", (\w+)\)$", r"\1", expression)
        try:
            got = eval(expression, names, {"_by": _by})
            add(label, same(copy.copy(want), got), show(_repr(want)), show(_repr(got)))
            if got is None and want is not None and note is None and "(" in expression:
                note = "関数が None を返しています。return を書きましたか？"
        except NameError as error:
            missing = getattr(error, "name", None)
            add(label, False, show(_repr(want)), _error(error))
            if note is None and missing and missing in expression:
                note = f"{missing} という名前が見つかりません。問題文と同じ名前で作ってください。"
        except Exception as error:
            add(label, False, show(_repr(want)), _error(error))
    for values in spec.get("set", []):
        changed = replace_values(code, values)
        if changed is None:
            continue
        label = "、".join(f"{name} = {value}" for name, value in values.items()) + " に変えたとき"
        want = run(replace_values(spec["solution"], values))[1]
        try:
            got = run(changed)[1]
            add(label, same_text(want, got), show(want.rstrip("\n")), show(got.rstrip("\n")))
        except Exception as error:
            add(label, False, show(want.rstrip("\n")), _error(error))
    ok = all(item["ok"] for item in items)
    if not ok and note is None and items[0]["ok"] and spec.get("set") and not spec.get("tests"):
        note = "最初の値では合っていますが、値を変えると違う結果になりました。"
    return json.dumps({"ok": ok, "items": items, "note": note}, ensure_ascii=False)
