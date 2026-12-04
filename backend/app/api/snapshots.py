"""
스냅샷 관련 API 엔드포인트
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import Optional, List
from datetime import date

from .. import crud, schemas
from ..database import get_db

router = APIRouter(prefix="/api/snapshots", tags=["snapshots"])

@router.get("/range/", response_model=List[schemas.DailySnapshotResponse])
def get_snapshots_by_range(
    start_date: date,
    end_date: date,
    account_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    """날짜 범위의 스냅샷 조회 (그래프용)"""
    return crud.get_snapshots_by_date_range(db, start_date, end_date, account_id)
