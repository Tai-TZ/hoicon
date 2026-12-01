"""Bộ 44 câu hỏi mẫu của bản thi (tests/fixtures/sample_questions.csv), chạy qua bộ luật.

Các câu do nhóm tự viết, không phải câu của người dùng thật. Cột `muc_chap_nhan` là các mức rủi ro chấp nhận được
khi có AI trả lời. Bộ luật không tự trả lời câu đời thường mà chuyển cho người con ở mức Vàng, nên ở đây chỉ kiểm
hai lỗi nguy hiểm: nói nhẹ đi chuyện cần lo (ra Xanh khi Xanh không được chấp nhận), và báo động nhầm (ra Đỏ khi
Đỏ không được chấp nhận). Câu chỉ chấp nhận Đỏ thì phải ra Đỏ.
"""

import csv
from pathlib import Path

import pytest

from src.services.analysis.rules import AnalysisInput, analyze_with_rules
from src.services.analysis.signals import detect

ROWS = list(csv.DictReader((Path(__file__).parent.parent / "fixtures" / "sample_questions.csv").open(encoding="utf-8")))


def test_sample_set_is_loaded():
    assert len(ROWS) == 44


@pytest.mark.parametrize("row", ROWS, ids=[row["ma"] for row in ROWS])
def test_rules_never_go_the_dangerous_way(row):
    accepted = set(row["muc_chap_nhan"].split("|"))
    result = analyze_with_rules(AnalysisInput(text=row["cau_hoi"], image=None), detect(row["cau_hoi"]), [])
    if "green" not in accepted:
        assert result.risk != "green", (row["cau_hoi"], result)
    if "red" not in accepted:
        assert result.risk != "red", (row["cau_hoi"], result)
    if accepted == {"red"}:
        assert result.risk == "red", (row["cau_hoi"], result)
    if result.risk == "yellow":
        # Vàng của bộ luật luôn có người con xem, trừ khi gia đình tắt chuyển câu hỏi.
        assert result.needs_review, (row["cau_hoi"], result)
