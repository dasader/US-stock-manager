"""
백그라운드 주가 조회 서비스
"""
import logging
from datetime import datetime
from typing import Dict
import threading
import time
from ..database import get_db
from .. import crud
from .position_engine import PositionEngine
from .price_service import price_service
from .market_resolver import resolve_market
from .market_hours import is_krx_open, is_us_extended

logger = logging.getLogger(__name__)


class BackgroundPriceService:
    """백그라운드에서 주가를 미리 로딩하는 서비스"""
    
    def __init__(self):
        self.is_running = False
        self.loading_status: Dict[str, Dict] = {}
        self.price_cache: Dict[str, Dict] = {}
        self.last_update = None
        self.check_interval = 30    # 워커 루프 체크 주기(초)
        self.open_interval = 60     # 시장 개장 중 갱신 주기 (US는 일괄 quote 1회라 요청 수 무관)
        self.closed_interval = 3600 # 시장 외 갱신 주기
        self.fallback_interval = 300  # 일괄 quote 실패(개별 조회) 시 US 최소 갱신 주기
        self._last_ticker_update: Dict[str, float] = {}
        self._lock = threading.Lock()
    
    def start_background_loading(self):
        """백그라운드 로딩 시작"""
        if self.is_running:
            return

        self.is_running = True
        thread = threading.Thread(target=self._background_worker, daemon=True)
        thread.start()
        logger.info("Background price loading started")
    
    def stop_background_loading(self):
        """백그라운드 로딩 중지"""
        self.is_running = False
        logger.info("Background price loading stopped")
    
    def _interval_for(self, ticker: str) -> int:
        """티커의 시장 상태에 따른 갱신 주기(초) 반환"""
        market = resolve_market(ticker)
        if market == "KRX":
            return self.open_interval if is_krx_open() else self.closed_interval
        # 장외 시세도 같은 일괄 요청에 실려 오므로 프리~애프터 전체를 개장 주기로 갱신
        interval = self.open_interval if is_us_extended() else self.closed_interval
        # 일괄 quote 실패 중엔 종목별 개별 요청이 나가므로 간격을 늘려 rate limit을 피한다.
        # 다음 갱신 때 일괄 조회를 먼저 다시 시도하므로 복구되면 자동으로 원래 간격으로 돌아온다.
        if price_service.batch_error:
            interval = max(interval, self.fallback_interval)
        return interval

    def _should_update(self, ticker: str) -> bool:
        """티커를 지금 갱신해야 하는지 여부 반환"""
        import time as _t
        last = self._last_ticker_update.get(ticker, 0.0)
        return (_t.time() - last) >= self._interval_for(ticker)

    def _background_worker(self):
        """백그라운드 워커 스레드"""
        while self.is_running:
            try:
                self._load_all_prices()
                time.sleep(self.check_interval)
            except Exception as e:
                logger.error("Background price loading error: %s", e)
                time.sleep(60)  # 에러 시 1분 대기
    
    def _load_all_prices(self):
        """모든 포지션의 주가를 백그라운드에서 로딩"""
        try:
            # 데이터베이스에서 거래 데이터 조회
            db = next(get_db())
            trades = crud.get_all_trades_for_calculation(db)
            
            # 포지션 엔진으로 계산
            engine = PositionEngine()
            engine.process_trades(trades)
            
            # 활성 포지션 목록 가져오기
            positions = engine.get_all_positions(include_closed=False)
            # 중복 제거: set을 사용하여 고유한 티커만 추출
            active_tickers = list(set([p['ticker'] for p in positions if p['shares'] > 0]))
            
            if not active_tickers:
                return

            logger.debug("Background loading prices for %d unique tickers: %s", len(active_tickers), ', '.join(active_tickers))
            
            # 시장별 갱신 필요 여부로 필터
            tickers_to_update = [t for t in active_tickers if self._should_update(t)]
            if not tickers_to_update:
                with self._lock:
                    self.loading_status['current_ticker'] = None
                    self.loading_status['total'] = 0
                    self.loading_status['completed'] = 0
                return

            with self._lock:
                self.loading_status['total'] = len(tickers_to_update)
                self.loading_status['completed'] = 0

            logger.debug("[BG] 갱신 대상 %d/%d 종목", len(tickers_to_update), len(active_tickers))

            # 로딩 상태 초기화
            with self._lock:
                self.loading_status = {
                    'total': len(tickers_to_update),
                    'completed': 0,
                    'failed': 0,
                    'current_ticker': None,
                    'start_time': datetime.now(),
                    'estimated_completion': None
                }

            # US는 Yahoo quote 1회로 일괄, KRX/누락분은 개별 조회 (force: 5분 캐시 우회).
            # 가격 캐시 쓰기는 이 워커 스레드에서만 수행되어 경쟁이 없다.
            prices = price_service.get_multiple_prices(tickers_to_update, force=True)
            now = time.time()
            for ticker in tickers_to_update:
                price_data = prices.get(ticker)
                if price_data:
                    self.price_cache[ticker] = price_data
                    self._last_ticker_update[ticker] = now
                else:
                    with self._lock:
                        self.loading_status['failed'] += 1
            with self._lock:
                self.loading_status['completed'] = len(tickers_to_update)
            
            # 완료 상태 업데이트
            with self._lock:
                self.loading_status['current_ticker'] = None
                self.loading_status['estimated_completion'] = datetime.now()
                self.last_update = datetime.now()

            logger.info("Background price loading completed: %d/%d", self.loading_status['completed'], self.loading_status['total'])
            
        except Exception as e:
            logger.error("Error in background price loading: %s", e)
    
    def get_loading_status(self) -> Dict:
        """현재 로딩 상태 반환"""
        with self._lock:
            status = self.loading_status.copy()
            status['batch_quote_error'] = price_service.batch_error
            
            # 진행률 계산
            if status.get('total', 0) > 0:
                status['progress_percent'] = (status['completed'] / status['total']) * 100
                
                # 예상 완료 시간 계산
                if status['completed'] > 0 and status.get('start_time'):
                    elapsed = (datetime.now() - status['start_time']).total_seconds()
                    avg_time_per_ticker = elapsed / status['completed']
                    remaining = status['total'] - status['completed']
                    estimated_remaining_seconds = remaining * avg_time_per_ticker
                    status['estimated_remaining_seconds'] = int(estimated_remaining_seconds)
            
            return status

    def get_all_cached_prices(self) -> Dict[str, Dict]:
        """모든 캐시된 가격 정보 반환"""
        with self._lock:
            return self.price_cache.copy()

    def force_refresh(self):
        """강제로 가격 새로고침 시작"""
        if self.is_running:
            thread = threading.Thread(target=self._load_all_prices, daemon=True)
            thread.start()


# 싱글톤 인스턴스
background_price_service = BackgroundPriceService()

