# ==============================================================================
# FMIP FastAPI Backend & Multi-Agent Intelligence Engine - Production Dockerfile
# ==============================================================================
FROM python:3.11-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    UV_HTTP_TIMEOUT=180

WORKDIR /app

# All dependencies ship prebuilt manylinux wheels (psycopg[binary], lxml, matplotlib, scipy)
COPY requirements.txt /app/requirements.txt
RUN --mount=type=cache,target=/root/.cache/uv \
    uv pip install --system -r /app/requirements.txt

COPY . /app

# Create non-root institutional execution user
RUN useradd -m -u 1001 fmip_app && \
    mkdir -p /app/storage/reports/pdf /app/storage/reports/excel && \
    chown -R fmip_app:fmip_app /app

USER fmip_app

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health', timeout=3)" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
