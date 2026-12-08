"""
자동 스냅샷 스케줄러 서비스
미국 주식 시장 개장일에만 스냅샷을 자동 생성합니다.
"""
import logging
from datetime import date, datetime
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.jobstores.sqlalchemy import SQLAlchemyJobStore
from apscheduler.executors.pool import ThreadPoolExecutor
from zoneinfo import ZoneInfo

from ..services.snapshot_builder import build_daily_snapshots

logger = logging.getLogger(__name__)


class SnapshotScheduler:
    """스냅샷 자동 생성 스케줄러"""
    
    def __init__(self):
        # 스케줄러 설정 (영구 볼륨 경로에 저장)
        jobstores = {
            'default': SQLAlchemyJobStore(url='sqlite:////data/scheduler.db')
        }
        executors = {
            'default': ThreadPoolExecutor(20),
        }
        job_defaults = {
            'coalesce': False,
            'max_instances': 1
        }
        
        self.scheduler = BackgroundScheduler(
            jobstores=jobstores,
            executors=executors,
            job_defaults=job_defaults,
            timezone=ZoneInfo('Asia/Seoul')  # 한국 시간대
        )
        
        self.is_running = False
        logger.info(f"스케줄러 초기화 완료: 시간대=Asia/Seoul, jobstore=sqlite:////data/scheduler.db")
    
    def start(self):
        """스케줄러 시작"""
        if not self.is_running:
            # 매일 한국시간 오전 6시에 실행 (화~토, 미국 월~금 장 마감 후)
            trigger = CronTrigger(hour=6, minute=0, day_of_week='tue-sat', timezone=ZoneInfo('Asia/Seoul'))
            self.scheduler.add_job(
                func=create_daily_snapshot_job,  # 모듈 레벨 함수 사용
                trigger=trigger,
                id='daily_snapshot',
                name='Daily Portfolio Snapshot',
                replace_existing=True
            )
            
            # 배당 자동 가져오기: 매일 07:00 KST (스냅샷 이후, 미국 장 마감 후)
            self.scheduler.add_job(
                func=import_dividends_job,
                trigger=CronTrigger(hour=7, minute=0, timezone=ZoneInfo('Asia/Seoul')),
                id='daily_dividend_import',
                name='Daily Dividend Import',
                replace_existing=True,
                misfire_grace_time=6 * 3600,  # 컨테이너가 07시에 꺼져 있었어도 6시간 안에 뜨면 실행
            )

            self.scheduler.start()
            self.is_running = True
            
            # 현재 시간 및 다음 실행 시간 로깅
            now = datetime.now(ZoneInfo('Asia/Seoul'))
            jobs = self.scheduler.get_jobs()
            next_run = jobs[0].next_run_time if jobs else None
            logger.info(f"스냅샷 스케줄러가 시작되었습니다.")
            logger.info(f"  - 현재 시간: {now.strftime('%Y-%m-%d %H:%M:%S %Z')}")
            logger.info(f"  - 스케줄: 매일 오전 6시 (화~토, 미국 월~금 장 마감 후)")
            logger.info(f"  - 다음 실행: {next_run.strftime('%Y-%m-%d %H:%M:%S %Z') if next_run else 'N/A'}")
            logger.info(f"  - 참고: 미국 공휴일에도 스냅샷 생성됨 (전날 데이터 유지)")
    
    def stop(self):
        """스케줄러 중지"""
        if self.is_running:
            self.scheduler.shutdown()
            self.is_running = False
            logger.info("스냅샷 스케줄러가 중지되었습니다.")

def create_daily_snapshot_job() -> dict:
    """일일 스냅샷 생성 (스케줄러용 모듈 레벨 함수)
    한국시간 화~토 06:00에 실행되어 미국 월~금 종가 기준 데이터를 기록합니다.

    시차 고려:
    - 미국 월요일 장 마감 → 한국 화요일 오전
    - 미국 화요일 장 마감 → 한국 수요일 오전
    - 미국 수요일 장 마감 → 한국 목요일 오전
    - 미국 목요일 장 마감 → 한국 금요일 오전
    - 미국 금요일 장 마감 → 한국 토요일 오전
    """
    import asyncio
    now_kst = datetime.now(ZoneInfo('Asia/Seoul'))
    today = date.today()

    logger.info("=" * 80)
    logger.info(f"[스냅샷 생성] 시작 - 현재 시간: {now_kst.strftime('%Y-%m-%d %H:%M:%S %Z')}")
    logger.info(f"[스냅샷 생성] 대상 날짜: {today}")

    # 요일 확인 (일요일, 월요일만 차단)
    weekday = today.weekday()
    weekday_names = ['월', '화', '수', '목', '금', '토', '일']
    logger.info(f"[스냅샷 생성] 요일 확인: {weekday_names[weekday]}요일 (weekday={weekday})")

    # 일요일(6), 월요일(0)만 차단 - 화~토(1~5) 실행
    if weekday in [6, 0]:
        day_name = '일요일' if weekday == 6 else '월요일'
        logger.info(f"[스냅샷 생성] ❌ {day_name}이므로 스냅샷 생성을 건너뜁니다")
        logger.info(f"[스냅샷 생성] (미국 월~금 장 마감 후 → 한국 화~토 오전에 스냅샷 생성)")
        return {
            "skipped": True,
            "reason": f"{day_name} (미국 시장 데이터 없음)",
            "date": today.isoformat()
        }

    logger.info(f"[스냅샷 생성] ✅ 정상 영업일 ({weekday_names[weekday]}요일), 스냅샷 생성 진행")
    logger.info(f"[스냅샷 생성] (미국 {'월화수목금'[weekday-1]}요일 장 마감 데이터 기록)")

    # 3. 스냅샷 생성
    logger.info("[스냅샷 생성] 실제 스냅샷 생성 작업 시작")
    db = None
    try:
        # 데이터베이스 세션 생성 (의존성 주입 없이 직접 생성)
        from ..database import SessionLocal
        from ..services.fx_service import fx_service
        db = SessionLocal()

        # 환율 조회 (KRW 계정 USD 환산에 필요, 스케줄러 스레드에서 asyncio.run 사용)
        try:
            fx_data = asyncio.run(fx_service.get_rate("USD", "KRW"))
            fx_rate = fx_data['rate'] if fx_data else 1350.0
        except Exception as fx_err:
            logger.warning(f"[스냅샷 생성] 환율 조회 실패, 기본값 1350 사용: {fx_err}")
            fx_rate = 1350.0
        logger.info(f"[스냅샷 생성] 적용 환율: 1 USD = {fx_rate:.2f} KRW")

        # 스냅샷 생성 (snapshot_builder 공통 로직 사용)
        result = build_daily_snapshots(db, today, fx_rate)
        created_count = result["created_count"]
        total_market_value_usd = result["total_market_value_usd"]
        total_pl_usd = result["total_pl_usd"]

        db.commit()
        
        logger.info(f"[스냅샷 생성] ✅ 완료!")
        logger.info(f"[스냅샷 생성]   - 날짜: {today}")
        logger.info(f"[스냅샷 생성]   - 생성된 스냅샷 수: {created_count}")
        logger.info(f"[스냅샷 생성]   - 총 평가액: ${total_market_value_usd:,.2f}")
        logger.info(f"[스냅샷 생성]   - 총 손익: ${total_pl_usd:,.2f}")
        logger.info("=" * 80)
        
        return {
            "success": True,
            "date": today.isoformat(),
            "created_count": created_count,
            "total_market_value_usd": total_market_value_usd,
            "total_pl_usd": total_pl_usd
        }
        
    except Exception as e:
        import traceback
        error_detail = traceback.format_exc()
        if db:
            db.rollback()
        logger.error(f"[스냅샷 생성] ❌ 실패!")
        logger.error(f"[스냅샷 생성] 에러: {e}")
        logger.error(f"[스냅샷 생성] 상세:\n{error_detail}")
        logger.info("=" * 80)
        return {
            "success": False,
            "error": str(e),
            "date": today.isoformat()
        }
    finally:
        if db:
            db.close()


def import_dividends_job() -> None:
    """활성 USD 계정 전체의 올해 배당을 yfinance에서 가져온다 (중복은 건너뜀).
    KRW 계정은 yfinance 배당/세율(미국 15%) 기준이 맞지 않아 제외.

    ponytail: 중복 판정은 (계정, 티커, 날짜, 세후금액) 일치뿐이라 자동 가져온 배당을 삭제해도
    다음 실행 때 다시 들어온다. 의도적 삭제가 필요해지면 삭제 기록(tombstone)을 남겨 건너뛰게 할 것."""
    from ..database import SessionLocal
    from .. import crud, schemas
    from ..api.dividends import import_dividends_by_year

    year = date.today().year
    db = SessionLocal()
    try:
        for account in crud.get_accounts(db, is_active=True):
            if account.base_currency != "USD":
                continue
            try:
                res = import_dividends_by_year(
                    schemas.DividendYearImportRequest(account_id=account.id, year=year), db
                )
                s = res.summary
                logger.info(f"[배당 자동] {account.name}: 신규 {s['imported_count']}, 중복 {s['skipped_count']}, 오류 {s['error_count']}")
            except Exception as e:
                db.rollback()
                logger.error(f"[배당 자동] {account.name} 실패: {e}", exc_info=True)
    finally:
        db.close()


# 전역 스케줄러 인스턴스
snapshot_scheduler = SnapshotScheduler()
