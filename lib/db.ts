import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

export async function query(text: string, params?: any[]) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  console.log('executed query', { text, duration, rows: res.rowCount });
  return res;
}

export async function initDatabase() {
  try {
    // Create users table
    await query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        name VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create todos table
    await query(`
      CREATE TABLE IF NOT EXISTS todos (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(500) NOT NULL,
        description TEXT,
        status VARCHAR(50) DEFAULT 'not started',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Migrate existing todos table if it has the old schema
    try {
      // Check if completed column exists
      const columnsResult = await query(`
        SELECT column_name
        FROM information_schema.columns
        WHERE table_name = 'todos' AND column_name = 'completed'
      `);

      if (columnsResult.rows.length > 0) {
        console.log('Migrating todos table from old schema...');

        // Add new columns if they don't exist
        await query(`
          ALTER TABLE todos
          ADD COLUMN IF NOT EXISTS description TEXT
        `);

        await query(`
          ALTER TABLE todos
          ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'not started'
        `);

        // Migrate data: completed = true -> status = 'completed', completed = false -> status = 'not started'
        await query(`
          UPDATE todos
          SET status = CASE
            WHEN completed = true THEN 'completed'
            ELSE 'not started'
          END
          WHERE status IS NULL OR status = 'not started'
        `);

        // Drop the old completed column
        await query(`ALTER TABLE todos DROP COLUMN IF EXISTS completed`);

        console.log('Migration completed successfully');
      }
    } catch (migrationError) {
      console.error('Error during migration:', migrationError);
      // Don't throw - allow app to continue if migration fails
    }

    // Create index on user_id for faster queries
    await query(`
      CREATE INDEX IF NOT EXISTS idx_todos_user_id ON todos(user_id)
    `);

    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
}

export default pool;
