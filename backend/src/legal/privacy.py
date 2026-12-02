"""Trang chính sách bảo mật công khai (/privacy) cho Google Play: cùng nội dung với màn hình chính sách trong app.

Nội dung nằm trong privacy-policy.json, chép từ app/src/constants/privacy-policy.json bằng `make policy`; một test
kiểm tra hai bản giống hệt. Trang chỉ là HTML tĩnh, không script, không tải gì từ nơi khác.
"""

import json
from datetime import date
from functools import cache
from html import escape
from pathlib import Path

POLICY_FILE = Path(__file__).with_name("privacy-policy.json")


@cache
def load_policy() -> dict:
    return json.loads(POLICY_FILE.read_text(encoding="utf-8"))


def _contact(email: str) -> str:
    if not email:
        return ""
    link = f'<a href="mailto:{escape(email)}">{escape(email)}</a>'
    return f"""
<section id="lien-he">
  <h2>Liên hệ</h2>
  <ul>
    <li>Câu hỏi về dữ liệu hay chính sách này: {link}.</li>
    <li>Không còn app trên máy mà muốn xoá dữ liệu gia đình: gửi email tới {link} kèm số điện thoại đã dùng trong
      gia đình. Hỏi Con kiểm tra đúng người rồi xoá và trả lời qua email.</li>
  </ul>
</section>"""


def render_page(contact_email: str) -> str:
    policy = load_policy()
    updated = date.fromisoformat(policy["updated"]).strftime("%d/%m/%Y")
    sections = "\n".join(
        f'<section id="{escape(s["id"])}">\n  <h2>{escape(s["title"])}</h2>\n  <ul>\n'
        + "\n".join(f"    <li>{escape(line)}</li>" for line in s["lines"])
        + "\n  </ul>\n</section>"
        for s in policy["sections"]
    )
    return f"""<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Chính sách bảo mật của Hỏi Con</title>
<style>
  body {{ margin: 0; background: #FBF6EE; color: #1D2B3A; font: 18px/1.6 system-ui, -apple-system, sans-serif; }}
  main {{ max-width: 680px; margin: 0 auto; padding: 32px 20px 64px; }}
  h1 {{ font-size: 30px; line-height: 1.25; margin: 0 0 8px; }}
  h2 {{ font-size: 21px; margin: 32px 0 8px; }}
  p.meta {{ color: #5B514A; margin: 0 0 16px; }}
  ul {{ padding-left: 22px; margin: 0; }}
  li {{ margin: 6px 0; }}
  a {{ color: #0B6E69; }}
</style>
</head>
<body>
<main>
<h1>Chính sách bảo mật của Hỏi Con</h1>
<p class="meta">Cập nhật ngày {updated}</p>
<p>Hỏi Con là ứng dụng giúp bố mẹ lớn tuổi hỏi nhanh khi gặp tin nhắn lạ, giấy tờ, đơn thuốc, và báo cho con khi cần.
Trang này nói Hỏi Con lưu gì, ai xem được, gửi gì ra ngoài và cách xoá. Nội dung giống mục chính sách trong app.</p>
{sections}
{_contact(contact_email)}
</main>
</body>
</html>
"""
