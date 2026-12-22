"""Endpoints for listing, creating, changing, ordering, previewing and running transaction rules."""

from __future__ import annotations

import sqlite3
from contextlib import closing
from typing import Annotated

import db
from fastapi import APIRouter, HTTPException, Path
from logging_config import get_logger
from schemas import (
    PreviewSampleItem,
    RuleApplyResult,
    RuleCreate,
    RuleDeleteResponse,
    RuleItem,
    RuleListResponse,
    RuleOrder,
    RulePreview,
    RulePreviewResponse,
    RuleResponse,
    RuleRunResponse,
    RuleUpdate,
    actions_json,
    conditions_json,
)

router = APIRouter()
logger = get_logger("rules")

# The upper bound is SQLite's largest integer; larger ones would overflow.
RuleId = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _unprocessable(action: str, exc: Exception) -> HTTPException:
    """The 422 for a request naming a category or other row that does not exist."""
    if isinstance(exc, db.UnknownCategoryError):
        logger.warning("%s rejected: unknown category", action)
        return HTTPException(status_code=422, detail="unknown category")
    logger.warning("%s rejected: %s", action, exc)
    return HTTPException(status_code=422, detail=str(exc))


def _unavailable(action: str) -> HTTPException:
    logger.exception("could not %s in the database", action)
    return HTTPException(status_code=500, detail=f"could not {action} in the database")


def _response(saved: dict) -> RuleResponse:
    return RuleResponse(rule=RuleItem(**saved["rule"]), result=RuleApplyResult(**saved["result"]))


@router.get("/rules")
def list_rules() -> RuleListResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn:
            items = db.list_rules(conn)
    except (sqlite3.Error, OSError) as exc:
        raise _unavailable("read rules") from exc
    logger.info("listed %d rules", len(items))
    return RuleListResponse(rules=[RuleItem(**item) for item in items])


@router.post("/rules", status_code=201)
def create_rule(rule: RuleCreate) -> RuleResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            saved = db.create_rule(
                conn, name=rule.name, conditions=conditions_json(rule.conditions),
                actions=actions_json(rule.actions), enabled=rule.enabled, position=rule.position)
    except (db.UnknownCategoryError, db.RuleRequestError) as exc:
        raise _unprocessable("create rule", exc) from exc
    except (sqlite3.Error, OSError) as exc:
        raise _unavailable("create the rule") from exc
    logger.info("created rule %d (changed %d transactions)",
                saved["rule"]["id"], saved["result"]["changed"])
    return _response(saved)


@router.put("/rules/order")
def reorder_rules(order: RuleOrder) -> RuleListResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            items = db.reorder_rules(conn, order.ids)
    except db.RuleRequestError as exc:
        raise _unprocessable("reorder rules", exc) from exc
    except (sqlite3.Error, OSError) as exc:
        raise _unavailable("reorder the rules") from exc
    logger.info("reordered %d rules", len(items))
    return RuleListResponse(rules=[RuleItem(**item) for item in items])


@router.post("/rules/preview")
def preview_rule(preview: RulePreview) -> RulePreviewResponse:
    try:
        # No commit: previewing saves nothing.
        with closing(db.connect(db.DB_PATH)) as conn:
            found = db.preview_rule(
                conn, name=preview.name, conditions=conditions_json(preview.conditions),
                actions=actions_json(preview.actions), enabled=preview.enabled,
                position=preview.position, rule_id=preview.rule_id)
    except (db.UnknownCategoryError, db.RuleRequestError) as exc:
        raise _unprocessable("preview rule", exc) from exc
    except (sqlite3.Error, OSError) as exc:
        raise _unavailable("preview the rule") from exc
    logger.info("previewed a rule: %d matched", found["matched"])
    return RulePreviewResponse(
        matched=found["matched"], would_change=found["would_change"],
        unchanged=found["unchanged"], skipped=found["skipped"],
        sample=[PreviewSampleItem(**item) for item in found["sample"]])


@router.post("/rules/run")
def run_rules() -> RuleRunResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            changed = db.apply_rules(conn).changed
    except (sqlite3.Error, OSError) as exc:
        raise _unavailable("apply the rules") from exc
    logger.info("applied rules: changed %d transactions", changed)
    return RuleRunResponse(changed=changed)


@router.patch("/rules/{rule_id}")
def update_rule(rule_id: RuleId, update: RuleUpdate) -> RuleResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            saved = db.update_rule(conn, rule_id, update.changes())
    except db.UnknownRuleError as exc:
        logger.warning("update of rule %d rejected: not found", rule_id)
        raise HTTPException(status_code=404, detail="rule not found") from exc
    except db.UnknownCategoryError as exc:
        raise _unprocessable("update rule", exc) from exc
    except (sqlite3.Error, OSError) as exc:
        raise _unavailable("update the rule") from exc
    logger.info("updated rule %d (changed %d transactions)", rule_id, saved["result"]["changed"])
    return _response(saved)


@router.delete("/rules/{rule_id}")
def delete_rule(rule_id: RuleId, keep_changes: bool = False) -> RuleDeleteResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            changed = db.delete_rule(conn, rule_id, keep_changes=keep_changes)
    except db.UnknownRuleError as exc:
        logger.warning("delete of rule %d rejected: not found", rule_id)
        raise HTTPException(status_code=404, detail="rule not found") from exc
    except (sqlite3.Error, OSError) as exc:
        raise _unavailable("delete the rule") from exc
    logger.info("deleted rule %d (changed %d transactions)", rule_id, changed)
    return RuleDeleteResponse(changed=changed)
