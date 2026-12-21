-- REVIEW CANDIDATE ONLY. Not a migration: validate in isolated Supabase first.
-- This guards new rows, does not touch existing assignments or any RLS policy.
BEGIN;

CREATE FUNCTION private.require_active_person_for_new_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
    target_active boolean;
BEGIN
    -- Serialize with a concurrent change to this person's active status.
    SELECT p.is_active INTO target_active
    FROM public.people AS p
    WHERE p.id = NEW.person_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Assignment rejected: person does not exist.';
    END IF;

    IF target_active IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Assignment rejected: person is inactive.';
    END IF;

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.require_active_person_for_new_assignment() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER shepherding_assignments_require_active_person
BEFORE INSERT ON public.shepherding_assignments
FOR EACH ROW EXECUTE FUNCTION private.require_active_person_for_new_assignment();

COMMIT;
