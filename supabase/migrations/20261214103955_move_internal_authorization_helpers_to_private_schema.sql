
-- Internal authorization helpers must not be callable through the public Data API.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Preserve authenticated execution for RLS evaluation, but keep these
-- functions outside the exposed public API schema.
ALTER FUNCTION public.is_admin() SET SCHEMA private;
ALTER FUNCTION public.is_shepherding_member() SET SCHEMA private;
ALTER FUNCTION public.can_manage_shepherding() SET SCHEMA private;
ALTER FUNCTION public.can_access_person(uuid) SET SCHEMA private;

-- Explicitly lock down the moved helper functions.
REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_shepherding_member() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_shepherding() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_access_person(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_shepherding_member() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_manage_shepherding() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_person(uuid) TO authenticated;

-- Keep the public RPC for managers, but make its internal authorization
-- dependency explicit and schema-qualified.
CREATE OR REPLACE FUNCTION public.get_assignable_members_for_region(target_region_id uuid)
RETURNS TABLE(id uuid, student_number text, display_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF NOT private.can_manage_shepherding() THEN
        RAISE EXCEPTION 'permission denied';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.regions r
        WHERE r.id = target_region_id
          AND r.is_active = TRUE
    ) THEN
        RAISE EXCEPTION 'region not found or inactive';
    END IF;

    RETURN QUERY
    SELECT p.id, p.student_number, p.display_name
    FROM public.profiles p
    INNER JOIN public.user_region_access ura ON ura.user_id = p.id
    WHERE ura.region_id = target_region_id
      AND p.role = 'general_member'
      AND p.is_active = TRUE
    ORDER BY p.display_name;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_weekly_update_creators(target_user_ids uuid[])
RETURNS TABLE(id uuid, student_number text, display_name text, role text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT p.id, p.student_number, p.display_name, p.role
    FROM public.profiles p
    WHERE auth.uid() IS NOT NULL
      AND p.id = ANY(COALESCE(target_user_ids, ARRAY[]::uuid[]))
      AND EXISTS (
          SELECT 1
          FROM public.weekly_updates wu
          WHERE wu.created_by = p.id
            AND private.can_access_person(wu.person_id)
      );
$function$;

REVOKE ALL ON FUNCTION public.get_assignable_members_for_region(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_weekly_update_creators(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_assignable_members_for_region(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_weekly_update_creators(uuid[]) TO authenticated;
