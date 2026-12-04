"""
배당금 조회 서비스 (yfinance 활용)
"""
import logging
from datetime import date, datetime, timedelta
from typing import Optional, List, Dict
import pandas as pd
import yfinance as yf
from ..core.exceptions import ExternalServiceError

logger = logging.getLogger(__name__)


class DividendService:
    """yfinance를 활용한 배당금 조회 서비스"""

    def get_dividend_history(
        self,
        ticker: str,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None
    ) -> List[Dict]:
        """
        yfinance로 배당금 이력 조회
        
        Args:
            ticker: 티커 심볼
            start_date: 시작 날짜 (기본값: 1년 전)
            end_date: 종료 날짜 (기본값: 오늘)
        
        Returns:
            배당금 목록 [{'date': date, 'amount': float}, ...]
        """
        ticker = ticker.upper()
        
        # 기본값 설정
        if end_date is None:
            end_date = date.today()
        if start_date is None:
            start_date = end_date - timedelta(days=365)
        
        try:
            logger.info(f"[DIVIDEND] yfinance로 {ticker} 배당 이력 조회 시작 ({start_date} ~ {end_date})")
            
            # yfinance 티커 객체 생성
            stock = yf.Ticker(ticker)
            
            # 배당금 이력 조회 (타임아웃 설정)
            try:
                dividends = stock.dividends
            except Exception as e:
                logger.error(f"[DIVIDEND] {ticker} yfinance API 호출 실패: {e}")
                raise ExternalServiceError(f"yfinance API 호출 실패: {str(e)}")

            # yfinance 버전에 따라 dividends가 단일 'Dividends' 컬럼 DataFrame으로
            # 반환될 수 있음 → Series로 정규화 (아니면 items()가 컬럼명을 순회해
            # 'Invalid isoformat string: Dividends' 파싱 오류 발생).
            if isinstance(dividends, pd.DataFrame):
                if dividends.empty:
                    return []
                col = 'Dividends' if 'Dividends' in dividends.columns else dividends.columns[0]
                dividends = dividends[col]

            if dividends is None:
                logger.warning(f"[DIVIDEND] {ticker}: 배당 데이터가 None입니다 (티커 정보 없을 수 있음)")
                return []
            
            if len(dividends) == 0:
                logger.info(f"[DIVIDEND] {ticker}: 배당 이력 없음")
                return []
            
            # 날짜 범위 필터링 및 변환
            result = []
            for div_date, amount in dividends.items():
                try:
                    # pandas Timestamp를 datetime으로 변환
                    if hasattr(div_date, 'date'):
                        div_date_obj = div_date.date()
                    elif hasattr(div_date, 'to_pydatetime'):
                        div_date_obj = div_date.to_pydatetime().date()
                    else:
                        div_date_obj = datetime.fromisoformat(str(div_date)).date()
                    
                    # 날짜 범위 확인
                    if start_date <= div_date_obj <= end_date:
                        result.append({
                            'date': div_date_obj,
                            'amount': float(amount)
                        })
                except Exception as e:
                    logger.warning(f"[DIVIDEND] {ticker} 배당 데이터 파싱 실패 ({div_date}): {e}")
                    continue
            
            logger.info(f"[DIVIDEND] {ticker}: {len(result)}개 배당 이력 조회 완료")
            return sorted(result, key=lambda x: x['date'], reverse=True)
        
        except ExternalServiceError:
            # 이미 ExternalServiceError면 그대로 전파
            raise
        except Exception as e:
            logger.error(f"[DIVIDEND] {ticker} 배당 이력 조회 실패: {e}", exc_info=True)
            raise ExternalServiceError(f"배당금 정보를 가져올 수 없습니다: {str(e)}")

# 전역 서비스 인스턴스
dividend_service = DividendService()

