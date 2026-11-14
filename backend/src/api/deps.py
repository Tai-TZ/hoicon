"""Dependency dùng chung: phiên cơ sở dữ liệu, xác thực máy, phân quyền theo vai, giới hạn lượt."""

from collections.abc import AsyncIterator
from typing import Annotated, Literal

from fastapi import Depends, HTTPException, Request
from fastapi.params import Depends as DependsParam
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from src.container import Container
from src.services import families
from src.services.families import Auth

_bearer = HTTPBearer(auto_error=False, description="Mã đăng nhập của máy, nhận khi tạo gia đình hoặc ghép máy")
TOO_FAST = "Thao tác nhanh quá, chờ một chút rồi thử lại nhé."


def get_container(request: Request) -> Container:
    return request.app.state.container


ContainerDep = Annotated[Container, Depends(get_container)]


async def get_session(container: ContainerDep) -> AsyncIterator[AsyncSession]:
    async with container.sessionmaker() as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_session)]


async def get_auth(
    session: SessionDep, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> Auth:
    unauthorized = HTTPException(
        status_code=401, detail="Máy này chưa vào gia đình nào.", headers={"WWW-Authenticate": "Bearer"}
    )
    if credentials is None or not credentials.credentials:
        raise unauthorized
    auth = await families.authenticate(session, credentials.credentials)
    if auth is None:
        raise unauthorized
    return auth


AuthDep = Annotated[Auth, Depends(get_auth)]


async def require_child(auth: AuthDep) -> Auth:
    if not auth.is_child:
        raise HTTPException(status_code=403, detail="Việc này chỉ người con làm được.")
    return auth


ChildDep = Annotated[Auth, Depends(require_child)]


def _check(container: Container, key: str, limit: int, window: float) -> None:
    retry_after = container.rate_limiter.hit(key, limit, window)
    if retry_after is not None:
        raise HTTPException(status_code=429, detail=TOO_FAST, headers={"Retry-After": str(int(retry_after))})


def limit_ip(name: str, limit: int, window_seconds: float) -> DependsParam:
    """Cho endpoint chưa đăng nhập (tạo gia đình, nhập mã ghép): chặn dò mã 6 số."""

    async def dependency(request: Request, container: ContainerDep) -> None:
        ip = request.client.host if request.client else "unknown"
        _check(container, f"{name}:ip:{ip}", limit, window_seconds)

    return Depends(dependency)


def limit_auth(
    name: str, limit: int, window_seconds: float, per: Literal["device", "family"] = "device"
) -> DependsParam:
    """Theo máy hoặc theo gia đình: chặn một máy (hay token bị lộ) đốt tài nguyên."""

    async def dependency(auth: AuthDep, container: ContainerDep) -> None:
        owner = auth.device.id if per == "device" else auth.family.id
        _check(container, f"{name}:{per}:{owner}", limit, window_seconds)

    return Depends(dependency)
