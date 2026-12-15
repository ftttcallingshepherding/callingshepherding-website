
-- feature_settings: keep a single SELECT policy, split admin write permissions.
DROP POLICY IF EXISTS settings_admin_all ON public.feature_settings;
DROP POLICY IF EXISTS settings_select_enabled ON public.feature_settings;

CREATE POLICY settings_select_authorized
ON public.feature_settings
FOR SELECT
TO authenticated
USING (
  is_enabled = TRUE
  OR (SELECT public.is_admin())
);

CREATE POLICY settings_admin_insert
ON public.feature_settings
FOR INSERT
TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY settings_admin_update
ON public.feature_settings
FOR UPDATE
TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY settings_admin_delete
ON public.feature_settings
FOR DELETE
TO authenticated
USING ((SELECT public.is_admin()));

-- regions: one SELECT policy, split admin write permissions.
DROP POLICY IF EXISTS regions_admin_all ON public.regions;

DROP POLICY IF EXISTS regions_select_authorized ON public.regions;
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

CREATE POLICY regions_admin_insert
ON public.regions
FOR INSERT
TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY regions_admin_update
ON public.regions
FOR UPDATE
TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY regions_admin_delete
ON public.regions
FOR DELETE
TO authenticated
USING ((SELECT public.is_admin()));

-- user_region_access: one SELECT policy, split admin write permissions.
DROP POLICY IF EXISTS region_access_admin_all ON public.user_region_access;

DROP POLICY IF EXISTS region_access_select_own ON public.user_region_access;
CREATE POLICY region_access_select_authorized
ON public.user_region_access
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.is_admin())
);

CREATE POLICY region_access_admin_insert
ON public.user_region_access
FOR INSERT
TO authenticated
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY region_access_admin_update
ON public.user_region_access
FOR UPDATE
TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY region_access_admin_delete
ON public.user_region_access
FOR DELETE
TO authenticated
USING ((SELECT public.is_admin()));
