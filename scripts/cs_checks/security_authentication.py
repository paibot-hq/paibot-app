"""Recomputing the answers of security/authentication (called from a check's `expr`, scripts/verify_cs.py)."""

import re


def auth_hash_count(people, words, salted):
    """How many different texts are hashed to try every word on every person: (salt, word) pairs, one salt for all or one each."""
    pairs_a_person = words
    return sum(pairs_a_person for _ in range(people if salted else 1))


def _small_keys(p, q, e):
    phi = (p - 1) * (q - 1)
    return p * q, e, next(d for d in range(1, phi) if e * d % phi == 1)


_PEOPLE = {'A': _small_keys(5, 11, 3), 'B': _small_keys(5, 17, 3)}


def auth_signing_keys(choices):
    """Which choice (「a：Aさんの秘密鍵、b：Aさんの公開鍵」) signs with a key only the sender A has and lets the receiver B check it with b:
    tried on small RSA keys."""
    good = []
    for choice in choices:
        (who_a, half_a), (who_b, half_b) = [re.search(r'：([AB])さんの(公開鍵|秘密鍵)', part).groups() for part in choice.split('、')]
        if (who_a, half_a) != ('A', '秘密鍵') and half_a != '公開鍵':
            continue  # A does not have it
        if half_a == '公開鍵':
            continue  # anybody could sign
        if half_b == '秘密鍵' and who_b != 'B':
            continue  # B does not have it
        n, _, d = _PEOPLE[who_a]
        m, e, private = _PEOPLE[who_b]
        if all(pow(pow(h, d, n), e if half_b == '公開鍵' else private, m) == h for h in range(2, 50)):
            good.append(choice)
    if len(good) != 1:
        raise ValueError(f'the choices that work: {good}')
    return good[0]


def auth_recovered(signature, e, n):
    """The hash a small RSA signature was made from."""
    value = 1
    for _ in range(e):
        value = value * signature % n
    return value


def auth_valid_pair(pairs, e, n):
    """Of [[hash, signature], ...], the pair whose signature gives its hash (it must be the only one)."""
    good = [f'ハッシュ値 {h}、署名 {s}' for h, s in pairs if auth_recovered(s, e, n) == h]
    if len(good) != 1:
        raise ValueError(f'the pairs that hold: {good}')
    return good[0]


def auth_trusted_site(site, today, roots, certificates, candidates):
    """certificates: [[label, name, issuer, last day], ...]. Which candidate's certificate is for this site, not out of date (dates as
    YYYY-MM-DD) and leads by valid certificates to a root the device trusts."""
    table = {name: (issuer, last) for _, name, issuer, last in certificates if name != site}

    def leads(issuer, last, depth=0):
        if last < today or depth > 5:
            return False
        return issuer in roots or (issuer in table and leads(*table[issuer], depth + 1))

    good = [label for label, name, issuer, last in certificates if label in candidates and name == site and leads(issuer, last)]
    if len(good) != 1:
        raise ValueError(f'the trusted: {good}')
    return good[0]
