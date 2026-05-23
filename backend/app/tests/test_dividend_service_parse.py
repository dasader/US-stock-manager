"""dividend_service 배당 이력 파싱 테스트.

yfinance가 stock.dividends를 (Series가 아닌) 'Dividends' 컬럼 DataFrame으로
반환하는 버전에서 파싱이 실패하던 버그('Invalid isoformat string: Dividends')를
정규화로 수정한 동작을 검증한다 (yfinance는 모킹).
"""
from datetime import date
from unittest.mock import patch, MagicMock

import pandas as pd

from app.services.dividend_service import DividendService


@patch("app.services.dividend_service.yf")
def test_dividends_dataframe_is_parsed(mock_yf):
    idx = pd.DatetimeIndex([pd.Timestamp("2024-02-15"), pd.Timestamp("2024-05-15")])
    df = pd.DataFrame({"Dividends": [0.24, 0.25]}, index=idx)
    mock_yf.Ticker.return_value = MagicMock(dividends=df)

    res = DividendService().get_dividend_history("AAPL", date(2024, 1, 1), date(2024, 12, 31))

    assert len(res) == 2
    assert sorted(r["amount"] for r in res) == [0.24, 0.25]
    assert all(isinstance(r["date"], date) for r in res)


@patch("app.services.dividend_service.yf")
def test_dividends_series_still_works(mock_yf):
    idx = pd.DatetimeIndex([pd.Timestamp("2024-03-01")])
    ser = pd.Series([0.5], index=idx, name="Dividends")
    mock_yf.Ticker.return_value = MagicMock(dividends=ser)

    res = DividendService().get_dividend_history("AAPL", date(2024, 1, 1), date(2024, 12, 31))

    assert len(res) == 1 and res[0]["amount"] == 0.5


@patch("app.services.dividend_service.yf")
def test_dividends_filtered_by_date_range(mock_yf):
    idx = pd.DatetimeIndex([pd.Timestamp("2023-06-01"), pd.Timestamp("2024-06-01")])
    df = pd.DataFrame({"Dividends": [0.2, 0.3]}, index=idx)
    mock_yf.Ticker.return_value = MagicMock(dividends=df)

    res = DividendService().get_dividend_history("AAPL", date(2024, 1, 1), date(2024, 12, 31))

    assert len(res) == 1 and res[0]["amount"] == 0.3  # 2024 건만


@patch("app.services.dividend_service.yf")
def test_dividends_empty_dataframe(mock_yf):
    mock_yf.Ticker.return_value = MagicMock(dividends=pd.DataFrame())
    assert DividendService().get_dividend_history("AAPL") == []
