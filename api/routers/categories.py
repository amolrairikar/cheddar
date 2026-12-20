"""Endpoints for listing and adding the categories a transaction can have."""

from __future__ import annotations

import sqlite3
from contextlib import closing

import db
from fastapi import APIRouter, HTTPException
from logging_config import get_logger
from schemas import CategoryCreate, CategoryItem, CategoryListResponse

router = APIRouter()
logger = get_logger("categories")


@router.get("/categories")
def list_categories() -> CategoryListResponse:
    try:
        with closing(db.connect(db.DB_PATH)) as conn:
            items = db.list_categories(conn)
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not read categories from the database")
        raise HTTPException(
            status_code=500, detail="could not read categories from the database") from exc
    logger.info("listed %d categories", len(items))
    return CategoryListResponse(categories=[CategoryItem(**item) for item in items])


@router.post("/categories", status_code=201)
def create_category(category: CategoryCreate) -> CategoryItem:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            item = db.create_category(conn, category.name, category.color)
    except db.DuplicateCategoryError as exc:
        logger.warning("create category rejected: it already exists")
        raise HTTPException(status_code=409, detail="category already exists") from exc
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not add a category to the database")
        raise HTTPException(
            status_code=500, detail="could not add the category to the database") from exc
    logger.info("created category")
    return CategoryItem(**item)
