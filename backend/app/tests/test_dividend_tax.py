from app.services.dividend_tax import TAX_RATES


def test_us_rate():
    assert TAX_RATES["USD"] == 0.15


def test_krw_rate():
    assert TAX_RATES["KRW"] == 0.154


