"""Recomputing the answers of algorithms/strings (called from a check's `expr`, scripts/verify_cs.py)."""


def naive_compares(text, word):
    """How many letters are compared when the word is laid at each place from the left, letter by letter, until it is found."""
    count = 0
    for start in range(len(text) - len(word) + 1):
        for j, c in enumerate(word):
            count += 1
            if text[start + j] != c:
                break
        else:
            return count
    return count


def bm_move(word, c):
    """How far the word moves when c lies under its right end (the letters before the right end decide)."""
    m = len(word)
    before = word[:-1]
    return m - 1 - before.rindex(c) if c in before else m


def bm_compares(text, word):
    """The same count, comparing from the word's right end and moving by bm_move."""
    count, end, m = 0, len(word) - 1, len(word)
    while end < len(text):
        for j in range(m):
            count += 1
            if text[end - j] != word[m - 1 - j]:
                break
        else:
            return count
        end += bm_move(word, text[end])
    return count


def bm_most_compares(text, words):
    """Of some words, the one that takes the most comparisons with bm_compares (it must be only one)."""
    counts = [bm_compares(text, w) for w in words]
    if counts.count(max(counts)) != 1:
        raise ValueError(f'not one: {counts}')
    return words[counts.index(max(counts))]


def letter_count(text, c):
    return text.count(c)


def top_pair(text):
    """The most frequent pair of neighbouring letters (it must be only one)."""
    pairs = [text[k:k + 2] for k in range(len(text) - 1)]
    top = [p for p in dict.fromkeys(pairs) if pairs.count(p) == max(map(pairs.count, pairs))]
    if len(top) != 1:
        raise ValueError(f'not one: {top}')
    return top[0]
