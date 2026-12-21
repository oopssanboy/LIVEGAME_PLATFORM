"""
PostgresRepository - Thao tác với PostgreSQL.

Tại sao cần file này?
- Tách biệt logic game (Engine) và data access (SQL)
- Dễ test, dễ bảo trì
- Quản lý transaction, connection pool
"""

import asyncpg
from typing import Optional, Dict, Any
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
                # 1. Cập nhật war_matches
                await conn.execute("""
                    UPDATE war_matches
                    SET 
                        status = $1,
                        rope_final = $2,
                        winner_side = $3,
                        end_reason = $4,
                        ended_at = now(),
                        version = $5
                    WHERE id = $6
                """, 
                    match.phase.name,
                    match.rope.position,
                    match.winner.value if match.winner else None,
                    match.end_reason.name if match.end_reason else None,
                    match.version,
                    match.match_id
                )
                
                # 2. Cập nhật war_match_sides cho phe A
                await conn.execute("""
                    UPDATE war_match_sides
                    SET 
                        active_viewers_peak = $1,
                        raw_force_total = $2
                    WHERE match_id = $3 AND side = 'A'
                """,
                    match.side_a.active_viewers,
                    int(match.side_a.total_likes + match.side_a.total_cheers * 5),
                    match.match_id
                )
                
                # 3. Cập nhật war_match_sides cho phe B
                await conn.execute("""
                    UPDATE war_match_sides
                    SET 
                        active_viewers_peak = $1,
                        raw_force_total = $2
                    WHERE match_id = $3 AND side = 'B'
                """,
                    match.side_b.active_viewers,
                    int(match.side_b.total_likes + match.side_b.total_cheers * 5),
                    match.match_id
                )
                
                print(f"✓ Đã lưu kết quả trận {match.match_id} vào database")
    
    async def save_contributions(self, match: Match) -> None:
        """
        Lưu đóng góp của từng viewer.
        Đọc từ viewer_contributions (tồn tại suốt trận),
        KHÔNG phải viewer_likes_this_tick (bị reset mỗi tick).
        """
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        
        # Thu thập contributions từ viewer_contributions của cả hai phe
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
                        'points': contrib['points']
                    })
        
        if not contributions:
            print("⚠️  Không có đóng góp nào để lưu")
            return
        
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                for contrib in contributions:
                    # Đảm bảo viewer tồn tại trong live_viewers
                    await conn.execute("""
                        INSERT INTO live_viewers (platform_user_id, display_name)
                        VALUES ($1, $2)
                        ON CONFLICT (platform_user_id) DO NOTHING
                    """, contrib['viewer_id'], f"Viewer {contrib['viewer_id']}")
                    
                    # Lấy viewer_id (bigint) từ platform_user_id
                    viewer_db_id = await conn.fetchval("""
                        SELECT id FROM live_viewers 
                        WHERE platform_user_id = $1
                    """, contrib['viewer_id'])
                    
                    # Insert hoặc update contribution (idempotent)
                    await conn.execute("""
                        INSERT INTO war_contributions 
                        (match_id, viewer_id, side, likes, cheers, gifts, gift_coins, points)
                        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                        ON CONFLICT (match_id, viewer_id) 
                        DO UPDATE SET
                            likes = war_contributions.likes + EXCLUDED.likes,
                            cheers = war_contributions.cheers + EXCLUDED.cheers,
                            gifts = war_contributions.gifts + EXCLUDED.gifts,
                            points = war_contributions.points + EXCLUDED.points
                    """,
                        match.match_id,
                        viewer_db_id,
                        contrib['side'],
                        contrib['likes'],
                        contrib['cheers'],
                        contrib['gifts'],
                        0,  # gift_coins - chưa có trong mock
                        contrib['points']
                    )
        
        print(f"✓ Đã lưu {len(contributions)} đóng góp vào database")
        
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
    
    async def save_skill_activations(self, match: Match, activations: list) -> None:
        """
        Lưu các kích hoạt kỹ năng vào database.
        
        Args:
            match: Trận đấu
            activations: Danh sách dict từ SkillManager.activations
        """
        if not self.pool:
            raise RuntimeError("Repository chưa được kết nối")
        
        if not activations:
            print("⚠️  Không có kích hoạt kỹ năng nào để lưu")
            return
    
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                for act in activations:
                    # Đảm bảo viewer tồn tại trong live_viewers
                    await conn.execute("""
                        INSERT INTO live_viewers (platform_user_id, display_name)
                        VALUES ($1, $2)
                        ON CONFLICT (platform_user_id) DO NOTHING
                    """, act['viewer_id'], f"Viewer {act['viewer_id']}")
                    
                    # Lấy viewer_id (bigint) từ platform_user_id
                    viewer_db_id = await conn.fetchval("""
                        SELECT id FROM live_viewers 
                        WHERE platform_user_id = $1
                    """, act['viewer_id'])
                    
                    # Insert skill activation (idempotent nhờ UNIQUE constraint)
                    await conn.execute("""
                        INSERT INTO war_skill_activations 
                        (match_id, side, viewer_id, gift_event_id, coins, tier, 
                        skill, applied, displacement, activated_at)
                        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
                        ON CONFLICT (match_id, gift_event_id) DO NOTHING
                    """,
                        match.match_id,
                        act['side'],
                        viewer_db_id,
                        act['gift_event_id'],
                        act['coins'],
                        act['tier'],
                        act['skill_name'],
                        act['applied'],
                        act['displacement'],
                    )
        
        print(f"✓ Đã lưu {len(activations)} kích hoạt kỹ năng vào database")