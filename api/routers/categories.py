"""Endpoints for listing, adding, changing and deleting the categories a transaction can have."""

from __future__ import annotations

import sqlite3
from contextlib import closing

import db
from fastapi import APIRouter, HTTPException, Response
from logging_config import get_logger
from schemas import CategoryCreate, CategoryItem, CategoryListResponse, CategoryUpdate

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
            item = db.create_category(
                conn, category.name, category.color, category.group)
    except db.DuplicateCategoryError as exc:
        logger.warning("create category rejected: it already exists")
        raise HTTPException(status_code=409, detail="category already exists") from exc
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not add a category to the database")
        raise HTTPException(
            status_code=500, detail="could not add the category to the database") from exc
    logger.info("created category")
    return CategoryItem(**item)


# ``path`` lets a name such as ``Mortgage/Rent`` be addressed; the client URL-encodes it.
@router.patch("/categories/{name:path}")
def update_category(name: str, update: CategoryUpdate) -> CategoryItem:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            item = db.update_category(conn, name, update.changes())
    except db.UnknownCategoryError as exc:
        logger.warning("update category rejected: it does not exist")
        raise HTTPException(status_code=404, detail="category not found") from exc
    except db.DuplicateCategoryError as exc:
        logger.warning("update category rejected: the new name is taken")
        raise HTTPException(status_code=409, detail="category already exists") from exc
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not update a category in the database")
        raise HTTPException(
            status_code=500, detail="could not update the category in the database") from exc
    logger.info("updated category")
    return CategoryItem(**item)


@router.delete("/categories/{name:path}", status_code=204)
def delete_category(name: str) -> Response:
    try:
        with closing(db.connect(db.DB_PATH)) as conn, conn:
            db.delete_category(conn, name)
    except db.UnknownCategoryError as exc:
        logger.warning("delete category rejected: it does not exist")
        raise HTTPException(status_code=404, detail="category not found") from exc
    except (sqlite3.Error, OSError) as exc:
        logger.exception("could not delete a category from the database")
        raise HTTPException(
            status_code=500, detail="could not delete the category from the database") from exc
    logger.info("deleted category")
    return Response(status_code=204)
