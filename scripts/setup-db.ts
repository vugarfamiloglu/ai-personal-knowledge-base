import { initSchema } from '../lib/db.js';

try {
  initSchema();
  console.log('✓ Database schema is ready');
  process.exit(0);
} catch (err) {
  console.error('Failed to initialize database', err);
  process.exit(1);
}
