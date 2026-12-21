-- REVIEW CANDIDATE ONLY. Validate with isolated Supabase before making a migration.
-- Depends on inactive-assignment-guard.sql and the existing region-validation trigger.
BEGIN;

CREATE FUNCTION public.handoff_shepherding_assignment(
    target_person_id uuid,
    current_assignment_id uuid,
    next_student_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
    actor_id uuid := auth.uid();
    person_active boolean;
    old_student_id uuid;
    old_assignment_type text;
    next_assignment_id uuid;
BEGIN
    IF actor_id IS NULL OR private.can_manage_shepherding() IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Assignment handoff is not authorized.';
    END IF;

    -- Lock the person first, before any assignment. This serializes handoffs for
    -- the same person and conflicts with the new-assignment check and deactivation.
    SELECT p.is_active INTO person_active
    FROM public.people AS p
    WHERE p.id = target_person_id
    FOR UPDATE;

    IF NOT FOUND OR person_active IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Assignment handoff rejected: active person not found.';
    END IF;

    SELECT a.student_user_id, a.assignment_type INTO old_student_id, old_assignment_type
    FROM public.shepherding_assignments AS a
    WHERE a.id = current_assignment_id AND a.person_id = target_person_id
      AND a.is_active IS TRUE AND a.ended_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Assignment handoff rejected: current assignment is not active.';
    END IF;

    IF next_student_id IS NULL OR next_student_id = old_student_id THEN
        RAISE EXCEPTION 'Assignment handoff rejected: choose a different student.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.shepherding_assignments AS a
        WHERE a.person_id = target_person_id AND a.student_user_id = next_student_id
          AND a.is_active IS TRUE
    ) THEN
        RAISE EXCEPTION 'Assignment handoff rejected: student is already assigned.';
    END IF;

    UPDATE public.shepherding_assignments
    SET is_active = false, ended_at = pg_catalog.clock_timestamp()
    WHERE id = current_assignment_id AND person_id = target_person_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Assignment handoff rejected: current assignment could not be closed.';
    END IF;

    -- Existing RLS, region, active-person and uniqueness checks still apply.
    -- Any failure here rolls back the previous update; keep old row and notes as history.
    INSERT INTO public.shepherding_assignments (person_id, student_user_id, assignment_type, assigned_by)
    VALUES (target_person_id, next_student_id, old_assignment_type, actor_id)
    RETURNING id INTO next_assignment_id;

    RETURN next_assignment_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.handoff_shepherding_assignment(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.handoff_shepherding_assignment(uuid, uuid, uuid) TO authenticated;

COMMIT;
