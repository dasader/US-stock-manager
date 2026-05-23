"""전역 도메인 예외 핸들러 테스트.

core/exceptions의 예외 계층이 main.py 핸들러를 통해 올바른 HTTP 상태/JSON으로
변환되는지 검증한다 (이전에는 핸들러가 없어 raw 500으로 노출됐음).
"""
import json
import asyncio

from app.main import stock_manager_exception_handler
from app.core.exceptions import (
    StockManagerException,
    ValidationError,
    NotFoundError,
    BusinessLogicError,
    ExternalServiceError,
)


def _handle(exc):
    resp = asyncio.run(stock_manager_exception_handler(None, exc))
    return resp.status_code, json.loads(resp.body)


def test_handler_maps_each_subclass_to_status():
    assert _handle(ValidationError("bad"))[0] == 400
    assert _handle(NotFoundError("nf"))[0] == 404
    assert _handle(BusinessLogicError("biz"))[0] == 422
    assert _handle(ExternalServiceError("ext"))[0] == 503
    # 기본 클래스(매핑에 없음) → 500
    assert _handle(StockManagerException("base"))[0] == 500


def test_handler_body_shape_matches_create_http_exception():
    status, body = _handle(ValidationError("메시지", "MY_CODE"))
    assert status == 400
    assert body == {"detail": {"message": "메시지", "error_code": "MY_CODE"}}


def test_handler_error_code_defaults_to_none():
    _, body = _handle(ExternalServiceError("서비스 오류"))
    assert body["detail"]["message"] == "서비스 오류"
    assert body["detail"]["error_code"] is None
