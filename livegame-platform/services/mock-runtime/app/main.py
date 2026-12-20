from datetime import datetime, timezone
from threading import Lock
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field


app = FastAPI(
    title="LiveGame Mock Runtime",
    version="1.0.0",
)

runtimes: dict[str, dict] = {}
runtime_lock = Lock()


class RuntimeCreateRequest(BaseModel):
    request_id: str = Field(min_length=1, max_length=128)
    session_uuid: str
    game_code: str
    game_version: str
    config: dict = Field(default_factory=dict)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@app.get("/health")
def health():
    return {
        "success": True,
        "service": "mock-runtime",
        "status": "healthy",
    }


@app.post("/runtimes")
def create_runtime(payload: RuntimeCreateRequest):
    with runtime_lock:
        # Idempotency: một request_id chỉ tạo một runtime.
        for runtime in runtimes.values():
            if runtime["request_id"] == payload.request_id:
                return {
                    "success": True,
                    "data": runtime,
                    "reused": True,
                }

        runtime_id = str(uuid4())

        runtime = {
            "runtime_id": runtime_id,
            "request_id": payload.request_id,
            "session_uuid": payload.session_uuid,
            "game_code": payload.game_code,
            "game_version": payload.game_version,
            "status": "RUNNING",
            "stream_url": None,
            "config": payload.config,
            "created_at": utc_now(),
            "stopped_at": None,
        }

        runtimes[runtime_id] = runtime

        return {
            "success": True,
            "data": runtime,
            "reused": False,
        }


@app.get("/runtimes/{runtime_id}")
def get_runtime(runtime_id: str):
    runtime = runtimes.get(runtime_id)

    if runtime is None:
        raise HTTPException(
            status_code=404,
            detail="Runtime not found",
        )

    return {
        "success": True,
        "data": runtime,
    }


@app.post("/runtimes/{runtime_id}/stop")
def stop_runtime(runtime_id: str):
    with runtime_lock:
        runtime = runtimes.get(runtime_id)

        if runtime is None:
            raise HTTPException(
                status_code=404,
                detail="Runtime not found",
            )

        if runtime["status"] != "STOPPED":
            runtime["status"] = "STOPPED"
            runtime["stopped_at"] = utc_now()

        return {
            "success": True,
            "data": runtime,
        }