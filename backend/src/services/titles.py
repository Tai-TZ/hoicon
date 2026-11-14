from dataclasses import dataclass


def cap(word: str) -> str:
    return word[:1].upper() + word[1:]


@dataclass(frozen=True)
class Titles:
    """Cách xưng hô trong một gia đình. Trợ lý xưng như người con ("con" hoặc "cháu")."""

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
