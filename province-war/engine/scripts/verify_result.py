"""
Script kiểm tra kết quả trận trong PostgreSQL.

Cách sử dụng:
    python scripts/verify_result.py <match_id>
"""

import asyncio
import sys
import asyncpg
from dotenv import load_dotenv
import os

load_dotenv()

async def verify_match(match_id: str):
    """Kiểm tra kết quả trận trong database."""
    database_url = os.getenv('DATABASE_URL')
    
    conn = await asyncpg.connect(database_url)
    
    try:
        # 1. Kiểm tra war_matches
        match = await conn.fetchrow("""
            SELECT 
                id, session_id, status, rope_final, 
                winner_side, end_reason, version,
                started_at, ended_at
            FROM war_matches
            WHERE id = $1
        """, match_id)
        
        if not match:
            print(f"❌ Không tìm thấy trận {match_id}")
            return
        
        print("=" * 70)
        print(f"KẾT QUẢ TRẬN {match_id}")
        print("=" * 70)
        print(f"Session ID:    {match['session_id']}")
        print(f"Trạng thái:    {match['status']}")
        print(f"Vị trí dây:    {match['rope_final']}")
        print(f"Phe thắng:     {match['winner_side'] or 'Hòa'}")
        print(f"Lý do:         {match['end_reason']}")
        print(f"Version:       {match['version']}")
        print(f"Bắt đầu:       {match['started_at']}")
        print(f"Kết thúc:      {match['ended_at']}")
        
        # 2. Kiểm tra war_match_sides
        sides = await conn.fetch("""
            SELECT side, region_id, active_viewers_peak,
                raw_force_total, skill_displacement
            FROM war_match_sides
            WHERE match_id = $1
            ORDER BY side
        """, match_id)
        
        print("\n" + "-" * 70)
        print("THÔNG TIN HAI PHE:")
        print("-" * 70)
        for side in sides:
            print(f"Phe {side['side']}:")
            print(f"  Region ID:          {side['region_id']}")
            print(f"  Active viewers:     {side['active_viewers_peak']}")
            print(f"  Raw force total:    {side['raw_force_total']}")
            print(f"  Skill displacement: {side['skill_displacement']}")
        
        # 3. Kiểm tra war_contributions
        contributions = await conn.fetch("""
            SELECT viewer_id, side, likes, cheers, gifts, gift_coins, points
            FROM war_contributions
            WHERE match_id = $1
            ORDER BY points DESC
            LIMIT 10
        """, match_id)
        
        print("\n" + "-" * 70)
        print("TOP 10 CỔ ĐỘNG VIÊN:")
        print("-" * 70)
        if contributions:
            for i, contrib in enumerate(contributions, 1):
                print(f"{i:2d}. Phe {contrib['side']} - Viewer {contrib['viewer_id']}: "
                      f"{contrib['points']} điểm "
                      f"({contrib['likes']} likes, {contrib['cheers']} cheers)"
                      f"({contrib['gifts']} quà, {contrib['gift_coins']} xu)")
        else:
            print("Không có đóng góp nào")
        
        print("=" * 70)

        skills = await conn.fetch("""
            SELECT 
                side, tier, skill, coins, displacement, applied
            FROM war_skill_activations
            WHERE match_id = $1
            ORDER BY activated_at
        """, match_id)

        print("\n" + "-" * 70)
        print("KỸ NĂNG ĐÃ KÍCH HOẠT:")
        print("-" * 70)
        if skills:
            for i, skill in enumerate(skills, 1):
                status = "✓" if skill['applied'] else "✗ (vượt ngân sách)"
                disp = f", đẩy {skill['displacement']:+.1f}" if skill['displacement'] > 0 else ""
                print(f"  {i:2d}. Phe {skill['side']} - Tier {skill['tier']} ({skill['skill']}) "
                    f"- {skill['coins']} xu{disp} {status}")
            print(f"\n  Tổng số: {len(skills)} kích hoạt")
        else:
            print("  Không có kỹ năng nào")
        
    finally:
        await conn.close()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("❌ Thiếu match_id")
        print("Cách dùng: python scripts/verify_result.py <match_id>")
        sys.exit(1)
    
    match_id = sys.argv[1]
    asyncio.run(verify_match(match_id))