"""Running the statements of databases/sql-definitions on SQLite (foreign keys on): the lesson's theatre, or a script of its own."""

import sqlite3 as _sqlite3


def _open():
    db = _sqlite3.connect(':memory:')
    db.execute('PRAGMA foreign_keys = ON')
    return db


def sql_theater(statements, query, on_delete='NO ACTION'):
    """The single value `query` gives after the statements, on the lesson's members and first three bookings."""
    db = _open()
    db.executescript(f"""
        CREATE TABLE members (id INTEGER PRIMARY KEY, name VARCHAR(20) NOT NULL);
        CREATE TABLE bookings (id INTEGER PRIMARY KEY, seat CHAR(2) NOT NULL UNIQUE,
          member INTEGER NOT NULL REFERENCES members(id) ON DELETE {on_delete}, price INTEGER NOT NULL CHECK (price >= 0));
        INSERT INTO members VALUES (1, '林'), (2, '原'), (3, '辻');
        INSERT INTO bookings VALUES (101, 'A1', 1, 3000), (102, 'A2', 2, 3000), (103, 'B1', 1, 2500);
    """)
    for statement in statements:
        db.execute(statement)
    return db.execute(query).fetchone()[0]


def sql_script(statements, query):
    """The first column of `query` after the statements, one by one: one that breaks a constraint is passed over."""
    db = _open()
    for statement in statements:
        try:
            db.execute(statement)
        except _sqlite3.IntegrityError:
            pass
    return '、'.join('NULL' if x is None else str(x) for (x,) in db.execute(query))
