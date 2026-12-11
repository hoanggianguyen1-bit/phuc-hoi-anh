import { initDatabase, closePool } from './pool.js';

const run = async () => {
  const result = await initDatabase();
  if (result.connected) {
    console.log('[DB] Đã khởi tạo bảng PostgreSQL thành công.');
    await closePool();
    process.exit(0);
  } else {
    console.error('[DB] Không thể khởi tạo PostgreSQL:', result.error);
    await closePool();
    process.exit(1);
  }
};

run();
