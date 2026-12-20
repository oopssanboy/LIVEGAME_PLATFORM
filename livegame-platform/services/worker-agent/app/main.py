import os
import secrets

import httpx
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field


app = FastAPI(
    title="LiveGame Worker Agent",
    version="1.0.0",
)

security = HTTPBearer()

WORKER_AGENT_TOKEN = os.getenv("WORKER_AGENT_TOKEN", "")
MOCK_RUNTIME_URL = os.getenv(
    "MOCK_RUNTIME_URL",
    "http://mock-runtime:9000",
).rstrip("/")


class RuntimeCreateRequest(BaseModel):
    request_id: str = Field(min_length=1, max_length=128)
    session_uuid: str
    game_code: str
    game_version: str
    config: dict = Field(default_factory=dict)


async def verify_token(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if not WORKER_AGENT_TOKEN:
        raise HTTPException(
            status_code=503,
            detail="Worker Agent token is not configured",
        )

    if not secrets.compare_digest(
        credentials.credentials,
        WORKER_AGENT_TOKEN,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid service token",
        )

    return True


async def runtime_request(
    method: str,
    path: str,
    payload: dict | None = None,
):
    url = f"{MOCK_RUNTIME_URL}{path}"

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.request(
                method=method,
                url=url,
                json=payload,
            )

        response.raise_for_status()
        return response.json()

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Mock Runtime request timed out",
        )

    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=exc.response.status_code,
            detail="Mock Runtime rejected the request",
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=503,
            detail="Mock Runtime is unavailable",
        )


@app.get("/health")
async def health():
    try:
        runtime_health = await runtime_request(
            "GET",
            "/health",
        )

        return {
            "success": True,
            "service": "worker-agent",
            "status": "healthy",
            "runtime": runtime_health,
        }

    except HTTPException:
        raise HTTPException(
            status_code=503,
            detail="Worker Agent is running but runtime is unavailable",
        )


@app.post("/internal/v1/runtimes")
async def create_runtime(
    payload: RuntimeCreateRequest,
    _: bool = Depends(verify_token),
):
    return await runtime_request(
        "POST",
        "/runtimes",
        payload.model_dump(),
    )


@app.get("/internal/v1/runtimes/{runtime_id}")
async def get_runtime(
    runtime_id: str,
    _: bool = Depends(verify_token),
):
    return await runtime_request(
        "GET",
        f"/runtimes/{runtime_id}",
    )


@app.post("/internal/v1/runtimes/{runtime_id}/stop")
async def stop_runtime(
    runtime_id: str,
    _: bool = Depends(verify_token),
):
    return await runtime_request(
        "POST",
        f"/runtimes/{runtime_id}/stop",
    )