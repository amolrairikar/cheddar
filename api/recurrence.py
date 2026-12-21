"""Pure date and matching logic for recurring transactions; nothing here touches the database."""

from __future__ import annotations

import calendar
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, replace
from datetime import date, timedelta
from decimal import Decimal

GRACE_DAYS = 3
# A posting this many days before an expected date, or after it, can still satisfy it.
EARLY_DAYS = 3
LATE_DAYS = 14

WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")

_DAY_STEPS = {"weekly": 7, "biweekly": 14}
_MONTH_STEPS = {"monthly": 1, "quarterly": 3, "semiannual": 6, "yearly": 12}
_UNIT_DAYS = {"days": 1, "weeks": 7}
_UNIT_MONTHS = {"months": 1, "years": 12}


@dataclass(frozen=True)
class Schedule:
    """When a rule repeats: the anchor date plus a day step, a month step, or an nth weekday."""

    anchor: date
    end_type: str = "never"
    end_date: date | None = None
    end_count: int | None = None
    day_step: int | None = None
    month_step: int | None = None
    nth: int | None = None
    weekday: int | None = None


def schedule_from_rule(
    *, frequency: str, anchor: date, end_type: str = "never", end_date: date | None = None,
    end_count: int | None = None, interval_every: int | None = None,
    interval_unit: str | None = None, nth: int | None = None, weekday: int | None = None,
) -> Schedule:
    """The schedule a rule's frequency, interval or nth weekday describes."""
    base = Schedule(anchor, end_type, end_date, end_count)
    if frequency in _DAY_STEPS:
        return replace(base, day_step=_DAY_STEPS[frequency])
    if frequency in _MONTH_STEPS:
        return replace(base, month_step=_MONTH_STEPS[frequency])
    if nth is not None:
        return replace(base, nth=nth, weekday=weekday)
    assert interval_every is not None and interval_unit is not None
    if interval_unit in _UNIT_DAYS:
        return replace(base, day_step=interval_every * _UNIT_DAYS[interval_unit])
    return replace(base, month_step=interval_every * _UNIT_MONTHS[interval_unit])


def _month_index(day: date) -> int:
    return day.year * 12 + day.month - 1


def _in_month(index: int, day: int) -> date:
    """The given day of month ``index``, or its last day when the month is too short."""
    year, month = divmod(index, 12)
    return date(year, month + 1, min(day, calendar.monthrange(year, month + 1)[1]))


def nth_weekday_of(year: int, month: int, nth: int, weekday: int) -> date:
    """The nth (1 to 4) or last (-1) given weekday (Monday is 0) of a month."""
    if nth == -1:
        last = date(year, month, calendar.monthrange(year, month)[1])
        return last - timedelta(days=(last.weekday() - weekday) % 7)
    first = date(year, month, 1)
    return first + timedelta(days=(weekday - first.weekday()) % 7 + 7 * (nth - 1))


def _nth_in(index: int, nth: int, weekday: int) -> date:
    year, month = divmod(index, 12)
    return nth_weekday_of(year, month + 1, nth, weekday)


def first_date(schedule: Schedule, earliest_member: date | None = None) -> date:
    """The first expected date: the earliest scheduled date on or after the earlier of the
    anchor and ``EARLY_DAYS`` before the earliest member."""
    lower = schedule.anchor
    if earliest_member is not None:
        lower = min(lower, earliest_member - timedelta(days=EARLY_DAYS))
    if schedule.day_step is not None:
        steps = (schedule.anchor - lower).days // schedule.day_step
        return schedule.anchor - timedelta(days=steps * schedule.day_step)
    if schedule.month_step is not None:
        step, day = schedule.month_step, schedule.anchor.day
        index = (_month_index(lower) - _month_index(schedule.anchor)) // step
        while (found := _in_month(_month_index(schedule.anchor) + index * step, day)) < lower:
            index += 1
        return found
    assert schedule.nth is not None and schedule.weekday is not None
    index = _month_index(lower)
    while (found := _nth_in(index, schedule.nth, schedule.weekday)) < lower:
        index += 1
    return found


def _ordinal(schedule: Schedule, first: date, day: date) -> int:
    """Which occurrence (1 for the first) ``day``, a scheduled date, is."""
    if schedule.day_step is not None:
        return (day - first).days // schedule.day_step + 1
    step = schedule.month_step or 1
    return (_month_index(day) - _month_index(first)) // step + 1


def expected_dates(schedule: Schedule, first: date, start: date, end: date) -> list[date]:
    """Expected dates from ``start`` to ``end`` inclusive, honouring the rule's end."""
    stop = end
    if schedule.end_type == "on_date":
        assert schedule.end_date is not None
        stop = min(stop, schedule.end_date)
    start = max(start, first)
    found: list[date] = []
    if schedule.day_step is not None:
        step = schedule.day_step
        skipped = -(-(start - first).days // step)
        day = first + timedelta(days=skipped * step)
        while day <= stop:
            found.append(day)
            day += timedelta(days=step)
    else:
        step = schedule.month_step or 1
        index = _month_index(first)
        # Only months that hold a scheduled date from `start` on can matter.
        index += max(0, (_month_index(start) - index) // step - 1) * step
        while index <= _month_index(stop):
            if schedule.month_step:
                day = _in_month(index, schedule.anchor.day)
            else:
                assert schedule.nth is not None and schedule.weekday is not None
                day = _nth_in(index, schedule.nth, schedule.weekday)
            if start <= day <= stop:
                found.append(day)
            index += step
    if schedule.end_type == "after_count":
        assert schedule.end_count is not None
        found = [d for d in found if _ordinal(schedule, first, d) <= schedule.end_count]
    return found


@dataclass(frozen=True)
class Member:
    """A transaction that belongs to a recurring transaction."""

    id: int
    day: date


def settle(expected: Sequence[date], members: Iterable[Member]) -> dict[date, Member | None]:
    """Give each expected date, taken in date order, the nearest member not yet used.

    A member can satisfy a date from ``EARLY_DAYS`` before to ``LATE_DAYS`` after it, and the
    earlier member wins a tie in distance. A member satisfies at most one date.
    """
    free = list(members)
    result: dict[date, Member | None] = {}
    for day in sorted(expected):
        low, high = day - timedelta(days=EARLY_DAYS), day + timedelta(days=LATE_DAYS)
        near = [m for m in free if low <= m.day <= high]
        match = min(near, key=lambda m: (abs((m.day - day).days), m.day), default=None)
        if match is not None:
            free.remove(match)
        result[day] = match
    return result


def status(expected: date, posted: date | None, today: date) -> str:
    """``on_time``, ``late`` or ``pending`` for an expected date and the date it posted, if any."""
    deadline = expected + timedelta(days=GRACE_DAYS)
    if posted is not None:
        return "on_time" if posted <= deadline else "late"
    return "late" if today > deadline else "pending"


def direction_of(transaction_type: str | None, amount: str) -> str:
    """``Income`` or ``Expense``: the transaction's type, else the sign of its amount."""
    if transaction_type in ("Income", "Expense"):
        return transaction_type
    return "Expense" if Decimal(amount) < 0 else "Income"


def is_member(
    *, rule_merchant: str, rule_direction: str, rule_amount: Decimal | None,
    merchant: str, direction: str, amount: str,
) -> bool:
    """Whether a transaction matches a rule's merchant, direction and optional amount."""
    return (
        merchant.casefold() == rule_merchant.casefold()
        and direction == rule_direction
        and (rule_amount is None or abs(Decimal(amount)) == rule_amount)
    )
