.PHONY: install run worker migrate migration stats reports test test-postgres lint format check clean

VENV := .venv
BIN := $(VENV)/bin
PY_DIRS := src/ tests/ migrations/

install:
	uv venv --python 3.12 $(VENV)
	uv pip install --python $(BIN)/python -r requirements-dev.txt
	@test -f .env || cp .env.example .env

# Áp dụng migration rồi chạy server. --host 0.0.0.0 để điện thoại thật trong cùng wifi gọi được.
run: migrate
	$(BIN)/uvicorn src.main:app --reload --host 0.0.0.0 --port 8000

# Tiến trình nền riêng (chỉ cần khi đặt RUN_WORKER=false cho web)
worker:
	$(BIN)/python -m src.worker

migrate:
	$(BIN)/alembic upgrade head

# Số liệu đợt dùng thử (chỉ số tổng hợp, không có nội dung): make stats days=28
stats:
	$(BIN)/python -m src.stats --days $(or $(days),28)

# Câu trả lời người dùng báo sai hoặc không phù hợp (có nội dung, số điện thoại bị che): make reports days=30
reports:
	$(BIN)/python -m src.reports --days $(or $(days),30)

# Sau khi sửa src/db/models.py: make migration m="mo ta ngan"
migration:
	$(BIN)/alembic revision --autogenerate -m "$(m)"

test:
	$(BIN)/pytest -v

# Chạy test trên Postgres thật (cần Docker): make test-postgres
test-postgres:
	docker run -d --rm --name hoicon-test-db -e POSTGRES_USER=hoicon -e POSTGRES_PASSWORD=hoicon \
		-e POSTGRES_DB=hoicon_test -p 127.0.0.1:55433:5432 postgres:17-alpine >/dev/null
	@until docker exec hoicon-test-db pg_isready -U hoicon -d hoicon_test >/dev/null 2>&1; do sleep 1; done; sleep 1
	$(BIN)/pytest -q --database-url postgresql+asyncpg://hoicon:hoicon@127.0.0.1:55433/hoicon_test; \
		status=$$?; docker stop hoicon-test-db >/dev/null; exit $$status

lint:
	$(BIN)/ruff check $(PY_DIRS)

format:
	$(BIN)/ruff format $(PY_DIRS)

check: lint test
	$(BIN)/ruff format --check $(PY_DIRS)

clean:
	find . -type d \( -name __pycache__ -o -name .pytest_cache -o -name .ruff_cache \) -prune -exec rm -rf {} +
