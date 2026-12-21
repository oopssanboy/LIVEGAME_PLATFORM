"""
Migration runner cho Province War.

Chạy các file SQL trong thư mục migrations theo thứ tự alphabet.
Theo dõi migrations đã chạy để không chạy lại.

Cách sử dụng:
    python database/run_migrations.py
"""

import os
import sys
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables
load_dotenv(Path(__file__).parent.parent / 'engine' / '.env')

try:
    import psycopg2
except ImportError:
    print("❌ psycopg2 chưa được cài đặt. Chạy: pip install psycopg2-binary")
    sys.exit(1)


MIGRATIONS_DIR = Path(__file__).parent / 'migrations'
MIGRATION_TABLE = 'schema_migrations'


def get_connection():
    """Tạo kết nối PostgreSQL từ DATABASE_URL."""
    database_url = os.getenv('DATABASE_URL')
    if not database_url:
        print("❌ DATABASE_URL chưa được cấu hình trong .env")
        sys.exit(1)
    
    # Parse URL: postgresql://user:pass@host:port/db
    # psycopg2 chấp nhận URL trực tiếp
    return psycopg2.connect(database_url)


def ensure_migration_table(conn):
    """Tạo bảng theo dõi migrations nếu chưa có."""
    with conn.cursor() as cur:
        cur.execute(f"""
            CREATE TABLE IF NOT EXISTS {MIGRATION_TABLE} (
                filename VARCHAR(255) PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );
        """)
    conn.commit()


def get_applied_migrations(conn) -> set:
    """Lấy danh sách migrations đã chạy."""
    with conn.cursor() as cur:
        cur.execute(f"SELECT filename FROM {MIGRATION_TABLE}")
        return {row[0] for row in cur.fetchall()}


def run_migration(conn, filepath: Path):
    """Chạy một file migration."""
    print(f"  → Đang chạy: {filepath.name}")
    
    with open(filepath, 'r', encoding='utf-8') as f:
        sql = f.read()
    
    with conn.cursor() as cur:
        cur.execute(sql)
        cur.execute(
            f"INSERT INTO {MIGRATION_TABLE} (filename) VALUES (%s)",
            (filepath.name,)
        )
    
    conn.commit()
    print(f"  ✓ Hoàn thành: {filepath.name}")


def main():
    print("=" * 60)
    print("PROVINCE WAR - DATABASE MIGRATIONS")
    print("=" * 60)
    
    # Lấy danh sách file migration
    if not MIGRATIONS_DIR.exists():
        print(f"❌ Thư mục migrations không tồn tại: {MIGRATIONS_DIR}")
        sys.exit(1)
    
    migration_files = sorted(MIGRATIONS_DIR.glob('*.sql'))
    if not migration_files:
        print("⚠️  Không tìm thấy file migration nào.")
        return
    
    print(f"\nTìm thấy {len(migration_files)} file migration:")
    for f in migration_files:
        print(f"  - {f.name}")
    
    # Kết nối database
    print("\nKết nối PostgreSQL...")
    try:
        conn = get_connection()
        print("✓ Kết nối thành công")
    except Exception as e:
        print(f"❌ Lỗi kết nối: {e}")
        sys.exit(1)
    
    try:
        # Tạo bảng theo dõi
        ensure_migration_table(conn)
        
        # Lấy migrations đã chạy
        applied = get_applied_migrations(conn)
        print(f"\nĐã chạy trước đó: {len(applied)} migrations")
        
        # Chạy migrations mới
        pending = [f for f in migration_files if f.name not in applied]
        if not pending:
            print("\n✅ Không có migration mới. Database đã cập nhật.")
            return
        
        print(f"Cần chạy: {len(pending)} migrations\n")
        
        for filepath in pending:
            try:
                run_migration(conn, filepath)
            except Exception as e:
                conn.rollback()
                print(f"  ❌ Lỗi khi chạy {filepath.name}: {e}")
                sys.exit(1)
        
        print("\n" + "=" * 60)
        print("✅ TẤT CẢ MIGRATIONS HOÀN THÀNH!")
        print("=" * 60)
        
    finally:
        conn.close()


if __name__ == '__main__':
    main()