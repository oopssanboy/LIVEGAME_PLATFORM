FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOME=/home/worker \
    DISPLAY=:99 \
    XDG_RUNTIME_DIR=/tmp/runtime-worker

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    chromium \
    chromium-sandbox \
    xvfb \
    xauth \
    pulseaudio \
    pulseaudio-utils \
    fonts-dejavu-core \
    fonts-liberation \
    fonts-noto-color-emoji \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system worker \
    && useradd --system \
        --gid worker \
        --create-home \
        --home-dir /home/worker \
        worker \
    && mkdir -p /app /tmp/runtime-worker \
    && chown -R worker:worker /app /home/worker /tmp/runtime-worker \
    && chmod 700 /tmp/runtime-worker

WORKDIR /app

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=worker:worker app ./app

USER worker

EXPOSE 9100

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "9100"]