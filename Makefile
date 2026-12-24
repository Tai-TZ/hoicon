# Lệnh chung cho cả app và backend. Chạy từ thư mục gốc.
.PHONY: help install backend backend-docker app check test test-postgres ios-sim ios-device health policy

help:
	@echo "make install     Cài thư viện cho backend và app"
	@echo "make backend     Chạy backend (cổng 8000, SQLite, tự nạp lại khi sửa code)"
	@echo "make backend-docker  Chạy backend kèm Postgres bằng Docker, giống môi trường thật"
	@echo "make app         Chạy Metro cho app (dùng với simulator hoặc iPhone đã cài bản debug)"
	@echo "make check       Kiểm tra toàn bộ: lint + test backend, typecheck + lint + test app"
	@echo "make test-postgres  Chạy test backend trên Postgres thật (cần Docker)"
	@echo "make ios-sim     Build và mở app trên simulator"
	@echo "make ios-device  Build bản Release lên iPhone đang cắm vào Mac"
	@echo "make health      Gọi /health của backend local"
	@echo "make policy      Chép chính sách bảo mật của app sang máy chủ (trang /privacy)"

install:
	$(MAKE) -C backend install
	cd app && npm install

backend:
	$(MAKE) -C backend run

backend-docker:
	cd backend && docker compose up --build

app:
	cd app && npx expo start

# Chính sách bảo mật: app là bản gốc, máy chủ giữ một bản giống hệt để phục vụ trang /privacy (image Docker chỉ có backend/).
policy:
	cp app/src/constants/privacy-policy.json backend/src/legal/privacy-policy.json

check:
	$(MAKE) -C backend check
	cd app && npm run check
	@echo "Tất cả kiểm tra đều qua."

test:
	$(MAKE) -C backend test

test-postgres:
	$(MAKE) -C backend test-postgres

ios-sim:
	cd app && npx expo run:ios

ios-device:
	cd app && npx expo run:ios --device --configuration Release

health:
	@curl -s localhost:8000/health && echo
