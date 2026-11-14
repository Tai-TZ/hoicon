<p align="center">
  <img src="docs/images/logo.png" width="120" alt="Logo Hỏi Con">
</p>

<h1 align="center">Hỏi Con</h1>

<p align="center"><b>Bố mẹ hỏi, con luôn ở đó.</b><br>
App di động giúp bố mẹ lớn tuổi nhận ra tin nhắn lừa đảo, đọc giấy tờ, đơn thuốc, và luôn kéo người con vào cuộc khi có nguy hiểm.</p>

<p align="center">
  Khởi đầu tại <a href="https://luma.com/l0ro71hq">Codex Community Hackathon – Hanoi</a> (14/11/2026, team <b>VCV</b>), nay phát triển tiếp cho cộng đồng.
  Chạy được ngay mà không cần khoá API của dịch vụ AI nào.
</p>

![Hỏi Con: máy mẹ báo Đỏ, máy con nhận cảnh báo qua app và Telegram](docs/images/banner.jpg)

## Vấn đề

Bố mẹ lớn tuổi nhận tin nhắn, cuộc gọi lừa đảo mỗi ngày, và lúc đó thường không có con bên cạnh.

- Việt Nam có khoảng **16,5 triệu người từ 60 tuổi** (2026), dự báo 20,9 triệu vào 2034.
- Cảnh báo đúng lúc có tác dụng: hệ thống SIMO của Ngân hàng Nhà nước khiến **1,9 triệu lượt khách dừng chuyển tiền**, giữ lại hơn 6.300 tỷ đồng.
- Tháng 12/2025, một cụ bà 76 tuổi ở Hà Tĩnh mang **hơn 2 tỷ đồng** ra ngân hàng chuyển cho kẻ gọi điện báo "con trai bị tai nạn". Nhân viên ngân hàng và công an phải thuyết phục nhiều lần cụ mới dừng.
- Không chỉ ở Việt Nam: người từ 60 tuổi ở Mỹ mất 7,75 tỷ USD vì lừa đảo năm 2025 (FBI IC3); ở Nhật, người từ 65 tuổi gánh 59,2% thiệt hại của "lừa đảo đặc biệt".

Lời cảnh báo bố mẹ tin nhất không phải của ngân hàng, mà là của con mình. Hỏi Con đưa người con vào đúng lúc đó.

## Hỏi Con làm gì

| | | |
|:---:|:---:|:---:|
| <img src="docs/images/parent-home.jpg" width="230"> | <img src="docs/images/processing.jpg" width="230"> | <img src="docs/images/result-red.jpg" width="230"> |
| **1. Bố mẹ hỏi** bằng cách chụp ảnh, chọn ảnh có sẵn, hoặc bấm nói. Không cần gõ chữ. | **2. Hỏi Con xem giúp** trong lúc bố mẹ không cần bấm gì. | **3. Kết quả Đỏ, Vàng, Xanh**, chỉ rõ dấu hiệu lừa đảo, việc cần làm, và đọc to. |
| <img src="docs/images/child-alert.jpg" width="230"> | <img src="docs/images/overlay-reply.jpg" width="230"> | <img src="docs/images/rx-question.jpg" width="230"> |
| **4. Đỏ là con biết ngay**: thông báo đẩy tới máy con (và Telegram nếu con đã nối). | **5. Con trả lời một chạm**; máy bố mẹ hiện to câu của con và đọc lên. | **6. Đơn thuốc**: con nhập hoặc xác nhận, máy bố mẹ nhắc uống theo giờ. |

<sub>Ảnh chụp từ bản thi.</sub>

- **Ghép máy bằng mã 6 số**: người con tạo gia đình trên máy mình, rồi nhập mã vào máy bố mẹ. Bố mẹ không phải đăng ký hay nhớ mật khẩu.
- **Xưng hô theo từng nhà**: bố, mẹ, ông, bà; con hoặc cháu. Mọi câu chữ và giọng đọc theo đúng cách gọi đó.
- **Biết chắc con đã nhận**: máy bố mẹ chỉ nói "đã báo con" khi thông báo thật sự tới máy con, hiện "Con đã xem lúc …" khi con mở; báo không được thì khuyên gọi điện. Con chưa mở sau 10 phút thì nhắc lại.
- **Kho lừa đảo**: lịch sử tin lừa đảo của gia đình; các chiêu hay gặp; tra một số điện thoại, đường link, số tài khoản xem đã bị bao nhiêu gia đình báo. Con có thể gửi tin lừa đảo lên kho chung để nhà khác được cảnh báo.
- **Tủ thuốc**: đơn thuốc đọc từ ảnh (chờ xác nhận) hoặc con nhập tay; thuốc đã xác nhận được nhắc theo giờ trên máy bố mẹ.
- **Cấp cứu**: câu có dấu hiệu đột quỵ, đau ngực, ngã không dậy được luôn là Đỏ, khuyên gọi 115 và báo con.

### Thiết kế cho người lớn tuổi

- Mỗi màn hình chỉ có một việc chính, nút to, chữ to, chống bấm đúp, rung khi bấm.
- Mọi kết quả đều được đọc to; nút "Nghe lại" ở mọi nơi.
- Còn nội dung bên dưới thì hiện thanh "Còn nữa, bấm để đọc tiếp", vì nhiều người không biết kéo màn hình.
- Không có thao tác ẩn (giữ lâu, vuốt) mà bố mẹ phải tự khám phá.

## Không cần dịch vụ AI trả phí

Mặc định (`ANALYZER=rules`) Hỏi Con phân tích hoàn toàn trong server bằng bộ luật viết sẵn, không gửi ảnh hay tin nhắn của gia đình cho dịch vụ AI nào:

- **Sáu dấu hiệu lừa đảo và 12 kịch bản** đang phổ biến ở Việt Nam (giả công an, người thân cấp cứu, điện lực, ngân hàng xin OTP, VNeID qua link, bảo hiểm xã hội, trúng thưởng…), lấy từ cảnh báo của Bộ Công an và Hiệp hội An ninh mạng Quốc gia. Nhận được cả khi gõ không dấu.
- **Kho cộng đồng**: số điện thoại, đường link, số tài khoản đã bị gia đình khác báo thì tin chứa chúng tự động là Đỏ.
- **Không bao giờ nói "an toàn" cho thứ không hiểu**: ảnh (bộ luật không đọc được chữ trong ảnh) và câu hỏi chưa trả lời được thì chuyển cho người con xem và trả lời.

Muốn dùng AI thì đặt `ANALYZER=llm`: chạy model mở ngay trên máy mình qua Ollama (`LLM_BASE_URL`), hoặc dùng OpenAI, Claude, Gemini. Model lỗi thì tự quay về bộ luật. Kết quả của model luôn đi qua **luật an toàn viết bằng code**: không được hạ mức rủi ro thấp hơn mức dấu hiệu cho thấy, cấp cứu luôn là Đỏ, câu trả lời không được chứa đường link hay số điện thoại lạ.

## Bên trong

```mermaid
flowchart LR
    P["Máy bố mẹ"] -- "ảnh / giọng nói / chữ" --> A["API FastAPI"]
    A --> N["Phân tích<br/>bộ luật (mặc định)<br/>hoặc LLM + luật an toàn"]
    N <--> K["Kho lừa đảo cộng đồng"]
    A --> D[("Postgres<br/>ảnh mã hoá")]
    A -- "Đỏ / cần xem" --> O["Hàng đợi cảnh báo"]
    O --> W["Tiến trình gửi"]
    W -- "push" --> C["Máy con"]
    W -. "tuỳ chọn" .-> T["Telegram"]
    C -- "trả lời một chạm" --> A
    W -- "push câu trả lời" --> P
```

- **Hàng đợi cảnh báo bền** (`alert_deliveries`): cảnh báo được ghi cùng lúc với câu hỏi, server khởi động lại vẫn gửi tiếp; lỗi tạm thời thì thử lại giãn dần; máy đã gỡ app thì thôi gửi.
- **Thông báo đẩy qua Expo**: cảnh báo Đỏ dùng mức `time-sensitive`, hiện cả khi máy bật chế độ Tập trung.
- **Chống trùng**: bấm "Thử lại" sau khi mạng chập chờn không tạo cảnh báo thứ hai.
- **Telegram tuỳ chọn**: mỗi người con tự nối tài khoản bằng mã một lần, nhận cảnh báo kèm nút trả lời nhanh.

### Bảo mật và quyền riêng tư

- Mỗi máy có mã đăng nhập ngẫu nhiên 256 bit; server chỉ lưu bản băm. Mã ghép 6 số dùng một lần, hết hạn sau 15 phút, lưu dạng HMAC.
- Gia đình và vai lấy từ mã đăng nhập, không bao giờ từ dữ liệu client gửi. Chỉ người con trả lời được, nên không ai giả được "lời con" để máy bố mẹ đọc to. Dữ liệu nhà khác trả 404.
- Ảnh lưu trên đĩa được mã hoá AES-256-GCM và tự xoá sau 30 ngày. Kho cộng đồng chỉ nhận chữ (không ảnh) và chỉ giữ mã băm của gia đình.
- Người con xoá được toàn bộ gia đình và dữ liệu ngay trong app. Có máy mới vào gia đình thì người con được báo.
- Giới hạn lượt theo máy, theo gia đình và theo IP (chỉ đếm lần nhập mã sai, để cả câu lạc bộ dùng chung wifi vẫn ghép máy được).
- Mọi phản hồi có mã request và header bảo mật; lỗi chỉ trả chi tiết khi `APP_ENV=development`; production không công khai tài liệu API.

### Đã kiểm thử

| Bộ thử | Kết quả |
|---|---|
| Test tự động backend | 119 test, chạy trên cả SQLite và Postgres thật; không gọi dịch vụ ngoài nào |
| 44 câu hỏi mẫu của bản thi, qua bộ luật (không AI) | 36/44 đúng mức; **0 câu bị hạ thấp rủi ro**; 8 câu báo thừa (chủ yếu câu hỏi đời thường được chuyển cho con trả lời) |
| Bản thi với Claude Sonnet và Haiku | 44/44 câu và 14/14 ảnh mẫu đúng mức |
| Docker Compose (Postgres + API) | Migration, tạo gia đình, ghép máy, hỏi, cảnh báo chạy đầu cuối |

## Người dùng đầu tiên và mở rộng

Người cài app là người con, người dùng là bố mẹ, nên đi hai kênh:

1. **Cộng đồng chống lừa đảo trên Facebook** để tìm người con: nhóm 7onez Community 218.000 thành viên, trang Chongluadao.vn 145.000 người theo dõi.
2. **Hội Người cao tuổi** để gặp bố mẹ: tập hợp 94% người cao tuổi, có tổ chức ở 3.221 xã phường, khoảng 9.000 câu lạc bộ liên thế hệ đang chạy lớp kỹ năng số và phòng lừa đảo. Bắt đầu từ 1–2 câu lạc bộ ở Hà Nội.

Mở rộng: Việt Nam, rồi Đông Nam Á, rồi các nước già hoá như Nhật, Hàn; chỉ cần đổi ngôn ngữ và bộ kịch bản lừa đảo địa phương. Mô hình doanh thu: gói gia đình do người con trả, hoặc ngân hàng, ví điện tử trả để giảm lừa đảo cho khách lớn tuổi.

## Thành viên

| GitHub | Vai trò |
|---|---|
| [Tai-TZ](https://github.com/Tai-TZ) | Trưởng nhóm |
| [kudo2022](https://github.com/kudo2022) | Thành viên |
| [Tiennd11](https://github.com/Tiennd11) | Thành viên |
| [winthebest](https://github.com/winthebest) | Thành viên |

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Mobile | Expo SDK 58, React Native, TypeScript, Expo Router |
| Tính năng thiết bị | Camera và thư viện ảnh, nhận dạng giọng nói, đọc to, thông báo đẩy và nhắc giờ (expo-notifications), SecureStore, rung |
| Đồ họa | React Native Skia (nhân vật người con), Reanimated, font Be Vietnam Pro, phong cách in riso hai màu |
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy 2 (async), Alembic |
| Lưu trữ | Postgres khi chạy thật, SQLite khi dev; ảnh mã hoá AES-GCM trên đĩa |
| Phân tích | Bộ luật trong code (mặc định); tuỳ chọn LLM qua LangChain: Ollama hoặc API tương thích OpenAI, Claude, Gemini |
| Thông báo | Expo Push; Telegram Bot (tuỳ chọn) |
| Triển khai | Docker, Docker Compose, Render Blueprint (`render.yaml`), GitHub Actions |
| Chất lượng | pytest (SQLite và Postgres), Ruff, TypeScript strict, ESLint |

## Bắt đầu nhanh

### Yêu cầu

- macOS có **Xcode** (kèm iOS platform), **CocoaPods**, **Watchman** để build app iOS
- **Node.js** 20 trở lên
- **Python 3.12** và [**uv**](https://docs.astral.sh/uv/)
- **Docker** (tuỳ chọn): chạy backend kèm Postgres, chạy test trên Postgres

Không cần khoá API nào.

### Cài đặt

```bash
git clone https://github.com/Tai-TZ/codex-hackathon-hanoi.git
cd codex-hackathon-hanoi
make install
```

`make install` tạo môi trường Python trong `backend/.venv`, cài thư viện, tạo `backend/.env` từ file mẫu và cài thư viện cho app.

### Chạy

Mở hai terminal ở thư mục gốc:

```bash
make backend     # áp dụng migration rồi chạy API ở http://localhost:8000 (tài liệu ở /docs)
```

```bash
make ios-sim     # lần đầu build app native lên simulator (vài phút); các lần sau chỉ cần make app
```

Thử luồng hai vai trên hai simulator (hoặc một simulator và một iPhone):

1. Máy thứ nhất chọn **Tôi là con** và tạo gia đình. Màn hình Cảnh báo có thẻ ghép máy của bố mẹ (hoặc vào **Gia đình**, chọn bố mẹ, **Tạo mã ghép máy**) để lấy mã 6 số.
2. Máy thứ hai chọn **Tôi là bố mẹ** và nhập mã. Người con thứ hai cũng vào bằng mã: **Đã có mã từ người nhà? Nhập mã**.

Ảnh mẫu có thể thả vào simulator bằng `xcrun simctl addmedia booted <ảnh>`.

## Lệnh

Chạy ở thư mục gốc. Xem đầy đủ bằng `make help`.

| Lệnh | Việc |
|---|---|
| `make install` | Cài thư viện cho backend và app |
| `make backend` | Áp dụng migration rồi chạy API (SQLite), tự nạp lại khi sửa code |
| `make backend-docker` | Chạy API kèm Postgres bằng Docker, giống môi trường thật |
| `make app` | Chạy Metro |
| `make check` | Lint, kiểm tra định dạng và test backend; typecheck và lint app |
| `make test` | Chỉ chạy test backend |
| `make test-postgres` | Chạy test backend trên Postgres thật (cần Docker) |
| `make ios-sim` | Build và mở app trên simulator |
| `make ios-device` | Build bản Release lên iPhone đang cắm vào Mac |
| `make health` | Kiểm tra backend local |

Riêng backend (`make -C backend …`): `migrate`, `migration m="mô tả"` (tạo migration sau khi sửa model), `worker` (tiến trình gửi cảnh báo riêng).

## Biến môi trường

### `backend/.env`

Mặc định chạy được ngay. Xem chú thích đầy đủ trong `backend/.env.example`.

| Biến | Mặc định | Mô tả |
|---|---|---|
| `APP_ENV` | `development` | `production` thì bắt buộc có `SECRET_KEY`, log dạng JSON, ẩn tài liệu API và chi tiết lỗi |
| `SECRET_KEY` | khoá dev | Production: chuỗi ngẫu nhiên ≥ 32 ký tự (`openssl rand -hex 32`). Dùng để băm mã ghép và mã hoá ảnh |
| `DATABASE_URL` | SQLite trong `backend/data` | Postgres: `postgresql+asyncpg://…`; dán thẳng địa chỉ `postgres://` của Render, Supabase cũng được |
| `STORAGE_DIR`, `IMAGE_RETENTION_DAYS` | `data/files`, `30` | Nơi lưu ảnh đã mã hoá; số ngày giữ ảnh |
| `ANALYZER` | `rules` | `rules`: không gọi AI. `llm`: dùng `LLM_MODEL` |
| `LLM_MODEL`, `LLM_FALLBACK_MODELS`, `LLM_LIGHT_MODEL` | trống | Model chính, dự phòng, việc nhẹ. Tên `claude…` dùng Anthropic, `gemini…` dùng Google, còn lại OpenAI hoặc `LLM_BASE_URL` |
| `LLM_BASE_URL` | trống | API tương thích OpenAI, ví dụ Ollama `http://localhost:11434/v1` |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY` | trống | Chỉ cần khi dùng nhà cung cấp tương ứng |
| `TTS_MODEL`, `TTS_VOICE`, `TTS_FALLBACK_MODELS` | trống | Giọng đọc Gemini TTS. Trống thì app đọc bằng giọng của máy |
| `PUSH_ENABLED`, `EXPO_ACCESS_TOKEN` | `true`, trống | Thông báo đẩy qua Expo |
| `RUN_WORKER`, `ESCALATE_AFTER_MINUTES` | `true`, `10` | Chạy vòng gửi cảnh báo trong tiến trình web; nhắc lại cảnh báo Đỏ chưa ai mở |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | trống | Bot Telegram (tuỳ chọn); cần cả hai |
| `CORS_ORIGINS`, `LOG_LEVEL` | trống, `INFO` | App di động không cần CORS |

### `app/.env`

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | Với bản Release | URL https của backend đã deploy. Bỏ trống khi dev |

Không commit file `.env`. Chỉ commit `.env.example`.

## API

Mọi đường dẫn bắt đầu bằng `/api/v1` (trừ `/health`). Trừ tạo gia đình, ghép máy và health, mọi endpoint cần `Authorization: Bearer <mã của máy>`. Tài liệu đầy đủ ở `/docs` khi chạy dev.

| Nhóm | Endpoint |
|---|---|
| Gia đình | `POST /families` (người con tạo), `POST /pair` (máy mới nhập mã), `GET /me`, `PATCH`/`DELETE /family`, `POST /members`, `PATCH`/`DELETE /members/{id}`, `POST /pairing-codes`, `PUT /devices/me/push-token`, `DELETE /devices/me` |
| Hỏi | `POST /ask` (chữ và/hoặc ảnh base64, kèm `client_request_id` chống trùng) |
| Câu đã hỏi | `GET /events` (phân trang), `GET /events/{id}`, `GET /events/{id}/image`, `POST /events/{id}/seen`, `/feedback`, `/report` |
| Con trả lời | `POST /replies`, `GET /replies?after=` |
| Tủ thuốc | `GET`/`POST /prescriptions`, `PUT`/`DELETE /prescriptions/{id}`, `POST /prescriptions/{id}/confirm`, `GET /medications` |
| Kho lừa đảo | `GET /scams/patterns`, `GET /scams/check?value=` |
| Khác | `POST /tts`, `GET /tts/{id}.wav`, `POST /telegram/link`, `GET /health`, `GET /health/ready` |

## Cấu trúc thư mục

```
.
├── app/                        App Expo / React Native (xem app/AGENTS.md)
│   └── src/
│       ├── app/                Màn hình (mỗi file một route): chào, tạo gia đình, nhập mã,
│       │                       parent/ (hỏi, thuốc hôm nay), child/ (Cảnh báo, Kho lừa đảo, Tủ thuốc, Gia đình)
│       ├── components/         Giao diện dùng chung, parent/, child/, onboarding/
│       ├── hooks/              Xưng hô, hỏi định kỳ, thông báo, câu con trả lời
│       ├── constants/          Màu, khoảng cách, font (theme.ts), biểu tượng, nhãn
│       ├── lib/                api/ (gọi backend), session (SecureStore), giọng đọc, thông báo, nhắc thuốc, ảnh
│       └── types/api.ts        Kiểu dữ liệu của API
├── backend/
│   ├── src/
│   │   ├── core/               Cấu hình, bảo mật, log, middleware, giới hạn lượt
│   │   ├── db/                 Model SQLAlchemy, phiên
│   │   ├── knowledge/          Kiến thức lừa đảo, prompt
│   │   ├── services/           Nghiệp vụ; analysis/ là bộ phân tích (luật, LLM, luật an toàn)
│   │   ├── schemas/            Dữ liệu vào/ra API
│   │   ├── api/                Endpoint, xác thực, phân quyền
│   │   ├── container.py        Tạo dịch vụ dùng chung
│   │   ├── main.py             Ứng dụng FastAPI
│   │   └── worker.py           Tiến trình gửi cảnh báo riêng
│   ├── migrations/             Migration Alembic
│   ├── tests/                  api/, services/, migration
│   ├── Dockerfile, docker-compose.yml
│   └── requirements.txt, requirements-dev.txt
├── .github/workflows/ci.yml    CI: test backend (SQLite + Postgres), build Docker, kiểm tra app
├── docs/images/                Ảnh cho README
├── render.yaml                 Blueprint triển khai lên Render
├── AGENTS.md                   Hướng dẫn cho coding agent
└── Makefile                    Lệnh chung
```

## Build lên iPhone thật

Với Apple ID miễn phí (không cần tài khoản Apple Developer trả phí):

1. Cắm iPhone vào Mac, chọn **Trust This Computer**.
2. Trên iPhone bật **Developer Mode** (Settings → Privacy & Security), khởi động lại máy.
3. Trong Xcode → Settings → Accounts, đăng nhập Apple ID.
4. Deploy backend lên một URL https và điền `EXPO_PUBLIC_API_URL` vào `app/.env`.
5. Chạy `make ios-device`.
6. Lần đầu mở app: Settings → General → VPN & Device Management → tin cậy tài khoản developer.

Giới hạn của Apple ID miễn phí: app hết hạn sau 7 ngày, tối đa 3 app tự cài trên mỗi máy, và **không có thông báo đẩy**. Khi đó máy con chỉ thấy cảnh báo lúc mở app, và máy bố mẹ sẽ khuyên gọi điện. Thông báo đẩy cần Apple Developer Program và cấu hình EAS (`extra.eas.projectId`). Nhắc uống thuốc là thông báo trên máy nên vẫn chạy.

## Deploy backend

- **Render**: New → Blueprint → chọn repo này. `render.yaml` tạo API (Docker) và Postgres, tự sinh `SECRET_KEY`. Gói free chỉ để thử: API ngủ khi không có request, Postgres free hết hạn sau 30 ngày, ổ đĩa (ảnh) bị xoá mỗi lần deploy. Chạy với người dùng thật thì đổi sang gói trả phí và thêm ổ đĩa bền (chú thích trong file).
- **Máy chủ bất kỳ có Docker**: `cd backend && docker compose up -d --build` (sửa `SECRET_KEY` trong `docker-compose.yml` trước).
- Image tự áp dụng migration khi khởi động. Chạy nhiều bản API thì đặt `RUN_WORKER=false` và chạy riêng một tiến trình `python -m src.worker`.

## Giới hạn hiện tại

- Bộ luật không đọc được chữ trong ảnh: ảnh được chuyển cho người con xem. Muốn tự đọc ảnh thì bật `ANALYZER=llm` với một model đọc được ảnh.
- Bộ luật trả lời được câu hỏi giờ giấc, còn câu hỏi đời thường khác thì chuyển cho người con.
- Thông báo đẩy trên iOS cần tài khoản Apple Developer trả phí; mới thử kỹ trên iPhone, Android chưa thử trên máy thật.
- Giới hạn lượt giữ trong bộ nhớ của từng tiến trình: chạy nhiều bản API thì mỗi bản đếm riêng.
- Kho lừa đảo cộng đồng chưa có bước kiểm duyệt; con số là số gia đình đã báo, chưa phải kết luận chính thức.
- Ảnh lưu trên đĩa của server; chưa hỗ trợ kho đối tượng (S3).
- Chưa có tư vấn pháp lý về Luật Bảo vệ dữ liệu cá nhân 2025; cần làm trước khi mở công khai.

## Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| App báo không kết nối được máy chủ | Kiểm tra `make backend` đang chạy; điện thoại và Mac cùng wifi; với bản Release, kiểm tra `EXPO_PUBLIC_API_URL` |
| App quay về màn hình chào | Mã đăng nhập của máy hết hiệu lực (gia đình bị xoá, máy bị gỡ, hoặc đã xoá dữ liệu backend dev). Ghép lại máy |
| Nhập mã ghép báo sai | Mã chỉ dùng một lần và hết hạn sau 15 phút; tạo mã mới. Sai nhiều lần thì chờ 10 phút |
| Máy con không nhận thông báo | Bản ký bằng Apple ID miễn phí không có push; kiểm tra quyền thông báo và `extra.eas.projectId` |
| Server báo cần `SECRET_KEY` | `APP_ENV=production` bắt buộc khoá riêng ≥ 32 ký tự |
| Telegram báo `409 Conflict` | Có hai tiến trình cùng nhận tin của một bot; chỉ để một nơi chạy (web với `RUN_WORKER=true` hoặc worker) |
| Lỗi migration sau khi kéo code mới | `make -C backend migrate` |
| `pod install` báo lỗi encoding | Chạy `export LANG=en_US.UTF-8` rồi thử lại |
| App trên iPhone không mở được nữa | Hết hạn 7 ngày của Apple ID miễn phí; chạy lại `make ios-device` |
