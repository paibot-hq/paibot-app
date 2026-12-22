"""Runs every program of the Python lessons (/programming/python): samples, answers, other right answers and usual mistakes, judged by
the page's own judge (src/tools/programming/judge.py, check_lesson.py). npm test does the same in Pyodide; this needs only a Python with
NumPy and pandas, and Node: python scripts/verify_programming.py [lesson ...]"""
import json
import pathlib
import subprocess
import sys
import time

root = pathlib.Path(__file__).resolve().parent.parent
tool = root / "src/tools/programming"
lessons = json.loads(subprocess.run(["node", str(root / "scripts/programming-dump.mjs")], check=True, capture_output=True, text=True).stdout)
judge, checker = {"__name__": "judge"}, {"__name__": "check_lesson"}
exec(compile((tool / "judge.py").read_text(), "judge.py", "exec"), judge)
exec(compile((tool / "check_lesson.py").read_text(), "check_lesson.py", "exec"), checker)
wrong = 0
for name, lesson in lessons.items():
    if sys.argv[1:] and name not in sys.argv[1:]:
        continue
    started = time.perf_counter()
    found = checker["check"](judge, lesson, name)
    for line in found:
        print(f"✗ {line}")
    wrong += len(found)
    print(f"{'✗' if found else '✓'} {name} ({time.perf_counter() - started:.1f}s)")
sys.exit(1 if wrong else 0)
