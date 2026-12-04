"""
주가 관련 API 엔드포인트
"""
from fastapi import APIRouter

from .. import schemas
from ..services.price_service import price_service

router = APIRouter(prefix="/api/prices", tags=["prices"])

@router.get("/validate/{ticker}", response_model=schemas.TickerValidationResponse, include_in_schema=True)
@router.get("/validate/{ticker}/", response_model=schemas.TickerValidationResponse, include_in_schema=False)
def validate_ticker(ticker: str):
    """티커 유효성 검증"""
    return price_service.validate_ticker(ticker)


