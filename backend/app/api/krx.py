from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import asyncio
from ..services.krx_service import krx_service

router = APIRouter(prefix="/api/krx", tags=["krx"])


class TickerInfo(BaseModel):
    ticker: str
    name: str
    sector: Optional[str] = None


@router.get("/ticker/{code}/info", response_model=TickerInfo)
async def get_ticker_info(code: str):
    name = await krx_service.get_name_async(code)
    if not name:
        raise HTTPException(404, "ticker not found")
    sector = krx_service.get_sector(code)
    return TickerInfo(ticker=code, name=name, sector=sector)


@router.get("/search", response_model=list[TickerInfo])
async def search_ticker(q: str):
    """종목명 부분 일치 검색. 캐시된 {ticker:name} 맵에서 인메모리 필터 (KOSPI+KOSDAQ).

    이전에는 검색마다 KOSPI+KOSDAQ 전체를 순회하며 종목당 get_market_ticker_name을
    호출했다(수천 회). 이제 krx_service가 맵을 TTL 캐싱하여 첫 검색 이후엔 즉시 응답한다.
    """
    results = await asyncio.to_thread(krx_service.search_by_name, q)
    return [TickerInfo(ticker=t, name=n) for t, n in results]
