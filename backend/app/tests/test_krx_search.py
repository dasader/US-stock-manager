"""KRX 종목명 검색 캐시 테스트.

검색마다 전체 순회하던 것을 {ticker:name} 맵 TTL 캐싱으로 바꾼 동작을 검증한다
(pykrx는 모킹).
"""
from unittest.mock import patch
from app.services.krx_service import KRXService


@patch("app.services.krx_service.stock")
def test_search_filters_and_caches(mock_stock):
    mock_stock.get_market_ticker_list.side_effect = lambda market: {
        "KOSPI": ["005930", "000660"],
        "KOSDAQ": ["035720"],
    }[market]
    names = {"005930": "삼성전자", "000660": "SK하이닉스", "035720": "카카오"}
    mock_stock.get_market_ticker_name.side_effect = lambda t: names[t]

    svc = KRXService()

    assert svc.search_by_name("삼성") == [("005930", "삼성전자")]
    assert ("035720", "카카오") in svc.search_by_name("카카오")

    # 첫 검색에서만 맵 빌드 → ticker_list는 KOSPI/KOSDAQ 2회만, 재검색 시 추가 호출 없음
    assert mock_stock.get_market_ticker_list.call_count == 2


@patch("app.services.krx_service.stock")
def test_search_respects_limit(mock_stock):
    mock_stock.get_market_ticker_list.side_effect = lambda market: (
        [f"{i:06d}" for i in range(30)] if market == "KOSPI" else []
    )
    mock_stock.get_market_ticker_name.side_effect = lambda t: f"종목{t}"

    svc = KRXService()
    res = svc.search_by_name("종목", limit=20)
    assert len(res) == 20


@patch("app.services.krx_service.stock")
def test_search_no_match_returns_empty(mock_stock):
    mock_stock.get_market_ticker_list.side_effect = lambda market: (
        ["005930"] if market == "KOSPI" else []
    )
    mock_stock.get_market_ticker_name.side_effect = lambda t: "삼성전자"

    svc = KRXService()
    assert svc.search_by_name("없는종목") == []
