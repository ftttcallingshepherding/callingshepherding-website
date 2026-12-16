
CREATE OR REPLACE FUNCTION private.can_manage_shepherding()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT private.is_admin() OR private.is_shepherding_member();
$function$;

CREATE OR REPLACE FUNCTION private.can_access_person(target_person_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT
        private.is_admin()
        OR private.is_shepherding_member()
        OR EXISTS (
            SELECT 1
            FROM public.shepherding_assignments sa
            WHERE sa.person_id = target_person_id
              AND sa.student_user_id = auth.uid()
              AND sa.is_active = TRUE
              AND (sa.ended_at IS NULL OR sa.ended_at >= CURRENT_DATE)
        );
$function$;

REVOKE ALL ON FUNCTION private.can_manage_shepherding() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_access_person(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_manage_shepherding() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_person(uuid) TO authenticated;
