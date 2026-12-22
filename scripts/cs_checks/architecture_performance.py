"""Recomputing the answers of architecture/performance (called from a check's `expr`, scripts/verify_cs.py)."""


def perf_seconds(count, cpi, hertz):
    """The time of a program: instructions, clocks each, clocks a second."""
    return count * cpi / hertz


def perf_mips(hertz, cpi):
    """Millions of instructions a second."""
    return hertz / cpi / 1_000_000


def perf_cpi(mix):
    """The mean CPI of a mix [[clocks, share in %], ...]; the shares must make 100."""
    if sum(share for _, share in mix) != 100:
        raise ValueError('the shares do not make 100 %')
    return round(sum(clocks * share for clocks, share in mix) / 100, 10)


def perf_pipeline(instructions, stages, width=1, bubbles=0):
    """The clocks a pipeline needs, run clock by clock: up to `width` instructions enter a clock, none in `bubbles` of them."""
    lanes, clock, waiting = [], 0, instructions
    while waiting or lanes:
        clock += 1
        lanes = [stage + 1 for stage in lanes if stage < stages]
        if waiting and waiting < instructions and bubbles:
            bubbles -= 1
        elif waiting:
            enter = min(width, waiting)
            lanes += [1] * enter
            waiting -= enter
    return clock - 1


def perf_fastest(cpus):
    """The name of the CPU that ends first: [[name, clock in GHz, CPI, instructions], ...]."""
    times = sorted((count * cpi / clock, name) for name, clock, cpi, count in cpus)
    if times[0][0] == times[1][0]:
        raise ValueError('two are as fast')
    return times[0][1]


def perf_branch_cpi(branch_percent, miss_percent, penalty):
    """The mean CPI of a pipeline that is held up only by the branches it guesses wrong."""
    return 1 + branch_percent * miss_percent * penalty / 10_000
