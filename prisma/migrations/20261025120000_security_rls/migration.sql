-- Security audit: Prisma's own bookkeeping table lives in the public schema too, so close it to Supabase's
-- public Data API like every app table. Prisma connects as the table owner, which RLS does not restrict.
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
