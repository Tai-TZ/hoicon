from typing import Annotated, Literal

from pydantic import AfterValidator, StringConstraints

from src.core.phone import normalize_phone

ParentTitle = Literal["mẹ", "bố", "ông", "bà"]
ChildTitle = Literal["con", "cháu"]
Role = Literal["parent", "child"]
Platform = Literal["ios", "android", "web"]

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
Id = Annotated[str, StringConstraints(pattern=r"^[a-f0-9]{32}$")]


def _phone(value: str | None) -> str | None:
    if value is None or not value.strip():
        return None
    phone = normalize_phone(value)
    if phone is None:
        raise ValueError("Số điện thoại chưa đúng, ví dụ 0912345678")
    return phone


Phone = Annotated[str | None, StringConstraints(max_length=20), AfterValidator(_phone)]
