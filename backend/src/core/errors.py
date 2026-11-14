"""Lỗi nghiệp vụ trả câu báo tiếng Việt. Lỗi chưa lường trước do RequestContextMiddleware xử lý."""

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

GENERIC_ERROR = "Máy chủ đang gặp sự cố, thử lại sau nhé."
INVALID_INPUT = "Thông tin gửi lên chưa đúng, kiểm tra lại nhé."


class AppError(Exception):
    """Lỗi nghiệp vụ có câu báo tiếng Việt an toàn để hiện cho người dùng."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def client_detail(message: str, error: BaseException, is_dev: bool) -> str:
    return f"{message} ({type(error).__name__}: {error})" if is_dev else message


def validation_detail(errors: list[dict]) -> str:
    """Câu tiếng Việt cho lỗi dữ liệu vào: lấy câu do validator của Hỏi Con viết, còn lại dùng câu chung."""
    for error in errors:
        if error.get("type") == "value_error":
            return str(error.get("msg", "")).removeprefix("Value error, ") or INVALID_INPUT
    return INVALID_INPUT


def install_error_handlers(app: FastAPI, is_dev: bool) -> None:
    @app.exception_handler(AppError)
    async def app_error(_: Request, error: AppError) -> JSONResponse:
        return JSONResponse({"detail": error.detail}, status_code=error.status_code)

    @app.exception_handler(RequestValidationError)
    async def invalid_input(_: Request, error: RequestValidationError) -> JSONResponse:
        # App hiện thẳng `detail` cho người dùng nên luôn là một câu; danh sách lỗi đầy đủ chỉ trả khi dev.
        body: dict = {"detail": validation_detail(list(error.errors()))}
        if is_dev:
            body["errors"] = jsonable_encoder(error.errors())
        return JSONResponse(body, status_code=422)
