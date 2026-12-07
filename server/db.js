// Thin async database layer. The same interface works for Supabase/Postgres (`pg`)
// and for the in-memory PGlite database used by the tests.
//
//   db.get(sql, ...params)     -> first row or undefined
//   db.all(sql, ...params)     -> array of rows
//   db.run(sql, ...params)     -> { changes }
//   db.insert(sql, ...params)  -> new row id (the sql gets "RETURNING id" added)
//   db.exec(sql)               -> run several statements (schema)
//   db.tx(async (tx) => {...}) -> run queries in one transaction (tx has the same methods)
//
// SQL is written with `?` placeholders; they are converted to $1, $2, ... here.

function toPositional(sql) {
  let out = '';
  let n = 0;
  let quote = false;
  for (const ch of sql) {
    if (ch === "'") quote = !quote;
    out += ch === '?' && !quote ? `$${++n}` : ch;
  }
  return out;
}

function executor(query) {
  return {
    async all(sql, ...params) {
      return (await query(toPositional(sql), params)).rows;
    },
    async get(sql, ...params) {
      return (await query(toPositional(sql), params)).rows[0];
    },
    async run(sql, ...params) {
      const result = await query(toPositional(sql), params);
      return { changes: result.rowCount ?? result.affectedRows ?? 0 };
    },
    async insert(sql, ...params) {
      const result = await query(`${toPositional(sql)} RETURNING id`, params);
      return Number(result.rows[0].id);
    },
  };
}

// A node-postgres Pool (Supabase).
export function wrapPool(pool) {
  const db = executor((text, params) => pool.query(text, params));
  db.exec = (sql) => pool.query(sql);
  db.tx = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(executor((text, params) => client.query(text, params)));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  };
  db.close = () => pool.end();
  return db;
}

// A PGlite instance (in-memory Postgres, used by the tests).
export function wrapPglite(pglite) {
  const db = executor((text, params) => pglite.query(text, params));
  db.exec = (sql) => pglite.exec(sql);
  db.tx = (fn) => pglite.transaction((t) => fn(executor((text, params) => t.query(text, params))));
  db.close = () => pglite.close();
  return db;
}

// Connect to Supabase (or any Postgres) using DATABASE_URL.
export async function openDatabase(url = process.env.DATABASE_URL) {
  if (!url) {
    throw new Error('DATABASE_URL is not set. Add your Supabase connection string to the .env file.');
  }
  const { default: pg } = await import('pg');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DB_POOL_MAX) || 10,
    ssl: local ? false : { rejectUnauthorized: false },
  });
  pool.on('error', (error) => console.error('Database connection error:', error.message));
  return wrapPool(pool);
}
