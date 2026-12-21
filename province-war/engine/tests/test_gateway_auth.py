"""Test xác thực token của GameGateway (không mở cổng mạng thật)."""
import asyncio
import pytest

from app.gateway.game_gateway import GameGateway


class FakeWS:
    def __init__(self, path="/?session_id=s1&role=unity&token=abc"):
        self.path = path
        self.sent = []
        self.closed = None
        self.gateway = None
        self.clients_on_welcome = None

    async def send(self, msg):
        self.sent.append(msg)
        if self.gateway is not None:
            self.clients_on_welcome = {k: dict(v) for k, v in self.gateway.clients.items()}

    async def close(self, code=1000, reason=""):
        self.closed = (code, reason)

    async def __aiter__(self):
        return
        yield


class TestGatewayAuth:
    def test_reject_missing_or_wrong_token(self):
        gw = GameGateway("redis://localhost:6379/0", auth_token="secret")
        ws = FakeWS("/?session_id=s1&role=unity&token=wrong")
        asyncio.run(gw._handle_client(ws))
        assert ws.closed and ws.closed[0] == 4003
        assert not gw.clients

    def test_accept_correct_token(self):
        gw = GameGateway("redis://localhost:6379/0", auth_token="secret")
        ws = FakeWS("/?session_id=s1&role=unity&token=secret")
        ws.gateway = gw
        asyncio.run(gw._handle_client(ws))
        assert ws.clients_on_welcome and ws.clients_on_welcome.get("s1")
        assert len(ws.clients_on_welcome["s1"]) == 1
        assert any("gateway.welcome" in m for m in ws.sent)
        assert ws.closed is None

    def test_dev_mode_without_token_configured(self, monkeypatch):
        monkeypatch.delenv("GW_AUTH_TOKEN", raising=False)
        gw = GameGateway("redis://localhost:6379/0")
        ws = FakeWS("/?session_id=s1&role=unity")
        ws.gateway = gw
        asyncio.run(gw._handle_client(ws))
        assert ws.clients_on_welcome and ws.clients_on_welcome.get("s1")
        assert len(ws.clients_on_welcome["s1"]) == 1
