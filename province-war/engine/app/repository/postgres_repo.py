"""
PostgresRepository - Thao tác với PostgreSQL.

Tại sao cần file này?
- Tách biệt logic game (Engine) và data access (SQL)
- Dễ test, dễ bảo trì
- Quản lý transaction, connection pool
"""

import json
import uuid
import asyncpg
from typing import Optional, Dict, Any, List
from app.core.match import Match
from app.core.enums import Side as SideEnum


class PostgresRepository:
    """Repository cho PostgreSQL."""

    def __init__(self, database_url: str):
        """
        Khởi tạo repository.
        
        Args:
            database_url: URL kết nối PostgreSQL
        """
        self.database_url = database_url
        self.pool: Optional[asyncpg.Pool] = None

    async def connect(self) -> None:
        """Tạo connection pool."""
        self.pool = await asyncpg.create_pool(
            self.database_url,
            min_size=2,
            max_size=10,
            command_timeout=30
        )

    async def close(self) -> None:
        """Đóng connection pool."""
        if self.pool:
            await self.pool.close()

    # ============================================================
    # DỮ LIỆU TỈNH / TRẬN
    # ============================================================

    async def load_regions(self) -> List[Dict[str, Any]]:
        """Đọc danh sách tỉnh thành."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT id, code, name FROM regions ORDER BY id"
            )
        return [dict(r) for r in rows]

    async def load_region_aliases(self) -> List[Dict[str, Any]]:
        """Đọc bảng alias tên tỉnh."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT region_id, alias_normalized FROM region_aliases"
            )
        return [dict(r) for r in rows]

    async def load_match(self, match_id: str) -> Optional[Dict[str, Any]]:
        """Đọc thông tin trận + tên/ mã tỉnh hai phe."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow("""
                SELECT m.id, m.session_id, m.status, m.mode,
                       m.region_a_id, m.region_b_id, m.config_snapshot,
                       m.season_id,
                       ra.code AS region_a_code, ra.name AS region_a_name,
                       rb.code AS region_b_code, rb.name AS region_b_name,
                       s.account_id
                FROM war_matches m
                JOIN regions ra ON ra.id = m.region_a_id
                JOIN regions rb ON rb.id = m.region_b_id
                LEFT JOIN live_sessions s ON s.id = m.session_id
                WHERE m.id = $1
            """, match_id)
        return dict(row) if row else None

    async def update_config_snapshot(self, match_id: str, config: dict) -> None:
        """Ghi config_snapshot thực tế engine dùng cho trận (đặc tả 9.4)."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        async with self.pool.acquire() as conn:
            await conn.execute("""
                UPDATE war_matches
                SET config_snapshot = $1::jsonb
                WHERE id = $2
            """, json.dumps(config, ensure_ascii=False), match_id)
    
    async def save_match_result(self, match: Match) -> None:
        """
        Lưu kết quả trận vào database.
        
        Bao gồm:
        - Cập nhật war_matches (status, rope_final, winner_side, end_reason)
        - Cập nhật war_match_sides (active_viewers_peak, raw_force_total)
        
        Args:
            match: Trận đấu đã kết thúc
        """
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                # 1. Cập nhật war_matches (chỉ lần đầu trận còn hoạt động)
                await conn.execute("""
                    UPDATE war_matches
                    SET
                        status = $1,
                        rope_final = $2,
                        winner_side = $3,
                        end_reason = $4,
                        ended_at = COALESCE(ended_at, now()),
                        version = $5,
                        config_snapshot = $7::jsonb
                    WHERE id = $6 AND status NOT IN ('RESULT', 'CANCELLED')
                """,
                    match.phase.name,
                    match.rope.position,
                    match.winner.value if match.winner else None,
                    match.end_reason.name if match.end_reason else None,
                    match.version,
                    match.match_id,
                    json.dumps(match.config_snapshot, ensure_ascii=False),
                )

                # 2. Cập nhật war_match_sides (idempotent: ghi đè giá trị tổng)
                for side_key, side in [('A', match.side_a), ('B', match.side_b)]:
                    raw_total = side.raw_force_total
                    if raw_total <= 0:
                        # fallback cho dữ liệu cũ
                        raw_total = side.total_likes + side.total_cheers * 5
                    await conn.execute("""
                        UPDATE war_match_sides
                        SET
                            active_viewers_peak = $1,
                            raw_force_total = $2
                        WHERE match_id = $3 AND side = $4
                    """,
                        side.active_viewers_peak or side.active_viewers,
                        int(raw_total),
                        match.match_id,
                        side_key,
                    )

                print(f"✓ Đã lưu kết quả trận {match.match_id} vào database")
    
    async def save_contributions(self, match: Match) -> None:
        """Lưu đóng góp của từng viewer, bao gồm gift_coins."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")

        contributions = []
        for side_enum, side in [(SideEnum.A, match.side_a), (SideEnum.B, match.side_b)]:
            for viewer_id, contrib in side.viewer_contributions.items():
                if contrib['points'] > 0:
                    contributions.append({
                        'viewer_id': viewer_id,
                        'side': side_enum.value,
                        'likes': contrib['likes'],
                        'cheers': contrib['cheers'],
                        'gifts': contrib['gifts'],
                        'gift_coins': contrib.get('gift_coins', 0),
                        'points': contrib['points'],
                    })

        if not contributions:
            print("⚠️  Không có đóng góp nào để lưu")
            return

        async with self.pool.acquire() as conn:
            async with conn.transaction():
                for contrib in contributions:
                    await conn.execute("""
                        INSERT INTO live_viewers (platform_user_id, display_name)
                        VALUES ($1, $2)
                        ON CONFLICT (platform_user_id) DO NOTHING
                    """, contrib['viewer_id'], f"Viewer {contrib['viewer_id']}")

                    viewer_db_id = await conn.fetchval("""
                        SELECT id FROM live_viewers WHERE platform_user_id = $1
                    """, contrib['viewer_id'])

                    await conn.execute("""
                        INSERT INTO war_contributions
                            (match_id, viewer_id, side, likes, cheers,
                             gifts, gift_coins, points)
                        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                        ON CONFLICT (match_id, viewer_id) DO NOTHING
                    """,
                        match.match_id, viewer_db_id, contrib['side'],
                        contrib['likes'], contrib['cheers'],
                        contrib['gifts'], contrib['gift_coins'],
                        contrib['points'],
                    )
        print(f"✓ Đã lưu {len(contributions)} đóng góp vào database")

    async def save_pg_snapshot(self, match_id: str, snapshot: dict) -> None:
        """Lưu snapshot dự phòng vào PostgreSQL (đặc tả 14.2)."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        async with self.pool.acquire() as conn:
            await conn.execute("""
                INSERT INTO war_match_snapshots (match_id, snapshot, updated_at)
                VALUES ($1, $2::jsonb, now())
                ON CONFLICT (match_id) DO UPDATE SET
                    snapshot = EXCLUDED.snapshot,
                    updated_at = now()
            """, match_id, json.dumps(snapshot, ensure_ascii=False))

    async def load_pg_snapshot(self, match_id: str) -> Optional[dict]:
        """Đọc snapshot dự phòng gần nhất trong PostgreSQL."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT snapshot FROM war_match_snapshots WHERE match_id = $1",
                match_id,
            )
        if not row or row["snapshot"] is None:
            return None
        return json.loads(row["snapshot"])

    async def upsert_viewer_profiles(self, account_id, viewers: dict) -> None:
        """Lưu quê quán + điểm tích lũy của viewer (bảng war_viewer_profiles)."""
        if not self.pool or account_id is None:
            return
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                for viewer_id, data in viewers.items():
                    home_region_id = data.get("home_region_id")
                    if home_region_id is None:
                        continue
                    await conn.execute("""
                        INSERT INTO war_viewer_profiles
                            (account_id, platform_user_id, home_region_id,
                             total_points, updated_at)
                        VALUES ($1, $2, $3, $4, now())
                        ON CONFLICT (account_id, platform_user_id) DO UPDATE SET
                            home_region_id = COALESCE(
                                war_viewer_profiles.home_region_id,
                                EXCLUDED.home_region_id
                            ),
                            total_points = war_viewer_profiles.total_points + EXCLUDED.total_points,
                            updated_at = now()
                    """,
                        account_id, viewer_id, home_region_id,
                        int(data.get("points", 0)),
                    )
        
    async def update_match_started(self, match_id: str) -> None:
        """Đánh dấu trận đã bắt đầu."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        
        async with self.pool.acquire() as conn:
            await conn.execute("""
                UPDATE war_matches
                SET started_at = now(), status = 'FIGHTING'
                WHERE id = $1
            """, match_id)
            
    async def save_skill_activations(self, match: Match, activations: list,
                                      skill_states: dict = None) -> None:
        """Lưu kích hoạt kỹ năng VÀ cập nhật skill_displacement cho mỗi side."""
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")

        if not activations:
            print("⚠️  Không có kích hoạt kỹ năng nào để lưu")
            return

        async with self.pool.acquire() as conn:
            async with conn.transaction():
                # Cập nhật skill_displacement cho mỗi side
                if skill_states:
                    for side_key, side_obj, state_data in [
                        ('A', match.side_a, skill_states.get('A', {})),
                        ('B', match.side_b, skill_states.get('B', {})),
                    ]:
                        budget_used = state_data.get('budget_used', 0) if isinstance(state_data, dict) else 0
                        await conn.execute("""
                            UPDATE war_match_sides
                            SET skill_displacement = $1
                            WHERE match_id = $2 AND side = $3
                        """, budget_used, match.match_id, side_key)

                for act in activations:
                    await conn.execute("""
                        INSERT INTO live_viewers (platform_user_id, display_name)
                        VALUES ($1, $2)
                        ON CONFLICT (platform_user_id) DO NOTHING
                    """, act['viewer_id'], f"Viewer {act['viewer_id']}")

                    viewer_db_id = await conn.fetchval("""
                        SELECT id FROM live_viewers WHERE platform_user_id = $1
                    """, act['viewer_id'])

                    await conn.execute("""
                        INSERT INTO war_skill_activations
                            (match_id, side, viewer_id, gift_event_id, coins, tier,
                             skill, applied, displacement, activated_at)
                        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
                        ON CONFLICT (match_id, gift_event_id) DO NOTHING
                    """,
                        match.match_id, act['side'], viewer_db_id,
                        act['gift_event_id'], act['coins'], act['tier'],
                        act['skill_name'], act['applied'], act['displacement'],
                    )
        print(f"✓ Đã lưu {len(activations)} kích hoạt kỹ năng vào database")