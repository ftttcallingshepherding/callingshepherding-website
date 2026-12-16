
CREATE OR REPLACE FUNCTION public.get_assignable_members_for_region(target_region_id uuid)
RETURNS TABLE(id uuid, student_number text, display_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF NOT public.can_manage_shepherding() THEN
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
    SELECT
        p.id,
        p.student_number,
        p.display_name
    FROM public.profiles p
    INNER JOIN public.user_region_access ura
        ON ura.user_id = p.id
    WHERE ura.region_id = target_region_id
      AND p.role = 'general_member'
      AND p.is_active = TRUE
    ORDER BY p.display_name;
END;
$function$;
