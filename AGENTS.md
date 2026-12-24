# Hướng dẫn cho coding agent (Codex, Claude Code…)

Repo gồm một app di động và một backend. Đọc thêm `README.md` để biết cách chạy.

```
app/       Expo SDK 58, React Native, TypeScript, Expo Router. Có hướng dẫn riêng: app/AGENTS.md
backend/   Python 3.12, FastAPI, LangGraph
Makefile   Lệnh chung, chạy ở thư mục gốc
```

## Trước khi báo xong việc

Chạy `make check` ở thư mục gốc và sửa cho tới khi qua. Lệnh này chạy lint, kiểm tra định dạng và test của backend, rồi typecheck, lint và test của app.

## App (`app/`)

- Đọc `app/AGENTS.md` trước: API của Expo thay đổi theo từng SDK, không dựa vào trí nhớ.
- Thêm thư viện bằng `npx expo install <tên>`, không dùng `npm install`.
- Thư viện có code native hoặc thay đổi `app.json` cần build lại (`make ios-sim`). Thư mục `app/ios` là tự sinh, không sửa tay và không commit.
- Màn hình nằm trong `app/src/app/` (mỗi file là một route). Component, hook, hàm tiện ích để ngoài thư mục đó: `src/components`, `src/hooks`, `src/lib`.
- Gọi backend qua `src/lib/api/` (mỗi nhóm endpoint một file, kiểu dữ liệu ở `src/types/api.ts`). Không gọi thẳng nhà cung cấp AI từ app và không đặt API key trong app.
- Mã đăng nhập của máy chỉ lưu trong SecureStore (`src/lib/session.tsx`), không lưu trong AsyncStorage. Ảnh của gia đình tải kèm header đăng nhập và không ghi xuống đĩa.
- Không viết cứng "mẹ", "con" trong chữ hay câu đọc to: lấy cách xưng hô của gia đình từ `useTitles()`.
- Đọc to qua `src/lib/speak.ts` (thứ tự: giọng thật con đã thu → giọng con do máy tạo → giọng tự nhiên → giọng của máy). Khi phát giọng con do máy tạo phải hiện nhãn "giọng do máy tạo".
- Màu, khoảng cách, font lấy từ `src/constants/theme.ts`; không viết mã màu rải rác trong component.
- Đã cài sẵn: chụp/chọn ảnh, thu nhỏ ảnh, nhận dạng giọng nói, đọc văn bản thành giọng nói, thông báo (đẩy và nhắc giờ), SecureStore, AsyncStorage, haptics, Reanimated, Skia, linear gradient, glass effect, font Be Vietnam Pro.
- Test của app nằm trong `app/tests/`, chạy bằng `npm test` (trình test có sẵn của Node, không thêm thư viện). Dùng cho phần xử lý trong `src/lib` không cần màn hình; phần điện thoại và máy chủ là bản giả trong `tests/support/`.
- Chữ hiển thị cho người dùng viết bằng tiếng Việt.

## Backend (`backend/`)

- Chạy lệnh Python qua môi trường ảo: `backend/.venv/bin/python`, `backend/.venv/bin/pytest`.
- Cấu trúc (lớp dưới không import lớp trên):
  - `src/core/`: cấu hình, bảo mật, log, middleware, giới hạn lượt. Không phụ thuộc phần nào khác.
  - `src/db/`: model SQLAlchemy (`models.py`) và phiên. Migration ở `migrations/` (Alembic).
  - `src/knowledge/`: kiến thức lừa đảo (`scams.py`, một nguồn cho bộ luật, prompt và app) và prompt.
  - `src/services/`: nghiệp vụ. `src/services/analysis/` là bộ phân tích: luật, LLM, luật an toàn.
  - `src/schemas/`: Pydantic cho dữ liệu vào/ra API.
  - `src/api/routes/`: endpoint. `src/api/deps.py`: xác thực, phân quyền theo vai, giới hạn lượt.
  - `src/container.py` tạo dịch vụ dùng chung; `src/worker.py` là tiến trình nền gửi cảnh báo.
- Cấu hình đọc từ `backend/.env` qua `src/core/config.py`. Thêm biến mới thì thêm vào `Settings` và `backend/.env.example`. Không đọc `os.environ` trực tiếp.
- Mọi endpoint (trừ tạo gia đình, ghép máy, health) cần token. Lấy gia đình và vai từ `AuthDep`/`ChildDep`; không bao giờ nhận `family_id` từ client. Mọi truy vấn lọc theo `auth.family.id`; dữ liệu nhà khác trả 404.
- Sửa `src/db/models.py` thì tạo migration (`make -C backend migration m="mo ta"`) và đọc lại file sinh ra. `tests/test_migrations.py` đỏ nếu quên.
- Phân tích mặc định bằng luật (`ANALYZER=rules`), không gửi dữ liệu cho dịch vụ AI nào. Chế độ `llm`: tạo model qua `src/services/llm.py` (tên bắt đầu `gemini` dùng Google, `claude` dùng Anthropic, còn lại OpenAI hoặc API tương thích qua `LLM_BASE_URL`); kết quả của model luôn đi qua `src/services/analysis/guardrails.py`.
- Thêm kịch bản lừa đảo: sửa `src/knowledge/scams.py` và thêm câu mẫu vào `tests/services/test_rules.py`.
- Báo cho người nhà đi qua hàng đợi `alert_deliveries` (`src/services/alerts.py`); không gọi push hay Telegram thẳng trong request.
- Thứ tự trả lời: lớp an toàn → thông tin gia đình (`src/services/family_info.py`: danh bạ, hồ sơ, lịch hẹn) → lời con dặn (`src/services/notes.py`) → trợ lý → chuyển cho con. Thông tin gia đình chỉ trả cho câu không có dấu hiệu lừa đảo nào; lời dặn không trả cho câu có dấu hiệu lừa đảo rõ hay cấp cứu.
- Dữ liệu sức khoẻ (hồ sơ thành viên) phải mã hoá bằng `Cipher` trước khi lưu; không thêm cột chứa dữ liệu sức khoẻ dạng chữ thường.
- Giọng nhân bản của người con (`src/services/voice/`): chỉ đọc nội dung lấy từ cơ sở dữ liệu theo luật trong `src/api/routes/voice.py`; không thêm đường nào cho giọng con đọc câu tuỳ ý, đọc cảnh báo, hay đọc câu nói chuyện tiền, mã OTP, đường link.
- Endpoint mới cần test trong `backend/tests/api/`, dịch vụ mới trong `backend/tests/services/`. Test dùng bản giả cho push, Telegram, LLM; không gọi API thật. `make -C backend test-postgres` chạy lại toàn bộ trên Postgres thật (cần Docker).
- Lỗi phải được log đầy đủ ở server; chỉ trả chi tiết lỗi cho client khi `APP_ENV=development`. Lỗi nghiệp vụ dùng `AppError` với câu tiếng Việt an toàn để hiện cho người dùng.
- Thêm thư viện: ghi vào `requirements.txt` (chạy server) hoặc `requirements-dev.txt` (dev, test) với phiên bản cố định, rồi `make -C backend install`.

## Quy tắc chung

- Không commit `.env`, API key hay token.
- Commit nhỏ, mô tả rõ thay đổi.
- Giữ thay đổi trong phạm vi được yêu cầu; không tự ý đổi cấu trúc thư mục hay nâng phiên bản thư viện.
