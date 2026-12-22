"""Recomputing the answers of the strategy unit (called from a check's `expr`, scripts/verify_cs.py)."""


def break_even_units(price, variable, fixed, target=0):
    """The fewest whole units whose margin covers the fixed cost (and a target profit)."""
    units = 0
    while (price - variable) * units < fixed + target:
        units += 1
    return units


def break_even_sales(sales, variable, fixed):
    """The sales at which the profit is 0, from one period's sales, variable cost and fixed cost."""
    return fixed / (1 - variable / sales)


def income_statement(sales, cost, admin, other_income=0, other_expense=0, extra_income=0, extra_loss=0, tax=0):
    """Each profit of the statement, from the top: gross, operating, ordinary, before tax, net."""
    gross = sales - cost
    operating = gross - admin
    ordinary = operating + other_income - other_expense
    before = ordinary + extra_income - extra_loss
    return [gross, operating, ordinary, before, before - tax]


def month_result(events):
    """[profit, change of cash] of a month. Events: ["cash_sale" or "credit_sale", price, cost of what was sold],
    ["collect", x], ["buy_stock", x], ["pay_cost", x], ["borrow", x], ["repay", x], ["buy_machine", x]."""
    profit = cash = 0
    for kind, amount, *cost in events:
        if kind.endswith('_sale'):
            profit += amount - cost[0]
        if kind == 'pay_cost':
            profit -= amount
        cash += {'cash_sale': amount, 'credit_sale': 0, 'collect': amount, 'borrow': amount}.get(kind, -amount)
    return [profit, cash]


def fifo_cost(lots, used):
    """What `used` units cost when the oldest lots ([units, unit cost]) go first."""
    cost = 0
    for units, price in lots:
        take = min(units, used)
        cost, used = cost + take * price, used - take
    if used:
        raise ValueError('more was used than there is')
    return cost


def average_cost(lots, used):
    """The same at the average of every lot."""
    return used * sum(units * price for units, price in lots) / sum(units for units, _ in lots)


def reorder_point(daily, lead, safety):
    return daily * lead + safety


def days_to_reorder(stock, daily, lead, safety):
    """After how many days the stock is first down to the reorder point."""
    days = 0
    while stock > reorder_point(daily, lead, safety):
        stock, days = stock - daily, days + 1
    return days


def ordering_cost(demand, per_order, holding, size):
    """A year's cost of ordering `size` at a time: the orders and the average stock kept."""
    return demand / size * per_order + size / 2 * holding


def best_order(demand, per_order, holding, sizes):
    return min(sizes, key=lambda size: ordering_cost(demand, per_order, holding, size))


def ppm_quadrant(growth, own, rival, fast=10):
    """A product on the growth-share map: its market's growth in %, its own share and the largest competitor's."""
    return {(True, True): '花形', (True, False): '問題児', (False, True): '金のなる木', (False, False): '負け犬'}[growth >= fast, own / rival >= 1]


def ppm_find(products, name, fast=10):
    """The product ([name, growth, own share, largest competitor's share]) in the quadrant; there must be just one."""
    (found,) = [p[0] for p in products if ppm_quadrant(*p[1:], fast) == name]
    return found


def total_cost(first, yearly, years):
    return first + yearly * years


def years_until_cheaper(a, b):
    """The first whole number of years for which a ([first cost, yearly cost]) costs less in all than b."""
    years = 1
    while total_cost(*a, years) >= total_cost(*b, years):
        years += 1
    return years


def best_proposal(proposals, years, w_function, w_price):
    """Of the proposals [name, first cost, yearly cost, function score, meets what is required (1/0)], the best by
    w_function * function + w_price * price, the price score being 100 * the lowest total cost / its own, among those that meet it."""
    left = [(name, total_cost(first, yearly, years), score) for name, first, yearly, score, must in proposals if must]
    lowest = min(cost for _, cost, _ in left)
    return max(left, key=lambda p: w_function * p[2] + w_price * 100 * lowest / p[1])[0]


def day_count(start, end):
    """Which day `end` ([month, day]) is, counting `start` as day 1 (one ordinary year)."""
    lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    of_year = lambda month, day: sum(lengths[:month - 1]) + day
    return of_year(*end) - of_year(*start) + 1


def affected(uses, rate, days=1):
    """How many uses go wrong in some days, one in 1/rate of them, rounded to a whole number."""
    return round(uses * rate * days)


def k_anonymity(rows):
    """The size of the smallest group of rows that look alike."""
    return min(sum(1 for other in rows if other == row) for row in rows)
