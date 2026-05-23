"""일일 스냅샷 생성 공통 로직.

snapshots API 엔드포인트(`POST /api/snapshots/create`)와 스케줄러 잡
(`scheduler_service.create_daily_snapshot_job`)이 공유한다. 과거에는 두 곳에
~110줄씩 거의 동일한 로직이 복제되어 미세하게 분기될 위험이 있었다.
"""
import logging
from collections import defaultdict
from datetime import date
from typing import List

from sqlalchemy.orm import Session

from .. import crud, schemas
from .position_engine import PositionEngine
from .price_aggregator import price_aggregator

logger = logging.getLogger(__name__)


def group_trades_by_account(all_trades: List[dict]) -> dict:
    """전체 거래를 account_id별 리스트로 그룹핑 (계정별 재조회 N+1 제거)."""
    grouped = defaultdict(list)
    for t in all_trades:
        grouped[t['account_id']].append(t)
    return grouped


def _create_position_snapshots(db: Session, snapshot_date: date, account_id, positions: list, price_data: dict) -> int:
    """보유 중(shares>0, 가격 있음)인 포지션별 스냅샷을 생성하고 생성 개수를 반환."""
    count = 0
    for position in positions:
        if position['shares'] > 0:
            ticker = position['ticker']
            price = price_data.get(ticker, {}).get('price_usd')
            if price:
                crud.create_snapshot(db, schemas.DailySnapshotCreate(
                    snapshot_date=snapshot_date,
                    account_id=account_id,
                    ticker=ticker,
                    shares=position['shares'],
                    avg_cost_usd=position['avg_cost_usd'],
                    market_price_usd=price,
                    market_value_usd=position['shares'] * price,
                    unrealized_pl_usd=position.get('unrealized_pl_usd'),
                    unrealized_pl_percent=position.get('unrealized_pl_percent'),
                ))
                count += 1
    return count


def build_daily_snapshots(db: Session, snapshot_date: date, fx_rate: float) -> dict:
    """해당 날짜의 기존 스냅샷을 삭제하고 전체/계정/포지션 스냅샷을 새로 생성.

    Returns: {"created_count", "total_market_value_usd", "total_pl_usd"}.
    통화 인식 집계(KRW 계정 native→USD 환산) + 거래 그룹핑으로 계정별 N+1 제거.
    """
    crud.delete_snapshots_by_date(db, snapshot_date)
    created_count = 0

    # 계정 맵 로드 (통화 판별용)
    all_accounts = crud.get_accounts(db)
    accounts_map = {a.id: a for a in all_accounts}

    # 전체 계정 스냅샷
    all_trades = crud.get_all_trades_for_calculation(db)
    engine_all = PositionEngine()
    engine_all.process_trades(all_trades)
    positions_all = engine_all.get_all_positions(include_closed=False)

    price_data = price_aggregator.get_prices_for_positions(positions_all)
    mc_metrics = price_aggregator.calculate_position_metrics_multicurrency(
        positions_all, price_data, accounts_map, fx_rate, "USD"
    )
    total_market_value_usd = (
        mc_metrics["native_usd_market_value"]
        + mc_metrics["native_krw_market_value"] / fx_rate
    )
    total_unrealized_pl_usd = (
        mc_metrics["native_usd_unrealized_pl"]
        + mc_metrics["native_krw_unrealized_pl"] / fx_rate
    )
    total_realized_pl_usd = crud.aggregate_realized_pl_usd(engine_all.positions.values(), accounts_map, fx_rate)
    total_pl_usd = total_unrealized_pl_usd + total_realized_pl_usd

    crud.create_snapshot(db, schemas.DailySnapshotCreate(
        snapshot_date=snapshot_date,
        account_id=None,
        ticker=None,
        total_market_value_usd=total_market_value_usd,
        total_unrealized_pl_usd=total_unrealized_pl_usd,
        total_realized_pl_usd=total_realized_pl_usd,
        total_pl_usd=total_pl_usd,
    ))
    created_count += 1
    created_count += _create_position_snapshots(db, snapshot_date, None, positions_all, price_data)

    # 계정별 스냅샷 — all_trades 그룹핑으로 계정별 재조회 N+1 제거
    trades_by_account = group_trades_by_account(all_trades)
    for account in crud.get_accounts(db, is_active=True):
        account_trades = trades_by_account.get(account.id, [])
        engine_account = PositionEngine()
        engine_account.process_trades(account_trades)
        positions_account = engine_account.get_all_positions(include_closed=False)

        price_data_account = price_aggregator.get_prices_for_positions(positions_account)
        mc_account = price_aggregator.calculate_position_metrics_multicurrency(
            positions_account, price_data_account, accounts_map, fx_rate, "USD"
        )
        account_market_value = (
            mc_account["native_usd_market_value"]
            + mc_account["native_krw_market_value"] / fx_rate
        )
        account_unrealized_pl = (
            mc_account["native_usd_unrealized_pl"]
            + mc_account["native_krw_unrealized_pl"] / fx_rate
        )
        account_base_cur = getattr(account, 'base_currency', 'USD') or 'USD'
        account_realized_pl = crud.native_to_usd(engine_account.get_total_realized_pl(), account_base_cur, fx_rate)
        account_total_pl = account_unrealized_pl + account_realized_pl

        crud.create_snapshot(db, schemas.DailySnapshotCreate(
            snapshot_date=snapshot_date,
            account_id=account.id,
            ticker=None,
            total_market_value_usd=account_market_value,
            total_unrealized_pl_usd=account_unrealized_pl,
            total_realized_pl_usd=account_realized_pl,
            total_pl_usd=account_total_pl,
        ))
        created_count += 1
        created_count += _create_position_snapshots(db, snapshot_date, account.id, positions_account, price_data_account)

    return {
        "created_count": created_count,
        "total_market_value_usd": total_market_value_usd,
        "total_pl_usd": total_pl_usd,
    }
