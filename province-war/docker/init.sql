-- File này chạy lần đầu khi tạo database
-- Chúng ta sẽ thêm các bảng ở bước sau

-- Tạo extension cho UUID (cần cho PostgreSQL)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Thông báo đã khởi tạo thành công
DO $$
BEGIN
  RAISE NOTICE 'Province War database initialized successfully!';
END $$;