from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from sqlalchemy.pool import NullPool, QueuePool
import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./stock_manager.db")

# SQLite와 다른 DB에 따른 설정 분기
if "sqlite" in DATABASE_URL:
    # SQLite 설정
    connect_args = {
        "check_same_thread": False,
        "timeout": 30,
    }
    # SQLite는 NullPool 사용 (각 요청마다 연결 생성/해제)
    # WAL 모드에서도 동시성 문제를 피하기 위해 권장됨
    engine = create_engine(
        DATABASE_URL,
        connect_args=connect_args,
        poolclass=NullPool,
        echo=False,
    )
else:
    # PostgreSQL 등 다른 DB 설정
    engine = create_engine(
        DATABASE_URL,
        pool_size=5,
        max_overflow=10,
        pool_pre_ping=True,
        echo=False,
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


# SQLite 최적화 PRAGMA — 모듈 로드 시 1회 등록.
# create_all 연결을 포함한 모든 연결에 적용되며, init_db 재호출 시에도 중복 등록되지 않는다.
if "sqlite" in DATABASE_URL:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_conn, connection_record):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")        # WAL 모드 (동시성 개선)
        cursor.execute("PRAGMA synchronous=NORMAL")      # 동기화 모드 최적화
        cursor.execute("PRAGMA cache_size=-10000")       # 캐시 10MB
        cursor.execute("PRAGMA foreign_keys=ON")         # 외래 키 제약 활성화
        cursor.execute("PRAGMA temp_store=MEMORY")       # 임시 파일 메모리 저장
        cursor.close()


class Base(DeclarativeBase):
    """SQLAlchemy 2.0 스타일 Base 클래스"""
    pass


def get_db():
    """데이터베이스 세션 의존성"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """데이터베이스 초기화 (테이블 생성). PRAGMA 리스너는 모듈 로드 시 등록됨."""
    Base.metadata.create_all(bind=engine)

