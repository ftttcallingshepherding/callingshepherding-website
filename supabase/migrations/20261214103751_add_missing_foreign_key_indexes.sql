
CREATE INDEX IF NOT EXISTS audit_logs_actor_id_idx
  ON public.audit_logs (actor_id);

CREATE INDEX IF NOT EXISTS event_invitations_created_by_idx
  ON public.event_invitations (created_by);

CREATE INDEX IF NOT EXISTS event_invitations_updated_by_idx
  ON public.event_invitations (updated_by);

CREATE INDEX IF NOT EXISTS people_created_by_idx
  ON public.people (created_by);

CREATE INDEX IF NOT EXISTS person_stage_history_changed_by_idx
  ON public.person_stage_history (changed_by);

CREATE INDEX IF NOT EXISTS shepherding_assignments_assigned_by_idx
  ON public.shepherding_assignments (assigned_by);

CREATE INDEX IF NOT EXISTS user_region_access_region_id_idx
  ON public.user_region_access (region_id);

CREATE INDEX IF NOT EXISTS weekly_updates_last_modified_by_idx
  ON public.weekly_updates (last_modified_by);
