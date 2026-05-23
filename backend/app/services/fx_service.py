"""
환율 조회 서비스 (다중 API fallback 지원)
"""
import logging
import httpx
from datetime import datetime, date
from typing import Optional, Dict

logger = logging.getLogger(__name__)

# USD→KRW 환율 조회 실패 시 사용하는 기본값 (전역 단일 소스)
DEFAULT_USD_KRW = 1350.0


class FXService:
    """환율 조회 서비스 (다중 API fallback)"""
    
    def __init__(self):
        self.cache: Dict[str, Dict] = {}
        self.cache_duration = 3600  # 3600초 (1시간) 캐시
        self.client = httpx.AsyncClient(timeout=10.0)
    
    async def get_rate(self, base: str, quote: str) -> Optional[Dict]:
        """
        환율 조회 (다중 API fallback)
        Args:
            base: 기준 통화 (예: "USD")
            quote: 대상 통화 (예: "KRW")
        Returns: {"base": str, "quote": str, "rate": float, "as_of": date, "cached": bool}
        """
        cache_key = f"{base}{quote}"
        
        # 캐시 확인
        if cache_key in self.cache:
            cached_data = self.cache[cache_key]
            if (datetime.now() - cached_data['timestamp']).total_seconds() < self.cache_duration:
                return {
                    "base": base,
                    "quote": quote,
                    "rate": cached_data['rate'],
                    "as_of": cached_data['as_of'],
                    "cached": True
                }
        
        # 1. ExchangeRate-API 시도 (무료, 신뢰성 높음)
        rate = await self._fetch_from_exchangerate_api(base, quote)
        if rate:
            return self._cache_and_return(cache_key, base, quote, rate)
        
        # 2. Frankfurter API 시도 (무료, EU 중앙은행 데이터)
        rate = await self._fetch_from_frankfurter(base, quote)
        if rate:
            return self._cache_and_return(cache_key, base, quote, rate)
        
        # 모든 API 실패 시 기본값 반환
        logger.warning("All FX APIs failed for %s/%s, using default rate", base, quote)
        default_rate = DEFAULT_USD_KRW if (base == "USD" and quote == "KRW") else 1.0
        return self._cache_and_return(cache_key, base, quote, default_rate)

    async def get_usd_krw_rate(self) -> float:
        """USD→KRW 환율을 float로 반환 (실패 시 DEFAULT_USD_KRW).

        as_of가 필요 없는 호출처에서 'get_rate 후 rate 추출 + 1350.0 기본값'
        보일러플레이트를 대체한다.
        """
        data = await self.get_rate("USD", "KRW")
        return data["rate"] if data else DEFAULT_USD_KRW
    
    async def _fetch_from_exchangerate_api(self, base: str, quote: str) -> Optional[float]:
        """ExchangeRate-API에서 환율 조회"""
        try:
            url = f"https://api.exchangerate-api.com/v4/latest/{base}"
            response = await self.client.get(url)
            
            if response.status_code == 200:
                data = response.json()
                if 'rates' in data and quote in data['rates']:
                    rate = float(data['rates'][quote])
                    logger.info("FX rate fetched from ExchangeRate-API: %s/%s = %.2f", base, quote, rate)
                    return rate
        except Exception as e:
            logger.warning("ExchangeRate-API error: %s", e)
        return None
    
    async def _fetch_from_frankfurter(self, base: str, quote: str) -> Optional[float]:
        """Frankfurter API에서 환율 조회 (EU 중앙은행 데이터)"""
        try:
            # Frankfurter는 EUR 기준이므로 변환 필요
            url = f"https://api.frankfurter.app/latest?from={base}&to={quote}"
            response = await self.client.get(url)
            
            if response.status_code == 200:
                data = response.json()
                if 'rates' in data and quote in data['rates']:
                    rate = float(data['rates'][quote])
                    logger.info("FX rate fetched from Frankfurter: %s/%s = %.2f", base, quote, rate)
                    return rate
        except Exception as e:
            logger.warning("Frankfurter API error: %s", e)
        return None
    
    def _cache_and_return(self, cache_key: str, base: str, quote: str, rate: float) -> Dict:
        """환율을 캐시하고 결과 반환"""
        result = {
            "base": base,
            "quote": quote,
            "rate": rate,
            "as_of": date.today(),
            "cached": False
        }
        
        self.cache[cache_key] = {
            "rate": rate,
            "as_of": date.today(),
            "timestamp": datetime.now()
        }
        
        return result
    
    def clear_cache(self, cache_key: Optional[str] = None):
        """캐시 초기화"""
        if cache_key:
            self.cache.pop(cache_key, None)
        else:
            self.cache.clear()


# 싱글톤 인스턴스
fx_service = FXService()