"""Recomputing the answers of security/cryptography (called from a check's `expr`, scripts/verify_cs.py)."""

import re
from math import gcd


def crypt_shift(text, key):
    """The capital letters moved `key` places along the alphabet."""
    return ''.join(chr((ord(c) - 65 + key) % 26 + 65) for c in text)


def crypt_shared_keys(n):
    """The shared keys n people need so that every pair has its own, counted pair by pair."""
    return sum(1 for a in range(n) for b in range(a))


def crypt_key_counts(n):
    return f'共通鍵暗号 {crypt_shared_keys(n)}個、公開鍵暗号 {sum(2 for _ in range(n))}個'


def crypt_search_days(bits, per_second):
    """The days it takes to try every key of so many bits."""
    return 2 ** bits / per_second / 86400


def rsa_private(p, q, e):
    """The smallest d with e d = 1 modulo (p - 1)(q - 1)."""
    phi = (p - 1) * (q - 1)
    if gcd(e, phi) != 1:
        raise ValueError('e shares a factor with (p - 1)(q - 1)')
    return next(d for d in range(1, phi) if e * d % phi == 1)


def rsa_power(x, exponent, n):
    """x to the exponent, the remainder by n, one multiplication at a time."""
    result = 1
    for _ in range(exponent):
        result = result * x % n
    return result


_KEYS = {'A': (3, 11, 3), 'B': (5, 17, 3)}  # p, q, e of each person's small RSA keys


def _key(name):
    """「Bさんの公開鍵」: whose, which half, and the numbers (exponent, n)."""
    who, half = re.fullmatch(r'([AB])さんの(公開鍵|秘密鍵)', name).groups()
    p, q, e = _KEYS[who]
    return who, half, (e if half == '公開鍵' else rsa_private(p, q, e), p * q)


def crypt_carries_key(choices):
    """Which choice (「a：Bさんの公開鍵、b：Bさんの秘密鍵」) lets A lock a shared key with a and B open it with b, while nobody else can
    open it with the public keys: tried on small RSA keys."""
    good = []
    for choice in choices:
        lock, unlock = [_key(part.split('：')[1]) for part in choice.split('、')]
        has = lambda person, key: key[1] == '公開鍵' or key[0] == person
        if not has('A', lock) or not has('B', unlock):
            continue
        secrets = range(2, 30)
        opened = lambda m, key: rsa_power(rsa_power(m, *lock[2]), *key[2]) == m
        publics = [_key(f'{who}さんの公開鍵') for who in _KEYS]
        if all(opened(m, unlock) for m in secrets) and not any(all(opened(m, key) for m in secrets) for key in publics):
            good.append(choice)
    if len(good) != 1:
        raise ValueError(f'the choices that work: {good}')
    return good[0]
