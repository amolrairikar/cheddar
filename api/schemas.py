"""Response models for the HTTP API."""

from __future__ import annotations

import re
from datetime import date
from decimal import Decimal
from typing import Annotated, Any, Literal

from email_parser.loading import LoadResult
from email_parser.parsing.models import ParseResult, PositionSummary
from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    PlainSerializer,
    StrictBool,
    StringConstraints,
    model_serializer,
    model_validator,
)
from recurrence import WEEKDAYS


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"


class _FromDataclass(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class TransactionResult(_FromDataclass):
    type: Literal["transaction"] = "transaction"
    merchant: str
    amount: Decimal
    account: str
    timestamp: str


class PositionOut(_FromDataclass):
    ticker: str
    quantity: Decimal
    price: Decimal
    value: Decimal
    account: str
    account_type: str
    snapshot_date: str


class PositionListItem(PositionOut):
    account_friendly_name: str | None


class PositionListResponse(BaseModel):
    positions: list[PositionListItem]


class AccountNameUpdate(BaseModel):
    """The new friendly name: text of at most 50 characters once trimmed, or null to clear."""

    model_config = ConfigDict(extra="forbid")

    # Required, so an empty body is rejected rather than silently clearing the name.
    friendly_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] | None


class AccountNameResponse(BaseModel):
    account: str
    friendly_name: str | None


class PositionSummaryResult(_FromDataclass):
    type: Literal["position_summary"] = "position_summary"
    account: str
    snapshot_date: str
    balance: Decimal
    positions: list[PositionOut]


Result = Annotated[TransactionResult | PositionSummaryResult, Field(discriminator="type")]


def _result(result: ParseResult) -> TransactionResult | PositionSummaryResult:
    if isinstance(result, PositionSummary):
        return PositionSummaryResult.model_validate(result)
    return TransactionResult.model_validate(result)


class ParsedItem(BaseModel):
    uid: str
    result: Result


class FailedItem(BaseModel):
    uid: str
    reason: str


class RefreshResponse(BaseModel):
    parsed_count: int
    failed_count: int
    parsed: list[ParsedItem]
    failed: list[FailedItem]

    @classmethod
    def from_load_result(cls, loaded: LoadResult) -> RefreshResponse:
        return cls(
            parsed_count=len(loaded.parsed),
            failed_count=len(loaded.failed),
            parsed=[ParsedItem(uid=e.uid, result=_result(e.result)) for e in loaded.parsed],
            failed=[FailedItem(uid=e.uid, reason=e.reason) for e in loaded.failed],
        )


def require_date_format(value: object) -> object:
    """Accept only ``YYYY-MM-DD`` text; on its own, ``date`` also takes timestamps and numbers."""
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("date must be in YYYY-MM-DD format")
    return value


IsoDate = Annotated[date, BeforeValidator(require_date_format)]

Weekday = Literal["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


class Interval(BaseModel):
    model_config = ConfigDict(extra="forbid")

    every: Annotated[int, Field(strict=True, ge=1, le=99)]
    unit: Literal["days", "weeks", "months", "years"]


class NthWeekday(BaseModel):
    """The nth (1 to 4) or last (-1) weekday of every month."""

    model_config = ConfigDict(extra="forbid")

    nth: Literal[1, 2, 3, 4, -1]
    weekday: Weekday


class RuleEnd(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["never", "on_date", "after_count"]
    date: IsoDate | None = None
    count: Annotated[int, Field(strict=True, ge=2, le=999)] | None = None

    @model_validator(mode="after")
    def _matches_type(self) -> RuleEnd:
        wanted = {"never": (None, None), "on_date": ("date", None), "after_count": (None, "count")}
        needs_date, needs_count = wanted[self.type]
        if (self.date is not None) != (needs_date is not None) or (
                self.count is not None) != (needs_count is not None):
            raise ValueError(f"end of type {self.type} has the wrong fields")
        return self

    @model_serializer(mode="wrap")
    def _omit_empty(self, handler):
        return {key: value for key, value in handler(self).items() if value is not None}


class RecurrenceRule(BaseModel):
    """How often a transaction repeats, and which transactions count as the same one."""

    model_config = ConfigDict(extra="forbid")

    frequency: Literal[
        "weekly", "biweekly", "monthly", "quarterly", "semiannual", "yearly", "custom"]
    interval: Interval | None = None
    nth_weekday: NthWeekday | None = None
    end: RuleEnd
    amount: Annotated[Decimal, Field(gt=0, max_digits=20)] | None = None

    @model_validator(mode="after")
    def _pattern_only_when_custom(self) -> RecurrenceRule:
        patterns = (self.interval is not None) + (self.nth_weekday is not None)
        if patterns != (1 if self.frequency == "custom" else 0):
            raise ValueError(
                "a custom rule needs exactly one of interval or nth_weekday; other rules need neither")
        return self

    def to_db(self) -> dict[str, object]:
        """The rule as the database layer takes it."""
        return {
            "frequency": self.frequency,
            "interval_every": self.interval.every if self.interval else None,
            "interval_unit": self.interval.unit if self.interval else None,
            "nth": self.nth_weekday.nth if self.nth_weekday else None,
            "weekday": WEEKDAYS.index(self.nth_weekday.weekday) if self.nth_weekday else None,
            "end_type": self.end.type,
            "end_date": self.end.date.isoformat() if self.end.date else None,
            "end_count": self.end.count,
            "amount": format(self.amount, "f") if self.amount is not None else None,
        }


class RecurrenceItem(RecurrenceRule):
    """A stored rule, with the date it started on."""

    amount: str | None = None  # ty: ignore[incompatible-attribute-override]
    anchor_date: str


class AppliedRule(BaseModel):
    """A rule that set fields on a transaction, and which fields."""

    id: int
    name: str
    fields: list[str]


class TransactionItem(BaseModel):
    id: int
    original_merchant: str
    original_amount: str
    merchant: str
    amount: str
    original_account_name: str
    friendly_account_name: str | None
    transaction_timestamp: str
    transaction_date: str
    category: str | None
    transaction_type: Literal["Income", "Expense"] | None
    tags: list[str]
    notes: str | None
    reviewed: bool
    manual: bool
    deleted_at: str | None
    split_group_id: str | None
    recurrence: RecurrenceItem | None = None
    recurring_transaction_id: int | None = None
    # The fields the user changed by hand, which rules never change.
    pinned_fields: list[str] = Field(default_factory=list)
    applied_rules: list[AppliedRule] = Field(default_factory=list)


class TransactionListResponse(BaseModel):
    transactions: list[TransactionItem]


NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Notes = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


# The constraint changes no valid value, but makes Pydantic reject text that is not
# valid Unicode, which could not be stored.
Merchant = Annotated[str, StringConstraints(min_length=0)]
# The digit limit stops a huge exponent from expanding into a huge stored string.
Amount = Annotated[Decimal, Field(max_digits=20)]


class TransactionUpdate(BaseModel):
    """The fields to change; omitted ones stay as they are. Other fields are rejected."""

    model_config = ConfigDict(extra="forbid")

    merchant: Merchant | None = None
    amount: Amount | None = None
    category: NonBlank | None = None
    transaction_type: Literal["Income", "Expense"] | None = None
    # Not nullable: [] removes all tags.
    tags: list[NonBlank] = Field(default_factory=list)
    notes: Notes | None = None
    transaction_date: IsoDate | None = None
    # Not nullable: the default is never used, because only fields the client sent are applied.
    reviewed: StrictBool = Field(default_factory=bool)
    # A rule sets or replaces the transaction's rule, and null removes it.
    recurrence: RecurrenceRule | None = None
    # Only null is accepted: it unlinks the transaction from its recurring transaction.
    recurring_transaction_id: None = None

    def changes(self) -> dict[str, object]:
        """Only the fields the client sent, with the amount in plain notation."""
        changes = self.model_dump(exclude_unset=True)
        if changes.get("amount") is not None:
            changes["amount"] = format(changes["amount"], "f")
        if changes.get("transaction_date") is not None:
            changes["transaction_date"] = changes["transaction_date"].isoformat()
        if "notes" in changes and not changes["notes"]:
            changes["notes"] = None
        if self.recurrence is not None:
            changes["recurrence"] = self.recurrence.to_db()
        return changes


class TransactionCreate(BaseModel):
    """A transaction entered by hand. The optional fields are left empty when omitted."""

    model_config = ConfigDict(extra="forbid")

    merchant: NonBlank
    amount: Amount
    transaction_type: Literal["Income", "Expense"]
    transaction_date: IsoDate
    account: NonBlank
    category: NonBlank | None = None
    tags: list[NonBlank] = Field(default_factory=list)
    notes: Notes | None = None

    def values(self) -> dict[str, object]:
        """The fields in the form the database layer takes, with blank notes left empty."""
        return {
            "merchant": self.merchant,
            "amount": format(self.amount, "f"),
            "transaction_type": self.transaction_type,
            "transaction_date": self.transaction_date.isoformat(),
            "account": self.account,
            "category": self.category,
            "tags": self.tags,
            "notes": self.notes or None,
        }


MAX_SPLIT_PARTS = 20


class SplitPart(BaseModel):
    """One transaction of a split. Category, tags and notes are left empty when omitted."""

    model_config = ConfigDict(extra="forbid")

    merchant: NonBlank
    amount: Amount
    transaction_type: Literal["Income", "Expense"]
    transaction_date: IsoDate
    category: NonBlank | None = None
    tags: list[NonBlank] = Field(default_factory=list)
    notes: Notes | None = None

    def values(self) -> dict[str, object]:
        """The fields in the form the database layer takes, with blank notes left empty."""
        return {
            "merchant": self.merchant,
            "amount": format(self.amount, "f"),
            "transaction_type": self.transaction_type,
            "transaction_date": self.transaction_date.isoformat(),
            "category": self.category,
            "tags": self.tags,
            "notes": self.notes or None,
        }


class SplitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    parts: list[SplitPart] = Field(min_length=2, max_length=MAX_SPLIT_PARTS)


class SplitResponse(BaseModel):
    transactions: list[TransactionItem]


class DeleteRequest(BaseModel):
    ids: list[int]


class DeleteResponse(BaseModel):
    deleted: list[int]
    not_found: list[int]


class RestoreResponse(BaseModel):
    restored: list[int]
    not_found: list[int]


CategoryGroup = Literal["Income", "Expenses"]
_CategoryName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
_CategoryColor = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]


class CategoryItem(BaseModel):
    name: str
    color: str | None
    group: CategoryGroup
    transaction_count: int


class CategoryListResponse(BaseModel):
    categories: list[CategoryItem]


class CategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: _CategoryName
    group: CategoryGroup
    color: _CategoryColor | None = None


class CategoryUpdate(BaseModel):
    """The name and/or color to change; the group cannot be changed, so it is not accepted."""

    model_config = ConfigDict(extra="forbid")

    name: _CategoryName | None = None
    color: _CategoryColor | None = None

    @model_validator(mode="after")
    def _something_to_change(self) -> CategoryUpdate:
        if not self.model_fields_set:
            raise ValueError("a category update needs a name or a color")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("name cannot be null")
        return self

    def changes(self) -> dict[str, str | None]:
        """Only the fields the client sent; a ``None`` color means remove the color."""
        return {key: getattr(self, key) for key in self.model_fields_set}


class RecurringOccurrence(BaseModel):
    recurring_transaction_id: int
    merchant: str
    amount: str
    transaction_type: Literal["Income", "Expense"]
    account: str
    category: str | None
    expected_date: str
    status: Literal["on_time", "late", "pending"]
    posted_date: str | None
    matched_transaction_id: int | None
    matched_amount: str | None
    recurrence: RecurrenceItem


class RecurringSummary(BaseModel):
    on_time: int
    late: int
    pending: int
    expected_out: str
    expected_in: str


class RecurringResponse(BaseModel):
    month: str
    today: str
    grace_days: int
    occurrences: list[RecurringOccurrence]
    summary: RecurringSummary


# ---- rules ----

RuleName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
RuleNotes = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
RowId = Annotated[int, Field(ge=1, le=2**63 - 1, strict=True)]
MAX_CONDITIONS = 10


def _plain(value: Decimal) -> str:
    return format(value, "f")


# Stored and returned as plain decimal text, so "70" stays "70" and no exponent appears.
RuleAmount = Annotated[
    Decimal, Field(ge=0, max_digits=20), PlainSerializer(_plain, return_type=str)]
Percent = Annotated[
    Decimal, Field(gt=0, le=100, max_digits=20), PlainSerializer(_plain, return_type=str)]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MerchantCondition(_Strict):
    field: Literal["merchant"]
    operator: Literal["contains", "equals"]
    value: NonBlank


class AmountCondition(_Strict):
    field: Literal["amount"]
    operator: Literal["equals", "at_least", "at_most"]
    value: RuleAmount


class AmountBetweenCondition(_Strict):
    field: Literal["amount"]
    operator: Literal["between"]
    min: RuleAmount
    max: RuleAmount

    @model_validator(mode="after")
    def _ordered(self) -> AmountBetweenCondition:
        if self.min > self.max:
            raise ValueError("min must not be above max")
        return self


class AccountCondition(_Strict):
    field: Literal["account"]
    operator: Literal["is"]
    value: NonBlank


class TypeCondition(_Strict):
    field: Literal["type"]
    operator: Literal["is"]
    value: Literal["Income", "Expense"]


Condition = (MerchantCondition | AmountCondition | AmountBetweenCondition | AccountCondition
             | TypeCondition)
Conditions = Annotated[list[Condition], Field(min_length=1, max_length=MAX_CONDITIONS)]


class FieldActions(_Strict):
    """What a rule sets: at least one of these. Only the fields given are stored."""

    category: NonBlank | None = None
    merchant: NonBlank | None = None
    tags: Annotated[list[NonBlank], Field(min_length=1)] | None = None
    transaction_type: Literal["Income", "Expense"] | None = None
    reviewed: Literal[True] | None = None
    notes: RuleNotes | None = None

    @model_validator(mode="after")
    def _sets_something(self) -> FieldActions:
        if not self.model_dump():
            raise ValueError("fields must set at least one field")
        return self

    @model_serializer(mode="wrap")
    def _omit_empty(self, handler):
        return {key: value for key, value in handler(self).items() if value is not None}


class SplitPercentPart(_Strict):
    percent: Percent
    category: NonBlank | None = None


class SplitRemainderPart(_Strict):
    remainder: Literal[True]
    category: NonBlank | None = None


MAX_RULE_SPLIT_PARTS = 20


class FieldsAction(_Strict):
    fields: FieldActions


class SplitAction(_Strict):
    split: Annotated[list[SplitPercentPart | SplitRemainderPart],
                     Field(min_length=2, max_length=MAX_RULE_SPLIT_PARTS)]

    @model_validator(mode="after")
    def _adds_up(self) -> SplitAction:
        *others, last = self.split
        if any(isinstance(part, SplitRemainderPart) for part in others):
            raise ValueError("only the last part can be the remainder")
        total = sum((part.percent for part in others if isinstance(part, SplitPercentPart)),
                    Decimal(0))
        if isinstance(last, SplitRemainderPart):
            if total >= 100:
                raise ValueError("the percents before the remainder must add up to less than 100")
        elif total + last.percent != 100:
            raise ValueError("the percents must add up to 100")
        return self


RuleActions = FieldsAction | SplitAction


def conditions_json(conditions: list[Condition]) -> list[dict[str, Any]]:
    """The conditions as they are stored."""
    return [condition.model_dump(mode="json") for condition in conditions]


def actions_json(actions: FieldsAction | SplitAction) -> dict[str, Any]:
    """The actions as they are stored."""
    return actions.model_dump(mode="json")


class RuleCreate(_Strict):
    name: RuleName
    conditions: Conditions
    actions: RuleActions
    enabled: StrictBool = True
    position: Annotated[int, Field(ge=1, strict=True)] | None = None


class RuleUpdate(_Strict):
    """The fields to change; at least one, none null. ``position`` is not accepted."""

    name: RuleName | None = None
    enabled: StrictBool | None = None
    conditions: Conditions | None = None
    actions: RuleActions | None = None

    @model_validator(mode="after")
    def _something_to_change(self) -> RuleUpdate:
        if not self.model_fields_set:
            raise ValueError("a rule update needs something to change")
        if any(getattr(self, name) is None for name in self.model_fields_set):
            raise ValueError("fields cannot be null")
        return self


    def changes(self) -> dict[str, Any]:
        """Only the fields the client sent, as the database layer takes them."""
        changes: dict[str, Any] = {}
        if self.name is not None:
            changes["name"] = self.name
        if self.enabled is not None:
            changes["enabled"] = self.enabled
        if self.conditions is not None:
            changes["conditions"] = conditions_json(self.conditions)
        if self.actions is not None:
            changes["actions"] = actions_json(self.actions)
        return changes


class RulePreview(_Strict):
    """A rule as it would be saved, with ``rule_id`` naming the rule it would replace."""

    name: RuleName = "Preview"
    conditions: Conditions
    actions: RuleActions
    enabled: StrictBool = True
    position: Annotated[int, Field(ge=1, strict=True)] | None = None
    rule_id: RowId | None = None


class RuleOrder(_Strict):
    ids: list[Annotated[int, Field(strict=True)]]


class RuleItem(BaseModel):
    id: int
    name: str
    position: int
    enabled: bool
    conditions: list[dict[str, Any]]
    actions: dict[str, Any]
    matched_count: int


class RuleListResponse(BaseModel):
    rules: list[RuleItem]


class RuleApplyResult(BaseModel):
    changed: int
    skipped: int


class RuleResponse(BaseModel):
    rule: RuleItem
    result: RuleApplyResult


class RuleDeleteResponse(BaseModel):
    changed: int


class RuleRunResponse(BaseModel):
    changed: int


class PreviewChange(BaseModel):
    """One field a previewed rule would change; tags are lists, a split's ``after`` is its parts."""

    field: Literal["merchant", "category", "transaction_type", "notes", "tags", "reviewed", "split"]
    before: str | bool | list[str] | None
    after: str | bool | int | list[str] | None


class PreviewSampleItem(TransactionItem):
    outcome: Literal["changes", "unchanged", "skipped"]
    changes: list[PreviewChange]


class RulePreviewResponse(BaseModel):
    matched: int
    would_change: int
    unchanged: int
    skipped: int
    sample: list[PreviewSampleItem]


_EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")


def _require_email(value: str) -> str:
    if not _EMAIL.fullmatch(value):
        raise ValueError("must be an email address")
    return value


def _require_folder(value: str) -> str:
    """Printable ASCII without what would end or escape a quoted IMAP folder name."""
    if not (value.isascii() and value.isprintable()) or '"' in value or "\\" in value:
        raise ValueError('must use printable ASCII characters other than " and \\')
    return value


_Trimmed = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=254)]
FirstName = _Trimmed
EmailAddress = Annotated[_Trimmed, AfterValidator(_require_email)]
FolderName = Annotated[_Trimmed, AfterValidator(_require_folder)]


class UserCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    first_name: FirstName
    email: EmailAddress
    password: Annotated[str, StringConstraints(min_length=1, max_length=1024)]
    pending_folder: FolderName
    processed_folder: FolderName
    failed_folder: FolderName


class UserUpdate(BaseModel):
    """Only the fields to change. A blank or omitted password keeps the saved one."""

    model_config = ConfigDict(extra="forbid")

    first_name: FirstName | None = None
    email: EmailAddress | None = None
    password: Annotated[str, StringConstraints(max_length=1024)] | None = None
    pending_folder: FolderName | None = None
    processed_folder: FolderName | None = None
    failed_folder: FolderName | None = None


class UserOut(BaseModel):
    user_id: str
    first_name: str
    email: str
    pending_folder: str
    processed_folder: str
    failed_folder: str


class UserResponse(BaseModel):
    user: UserOut | None
    secret_key_configured: bool
