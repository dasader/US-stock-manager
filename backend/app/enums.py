"""도메인 stringly-typed 값의 단일 소스 (str 기반 Enum).

StrEnum이므로 str과 동등 비교·f-string·JSON 직렬화 시 값 문자열("BUY" 등)로 동작한다.
DB 컬럼은 String을 유지하며(마이그레이션 불필요), 저장 시 StrEnum이 문자열로 기록되고
조회 시 plain str로 읽힌다. Pydantic 스키마에서 타입으로 사용해 허용값을 한곳에서 정의한다.
"""
from enum import StrEnum


class Currency(StrEnum):
    USD = "USD"
    KRW = "KRW"


class Side(StrEnum):
    BUY = "BUY"
    SELL = "SELL"


class TransactionType(StrEnum):
    DEPOSIT = "DEPOSIT"
    WITHDRAW = "WITHDRAW"
    BUY = "BUY"
    SELL = "SELL"
    DIVIDEND = "DIVIDEND"


class SplitType(StrEnum):
    SPLIT = "SPLIT"
    REVERSE_SPLIT = "REVERSE_SPLIT"
