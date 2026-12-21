"""
Script debug kết nối PostgreSQL.
Kiểm tra từng bước để xác định nguyên nhân lỗi.

Cách sử dụng:
    python database/debug_connection.py
"""

import os
import sys
from pathlib import Path

print("=" * 70)
print("DEBUG KẾT NỐI POSTGRESQL")
print("=" * 70)

# ============================================================
# BƯỚC 1: Kiểm tra file .env
# ============================================================
print("\n[BƯỚC 1] Kiểm tra file .env")
print("-" * 70)

env_path = Path(__file__).parent.parent / 'engine' / '.env'
print(f"Đường dẫn .env: {env_path}")
print(f"Tồn tại: {env_path.exists()}")

if env_path.exists():
    print(f"\nNội dung file .env:")
    with open(env_path, 'r', encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith('#'):
                # Che password nếu có
                if 'DATABASE_URL' in line:
                    print(f"  {line}")
                else:
                    print(f"  {line}")
else:
    print("❌ File .env KHÔNG TỒN TẠI!")
    print("   Đây là nguyên nhân chính. Cần tạo file .env trước.")
    sys.exit(1)

# ============================================================
# BƯỚC 2: Load environment variables
# ============================================================
print("\n[BƯỚC 2] Load environment variables")
print("-" * 70)

try:
    from dotenv import load_dotenv
    print("✓ python-dotenv đã cài đặt")
    
    # Thử load từ nhiều vị trí
    loaded = load_dotenv(env_path)
    print(f"Load từ {env_path}: {'✓' if loaded else '✗ (file trống hoặc không có biến)'}")
    
    # Cũng thử load từ thư mục hiện tại
    loaded2 = load_dotenv()
    if loaded2:
        print(f"Load từ thư mục hiện tại: ✓")
    
except ImportError:
    print("❌ python-dotenv CHƯA cài đặt!")
    print("   Chạy: pip install python-dotenv")
    sys.exit(1)

# ============================================================
# BƯỚC 3: Kiểm tra DATABASE_URL
# ============================================================
print("\n[BƯỚC 3] Kiểm tra DATABASE_URL")
print("-" * 70)

database_url = os.getenv('DATABASE_URL')
print(f"DATABASE_URL từ env: {database_url}")

if not database_url:
    print("❌ DATABASE_URL là None hoặc rỗng!")
    print("   File .env có thể không được load đúng.")
    
    # Thử đọc trực tiếp từ file
    print("\n   Thử đọc trực tiếp từ file .env:")
    try:
        with open(env_path, 'r', encoding='utf-8') as f:
            for line in f:
                if line.startswith('DATABASE_URL='):
                    database_url = line.strip().split('=', 1)[1]
                    print(f"   Tìm thấy: {database_url}")
                    break
    except Exception as e:
        print(f"   Lỗi đọc file: {e}")
    
    if not database_url:
        print("   ❌ Không tìm thấy DATABASE_URL trong file .env")
        sys.exit(1)

# Parse URL để kiểm tra
print(f"\nPhân tích DATABASE_URL:")
try:
    # postgresql://user:password@host:port/database
    if '://' in database_url:
        protocol, rest = database_url.split('://', 1)
        print(f"  Protocol: {protocol}")
        
        if '@' in rest:
            credentials, hostinfo = rest.rsplit('@', 1)
            if ':' in credentials:
                user, password = credentials.split(':', 1)
                print(f"  User: {user}")
                print(f"  Password: {'*' * len(password)} ({len(password)} ký tự)")
            
            if '/' in hostinfo:
                hostport, database = hostinfo.split('/', 1)
                print(f"  Database: {database}")
                
                if ':' in hostport:
                    host, port = hostport.split(':', 1)
                    print(f"  Host: {host}")
                    print(f"  Port: {port}")
                else:
                    print(f"  Host: {hostport}")
                    print(f"  Port: 5432 (mặc định)")
except Exception as e:
    print(f"  Lỗi parse: {e}")

# ============================================================
# BƯỚC 4: Kiểm tra psycopg2
# ============================================================
print("\n[BƯỚC 4] Kiểm tra psycopg2")
print("-" * 70)

try:
    import psycopg2
    print(f"✓ psycopg2 version: {psycopg2.__version__}")
except ImportError:
    print("❌ psycopg2 CHƯA cài đặt!")
    print("   Chạy: pip install psycopg2-binary")
    sys.exit(1)

# ============================================================
# BƯỚC 5: Thử kết nối
# ============================================================
print("\n[BƯỚC 5] Thử kết nối PostgreSQL")
print("-" * 70)

print(f"Đang kết nối đến: {database_url[:50]}...")

try:
    conn = psycopg2.connect(database_url, connect_timeout=5)
    print("✓ KẾT NỐI THÀNH CÔNG!")
    
    # Kiểm tra version
    with conn.cursor() as cur:
        cur.execute("SELECT version();")
        version = cur.fetchone()[0]
        print(f"PostgreSQL version: {version}")
        
        # Kiểm tra database hiện tại
        cur.execute("SELECT current_database();")
        db = cur.fetchone()[0]
        print(f"Database hiện tại: {db}")
        
        # Kiểm tra user hiện tại
        cur.execute("SELECT current_user;")
        user = cur.fetchone()[0]
        print(f"User hiện tại: {user}")
    
    conn.close()
    print("\n" + "=" * 70)
    print("✅ MỌI THỨ HOẠT ĐỘNG BÌNH THƯỜNG!")
    print("=" * 70)
    
except psycopg2.OperationalError as e:
    print(f"❌ LỖI KẾT NỐI: {e}")
    
    error_str = str(e)
    
    # Phân tích lỗi
    print("\n[BƯỚC 6] Phân tích lỗi")
    print("-" * 70)
    
    if "password authentication failed" in error_str:
        print("Nguyên nhân: Password không đúng")
        print("Giải pháp:")
        print("  1. Xóa volume Docker: docker-compose down -v")
        print("  2. Khởi động lại: docker-compose up -d")
        print("  3. Đợi 10 giây rồi chạy lại script này")
        
    elif "does not exist" in error_str:
        if "database" in error_str:
            print("Nguyên nhân: Database không tồn tại")
            print("Giải pháp:")
            print("  Chạy lệnh sau để tạo database:")
            print("  docker exec -it pw_postgres psql -U province_war -d postgres -c \"CREATE DATABASE province_war_db;\"")
        elif "role" in error_str:
            print("Nguyên nhân: User không tồn tại")
            print("Giải pháp:")
            print("  Xóa volume và tạo lại container")
            
    elif "connection refused" in error_str:
        print("Nguyên nhân: Không thể kết nối đến host/port")
        print("Giải pháp:")
        print("  1. Kiểm tra Docker đang chạy: docker ps")
        print("  2. Kiểm tra port mapping: docker port pw_postgres")
        
    elif "timeout" in error_str:
        print("Nguyên nhân: Kết nối bị timeout")
        print("Giải pháp:")
        print("  1. Kiểm tra firewall có chặn port 5432 không")
        print("  2. Thử dùng 127.0.0.1 thay vì localhost")
    
    sys.exit(1)
    
except Exception as e:
    print(f"❌ LỖI KHÔNG XÁC ĐỊNH: {e}")
    sys.exit(1)