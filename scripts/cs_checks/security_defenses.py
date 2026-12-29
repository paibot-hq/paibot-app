"""Recomputing the answers of security/defenses (called from a check's `expr`, scripts/verify_cs.py). A rule is [source, port, action];
'*' stands for any. The first rule that matches decides."""


def filter_action(rules, source, port):
    for rule_source, rule_port, action in rules:
        if rule_source in ('*', source) and rule_port in ('*', port):
            return action
    raise ValueError('no rule matches')


def filter_word(rules, source, port, passed, stopped):
    """The same in the words of the text."""
    return passed if filter_action(rules, source, port) == '許可' else stopped


def filter_list(rules, packets):
    """(1) 許可、(2) 拒否、... for packets [source, port]."""
    return '、'.join(f'({n}) {filter_action(rules, *packet)}' for n, packet in enumerate(packets, 1))


def filter_passes(rules, packets):
    """The one packet that gets through, as "送信元 から ポート番へ"."""
    passed = [packet for packet in packets if filter_action(rules, *packet) == '許可']
    if len(passed) != 1:
        raise ValueError(f'{len(passed)} packets pass')
    return f'{passed[0][0]} から {passed[0][1]}番へ'


def replace_in_turn(text, pairs):
    """A text after each [from, to] is replaced everywhere, one pair after the other."""
    for old, new in pairs:
        text = text.replace(old, new)
    return text
