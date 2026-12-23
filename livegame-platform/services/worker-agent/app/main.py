import asyncio
import os
import re
import signal
import socket
import subprocess
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from urllib.parse import urlsplit

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel


WORKER_AGENT_TOKEN = os.getenv("WORKER_AGENT_TOKEN", "")
RTMP_BASE_URL = os.getenv(
    "RTMP_BASE_URL", "rtmp://mediamtx:1935/live"
).rstrip("/")
HLS_PUBLIC_BASE_URL = os.getenv(
    "HLS_PUBLIC_BASE_URL", "http://localhost:8888/live"
).rstrip("/")
HLS_INTERNAL_BASE_URL = os.getenv(
    "HLS_INTERNAL_BASE_URL", "http://mediamtx:8888/live"
).rstrip("/")
API_BASE_URL = os.getenv("API_BASE_URL", "http://api:8000").rstrip("/")
WORKER_CODE = os.getenv("WORKER_CODE", "worker-01")
WORKER_HOSTNAME = os.getenv("WORKER_HOSTNAME", socket.gethostname())
MAX_SESSIONS = int(os.getenv("MAX_SESSIONS", "4"))
HEARTBEAT_INTERVAL = int(os.getenv("HEARTBEAT_INTERVAL", "15"))

GAME_WEB_DEFAULT_URL = os.getenv(
    "GAME_WEB_DEFAULT_URL",
    "http://host.docker.internal:3000",
)

GAME_WEB_ALLOWED_ORIGINS = {
    item.strip().rstrip("/").lower()
    for item in os.getenv(
        "GAME_WEB_ALLOWED_ORIGINS",
        GAME_WEB_DEFAULT_URL,
    ).split(",")
    if item.strip()
}

# runtime_id -> { session_uuid, process, stream_url, status, runtime_type, ... }
RUNTIMES: Dict[str, Dict[str, Any]] = {}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def auth_header() -> Dict[str, str]:
    return {"Authorization": f"Bearer {WORKER_AGENT_TOKEN}"}


async def verify_token(authorization: Optional[str] = Header(default=None)):
    if not WORKER_AGENT_TOKEN:
        raise HTTPException(
            status_code=500,
            detail="WORKER_AGENT_TOKEN not configured",
        )

    if authorization != f"Bearer {WORKER_AGENT_TOKEN}":
        raise HTTPException(status_code=401, detail="Invalid worker token")

    return True


class CreateRuntimeRequest(BaseModel):
    request_id: Optional[str] = None
    session_uuid: str
    game_code: str
    game_version: str
    config: Optional[Dict[str, Any]] = None


def build_ffmpeg_command(
    session_uuid: str,
    game_code: str,
    game_version: str,
) -> list[str]:
    rtmp_url = f"{RTMP_BASE_URL}/{session_uuid}"
    overlay_text = (
        f"LiveGame {game_code} v{game_version} | {session_uuid[:8]}"
    )

    # Existing Mock runtime: testsrc2 + sine.
    return [
        "ffmpeg",
        "-hide_banner",
        "-loglevel", "warning",
        "-re",
        "-f", "lavfi",
        "-i", "testsrc2=size=1280x720:rate=30",
        "-f", "lavfi",
        "-i", "sine=frequency=440:sample_rate=44100",
        "-vf",
        (
            "drawtext="
            "fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:"
            f"text='{overlay_text}':"
            "fontcolor=white:fontsize=28:"
            "x=(w-text_w)/2:y=h-80:"
            "box=1:boxcolor=black@0.5:boxborderw=12"
        ),
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-tune", "zerolatency",
        "-pix_fmt", "yuv420p",
        "-g", "60",
        "-b:v", "1500k",
        "-c:a", "aac",
        "-b:a", "128k",
        "-f", "flv",
        rtmp_url,
    ]


def normalize_origin(value: str) -> str:
    try:
        parts = urlsplit(value)

        if (
            parts.scheme.lower() not in ("http", "https")
            or not parts.hostname
            or parts.username is not None
            or parts.password is not None
        ):
            raise ValueError("Invalid URL origin")

        scheme = parts.scheme.lower()
        host = parts.hostname.lower()
        port = parts.port

        if ":" in host and not host.startswith("["):
            host = f"[{host}]"

        netloc = f"{host}:{port}" if port else host

        return f"{scheme}://{netloc}".lower()

    except ValueError as exc:
        raise ValueError(f"Invalid URL/origin: {exc}") from exc


def validate_web_launch_url(config: Dict[str, Any]) -> str:
    requested = config.get("launch_url") or GAME_WEB_DEFAULT_URL

    if not isinstance(requested, str) or not requested.strip():
        raise HTTPException(
            status_code=422,
            detail="Invalid web runtime launch_url",
        )

    requested = requested.strip()

    try:
        parts = urlsplit(requested)
        origin = normalize_origin(requested)
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid launch_url: {exc}",
        )

    if parts.scheme.lower() not in ("http", "https"):
        raise HTTPException(
            status_code=422,
            detail="launch_url must use HTTP or HTTPS",
        )

    if origin not in GAME_WEB_ALLOWED_ORIGINS:
        raise HTTPException(
            status_code=403,
            detail="launch_url origin is not in GAME_WEB_ALLOWED_ORIGINS",
        )

    return requested


def build_web_runtime_command(body: CreateRuntimeRequest) -> list[str]:
    config = body.config or {}

    launch_url = validate_web_launch_url(config)

    resolution = str(config.get("resolution", "1080x1920")).lower()

    if not re.fullmatch(r"[0-9]{3,4}x[0-9]{3,4}", resolution):
        raise HTTPException(
            status_code=422,
            detail="Invalid resolution. Expected WIDTHxHEIGHT.",
        )

    width, height = map(int, resolution.split("x", 1))

    if not (320 <= width <= 3840 and 320 <= height <= 3840):
        raise HTTPException(
            status_code=422,
            detail="Resolution is outside the supported range.",
        )

    try:
        fps = int(config.get("fps", 30))
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="Invalid FPS")

    if fps not in (24, 30, 40, 50, 60):
        raise HTTPException(
            status_code=422,
            detail="FPS must be 24, 30, 40, 50, or 60.",
        )

    rtmp_url = f"{RTMP_BASE_URL}/{body.session_uuid}"

    # Xvfb provides one isolated virtual display per runtime process.
    # app.web_runtime supervises PulseAudio, Chromium and FFmpeg.
    return [
        "xvfb-run",
        "-a",
        "-s",
        f"-screen 0 {width}x{height}x24 -nolisten tcp",
        "python",
        "-m",
        "app.web_runtime",
        "--session-uuid",
        body.session_uuid,
        "--launch-url",
        launch_url,
        "--rtmp-url",
        rtmp_url,
        "--resolution",
        resolution,
        "--fps",
        str(fps),
    ]


def terminate_process_tree(
    proc: Optional[subprocess.Popen],
    timeout: float = 15,
):
    if not proc:
        return

    # All runtimes are launched with start_new_session=True.
    # The supervisor handles SIGTERM and cleans up its own child groups.
    try:
        os.killpg(proc.pid, signal.SIGTERM)
    except ProcessLookupError:
        pass
    except Exception:
        try:
            proc.terminate()
        except Exception:
            pass

    try:
        proc.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass

        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            pass


async def wait_for_hls(
    session_uuid: str,
    timeout: float = 45,
) -> bool:
    playlist_url = (
        f"{HLS_INTERNAL_BASE_URL}/{session_uuid}/index.m3u8"
    )

    deadline = asyncio.get_running_loop().time() + timeout

    async with httpx.AsyncClient(timeout=3.0, follow_redirects=True) as client:
        while asyncio.get_running_loop().time() < deadline:
            try:
                response = await client.get(playlist_url)

                if (
                    response.status_code == 200
                    and response.text.lstrip().startswith("#EXTM3U")
                ):
                    return True

            except httpx.HTTPError:
                pass

            await asyncio.sleep(0.5)

    return False


async def notify_live_with_retry(
    session_uuid: str,
    attempts: int = 8,
    delay: float = 1.0,
):
    url = (
        f"{API_BASE_URL}/api/v1/internal/sessions/"
        f"{session_uuid}/live"
    )

    async with httpx.AsyncClient(timeout=5.0) as client:
        for _ in range(attempts):
            try:
                response = await client.post(
                    url,
                    headers=auth_header(),
                )

                if response.status_code == 200:
                    return

            except httpx.HTTPError:
                pass

            await asyncio.sleep(delay)


async def send_heartbeat():
    active = sum(
        1
        for runtime in RUNTIMES.values()
        if runtime["status"] == "RUNNING"
        and runtime["process"].poll() is None
    )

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
    except httpx.HTTPError:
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

        try:
            await task
        except asyncio.CancelledError:
            pass

        for runtime in RUNTIMES.values():
            terminate_process_tree(runtime.get("process"))


app = FastAPI(
    title="Worker Agent",
    version="2.1.0",
    lifespan=lifespan,
)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "worker-agent",
        "worker_code": WORKER_CODE,
        "active_runtimes": sum(
            1
            for runtime in RUNTIMES.values()
            if runtime["status"] == "RUNNING"
            and runtime["process"].poll() is None
        ),
    }


@app.post(
    "/internal/v1/runtimes",
    dependencies=[Depends(verify_token)],
)
async def create_runtime(body: CreateRuntimeRequest):
    # Remove entries whose main process has already exited.
    for rid, runtime in list(RUNTIMES.items()):
        proc = runtime.get("process")

        if proc and proc.poll() is not None:
            runtime["status"] = (
                "STOPPED" if proc.returncode == 0 else "FAILED"
            )
            RUNTIMES.pop(rid, None)

    running = sum(
        1
        for runtime in RUNTIMES.values()
        if runtime["status"] == "RUNNING"
        and runtime["process"].poll() is None
    )

    if running >= MAX_SESSIONS:
        raise HTTPException(
            status_code=409,
            detail="Worker reached max_sessions",
        )

    config = body.config or {}
    runtime_type = str(config.get("runtime_type", "mock")).lower()

    if runtime_type == "mock":
        cmd = build_ffmpeg_command(
            body.session_uuid,
            body.game_code,
            body.game_version,
        )

    elif runtime_type == "web":
        cmd = build_web_runtime_command(body)

    else:
        raise HTTPException(
            status_code=422,
            detail="Unsupported runtime_type. Use 'mock' or 'web'.",
        )

    runtime_id = (
        f"rt-{body.session_uuid[:8]}-"
        f"{int(datetime.now().timestamp())}"
    )

    stream_url = (
        f"{HLS_PUBLIC_BASE_URL}/{body.session_uuid}/index.m3u8"
    )

    try:
        proc = subprocess.Popen(
            cmd,
            stdin=subprocess.DEVNULL,
            stdout=(
                None if runtime_type == "web"
                else subprocess.DEVNULL
            ),
            stderr=(
                subprocess.STDOUT if runtime_type == "web"
                else subprocess.DEVNULL
            ),
            start_new_session=True,
        )

    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Cannot start {runtime_type} runtime: {exc}",
        )

    RUNTIMES[runtime_id] = {
        "runtime_id": runtime_id,
        "session_uuid": body.session_uuid,
        "runtime_type": runtime_type,
        "status": "RUNNING",
        "stream_url": stream_url,
        "process": proc,
        "created_at": utc_now(),
    }

    if runtime_type == "web":
        ready = await wait_for_hls(body.session_uuid, timeout=90)

        if not ready or proc.poll() is not None:
            terminate_process_tree(proc)
            RUNTIMES.pop(runtime_id, None)

            raise HTTPException(
                status_code=502,
                detail="Web runtime failed to publish a valid HLS playlist.",
            )

    else:
        # Preserve the original Mock startup behavior.
        await asyncio.sleep(1.5)

        if proc.poll() is not None:
            RUNTIMES.pop(runtime_id, None)

            raise HTTPException(
                status_code=502,
                detail="Mock FFmpeg process exited during startup.",
            )

    asyncio.create_task(
        notify_live_with_retry(body.session_uuid)
    )

    return {
        "success": True,
        "data": {
            "runtime_id": runtime_id,
            "stream_url": stream_url,
            "status": "RUNNING",
            "runtime_type": runtime_type,
        },
    }


@app.post(
    "/internal/v1/runtimes/{runtime_id}/stop",
    dependencies=[Depends(verify_token)],
)
async def stop_runtime(runtime_id: str):
    runtime = RUNTIMES.get(runtime_id)

    if runtime:
        proc = runtime.get("process")
        terminate_process_tree(proc)

        runtime["status"] = "STOPPED"
        runtime["stopped_at"] = utc_now()

    return {
        "success": True,
        "data": {
            "runtime_id": runtime_id,
            "status": "STOPPED",
        },
    }


@app.get(
    "/internal/v1/runtimes/{runtime_id}",
    dependencies=[Depends(verify_token)],
)
def get_runtime(runtime_id: str):
    runtime = RUNTIMES.get(runtime_id)

    if not runtime:
        raise HTTPException(
            status_code=404,
            detail="Runtime not found",
        )

    return {
        "success": True,
        "data": {
            "runtime_id": runtime["runtime_id"],
            "session_uuid": runtime["session_uuid"],
            "runtime_type": runtime.get("runtime_type", "mock"),
            "status": runtime["status"],
            "stream_url": runtime["stream_url"],
            "created_at": runtime["created_at"],
        },
    }