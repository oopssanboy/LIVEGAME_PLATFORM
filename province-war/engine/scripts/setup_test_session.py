"""
Tạo live session và dữ liệu thử nghiệm.

Cách sử dụng:
    python scripts/setup_test_session.py
"""

import asyncio
import sys
from pathlib import Path

# Thêm engine vào path
sys.path.insert(0, str(Path(__file__).parent.parent))

from dotenv import load_dotenv
load_dotenv()

import psycopg2
import os


def create_test_session():
    """Tạo session thử nghiệm trong database."""
    conn = psycopg2.connect(os.getenv('DATABASE_URL'))
    
    try:
        with conn.cursor() as cur:
            # Lấy account demo
            cur.execute("SELECT id FROM tiktok_accounts LIMIT 1")
            account = cur.fetchone()
            if not account:
                print("❌ Chưa có tài khoản demo. Chạy migrations trước.")
                return
            account_id = account[0]
            
            # Tạo session
            cur.execute("""
                INSERT INTO live_sessions (account_id, status, started_at)
                VALUES (%s, 'active', now())
                RETURNING id
            """, (account_id,))
            session_id = cur.fetchone()[0]
            
            print(f"✓ Tạo session: {session_id}")
            
            # Lấy 2 vùng cho trận đấu
            cur.execute("""
                SELECT id, code, name FROM regions 
                WHERE code IN ('hanoi', 'hcm')
                ORDER BY id
            """)
            regions = cur.fetchall()
            
            if len(regions) < 2:
                print("❌ Không đủ regions. Chạy migration 002.")
                return
            
            region_a = regions[0]
            region_b = regions[1]
            
            # Tạo trận
            cur.execute("""
                INSERT INTO war_matches 
                (session_id, mode, status, region_a_id, region_b_id, config_snapshot)
                VALUES (%s, 'manual', 'LOBBY', %s, %s, %s)
                RETURNING id
            """, (session_id, region_a[0], region_b[0], 
                  '{"tick_ms": 1000, "fight_s": 150}'))
            match_id = cur.fetchone()[0]
            
            print(f"✓ Tạo trận: {match_id}")
            print(f"  Phe A: {region_a[2]} ({region_a[1]})")
            print(f"  Phe B: {region_b[2]} ({region_b[1]})")
            
            # Tạo sides
            cur.execute("""
                INSERT INTO war_match_sides (match_id, side, region_id)
                VALUES (%s, 'A', %s), (%s, 'B', %s)
            """, (match_id, region_a[0], match_id, region_b[0]))
            
            print("✓ Tạo sides")
            
            conn.commit()
            
            print(f"\n{'='*50}")
            print("SETUP HOÀN THÀNH!")
            print(f"{'='*50}")
            print(f"Session ID: {session_id}")
            print(f"Match ID:   {match_id}")
            print(f"\nSử dụng session_id này để chạy engine.")
            
    except Exception as e:
        conn.rollback()
        print(f"❌ Lỗi: {e}")
        raise
    finally:
        conn.close()


if __name__ == '__main__':
    create_test_session()