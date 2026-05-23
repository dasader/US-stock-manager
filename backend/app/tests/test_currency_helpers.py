"""crud 통화 환산 헬퍼 단위 테스트.

dashboard / snapshots / scheduler에서 중복되던 환산 로직을 통합한 헬퍼의
동작을 고정한다 (해당 엔드포인트엔 별도 테스트가 없으므로 회귀 방지용).
"""
from types import SimpleNamespace
from app import crud


def test_native_to_usd():
    # USD 계정은 그대로
    assert crud.native_to_usd(100.0, 'USD', 1300.0) == 100.0
    # KRW 계정은 fx로 나눠 USD 환산
    assert crud.native_to_usd(130000.0, 'KRW', 1300.0) == 100.0
    # fx_rate<=0이면 환산하지 않고 원금 반환 (방어적)
    assert crud.native_to_usd(130000.0, 'KRW', 0.0) == 130000.0


def test_to_usd_krw_pair():
    # USD native → (usd, krw)
    assert crud.to_usd_krw_pair(100.0, 'USD', 1300.0) == (100.0, 130000.0)
    # KRW native → (usd, krw)
    assert crud.to_usd_krw_pair(130000.0, 'KRW', 1300.0) == (100.0, 130000.0)
    # fx_rate<=0이면 rate=1.0로 폴백
    assert crud.to_usd_krw_pair(100.0, 'USD', 0.0) == (100.0, 100.0)


def test_aggregate_realized_pl_usd():
    accounts_map = {
        1: SimpleNamespace(base_currency='USD'),
        2: SimpleNamespace(base_currency='KRW'),
    }
    positions = [
        SimpleNamespace(realized_pl=50.0, account_id=1),      # USD: 50
        SimpleNamespace(realized_pl=130000.0, account_id=2),  # KRW: 100
        SimpleNamespace(realized_pl=10.0, account_id=999),    # 미지의 계정 → USD 취급: 10
    ]
    result = crud.aggregate_realized_pl_usd(positions, accounts_map, 1300.0)
    assert result == 50.0 + 100.0 + 10.0


def test_aggregate_realized_pl_usd_empty():
    assert crud.aggregate_realized_pl_usd([], {}, 1300.0) == 0


def test_shares_held_at():
    from datetime import date as _date
    trades = [
        {"id": 1, "account_id": 1, "ticker": "AAPL", "side": "BUY", "shares": 10, "price_usd": 100, "trade_date": _date(2024, 1, 1)},
        {"id": 2, "account_id": 1, "ticker": "AAPL", "side": "SELL", "shares": 4, "price_usd": 120, "trade_date": _date(2024, 3, 1)},
        {"id": 3, "account_id": 1, "ticker": "MSFT", "side": "BUY", "shares": 5, "price_usd": 200, "trade_date": _date(2024, 1, 1)},
    ]
    # 매도 전: AAPL 10주
    assert crud.shares_held_at(trades, "AAPL", _date(2024, 2, 1)) == 10
    # 매도 후: AAPL 6주 (10-4)
    assert crud.shares_held_at(trades, "AAPL", _date(2024, 4, 1)) == 6
    # 보유 이력 없는 종목 → 0
    assert crud.shares_held_at(trades, "GOOG", _date(2024, 4, 1)) == 0.0
    # 최초 매수 이전 시점 → 0
    assert crud.shares_held_at(trades, "AAPL", _date(2023, 1, 1)) == 0.0
