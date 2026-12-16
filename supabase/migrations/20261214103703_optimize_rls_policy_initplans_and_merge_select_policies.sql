
-- 1) Consolidate duplicate permissive SELECT policies on profiles.
DROP POLICY IF EXISTS profiles_select ON public.profiles;
DROP POLICY IF EXISTS profiles_select_admin_shepherding_self ON public.profiles;
CREATE POLICY profiles_select_authorized
ON public.profiles
FOR SELECT
TO authenticated
USING (
  id = (SELECT auth.uid())
  OR (SELECT public.is_admin())
  OR (SELECT public.is_shepherding_member())
);

-- 2) Consolidate regions SELECT policies while preserving admin ALL.
DROP POLICY IF EXISTS regions_select ON public.regions;
DROP POLICY IF EXISTS regions_select_managers ON public.regions;
CREATE POLICY regions_select_authorized
ON public.regions
FOR SELECT
TO authenticated
USING (
  (SELECT public.is_admin())
  OR (SELECT public.can_manage_shepherding())
  OR EXISTS (
    SELECT 1
    FROM public.user_region_access ura
    WHERE ura.region_id = regions.id
      AND ura.user_id = (SELECT auth.uid())
  )
);

-- 3) Admin already receives SELECT through settings_admin_all.
DROP POLICY IF EXISTS settings_select ON public.feature_settings;
CREATE POLICY settings_select_enabled
ON public.feature_settings
FOR SELECT
TO authenticated
USING (is_enabled = TRUE);

-- 4) Admin already receives SELECT through region_access_admin_all.
DROP POLICY IF EXISTS region_access_select ON public.user_region_access;
CREATE POLICY region_access_select_own
ON public.user_region_access
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- 5) Use initplan-friendly scalar subqueries for stable auth/helper calls.
DROP POLICY IF EXISTS weekly_updates_insert_assigned ON public.weekly_updates;
CREATE POLICY weekly_updates_insert_assigned
ON public.weekly_updates
FOR INSERT
TO authenticated
WITH CHECK (
  created_by = (SELECT auth.uid())
  AND public.can_access_person(person_id)
);

DROP POLICY IF EXISTS weekly_updates_update_authorized ON public.weekly_updates;
CREATE POLICY weekly_updates_update_authorized
ON public.weekly_updates
FOR UPDATE
TO authenticated
USING (
  (SELECT public.can_manage_shepherding())
  OR (
    created_by = (SELECT auth.uid())
    AND public.can_access_person(person_id)
  )
)
WITH CHECK (
  (SELECT public.can_manage_shepherding())
  OR (
    created_by = (SELECT auth.uid())
    AND public.can_access_person(person_id)
  )
);

DROP POLICY IF EXISTS stage_history_insert_managers ON public.person_stage_history;
CREATE POLICY stage_history_insert_managers
ON public.person_stage_history
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.can_manage_shepherding())
  AND (
    changed_by IS NULL
    OR changed_by = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS invitations_insert_assigned ON public.event_invitations;
CREATE POLICY invitations_insert_assigned
ON public.event_invitations
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_access_person(person_id)
  AND (
    created_by IS NULL
    OR created_by = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS invitations_update_authorized ON public.event_invitations;
CREATE POLICY invitations_update_authorized
ON public.event_invitations
FOR UPDATE
TO authenticated
USING (
  (SELECT public.can_manage_shepherding())
  OR (
    created_by = (SELECT auth.uid())
    AND public.can_access_person(person_id)
  )
)
WITH CHECK (
  (SELECT public.can_manage_shepherding())
  OR (
    created_by = (SELECT auth.uid())
    AND public.can_access_person(person_id)
  )
);

DROP POLICY IF EXISTS assignments_select_authorized ON public.shepherding_assignments;
CREATE POLICY assignments_select_authorized
ON public.shepherding_assignments
FOR SELECT
TO authenticated
USING (
  (SELECT public.can_manage_shepherding())
  OR student_user_id = (SELECT auth.uid())
);
