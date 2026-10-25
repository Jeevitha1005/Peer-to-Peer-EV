// Imported FIRST by the worker, before dotenv and src/server/db.ts: the worker always gets a 3-connection pool
// (dotenv never overrides a variable that is already set, so .env's DB_POOL_MAX only applies to the web app).
process.env.DB_POOL_MAX = "3";
