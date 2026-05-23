from __future__ import annotations
import asyncio
from datetime import datetime, timedelta
from functools import lru_cache
from typing import Optional
import logging

from pykrx import stock
from .market_resolver import to_krx_code
from .gold_price_service import gold_price_service

logger = logging.getLogger(__name__)


class KRXService:
    """pykrx 래퍼. sync API를 스레드풀에서 실행하여 async 컨텍스트 대응."""

    def __init__(self):
        # 종목명 검색용 {ticker: name} 캐시 (KOSPI+KOSDAQ, TTL 24h)
        self._ticker_name_map: Optional[dict] = None
        self._ticker_name_map_ts: datetime = datetime.min
        self._ticker_name_map_ttl = timedelta(hours=24)

    def get_name(self, ticker: str) -> Optional[str]:
        code = to_krx_code(ticker)
        if code == "04020000":
            return "금 현물 (1Kg)"

        name = self._name_from_pykrx(code) or self._name_from_etf(code) or self._name_from_yfinance(code)
        return name

    def _name_from_pykrx(self, code: str) -> Optional[str]:
        try:
            import pandas as pd
            name = stock.get_market_ticker_name(code)
            if isinstance(name, str):
                return name or None
            if isinstance(name, pd.Series):
                return str(name.iloc[0]) if not name.empty else None
            if isinstance(name, pd.DataFrame):
                return str(name.iloc[0, 0]) if not name.empty else None
        except Exception as e:
            logger.debug(f"pykrx market name failed for {code}: {e}")
        return None

    def _name_from_etf(self, code: str) -> Optional[str]:
        # get_etf_ticker_list / get_etf_ticker_name 은 KRX API 응답 형식 변경으로
        # JSONDecodeError 가 발생하므로, 상장종목검색 엔드포인트를 직접 사용한다.
        try:
            from pykrx.website.krx.etx.core import 상장종목검색
            df = 상장종목검색().fetch(market="ALL", name=code)
            if df is None or df.empty:
                return None
            hit = df[df["short_code"] == code]
            if hit.empty:
                return None
            return str(hit.iloc[0]["codeName"]) or None
        except Exception as e:
            logger.debug(f"pykrx ETF name failed for {code}: {e}")
        return None

    def _name_from_yfinance(self, code: str) -> Optional[str]:
        try:
            import yfinance as yf
            info = yf.Ticker(f"{code}.KS").fast_info
            name = getattr(info, 'shortName', None) or getattr(info, 'longName', None)
            return name if isinstance(name, str) and name else None
        except Exception as e:
            logger.debug(f"yfinance KS name failed for {code}: {e}")
        return None

    def get_price(self, ticker: str) -> Optional[float]:
        code = to_krx_code(ticker)
        # 금현물은 data.go.kr 전용 서비스 사용 (pykrx 미지원)
        if code == "04020000":
            return gold_price_service.get_price()
        today = datetime.now().strftime("%Y%m%d")
        start = (datetime.now() - timedelta(days=7)).strftime("%Y%m%d")
        try:
            df = stock.get_market_ohlcv_by_date(start, today, code)
            if df is None or df.empty:
                return None
            return float(df["종가"].iloc[-1])
        except Exception as e:
            logger.warning(f"krx get_price failed for {ticker}: {e}")
            return None

    @lru_cache(maxsize=256)
    def get_sector(self, ticker: str) -> Optional[str]:
        """KOSPI/KOSDAQ 업종 분류. 캐시됨."""
        code = to_krx_code(ticker)
        try:
            today = datetime.now().strftime("%Y%m%d")
            df = stock.get_market_sector_classifications(today, "KOSPI")
            if code in df.index:
                return str(df.loc[code, "업종명"])
            df = stock.get_market_sector_classifications(today, "KOSDAQ")
            if code in df.index:
                return str(df.loc[code, "업종명"])
            return None
        except Exception as e:
            logger.warning(f"krx get_sector failed for {ticker}: {e}")
            return None

    def get_dividend_per_share(self, ticker: str, year: int) -> Optional[float]:
        """연간 DPS(주당 배당금). pykrx fundamental에서 조회."""
        code = to_krx_code(ticker)
        start = f"{year}0101"
        end = f"{year}1231"
        try:
            df = stock.get_market_fundamental_by_date(start, end, code)
            if df is None or df.empty or "DPS" not in df.columns:
                return None
            dps = float(df["DPS"].iloc[-1])
            return dps if dps > 0 else None
        except Exception as e:
            logger.warning(f"krx get_dividend failed for {ticker}/{year}: {e}")
            return None

    async def get_price_async(self, ticker: str) -> Optional[float]:
        return await asyncio.to_thread(self.get_price, ticker)

    async def get_name_async(self, ticker: str) -> Optional[str]:
        return await asyncio.to_thread(self.get_name, ticker)

    def _build_ticker_name_map(self) -> dict:
        """KOSPI+KOSDAQ 전체 {ticker: name} 맵 빌드 (pykrx 호출 다수)."""
        name_map: dict = {}
        for mkt in ("KOSPI", "KOSDAQ"):
            try:
                tickers = stock.get_market_ticker_list(market=mkt)
            except Exception as e:
                logger.warning(f"krx ticker list failed for {mkt}: {e}")
                continue
            for t in tickers:
                try:
                    name_map[t] = stock.get_market_ticker_name(t)
                except Exception:
                    continue
        return name_map

    def get_ticker_name_map(self) -> dict:
        """{ticker: name} 맵을 TTL(24h) 캐시하여 반환. 검색마다 전체 재조회를 피한다."""
        now = datetime.now()
        if (
            self._ticker_name_map is not None
            and (now - self._ticker_name_map_ts) < self._ticker_name_map_ttl
        ):
            return self._ticker_name_map
        self._ticker_name_map = self._build_ticker_name_map()
        self._ticker_name_map_ts = now
        return self._ticker_name_map

    def search_by_name(self, query: str, limit: int = 20) -> list:
        """종목명 부분 일치 검색. 캐시된 맵에서 인메모리 필터.

        Returns: [(ticker, name), ...] (최대 limit개, KOSPI→KOSDAQ 순).
        """
        results = []
        for ticker, name in self.get_ticker_name_map().items():
            if name and query in name:
                results.append((ticker, name))
                if len(results) >= limit:
                    break
        return results


krx_service = KRXService()
