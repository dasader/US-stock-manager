"""
주가 조회 서비스 (yfinance 사용)
"""
import logging
import yfinance as yf
from datetime import datetime
from typing import Optional, Dict
from concurrent.futures import ThreadPoolExecutor, as_completed
from .market_resolver import resolve_market
from .krx_service import krx_service

logger = logging.getLogger(__name__)


def _extended_session(q: Dict) -> Dict:
    """장외(프리/애프터) 시세. 정규장 밖에선 regularMarketPrice가 직전 정규장 종가이므로
    장외 등락은 Yahoo가 그 종가 대비로 계산한 pre/postMarketChangePercent를 쓴다."""
    state = q.get("marketState") or ""
    if state == "REGULAR":
        return {}
    session, prefix = ("PRE", "preMarket") if state.startswith("PRE") else ("POST", "postMarket")
    price, pct = q.get(f"{prefix}Price"), q.get(f"{prefix}ChangePercent")
    if not price or pct is None:
        return {}
    return {"ext_session": session, "ext_price": float(price), "ext_change_percent": float(pct)}


class PriceService:
    """주가 조회 서비스"""

    def __init__(self):
        self.cache: Dict[str, Dict] = {}
        self.cache_duration = 300  # 300초 (5분) 캐시
        self.validation_cache: Dict[str, Dict] = {}  # 티커 검증 캐시
        self.validation_cache_duration = 3600  # 1시간
        self.batch_error: Optional[str] = None  # 마지막 일괄 quote 실패 사유 (성공 시 None) — 화면 경고용

    def get_price(self, ticker: str) -> Optional[Dict]:
        """
        티커의 현재가 조회 (yfinance 사용)
        Returns: {"ticker": str, "price_usd": float, "previous_close": float, "as_of": datetime, "cached": bool}
        """
        ticker = ticker.upper()

        # KRX 시장 분기
        if resolve_market(ticker) == "KRX":
            return self._get_price_krx(ticker)

        # 이하 기존 US/yfinance 로직
        if ticker in self.cache:
            cached_data = self.cache[ticker]
            cache_age = (datetime.now() - cached_data['timestamp']).total_seconds()

            if cache_age < self.cache_duration and cached_data.get('previous_close') is not None:
                return {
                    "ticker": ticker,
                    "price_usd": cached_data['price'],
                    "previous_close": cached_data.get('previous_close'),
                    "as_of": cached_data['as_of'],
                    "cached": True
                }
            elif cache_age < self.cache_duration:
                logger.debug("[CACHE] %s: 캐시 데이터는 있지만 previous_close가 없음. 새로 조회합니다.", ticker)

        try:
            ticker_obj = yf.Ticker(ticker)
            fast = ticker_obj.fast_info

            current_price = fast.last_price
            previous_close = fast.previous_close

            # fast_info 실패 시 history 폴백
            if current_price is None or current_price <= 0:
                logger.warning("[YFINANCE] %s: fast_info 실패, history 폴백 시도", ticker)
                hist = ticker_obj.history(period='5d')
                if not hist.empty:
                    current_price = float(hist['Close'].iloc[-1])
                    previous_close = float(hist['Close'].iloc[-2]) if len(hist) >= 2 else None

            if current_price is None or current_price <= 0:
                # 캐시가 있으면 오래된 것이라도 반환
                if ticker in self.cache:
                    cached_data = self.cache[ticker]
                    logger.info("[CACHE] %s: 조회 실패. 캐시된 이전 데이터 사용", ticker)
                    return {
                        "ticker": ticker,
                        "price_usd": cached_data['price'],
                        "previous_close": cached_data.get('previous_close'),
                        "as_of": cached_data['as_of'],
                        "cached": True
                    }
                return None

            result = {
                "ticker": ticker,
                "price_usd": float(current_price),
                "previous_close": float(previous_close) if previous_close is not None else None,
                "as_of": datetime.now(),
                "cached": False
            }

            # 캐시 저장
            self.cache[ticker] = {
                "price": result['price_usd'],
                "previous_close": result['previous_close'],
                "as_of": result['as_of'],
                "timestamp": datetime.now()
            }

            pc_str = f"${result['previous_close']:.2f}" if result['previous_close'] else "N/A"
            logger.debug("[YFINANCE] %s: $%.2f (Previous Close: %s)", ticker, result['price_usd'], pc_str)
            return result

        except Exception as e:
            logger.error("[ERROR] %s: %s", ticker, e)

            # 캐시가 있으면 오래된 것이라도 반환
            if ticker in self.cache:
                cached_data = self.cache[ticker]
                logger.info("[CACHE] %s: 오류 발생. 캐시된 데이터 사용", ticker)
                return {
                    "ticker": ticker,
                    "price_usd": cached_data['price'],
                    "previous_close": cached_data.get('previous_close'),
                    "as_of": cached_data['as_of'],
                    "cached": True
                }

            return None

    def _get_price_krx(self, ticker: str) -> Optional[Dict]:
        """KRX 티커 가격 조회. price_usd 필드는 KRW 금액을 담음(계정 base_currency 기준)."""
        # 캐시 확인
        if ticker in self.cache:
            cached_data = self.cache[ticker]
            cache_age = (datetime.now() - cached_data['timestamp']).total_seconds()
            if cache_age < self.cache_duration:
                return {
                    "ticker": ticker,
                    "price_usd": cached_data['price'],
                    "previous_close": cached_data.get('previous_close'),
                    "as_of": cached_data['as_of'],
                    "cached": True,
                }

        price = krx_service.get_price(ticker)
        if price is None or price <= 0:
            # 캐시된 값이 있으면 stale이라도 반환
            if ticker in self.cache:
                cached_data = self.cache[ticker]
                return {
                    "ticker": ticker,
                    "price_usd": cached_data['price'],
                    "previous_close": cached_data.get('previous_close'),
                    "as_of": cached_data['as_of'],
                    "cached": True,
                }
            return None

        now = datetime.now()
        result = {
            "ticker": ticker,
            "price_usd": float(price),
            "previous_close": None,
            "as_of": now,
            "cached": False,
        }
        self.cache[ticker] = {
            "price": result['price_usd'],
            "previous_close": None,
            "as_of": now,
            "timestamp": now,
        }
        logger.debug("[KRX] %s: KRW %s", ticker, f"{price:,.0f}")
        return result

    def _quote_batch(self, tickers: list) -> Dict[str, Dict]:
        """US 티커들을 Yahoo v7 quote 요청 1회로 조회해 캐시에 저장. 실패한 티커는 결과에서 빠진다."""
        if not tickers:
            return {}
        wanted = set(tickers)
        try:
            # ponytail: yfinance 내부 YfData로 쿠키/crumb 처리를 위임. 버전업으로 깨지면 {} → 호출부가 개별 get_price로 폴백.
            from yfinance.data import YfData
            data = YfData().get_raw_json(
                "https://query1.finance.yahoo.com/v7/finance/quote",
                params={"symbols": ",".join(tickers), "formatted": "false"},
            )
            rows = data["quoteResponse"]["result"]
        except Exception as e:
            logger.warning("[YFINANCE] batch quote 실패, 개별 조회로 폴백: %s", e)
            self.batch_error = f"{type(e).__name__}: {e}"[:200]
            return {}

        now = datetime.now()
        results: Dict[str, Dict] = {}
        for q in rows:
            sym = (q.get("symbol") or "").upper()
            price = q.get("regularMarketPrice")
            if sym not in wanted or not price or price <= 0:
                continue
            prev = q.get("regularMarketPreviousClose")
            prev = float(prev) if prev else None
            self.cache[sym] = {"price": float(price), "previous_close": prev, "as_of": now, "timestamp": now}
            results[sym] = {"ticker": sym, "price_usd": float(price), "previous_close": prev, "as_of": now, "cached": False,
                            **_extended_session(q)}
        logger.debug("[YFINANCE] batch quote %d/%d", len(results), len(tickers))
        self.batch_error = None if results else "응답에 유효한 시세가 없음"
        return results

    def get_multiple_prices(self, tickers: list, force: bool = False) -> Dict[str, Optional[Dict]]:
        """여러 티커 가격 조회. US는 캐시가 만료된(force면 전부) 티커를 일괄 quote 1회로,
        KRX와 일괄 조회에서 빠진 티커는 개별 get_price로 병렬 조회."""
        if not tickers:
            return {}

        def needs_fetch(t: str) -> bool:
            if resolve_market(t) == "KRX":
                return False
            c = self.cache.get(t.upper())
            return force or c is None or (datetime.now() - c['timestamp']).total_seconds() >= self.cache_duration

        batch = self._quote_batch([t.upper() for t in tickers if needs_fetch(t)])
        results: Dict[str, Optional[Dict]] = {t: batch[t.upper()] for t in tickers if t.upper() in batch}
        rest = [t for t in tickers if t not in results]
        if not rest:
            return results

        max_workers = min(len(rest), 8)

        with ThreadPoolExecutor(max_workers=max_workers) as executor:
            future_to_ticker = {
                executor.submit(self.get_price, ticker): ticker
                for ticker in rest
            }
            for future in as_completed(future_to_ticker):
                ticker = future_to_ticker[future]
                try:
                    results[ticker] = future.result()
                except Exception:
                    results[ticker] = None

        return results

    def validate_ticker(self, ticker: str) -> Dict:
        """
        티커 유효성 검증 (yfinance 사용)
        Returns: {"ticker": str, "valid": bool, "name": str, "exchange": str, "message": str}
        """
        ticker = ticker.upper()

        # 검증 캐시 확인
        if ticker in self.validation_cache:
            cached_data = self.validation_cache[ticker]
            if (datetime.now() - cached_data['timestamp']).total_seconds() < self.validation_cache_duration:
                return cached_data['result']

        # KRX ticker: 6자리 숫자 또는 GOLD
        if resolve_market(ticker) == "KRX":
            name = krx_service.get_name(ticker)
            if name:
                result = {
                    "ticker": ticker,
                    "valid": True,
                    "name": name,
                    "exchange": "KRX",
                    "message": "유효한 KRX 티커입니다.",
                }
            else:
                result = {
                    "ticker": ticker,
                    "valid": False,
                    "name": None,
                    "exchange": None,
                    "message": "KRX 티커를 찾을 수 없습니다.",
                }
            self.validation_cache[ticker] = {"result": result, "timestamp": datetime.now()}
            return result

        # 간단한 티커 형식 검증 (1-5 알파벳)
        if not ticker or len(ticker) > 5 or not ticker.replace('.', '').isalpha():
            result = {
                "ticker": ticker,
                "valid": False,
                "name": None,
                "exchange": None,
                "message": "올바른 티커 형식이 아닙니다."
            }
            return result

        try:
            fast = yf.Ticker(ticker).fast_info
            current_price = fast.last_price

            if current_price is not None and current_price > 0:
                # 회사명 조회 시도
                name = ""
                try:
                    info = yf.Ticker(ticker).info
                    name = info.get('shortName') or info.get('longName') or ""
                except Exception:
                    pass

                result = {
                    "ticker": ticker,
                    "valid": True,
                    "name": name,
                    "exchange": "",
                    "message": "유효한 티커입니다."
                }
            else:
                result = {
                    "ticker": ticker,
                    "valid": False,
                    "name": None,
                    "exchange": None,
                    "message": "가격 정보를 찾을 수 없습니다."
                }

            # 검증 결과 캐시 저장
            self.validation_cache[ticker] = {
                "result": result,
                "timestamp": datetime.now()
            }

            return result

        except Exception as e:
            result = {
                "ticker": ticker,
                "valid": False,
                "name": None,
                "exchange": None,
                "message": f"티커 검증 실패: {str(e)}"
            }

            self.validation_cache[ticker] = {
                "result": result,
                "timestamp": datetime.now()
            }

            return result

# 싱글톤 인스턴스
price_service = PriceService()
