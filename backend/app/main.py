"""
FastAPI 메인 애플리케이션
"""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import os
import logging
import sys
from pathlib import Path

# .env 로딩 (로컬 개발 시 필수; Docker는 env_file로 주입)
try:
    from dotenv import load_dotenv
    _env_path = Path(__file__).resolve().parents[2] / ".env"
    if _env_path.exists():
        load_dotenv(_env_path)
except ImportError:
    pass

# 로깅 설정
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.StreamHandler(sys.stdout)
    ]
)

logger = logging.getLogger(__name__)

from .database import init_db, engine
from .migrations import ensure_base_currency_column, add_composite_indexes
from .api import trades, positions, prices, fx, dashboard, health, background, cash, accounts, snapshots, dividends, analysis, backup, splits, market, krx as krx_api
from .services.background_price_service import background_price_service
from .services.scheduler_service import snapshot_scheduler
from .core.exceptions import (
    StockManagerException,
    ValidationError,
    NotFoundError,
    BusinessLogicError,
    ExternalServiceError,
)

# 데이터베이스 초기화
init_db()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """앱 라이프사이클 관리 (FastAPI 최신 방식)"""
    # 시작 시
    logger.info("=" * 80)
    logger.info("애플리케이션 시작 중...")
    logger.info(f"시간대: {os.getenv('TZ', 'Not set')}")
    
    import datetime
    import pytz
    now_utc = datetime.datetime.now(datetime.timezone.utc)
    now_kst = datetime.datetime.now(pytz.timezone('Asia/Seoul'))
    logger.info(f"현재 시간 (UTC): {now_utc.strftime('%Y-%m-%d %H:%M:%S %Z')}")
    logger.info(f"현재 시간 (KST): {now_kst.strftime('%Y-%m-%d %H:%M:%S %Z')}")
    
    logger.info("DB 마이그레이션 실행 중...")
    ensure_base_currency_column(engine)
    add_composite_indexes(engine)
    logger.info("DB 마이그레이션 완료")

    logger.info("백그라운드 가격 서비스 시작 중...")
    background_price_service.start_background_loading()
    
    logger.info("스냅샷 스케줄러 시작 중...")
    snapshot_scheduler.start()
    
    logger.info("애플리케이션 시작 완료!")
    logger.info("=" * 80)
    
    yield
    
    # 종료 시
    logger.info("애플리케이션 종료 중...")
    background_price_service.stop_background_loading()
    snapshot_scheduler.stop()
    # import 시점에 생성된 httpx AsyncClient 정리 (커넥션 풀 누수 방지)
    from .services.fx_service import fx_service
    from .services.fear_greed_service import fear_greed_service
    for _svc in (fx_service, fear_greed_service):
        try:
            await _svc.client.aclose()
        except Exception as e:
            logger.warning("HTTP 클라이언트 종료 실패: %s", e)
    logger.info("애플리케이션 종료 완료")


app = FastAPI(
    title="미국 주식 자산관리 API",
    description="미국 주식 거래 및 포지션 관리를 위한 REST API",
    version="1.1.0",
    lifespan=lifespan
)


# 도메인 예외 → HTTP 상태/JSON 매핑 (core/exceptions 예외 계층 활성화).
# 이전에는 핸들러가 없어 raise된 ExternalServiceError 등이 raw 500으로 노출됐다.
_DOMAIN_EXCEPTION_STATUS = [
    (ValidationError, 400),
    (NotFoundError, 404),
    (BusinessLogicError, 422),
    (ExternalServiceError, 503),
]


@app.exception_handler(StockManagerException)
async def stock_manager_exception_handler(request: Request, exc: StockManagerException):
    """StockManagerException 계층을 적절한 HTTP 응답으로 변환.

    detail 형식은 create_http_exception과 동일한 {message, error_code}로 맞춰
    프론트엔드 ApiError 정규화와 일관성을 유지한다.
    """
    status_code = next(
        (code for cls, code in _DOMAIN_EXCEPTION_STATUS if isinstance(exc, cls)), 500
    )
    logger.warning("[DOMAIN-EXC] %s (%s): %s", type(exc).__name__, status_code, exc.message)
    return JSONResponse(
        status_code=status_code,
        content={"detail": {"message": exc.message, "error_code": exc.error_code}},
    )

# CORS 설정
# docker-compose.yml의 CORS_ORIGINS 환경변수에서 값을 읽음
# 형식: "http://localhost:5173,http://localhost:3000,https://mem.photos"
origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
# 공백 제거 (환경변수 파싱 시 공백이 포함될 수 있음)
origins = [origin.strip() for origin in origins]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 라우터 등록
app.include_router(accounts.router)
app.include_router(trades.router)
app.include_router(positions.router)
app.include_router(prices.router)
app.include_router(fx.router)
app.include_router(dashboard.router)
app.include_router(health.router)
app.include_router(background.router)
app.include_router(cash.router)
app.include_router(snapshots.router)
app.include_router(dividends.router)
app.include_router(analysis.router)
app.include_router(backup.router)
app.include_router(splits.router)
app.include_router(market.router)
app.include_router(krx_api.router)


@app.get("/")
def root():
    """루트 엔드포인트"""
    return {
        "message": "미국 주식 자산관리 API",
        "version": "1.0.0",
        "docs": "/docs"
    }


@app.get("/health")
def health_check():
    """헬스 체크"""
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

