from dataclasses import dataclass


def cap(word: str) -> str:
    return word[:1].upper() + word[1:]


PARENT_TITLES = ("mẹ", "bố", "ông", "bà")


def together(titles: list[str]) -> str:
    """Gọi chung nhiều người: "bố mẹ", "ông bà"; mọi người cùng cách gọi thì giữ nguyên."""
    distinct = list(dict.fromkeys(titles))
    if set(distinct) == {"bố", "mẹ"}:
        return "bố mẹ"
    if set(distinct) == {"ông", "bà"}:
        return "ông bà"
    return " và ".join(distinct)


def title_in_name(name: str) -> str | None:
    """Cách gọi nằm sẵn trong tên: "Bố", "Ông Tư"."""
    first = (name.split() or [""])[0].lower()
    return first if first in PARENT_TITLES else None


def rename_bare(name: str, title: str) -> str:
    """Tên chỉ là cách gọi ("mẹ", "Mẹ") thì đổi theo cách gọi mới; tên riêng giữ nguyên."""
    if name.lower() not in PARENT_TITLES:
        return name
    return cap(title) if name[:1].isupper() else title


@dataclass(frozen=True)
class Titles:
    """Cách xưng hô với một người (hay cả hai bố mẹ). Trợ lý xưng như người con ("con" hoặc "cháu")."""

    parent: str = "mẹ"
    child: str = "con"
    child_name: str = ""

    @property
    def Parent(self) -> str:  # noqa: N802 - viết hoa chữ đầu, dùng ở đầu câu
        return cap(self.parent)

    @property
    def Child(self) -> str:  # noqa: N802
        return cap(self.child)

    @property
    def real_child(self) -> str:
        """Người con thật (khác với trợ lý), ví dụ "con Tài"."""
        return f"{self.child} {self.child_name}" if self.child_name else self.child
