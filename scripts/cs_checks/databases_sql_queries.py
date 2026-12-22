"""Running the SELECT statements of databases/sql-queries on SQLite: its lesson's two tables, or tables given in the expression."""

import sqlite3 as _sqlite3

_MUSIC = [
    ['songs', 'id, title, artist', [1, '夜空', 'ミナト'], [2, '海風', 'ミナト'], [3, '花火', 'ナギ'], [4, '雪道', 'ナギ'], [5, '星屑', 'トワ'], [6, '朝霧', 'トワ']],
    ['plays', 'member, song, sec', ['ユイ', 1, 215], ['ユイ', 3, 180], ['ケン', 4, 25], ['ユイ', 2, 205], ['ケン', 4, 12], ['ケン', 1, 198], ['ユイ', 4, 8], ['ケン', 5, 240]],
]


def _run(tables, query):
    db = _sqlite3.connect(':memory:')
    for name, columns, *rows in tables:
        db.execute(f'CREATE TABLE {name} ({columns})')
        for row in rows:
            db.execute(f'INSERT INTO {name} VALUES ({", ".join("?" * len(row))})', [None if x == 'NULL' else x for x in row])
    return db.execute(query).fetchall()


def sql_music_count(query):
    """How many rows a query on the lesson's songs and plays returns."""
    return len(_run(_MUSIC, query))


def sql_shown(tables, query):
    """The rows as the text writes them, (a, 1)、(b, 2), or just the values of a single column. A table is [name, columns, row, ...]."""
    show = lambda x: 'NULL' if x is None else str(int(x)) if isinstance(x, float) and x.is_integer() else str(x)
    return '、'.join(show(row[0]) if len(row) == 1 else f'({", ".join(map(show, row))})' for row in _run(tables, query))
