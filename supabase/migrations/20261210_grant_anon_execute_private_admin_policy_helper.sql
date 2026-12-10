-- Allow anonymous storefront requests to evaluate RLS policies that call
-- private.is_store_admin(). The helper is SECURITY DEFINER and returns only
-- whether auth.uid() belongs to an admin/staff profile; anon evaluates false.
-- The private schema is not exposed through the Supabase Data API.
GRANT USAGE ON SCHEMA private TO anon;
GRANT EXECUTE ON FUNCTION private.is_store_admin() TO anon;
