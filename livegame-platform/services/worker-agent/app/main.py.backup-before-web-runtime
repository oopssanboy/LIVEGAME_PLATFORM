import asyncio
import os
import signal
import socket
import subprocess
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel

WORKER_AGENT_TOKEN = os.getenv("WORKER_AGENT_TOKEN", "")
RTMP_BASE_URL = os.getenv("RTMP_BASE_URL", "rtmp://mediamtx:1935/live").rstrip("/")
HLS_PUBLIC_BASE_URL = os.getenv("HLS_PUBLIC_BASE_URL", "http://localhost:8888/live").rstrip("/")
API_BASE_URL = os.getenv("API_BASE_URL", "http://api:8000").rstrip("/")
WORKER_CODE = os.getenv("WORKER_CODE", "worker-01")
WORKER_HOSTNAME = os.getenv("WORKER_HOSTNAME", socket.gethostname())
MAX_SESSIONS = int(os.getenv("MAX_SESSIONS", "4"))
HEARTBEAT_INTERVAL = int(os.getenv("HEARTBEAT_INTERVAL", "15"))

# runtime_id -> { session_uuid, process, stream_url, status, created_at }
RUNTIMES: Dict[str, Dict[str, Any]] = {}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def auth_header() -> Dict[str, str]:
    return {"Authorization": f"Bearer {WORKER_AGENT_TOKEN}"}


async def verify_token(authorization: Optional[str] = Header(default=None)):
    if not WORKER_AGENT_TOKEN:
        raise HTTPException(status_code=500, detail="WORKER_AGENT_TOKEN not configured")
    if authorization != f"Bearer {WORKER_AGENT_TOKEN}":
        raise HTTPException(status_code=401, detail="Invalid worker token")
    return True


class CreateRuntimeRequest(BaseModel):
    request_id: Optional[str] = None
    session_uuid: str
    game_code: str
    game_version: str
    config: Optional[Dict[str, Any]] = None


def build_ffmpeg_command(session_uuid: str, game_code: str, game_version: str) -> list[str]:
    rtmp_url = f"{RTMP_BASE_URL}/{session_uuid}"
    overlay_text = f"LiveGame {game_code} v{game_version} | {session_uuid[:8]}"

    # Sinh video 1280x720 @ 30fps với testsrc2 + overlay chữ
    return [
        "ffmpeg",
        "-hide_banner",
        "-loglevel", "warning",
        "-re",
        "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30",
        "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100",
        "-vf", (
            f"drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:"
            f"text='{overlay_text}':fontcolor=white:fontsize=28:"
            f"x=(w-text_w)/2:y=h-80:box=1:boxcolor=black@0.5:boxborderw=12"
        ),
        "-c:v", "libx264", "-preset", "veryfast", "-tune", "zerolatency",
        "-pix_fmt", "yuv420p", "-g", "60", "-b:v", "1500k",
        "-c:a", "aac", "-b:a", "128k",
        "-f", "flv", rtmp_url,
    ]


async def notify_live_with_retry(session_uuid: str, attempts: int = 8, delay: float = 1.0):
    url = f"{API_BASE_URL}/api/v1/internal/sessions/{session_uuid}/live"
    async with httpx.AsyncClient(timeout=5.0) as client:
        for _ in range(attempts):
            try:
                res = await client.post(url, headers=auth_header())
                if res.status_code == 200:
                    return
            except Exception:
                pass
            await asyncio.sleep(delay)


async def send_heartbeat():
    active = sum(1 for r in RUNTIMES.values() if r["status"] == "RUNNING")
    payload = {
        "code": WORKER_CODE,
        "hostname": WORKER_HOSTNAME,
        "status": "online",
        "max_sessions": MAX_SESSIONS,
        "active_sessions": active,
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            await client.post(
                f"{API_BASE_URL}/api/v1/internal/workers/heartbeat",
                json=payload,
                headers=auth_header(),
            )
    except Exception:
        pass


async def heartbeat_loop():
    while True:
        try:
            await send_heartbeat()
        except Exception:
            pass
        await asyncio.sleep(HEARTBEAT_INTERVAL)


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(heartbeat_loop())
    try:
        yield
    finally:
        task.cancel()
        # Dọn dẹp tất cả ffmpeg khi worker-agent tắt
        for rt in RUNTIMES.values():
            proc: Optional[subprocess.Popen] = rt.get("process")
            if proc and proc.poll() is None:
                try:
                    proc.terminate()
                except Exception:
                    pass


app = FastAPI(title="Worker Agent", version="2.0.0", lifespan=lifespan)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "worker-agent",
        "worker_code": WORKER_CODE,
        "active_runtimes": sum(1 for r in RUNTIMES.values() if r["status"] == "RUNNING"),
    }


@app.post("/internal/v1/runtimes", dependencies=[Depends(verify_token)])
async def create_runtime(body: CreateRuntimeRequest):
    # Dọn các runtime đã chết trước khi tạo mới
    for rid, rt in list(RUNTIMES.items()):
        proc: Optional[subprocess.Popen] = rt.get("process")
        if proc and proc.poll() is not None:
            rt["status"] = "STOPPED"
            RUNTIMES.pop(rid, None)

    running = sum(1 for r in RUNTIMES.values() if r["status"] == "RUNNING")
    if running >= MAX_SESSIONS:
        raise HTTPException(status_code=409, detail="Worker đã đạt max_sessions")

    runtime_id = f"rt-{body.session_uuid[:8]}-{int(datetime.now().timestamp())}"
    stream_url = f"{HLS_PUBLIC_BASE_URL}/{body.session_uuid}/index.m3u8"

    cmd = build_ffmpeg_command(
        body.session_uuid,
        body.game_code,
        body.game_version,
    )

    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Không chạy được ffmpeg: {exc}")

    RUNTIMES[runtime_id] = {
        "runtime_id": runtime_id,
        "session_uuid": body.session_uuid,
        "status": "RUNNING",
        "stream_url": stream_url,
        "process": proc,
        "created_at": utc_now(),
    }

    # Cho ffmpeg 1-2 giây khởi động trước khi báo LIVE
    await asyncio.sleep(1.5)
    asyncio.create_task(notify_live_with_retry(body.session_uuid))

    return {
        "success": True,
        "data": {
            "runtime_id": runtime_id,
            "stream_url": stream_url,
            "status": "RUNNING",
        },
    }


@app.post("/internal/v1/runtimes/{runtime_id}/stop", dependencies=[Depends(verify_token)])
async def stop_runtime(runtime_id: str):
    rt = RUNTIMES.get(runtime_id)

    if rt:
        proc: Optional[subprocess.Popen] = rt.get("process")
        if proc and proc.poll() is None:
            try:
                proc.send_signal(signal.SIGTERM)
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
            except Exception:
                pass
        rt["status"] = "STOPPED"
        rt["stopped_at"] = utc_now()

    # Idempotent: nếu không tìm thấy runtime (worker restart) vẫn trả STOPPED
    return {
        "success": True,
        "data": {
            "runtime_id": runtime_id,
            "status": "STOPPED",
        },
    }


@app.get("/internal/v1/runtimes/{runtime_id}", dependencies=[Depends(verify_token)])
def get_runtime(runtime_id: str):
    rt = RUNTIMES.get(runtime_id)
    if not rt:
        raise HTTPException(status_code=404, detail="Runtime not found")
    return {
        "success": True,
        "data": {
            "runtime_id": rt["runtime_id"],
            "session_uuid": rt["session_uuid"],
            "status": rt["status"],
            "stream_url": rt["stream_url"],
            "created_at": rt["created_at"],
        },
    }