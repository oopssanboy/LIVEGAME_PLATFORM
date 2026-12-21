import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

app = FastAPI(title="Mock Runtime", version="1.0.0")

PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "http://localhost:9200")

RUNTIMES: Dict[str, Dict[str, Any]] = {}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class StartRuntimeRequest(BaseModel):
    request_id: Optional[str] = None
    session_uuid: str
    game_code: str
    game_version: str
    config: Optional[Dict[str, Any]] = None


@app.get("/health")
def health():
    return {"status": "ok", "service": "mock-runtime"}


@app.post("/runtime/start")
def start_runtime(body: StartRuntimeRequest):
    runtime_id = f"mock-{uuid.uuid4().hex[:12]}"
    stream_url = f"{PUBLIC_BASE_URL}/watch/{body.session_uuid}"

    runtime = {
        "runtime_id": runtime_id,
        "session_uuid": body.session_uuid,
        "request_id": body.request_id,
        "game_code": body.game_code,
        "game_version": body.game_version,
        "config": body.config or {},
        "status": "RUNNING",
        "stream_url": stream_url,
        "created_at": utc_now(),
        "stopped_at": None,
    }
    RUNTIMES[runtime_id] = runtime

    return {
        "success": True,
        "data": {
            "runtime_id": runtime_id,
            "stream_url": stream_url,
            "status": "RUNNING",
        },
    }


@app.post("/runtime/{runtime_id}/stop")
def stop_runtime(runtime_id: str):
    # Idempotent: nếu runtime không tồn tại (worker restart), vẫn coi như đã dừng
    runtime = RUNTIMES.get(runtime_id)
    if runtime is not None:
        runtime["status"] = "STOPPED"
        runtime["stopped_at"] = utc_now()

    return {
        "success": True,
        "data": {
            "runtime_id": runtime_id,
            "status": "STOPPED",
        },
    }


@app.get("/runtime/{runtime_id}")
def get_runtime(runtime_id: str):
    runtime = RUNTIMES.get(runtime_id)
    if not runtime:
        raise HTTPException(status_code=404, detail="Runtime not found")
    return {"success": True, "data": runtime}


@app.get("/runtimes")
def list_runtimes():
    return {"success": True, "data": list(RUNTIMES.values())}


@app.get("/watch/{session_uuid}", response_class=HTMLResponse)
def watch(session_uuid: str):
    # Tìm runtime theo session_uuid để hiển thị trạng thái
    matched = next(
        (r for r in RUNTIMES.values() if r["session_uuid"] == session_uuid),
        None,
    )
    status = matched["status"] if matched else "UNKNOWN"
    game = (
        f'{matched["game_code"]} v{matched["game_version"]}'
        if matched
        else "Unknown game"
    )

    return f"""
<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>LiveGame Mock Stream - {session_uuid}</title>
  <style>
    body {{ margin:0; background:#0f172a; color:#e2e8f0; font-family:system-ui,sans-serif; }}
    .wrap {{ max-width: 900px; margin: 40px auto; padding: 0 20px; }}
    .screen {{ position:relative; aspect-ratio:16/9; background:#020617; border-radius:16px;
               border:1px solid #1e293b; overflow:hidden; display:flex; align-items:center;
               justify-content:center; }}
    .live {{ position:absolute; top:14px; left:14px; background:#dc2626; color:#fff;
             font-size:12px; font-weight:700; padding:4px 10px; border-radius:999px;
             display:flex; align-items:center; gap:6px; }}
    .dot {{ width:8px; height:8px; border-radius:50%; background:#fff; animation:pulse 1s infinite; }}
    @keyframes pulse {{ 0%,100% {{ opacity:1; }} 50% {{ opacity:.25; }} }}
    .meta {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr));
             gap:12px; margin-top:18px; }}
    .card {{ background:#111827; border:1px solid #1f2937; border-radius:12px; padding:12px 14px; }}
    .label {{ font-size:11px; text-transform:uppercase; color:#94a3b8; }}
    .value {{ margin-top:4px; font-size:14px; font-weight:600; word-break:break-all; }}
  </style>
</head>
<body>
  <div class="wrap">
    <h2>Mock Livestream Player</h2>
    <div class="screen">
      <div class="live"><span class="dot"></span> {status}</div>
      <div style="text-align:center">
        <div style="font-size:20px;font-weight:700;">{game}</div>
        <div style="margin-top:8px;color:#94a3b8;font-size:13px;">Session: {session_uuid}</div>
        <div style="margin-top:20px;font-size:13px;color:#64748b;">
          (Đây là stream giả lập từ mock-runtime)
        </div>
      </div>
    </div>

    <div class="meta">
      <div class="card"><div class="label">Session UUID</div><div class="value">{session_uuid}</div></div>
      <div class="card"><div class="label">Game</div><div class="value">{game}</div></div>
      <div class="card"><div class="label">Status</div><div class="value">{status}</div></div>
      <div class="card"><div class="label">Runtime ID</div><div class="value">{matched["runtime_id"] if matched else "—"}</div></div>
    </div>
  </div>
</body>
</html>
"""