"""Recomputing the answers of os/processes (called from a check's `expr`, scripts/verify_cs.py)."""


def process_states(names, events):
    """The states of the processes after the events: the first runs, the others are ready in order (first come, first served).
    An event is 'timeout' or 'request' (of the one that runs) or a name whose input or output is over."""
    running, ready, waiting = names[0], list(names[1:]), set()
    for event in events:
        if event == 'timeout':
            ready.append(running)
            running = None
        elif event == 'request':
            waiting.add(running)
            running = None
        else:
            waiting.remove(event)
            ready.append(event)
        if running is None and ready:
            running = ready.pop(0)
    word = lambda name: '実行' if name == running else '実行可能' if name in ready else '待ち'
    return ', '.join(f'{name}:{word(name)}' for name in names)


def two_level(jobs):
    """[when all is done, how long the CPU is idle until then]: the jobs [CPU, device, CPU, device, ...], the more urgent first, on
    one CPU and a device each, all ready at 0. A more urgent job takes the CPU at once from a less urgent one."""
    parts = [list(job) for job in jobs]
    stage = [0] * len(jobs)
    time = idle = 0
    while any(s < len(p) for s, p in zip(stage, parts)):
        on_cpu = next((i for i, p in enumerate(parts) if stage[i] < len(p) and stage[i] % 2 == 0), None)
        for i, p in enumerate(parts):
            if stage[i] < len(p) and (stage[i] % 2 == 1 or i == on_cpu):
                p[stage[i]] -= 1
        for i, p in enumerate(parts):
            while stage[i] < len(p) and p[stage[i]] == 0:
                stage[i] += 1
        idle += on_cpu is None
        time += 1
    return [time, idle]


def two_level_text(jobs):
    end, idle = two_level(jobs)
    return f'終了:{end}, 遊休:{idle}'


def slice_for_share(switch, percent):
    """The shortest time slice that keeps the switches at `percent` of the time or less, in the unit of `switch`."""
    return switch * (100 - percent) / percent
