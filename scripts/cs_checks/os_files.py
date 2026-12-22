"""Recomputing the answers of os/files (called from a check's `expr`, scripts/verify_cs.py)."""

_NIGHTS = '日月火水木金土'


def resolve_path(current, path):
    """The absolute path that a path means in the current directory."""
    names = [] if path.startswith('/') else [x for x in current.split('/') if x]
    for part in path.split('/'):
        if part == '..':
            names = names[:-1]
        elif part not in ('', '.'):
            names.append(part)
    return '/' + '/'.join(names)


def relative_path(current, target):
    """The shortest relative path from the current directory to the target."""
    a, b = [x for x in current.split('/') if x], [x for x in target.split('/') if x]
    same = 0
    while same < min(len(a), len(b)) and a[same] == b[same]:
        same += 1
    return '/'.join(['..'] * (len(a) - same) + b[same:]) or '.'


def mode_octal(mode):
    """"rwxr-x--x" as three octal digits, 751 (a number, as the choices are)."""
    digits = [sum(value for sign, value in zip(mode[k:k + 3], (4, 2, 1)) if sign != '-') for k in (0, 3, 6)]
    return digits[0] * 100 + digits[1] * 10 + digits[2]


def mode_string(octal):
    """751 as "rwxr-x--x"."""
    return ''.join(sign if int(digit) & value else '-' for digit in f'{octal:03d}' for sign, value in zip('rwx', (4, 2, 1)))


def allowed_ops(octal, who):
    """What "owner", "group" or "other" may do: only the first class that fits counts."""
    signs = mode_string(octal)[{'owner': 0, 'group': 3, 'other': 6}[who]:][:3]
    return '、'.join(word for sign, word in zip(signs, ('読む', '書く', '実行する')) if sign != '-') or 'なし'


def nights_needed(method, last):
    """The nights whose backups a restore reads, the full one on Sunday (日) and `last` the last night backed up."""
    k = _NIGHTS.index(last)
    return list(_NIGHTS[:k + 1]) if method == 'incremental' else [_NIGHTS[0]] + ([_NIGHTS[k]] if k else [])


def nights_text(method, last):
    return '、'.join(nights_needed(method, last))


def backup_volumes(method, nights, same, new):
    """What each night's backup after the full one holds, when every day the same `same` GB change and `new` GB of files that have
    not changed since the full backup: the sizes of the sets of changed files."""
    changed, out = {}, []
    for night in range(1, nights + 1):
        today = {'same': same, night: new}
        changed = {**changed, **today}
        out.append(sum((changed if method == 'differential' else today).values()))
    return out


def backup_total(method, nights, same, new):
    return sum(backup_volumes(method, nights, same, new))


def len_nights(method, last):
    return len(nights_needed(method, last))
