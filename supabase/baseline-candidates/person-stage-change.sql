-- REVIEW CANDIDATE ONLY. Verify against the complete Supabase baseline before migration.
BEGIN;

CREATE FUNCTION public.change_person_stage(target_person_id uuid, requested_stage text, requested_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    actor_id uuid := auth.uid();
    stage_value text := pg_catalog.regexp_replace(requested_stage, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    reason_value text := pg_catalog.regexp_replace(requested_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    prior_stage text;
    history_id uuid;
BEGIN
    IF actor_id IS NULL OR private.can_manage_shepherding() IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Stage change is not authorized.';
    END IF;
    IF stage_value IS NULL OR stage_value = '' OR reason_value IS NULL OR reason_value = '' THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Stage and reason are required.';
    END IF;

    SELECT p.current_stage INTO prior_stage
    FROM public.people AS p
    WHERE p.id = target_person_id AND private.can_access_person(p.id)
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Stage change rejected: person not available.';
    END IF;

    IF prior_stage IS NOT DISTINCT FROM stage_value THEN
        RETURN pg_catalog.jsonb_build_object('changed', false, 'person_id', target_person_id, 'current_stage', prior_stage);
    END IF;

    UPDATE public.people SET current_stage = stage_value WHERE id = target_person_id;
    INSERT INTO public.person_stage_history (person_id, previous_stage, new_stage, change_reason, changed_by, changed_at)
    VALUES (target_person_id, prior_stage, stage_value, reason_value, actor_id, pg_catalog.clock_timestamp())
    RETURNING id INTO history_id;

    RETURN pg_catalog.jsonb_build_object(
        'changed', true, 'person_id', target_person_id, 'current_stage', stage_value, 'history_id', history_id
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.change_person_stage(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.change_person_stage(uuid, text, text) TO authenticated;

CREATE FUNCTION private.guard_person_stage_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
    rpc_owner name;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.current_stage IS NULL THEN
            RETURN NEW;
        END IF;
    ELSIF NEW.current_stage IS NOT DISTINCT FROM OLD.current_stage THEN
        RETURN NEW;
    END IF;

    -- API roles do not own the RPC. Ordinary writes to other people columns still work.
    SELECT pg_catalog.pg_get_userbyid(p.proowner) INTO rpc_owner
    FROM pg_catalog.pg_proc AS p
    WHERE p.oid = 'public.change_person_stage(uuid,text,text)'::pg_catalog.regprocedure;

    IF current_user IS DISTINCT FROM rpc_owner THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Use the authorized stage change workflow.';
    END IF;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_person_stage_write() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER people_guard_stage_write
BEFORE INSERT OR UPDATE OF current_stage ON public.people
FOR EACH ROW EXECUTE FUNCTION private.guard_person_stage_write();

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.person_stage_history
FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
