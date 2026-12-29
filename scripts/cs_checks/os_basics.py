"""Recomputing the answers of os/basics (called from a check's `expr`, scripts/verify_cs.py)."""


def syscall_count(size, buffer):
    """The system calls that hand over `size` bytes, at most `buffer` a call."""
    calls = 0
    while size > 0:
        size -= min(size, buffer)
        calls += 1
    return calls


def syscall_time(size, buffer, per_call, per_byte):
    """The time they take: a fixed cost a call, and copying every byte."""
    return syscall_count(size, buffer) * per_call + size * per_byte
