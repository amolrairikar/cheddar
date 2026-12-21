"""Date generation, matching and status for recurring transactions."""

from datetime import date
from decimal import Decimal

import pytest
import recurrence as r


def sched(frequency, anchor, **kwargs):
    return r.schedule_from_rule(frequency=frequency, anchor=anchor, **kwargs)


def dates(schedule, start, end, earliest=None):
    return r.expected_dates(schedule, r.first_date(schedule, earliest), start, end)


D = date.fromisoformat


# ---- expected dates ----

def test_weekly():
    s = sched("weekly", D("2026-12-14"))
    assert dates(s, D("2026-12-01"), D("2026-12-31")) == [D("2026-12-14"), D("2026-12-21"), D("2026-12-28")]


def test_biweekly():
    s = sched("biweekly", D("2026-12-04"))
    assert dates(s, D("2026-12-01"), D("2026-12-31")) == [D("2026-12-04"), D("2026-12-18")]


def test_month_end_clamps():
    s = sched("monthly", D("2026-01-31"))
    assert dates(s, D("2026-02-01"), D("2026-02-28")) == [D("2026-02-28")]
    assert dates(s, D("2026-03-01"), D("2026-03-31")) == [D("2026-03-31")]


def test_leap_february():
    s = sched("monthly", D("2027-01-31"))
    assert dates(s, D("2028-02-01"), D("2028-02-29")) == [D("2028-02-29")]


@pytest.mark.parametrize(("frequency", "months"), [("quarterly", 3), ("semiannual", 6), ("yearly", 12)])
def test_month_presets(frequency, months):
    s = sched(frequency, D("2026-01-10"))
    found = dates(s, D("2026-01-01"), D("2028-12-31"))
    assert found[:2] == [D("2026-01-10"), D(f"{2026 + (months // 12)}-{1 + months % 12:02d}-10")]
    assert len(found) == 36 // months


def test_every_three_weeks():
    s = sched("custom", D("2026-12-07"), interval_every=3, interval_unit="weeks")
    assert dates(s, D("2026-12-01"), D("2027-01-31")) == [D("2026-12-07"), D("2026-12-28"), D("2027-01-18")]


def test_every_n_days_months_years():
    s = sched("custom", D("2026-12-07"), interval_every=10, interval_unit="days")
    assert dates(s, D("2026-12-01"), D("2026-12-31")) == [D("2026-12-07"), D("2026-12-17"), D("2026-12-27")]
    s = sched("custom", D("2026-01-15"), interval_every=2, interval_unit="months")
    assert dates(s, D("2026-01-01"), D("2026-06-30")) == [D("2026-01-15"), D("2026-03-15"), D("2026-05-15")]
    s = sched("custom", D("2026-03-01"), interval_every=2, interval_unit="years")
    assert dates(s, D("2026-01-01"), D("2030-12-31")) == [D("2026-03-01"), D("2028-03-01"), D("2030-03-01")]


def test_fourth_thursday():
    s = sched("custom", D("2026-12-14"), nth=4, weekday=3)
    assert dates(s, D("2026-12-01"), D("2026-12-31")) == [D("2026-12-24")]
    assert r.first_date(s) == D("2026-12-24")


def test_last_friday_and_first_monday():
    s = sched("custom", D("2026-12-01"), nth=-1, weekday=4)
    assert dates(s, D("2026-12-01"), D("2026-12-31")) == [D("2026-12-25")]
    assert dates(s, D("2027-01-01"), D("2027-01-31")) == [D("2027-01-29")]
    assert r.nth_weekday_of(2026, 12, 1, 0) == D("2026-12-07")
    assert r.nth_weekday_of(2026, 12, -1, 3) == D("2026-12-31")


def test_nothing_before_the_first_member():
    s = sched("monthly", D("2026-12-14"))
    assert dates(s, D("2026-11-01"), D("2026-11-30")) == []


def test_schedule_extends_back_over_history():
    s = sched("monthly", D("2026-12-14"))
    assert dates(s, D("2026-01-01"), D("2026-12-31"), earliest=D("2026-09-14")) == [
        D("2026-09-14"), D("2026-10-14"), D("2026-11-14"), D("2026-12-14")]


def test_history_back_over_weekly_and_month_clamp():
    s = sched("weekly", D("2026-12-14"))
    assert r.first_date(s, D("2026-12-01")) == D("2026-11-30")  # 12-01 minus 3 days = 11-28
    s = sched("monthly", D("2026-12-31"))
    assert r.first_date(s, D("2026-10-29")) == D("2026-10-31")  # clamp: 10-31 >= 10-26


def test_nth_weekday_history():
    s = sched("custom", D("2026-12-14"), nth=4, weekday=3)
    assert r.first_date(s, D("2026-09-20")) == D("2026-09-24")


def test_later_member_does_not_move_the_start():
    s = sched("monthly", D("2026-12-14"))
    assert r.first_date(s, D("2027-01-01")) == D("2026-12-14")


def test_end_on_date():
    s = sched("monthly", D("2026-01-10"), end_type="on_date", end_date=D("2026-03-10"))
    assert dates(s, D("2026-01-01"), D("2026-12-31")) == [D("2026-01-10"), D("2026-02-10"), D("2026-03-10")]


def test_end_after_count():
    s = sched("weekly", D("2026-12-07"), end_type="after_count", end_count=3)
    assert dates(s, D("2026-12-01"), D("2027-03-01")) == [D("2026-12-07"), D("2026-12-14"), D("2026-12-21")]
    s = sched("monthly", D("2026-12-07"), end_type="after_count", end_count=2)
    assert dates(s, D("2026-12-01"), D("2027-12-31")) == [D("2026-12-07"), D("2027-01-07")]
    s = sched("custom", D("2026-12-07"), nth=1, weekday=0, end_type="after_count", end_count=2)
    assert len(dates(s, D("2026-01-01"), D("2030-01-01"))) == 2


def test_far_future_month_is_cheap():
    s = sched("weekly", D("2026-12-14"))
    found = dates(s, D("2100-06-01"), D("2100-06-30"))
    assert found and all(d.year == 2100 for d in found)


def test_after_count_counts_from_the_first_date():
    s = sched("monthly", D("2026-12-14"), end_type="after_count", end_count=3)
    assert dates(s, D("2026-01-01"), D("2027-12-31"), earliest=D("2026-10-14")) == [
        D("2026-10-14"), D("2026-11-14"), D("2026-12-14")]


# ---- settling ----

def member(i, day):
    return r.Member(i, D(day))


def test_settle_nearest_and_one_to_one():
    expected = [D("2026-12-07"), D("2026-12-14")]
    got = r.settle(expected, [member(1, "2026-12-10")])
    assert got[D("2026-12-07")] == member(1, "2026-12-10")
    assert got[D("2026-12-14")] is None


def test_settle_window_edges_and_tie():
    day = D("2026-12-10")
    assert r.settle([day], [member(1, "2026-12-07")])[day] is not None  # 3 days early
    assert r.settle([day], [member(1, "2026-12-06")])[day] is None
    assert r.settle([day], [member(1, "2026-12-24")])[day] is not None  # 14 days late
    assert r.settle([day], [member(1, "2026-12-25")])[day] is None
    tie = r.settle([day], [member(2, "2026-12-12"), member(1, "2026-12-08")])[day]
    assert tie == member(1, "2026-12-08")


# ---- status ----

@pytest.mark.parametrize(
    ("posted", "today", "expected_status"),
    [
        ("2026-12-10", "2026-12-21", "on_time"),
        ("2026-12-13", "2026-12-21", "on_time"),  # 3 days after
        ("2026-12-08", "2026-12-21", "on_time"),  # early
        ("2026-12-15", "2026-12-21", "late"),
        (None, "2026-12-16", "late"),  # 6 days after
        (None, "2026-12-12", "pending"),  # 2 days after
        (None, "2026-12-13", "pending"),  # exactly the grace period
        (None, "2026-12-01", "pending"),  # still to come
    ],
)
def test_status(posted, today, expected_status):
    got = r.status(D("2026-12-10"), D(posted) if posted else None, D(today))
    assert got == expected_status


# ---- membership ----

def test_direction_of():
    assert r.direction_of("Income", "-5") == "Income"
    assert r.direction_of(None, "-5") == "Expense"
    assert r.direction_of(None, "5") == "Income"


def matches(merchant="NETFLIX", direction="Expense", rule_amount=None):
    return r.is_member(rule_merchant="Netflix", rule_direction="Expense", rule_amount=rule_amount,
                       merchant=merchant, direction=direction, amount="-15.49")


def test_is_member():
    assert matches()
    assert not matches(direction="Income")
    assert not matches(merchant="Hulu")
    assert matches(rule_amount=Decimal("15.49"))
    assert not matches(rule_amount=Decimal("9.99"))


def test_first_date_skips_a_month_that_starts_too_early():
    s = sched("monthly", D("2026-12-20"))
    assert r.first_date(s, D("2026-10-30")) == D("2026-11-20")  # Oct 20 is before 10-27
    s = sched("custom", D("2026-12-14"), nth=4, weekday=3)
    assert r.first_date(s, D("2026-11-30")) == D("2026-12-24")  # Nov 26 is before 11-27
