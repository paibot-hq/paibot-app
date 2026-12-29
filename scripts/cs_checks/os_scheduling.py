"""Recomputing the answers of os/scheduling (called from a check's `expr`, scripts/verify_cs.py).

A job is [arrival, time it needs] or [arrival, time it needs, priority], a larger priority being more urgent. Methods: 'fcfs',
'sjf' (the shortest first, never taken away), 'srt' (the shortest remaining time, taken away), 'rr' (whoever arrives when a slice
ends queues up before the one whose slice ended), 'priority' (taken away at once), 'priority-keep' (never taken away)."""


def cpu_finish(method, jobs, quantum=1):
    """When each job ends."""
    rest, finish = [job[1] for job in jobs], [None] * len(jobs)
    queue, running, used, time = [], None, 0, 0
    rank = {
        'fcfs': lambda i: 0, 'rr': lambda i: 0,
        'sjf': lambda i: jobs[i][1], 'srt': lambda i: rest[i],
        'priority': lambda i: -jobs[i][2], 'priority-keep': lambda i: -jobs[i][2],
    }[method]
    while None in finish:
        queue += [i for i, job in enumerate(jobs) if job[0] == time]
        if running is not None and method == 'rr' and used == quantum:
            queue.append(running)
            running = None
        if running is not None and method in ('srt', 'priority') and any(rank(i) < rank(running) for i in queue):
            queue.insert(0, running)
            running = None
        if running is None and queue:
            running, used = min(queue, key=rank), 0
            queue.remove(running)
        time += 1
        if running is not None:
            rest[running] -= 1
            used += 1
            if rest[running] == 0:
                finish[running], running = time, None
    return finish


def turnaround_times(method, jobs, quantum=1):
    return [end - job[0] for end, job in zip(cpu_finish(method, jobs, quantum), jobs)]


def average_turnaround(method, jobs, quantum=1):
    times = turnaround_times(method, jobs, quantum)
    return sum(times) / len(times)


def average_waiting(method, jobs, quantum=1):
    return average_turnaround(method, jobs, quantum) - sum(job[1] for job in jobs) / len(jobs)


def preemption_effect(jobs):
    """Of the last job and the first: how much sooner the last ends and how much later the first does, when the priority order may
    take the CPU away."""
    taken, kept = cpu_finish('priority', jobs), cpu_finish('priority-keep', jobs)
    return f'C:{kept[-1] - taken[-1]}短い, A:{taken[0] - kept[0]}長い'
