-- Allow authenticated dashboard requests to evaluate admin/staff RLS policies.
-- The helper is SECURITY DEFINER and returns only a boolean derived from auth.uid().
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_store_admin() TO authenticated;
