# Checks a Python lesson of /programming by running everything in it: what each sample prints and each question's answer, that every
# exercise's answer (and the other right ways of writing it) passes the judge, and that its starting code and the usual mistakes do
# not. Used by scripts/verify_programming.py (CPython) and programming.test.mjs (the Pyodide the page uses). check(judge, lesson) returns
# the list of what is wrong; `judge` is judge.py's names.
import contextlib
import io
import json


def _printed(code):
    out = io.StringIO()
    error = None
    with contextlib.redirect_stdout(out):
        try:
            exec(compile(code, "main.py", "exec"), {"__name__": "__main__"})
        except Exception as caught:
            error = f"{type(caught).__name__}: {caught}"
    return out.getvalue().rstrip(), error


def check(judge, lesson, name=""):
    found = []

    def verdict(code, exercise):
        spec = json.dumps({"solution": exercise["answer"], **exercise["check"]})
        try:
            return json.loads(judge["judge"](code, spec))
        except Exception as error:
            return {"ok": False, "error": f"{type(error).__name__}: {error}"}

    for s, step in enumerate(lesson["steps"], 1):
        for block in step["blocks"]:
            if not isinstance(block, dict) or "code" not in block:
                continue
            where = f"{name} step {s}: {block['code'][:60]!r}"
            out, error = _printed(block["code"])
            if "guess" in block:
                want = block["answer"]
                if "prints" not in block and not (error and want.startswith("エラー")) and out != want:
                    found.append(f"{where} gives {out!r} ({error}), not the answer {want!r}")
            elif block.get("fails"):
                if not error or block["fails"] not in error:
                    found.append(f"{where} should fail with {block['fails']}, got {error}")
            elif error:
                found.append(f"{where} fails: {error}")
            if "prints" in block and out != block["prints"]:
                found.append(f"{where} prints {out!r}, not {block['prints']!r}")
    for exercise in [step["exercise"] for step in lesson["steps"]] + lesson["practice"]:
        where = f"{name}/{exercise['id']}"
        report = verdict(exercise["answer"], exercise)
        if not report["ok"]:
            found.append(f"{where}: the answer does not pass: {report}")
        elif len(report["items"]) != bool(exercise["check"].get("out")) + len(exercise["check"].get("tests", [])) + len(exercise["check"].get("set", [])):
            found.append(f"{where}: a check was left out (a value to replace is not at the top of the answer)")
        if verdict(exercise["start"], exercise)["ok"]:
            found.append(f"{where}: the starting code already passes")
        for code in exercise.get("right", []):
            report = verdict(code, exercise)
            if not report["ok"]:
                found.append(f"{where}: a right way does not pass: {code!r}: {report}")
        for code in exercise.get("wrong", []):
            if verdict(code, exercise)["ok"]:
                found.append(f"{where}: a mistake passes: {code!r}")
    return found
