"""Khuôn kết quả phân tích. Bộ luật và LLM đều trả đúng khuôn này (LLM bị ép bằng structured output)."""

from typing import Literal

from pydantic import BaseModel, Field

Kind = Literal["scam", "prescription", "document", "other", "emergency"]
Risk = Literal["red", "yellow", "green"]
RISK_ORDER: dict[str, int] = {"green": 0, "yellow": 1, "red": 2}


class DrugItem(BaseModel):
    drug: str = Field(description="Tên thuốc và hàm lượng, ví dụ 'Amlodipin 5mg'")
    dose: str = Field(default="", description="Liều mỗi lần, ví dụ '1 viên'")
    times: list[str] = Field(default_factory=list, description="Giờ uống dạng HH:MM, ví dụ ['07:00', '19:00']")
    note: str = Field(default="", description="Ghi chú ngắn: trước/sau ăn, số ngày")


class DrugQuestion(BaseModel):
    item_index: int = Field(description="Vị trí thuốc trong prescription_items (từ 0) mà câu hỏi nói tới")
    text: str = Field(description="Câu hỏi Đúng/Không phải về chỗ đọc chưa chắc")


class Analysis(BaseModel):
    kind: Kind
    risk: Risk
    confidence: float = Field(ge=0, le=1, description="Mức chắc chắn của nhận định")
    title: str = Field(description="Một dòng kết luận, tối đa 8 từ")
    answer: str = Field(description="1 đến 3 câu ngắn, lời đời thường, để đọc to")
    actions: list[str] = Field(default_factory=list, description="2-4 việc cần làm, mỗi việc tối đa 8 từ")
    alert_summary: str = Field(default="", description="Một câu kể cho người nhà chuyện gì đang xảy ra")
    needs_review: bool = Field(default=False, description="true khi chưa chắc và cần người nhà xem lại")
    prescription_items: list[DrugItem] = Field(default_factory=list)
    prescription_questions: list[DrugQuestion] = Field(default_factory=list)
