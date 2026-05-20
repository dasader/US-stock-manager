"""배당 요약/티커집계 USD 정규화 회귀 테스트.

Dividend.amount_usd는 KRW 계정에서 KRW native 금액을 저장하므로
요약 집계 시 fx_rate로 USD 환산되어야 한다 (단순 SUM 금지 — 과거 버그).
"""
from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app import models, crud

FX = 1350.0


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def seeded(db):
    """USD 계정(150 USD) + KRW 계정(202,500 KRW = 150 USD @1350)."""
    usd = models.Account(name="USD acc", base_currency="USD")
    krw = models.Account(name="KRW acc", base_currency="KRW")
    db.add_all([usd, krw])
    db.commit()
    db.add_all([
        models.Dividend(account_id=usd.id, ticker="AAPL", amount_usd=100.0, dividend_date=date(2026, 1, 10), is_auto_imported=True),
        models.Dividend(account_id=usd.id, ticker="MSFT", amount_usd=50.0, dividend_date=date(2026, 2, 10), is_auto_imported=True),
        models.Dividend(account_id=krw.id, ticker="005930", amount_usd=135000.0, dividend_date=date(2026, 1, 15), is_auto_imported=True),
        models.Dividend(account_id=krw.id, ticker="000660", amount_usd=67500.0, dividend_date=date(2026, 3, 15), is_auto_imported=True),
    ])
    db.commit()
    return {"db": db, "usd": usd, "krw": krw}


def test_summary_normalizes_krw_to_usd(seeded):
    # 버그(단순 SUM)였다면 150 + 202500 = 202650 이 나온다
    s = crud.get_dividend_summary(seeded["db"], None, None, FX)
    assert s["total_dividends_usd"] == pytest.approx(300.0)
    assert s["dividend_count"] == 4
    assert s["tickers_with_dividends"] == 4


def test_summary_krw_account_only(seeded):
    s = crud.get_dividend_summary(seeded["db"], seeded["krw"].id, None, FX)
    assert s["total_dividends_usd"] == pytest.approx(150.0)
    assert s["dividend_count"] == 2


def test_summary_usd_account_unchanged(seeded):
    s = crud.get_dividend_summary(seeded["db"], seeded["usd"].id, None, FX)
    assert s["total_dividends_usd"] == pytest.approx(150.0)


def test_summary_year_filter(seeded):
    assert crud.get_dividend_summary(seeded["db"], None, 2026, FX)["total_dividends_usd"] == pytest.approx(300.0)
    empty = crud.get_dividend_summary(seeded["db"], None, 2025, FX)
    assert empty["total_dividends_usd"] == 0
    assert empty["dividend_count"] == 0


def test_by_ticker_normalizes_and_sorts(seeded):
    bt = crud.get_dividends_by_ticker(seeded["db"], None, None, FX)
    m = {r["ticker"]: r["total_amount_usd"] for r in bt}
    assert m["005930"] == pytest.approx(100.0)
    assert m["000660"] == pytest.approx(50.0)
    assert m["AAPL"] == pytest.approx(100.0)
    assert m["MSFT"] == pytest.approx(50.0)
    amounts = [r["total_amount_usd"] for r in bt]
    assert amounts == sorted(amounts, reverse=True)
