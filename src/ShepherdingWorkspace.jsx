import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";
import InvitationPanel, { invitationFields } from "./InvitationPanel";
import ProgressOverview27s from "./ProgressOverview27s";
import PersonCard27s from "./PersonCard27s";
import { readVisiblePages } from "./progress27s";
import {
  buildPrivateDataInsertPayload,
  buildPrivateDataPayload,
  buildPersonUpdatePayload,
  buildWeeklyUpdatePayload,
  filterAndSortPeople,
  PERSON_GENDER_OPTIONS,
  validatePersonEditForm,
  validateWeeklyUpdateForm,
} from "./workspaceUtils";

export const isManagerRole = (role) => role === "admin" || role === "shepherding_member";

export function formatDate(value) {
  if (!value) return "—";
  return new Date(`${value}T00:00:00`).toLocaleDateString("zh-TW");
}

export function formatTimestamp(value) {
  if (!value) return "—";
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime())
    ? "—"
    : timestamp.toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short" });
}

export function formatCreator(creator) {
  if (!creator) return "未知建立者";

  if (creator.role === "admin") {
    return "管理員";
  }

  const name = creator.display_name || "未設定姓名";
  const number = creator.student_number ? `（${creator.student_number}）` : "";

  if (creator.role === "shepherding_member") {
    return `呼牧組｜${name}${number}`;
  }

  if (creator.role === "general_member") {
    return `${name}${number}`;
  }

  return `${name}${number}`;
}

function assignmentStatus(assignment) {
  if (assignment.is_active) return "有效";
  if (assignment.ended_at) return "已結束／取消（原資料未區分原因）";
  return "非有效（未記錄結束日期）";
}

function assignmentOperationError(error) {
  if (error?.code === "42501") return "目前帳號沒有執行此指派操作的權限。";
  if (error?.code === "23505") return "這位學員已有相同類型的有效指派。";

  const message = String(error?.message || "").toLocaleLowerCase("en");
  if (message.includes("person does not exist")) return "呼牧對象不存在或已無法使用。";
  if (message.includes("person is inactive")) return "此呼牧對象已停用，無法新增指派。";
  if (message.includes("person has no region")) return "此呼牧對象尚未設定地區，無法分配。";
  if (message.includes("region is inactive or unavailable")) return "對象所在地區未啟用或目前無法使用。";
  if (message.includes("member must be an active general member")) return "所選學員不是可接受分配的啟用中一般學員。";
  if (message.includes("member is not authorized for this region")) return "所選學員尚未取得對象所在地區的授權。";
  return "指派操作失敗，請確認權限及目前資料狀態後重試。";
}

const detailTabs = [
  ["basic", "基本資料"],
  ["card27s", "27S 小卡總覽"],
  ["private", "私人資料"],
  ["stages", "階段歷史"],
  ["assignments", "指派歷史"],
  ["invitations", "邀請歷史"],
  ["weekly", "每週紀錄"],
];

const personDetailFields = "id, legacy_code, full_name, gender, region_id, congregation, training_term_or_desire, current_stage, current_contact_status, writing_status, responsible_elder_name, responsible_elder_contacted, responsible_elder_contact_date, responsible_elder_feedback, is_active, updated_at";
const privateDataFields = "person_id, phone, line_id, general_notes, past_status_notes, contact_restrictions";

export default function ShepherdingWorkspace({ profile, onSignOut }) {
  const manager = isManagerRole(profile.role);
  const [tab, setTab] = useState("people");
  const [people, setPeople] = useState([]);
  const [regions, setRegions] = useState([]);
  const [activeAssignments, setActiveAssignments] = useState([]);
  const [weekly, setWeekly] = useState([]);
  const [weeklyCreators, setWeeklyCreators] = useState({});
  const [selected, setSelected] = useState(null);
  const [privateData, setPrivateData] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [stageHistory, setStageHistory] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [personWeekly, setPersonWeekly] = useState([]);
  const [editingWeekly, setEditingWeekly] = useState(null);
  const [weeklyEditForm, setWeeklyEditForm] = useState(null);
  const [weeklyEditError, setWeeklyEditError] = useState("");
  const [savingWeekly, setSavingWeekly] = useState(false);
  const savingWeeklyRef = useRef(false);
  const [detailTab, setDetailTab] = useState("basic");
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestId = useRef(0);
  const [detailErrors, setDetailErrors] = useState({});
  const [detailActors, setDetailActors] = useState({});
  const [editingPerson, setEditingPerson] = useState(false);
  const [personEditForm, setPersonEditForm] = useState(null);
  const [personEditError, setPersonEditError] = useState("");
  const [savingPerson, setSavingPerson] = useState(false);
  const savingPersonRef = useRef(false);
  const [editingPrivateData, setEditingPrivateData] = useState(false);
  const [privateDataForm, setPrivateDataForm] = useState(null);
  const [privateDataEditError, setPrivateDataEditError] = useState("");
  const [savingPrivateData, setSavingPrivateData] = useState(false);
  const savingPrivateDataRef = useRef(false);
  const [assigneeNames, setAssigneeNames] = useState({});
  const [search, setSearch] = useState("");
  const [regionFilter, setRegionFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [sortBy, setSortBy] = useState("name");
  const [busy, setBusy] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState("");
  const [overviewUnavailable, setOverviewUnavailable] = useState(false);
  const [notice, setNotice] = useState("");
  const [showPersonForm, setShowPersonForm] = useState(false);
  const [personForm, setPersonForm] = useState({ full_name: "", gender: "", region_id: "", congregation: "", training_term_or_desire: "" });
  const [weeklyForm, setWeeklyForm] = useState({ week_start_date: "", contact_status: "", progress_summary: "", notes: "" });
  const [assignRegion, setAssignRegion] = useState("");
  const [candidates, setCandidates] = useState([]);
  const [assignStudent, setAssignStudent] = useState("");
  const [assignType, setAssignType] = useState("primary");

  const loadBase = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [peopleResult, regionResult, weeklyResult, assignmentListResult] = await Promise.all([
        readVisiblePages((from, to) => supabase.from("people")
          .select("id, legacy_code, full_name, gender, region_id, congregation, training_term_or_desire, current_stage, current_contact_status, responsible_elder_name, responsible_elder_contacted, is_active, updated_at", { count: "exact" })
          .order("id").range(from, to)),
        supabase.from("regions").select("id, name, is_active").order("name"),
        supabase.from("weekly_updates").select("id, person_id, week_start_date, week_label, contact_status, progress_summary, notes, created_by, last_modified_by, created_at, updated_at").order("week_start_date", { ascending: false }),
        readVisiblePages((from, to) => supabase.from("shepherding_assignments")
          .select("id, person_id, student_user_id, assignment_type, assigned_at", { count: "exact" })
          .eq("is_active", true).order("id").range(from, to)),
      ]);
      if (peopleResult.error) throw peopleResult.error;
      if (regionResult.error) throw regionResult.error;
      if (weeklyResult.error) throw weeklyResult.error;
      if (assignmentListResult.error) throw assignmentListResult.error;

      const weeklyRows = weeklyResult.data || [];
      const activeAssignmentRows = assignmentListResult.data || [];
      setOverviewUnavailable(false);

      const creatorIds = [...new Set(weeklyRows.map((row) => row.created_by).filter(Boolean))];
      let creatorMap = {};

      if (creatorIds.length) {
        const { data: creatorRows, error: creatorError } = await supabase.rpc(
          "get_weekly_update_creators",
          { target_user_ids: creatorIds }
        );
        if (creatorError) throw creatorError;

        creatorMap = Object.fromEntries(
          (creatorRows || []).map((creator) => [creator.id, creator])
        );
      }

      const assigneeIds = [...new Set(activeAssignmentRows.map((row) => row.student_user_id).filter(Boolean))];
      let assigneeMap = {};

      if (manager && assigneeIds.length) {
        const { data: profileRows, error: profileError } = await supabase
          .from("profiles")
          .select("id, display_name, student_number")
          .in("id", assigneeIds);
        if (profileError) throw profileError;
        assigneeMap = Object.fromEntries((profileRows || []).map((row) => [
          row.id,
          `${row.display_name || "未設定姓名"}${row.student_number ? `（${row.student_number}）` : ""}`,
        ]));
      } else if (profile.id) {
        assigneeMap[profile.id] = profile.display_name || "我";
      }

      setPeople(peopleResult.data || []);
      setRegions(regionResult.data || []);
      setActiveAssignments(activeAssignmentRows);
      setWeekly(weeklyRows);
      setWeeklyCreators(creatorMap);
      setAssigneeNames(assigneeMap);
    } catch (e) {
      setOverviewUnavailable(true);
      setError(e.message || "讀取呼牧資料失敗。");
    } finally {
      setBusy(false);
      setHasLoaded(true);
    }
  }, [manager, profile.display_name, profile.id]);

  useEffect(() => { loadBase(); }, [loadBase]);

  const filteredPeople = useMemo(() => filterAndSortPeople({
    people,
    regions,
    assignments: activeAssignments,
    assigneeNames,
    search,
    regionId: regionFilter,
    stage: stageFilter,
    assigneeId: assigneeFilter,
    // RLS still limits general members to their existing assignments, even when a person is inactive.
    status: manager ? statusFilter : "all",
    sortBy,
  }), [people, regions, activeAssignments, assigneeNames, search, regionFilter, stageFilter, assigneeFilter, manager, statusFilter, sortBy]);

  const stages = useMemo(() => [...new Set(people.map((person) => person.current_stage).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "zh-TW")), [people]);

  const assigneeOptions = useMemo(() => {
    const ids = [...new Set(activeAssignments.map((assignment) => assignment.student_user_id))];
    if (!manager) {
      return ids.includes(profile.id)
        ? [{ id: profile.id, label: "我負責的對象" }]
        : [];
    }

    return ids.map((id) => ({
      id,
      label: assigneeNames[id] || "未設定姓名",
    })).sort((a, b) => a.label.localeCompare(b.label, "zh-TW"));
  }, [activeAssignments, assigneeNames, manager, profile.id]);

  const assignmentsByPerson = useMemo(() => activeAssignments.reduce((map, assignment) => {
    const rows = map.get(assignment.person_id) || [];
    rows.push(assignment);
    map.set(assignment.person_id, rows);
    return map;
  }, new Map()), [activeAssignments]);

  async function openPerson(person, { preserveTab = false } = {}) {
    const requestId = ++detailRequestId.current;
    setSelected(person);
    if (!preserveTab) setDetailTab("basic");
    setPrivateData(null);
    setEditingPrivateData(false);
    setPrivateDataForm(null);
    setPrivateDataEditError("");
    setAssignments([]);
    setStageHistory([]);
    setInvitations([]);
    setPersonWeekly([]);
    setDetailActors({});
    setDetailErrors({});
    setDetailLoading(true);

    try {
      const [personResult, privateResult, assignmentResult, stageResult, invitationResult, weeklyResult] = await Promise.all([
        supabase.from("people").select(personDetailFields).eq("id", person.id).maybeSingle(),
        supabase.from("people_private").select("phone, line_id, general_notes, past_status_notes, contact_restrictions").eq("person_id", person.id).maybeSingle(),
        supabase.from("shepherding_assignments").select("id, person_id, student_user_id, assignment_type, assigned_by, assigned_at, ended_at, is_active, notes, created_at, updated_at").eq("person_id", person.id).order("assigned_at", { ascending: false }),
        supabase.from("person_stage_history").select("id, previous_stage, new_stage, change_reason, changed_by, changed_at").eq("person_id", person.id).order("changed_at", { ascending: false }),
        supabase.from("event_invitations").select(invitationFields).eq("person_id", person.id).order("created_at", { ascending: false }),
        supabase.from("weekly_updates").select("id, week_start_date, week_label, contact_status, progress_summary, notes, created_by, last_modified_by, created_at, updated_at").eq("person_id", person.id).order("week_start_date", { ascending: false }),
      ]);

      if (requestId !== detailRequestId.current) return;
      const results = {
        basic: personResult,
        private: privateResult,
        assignments: assignmentResult,
        stages: stageResult,
        invitations: invitationResult,
        weekly: weeklyResult,
      };
      const nextErrors = {};
      for (const [section, result] of Object.entries(results)) {
        if (result.error) nextErrors[section] = true;
      }
      if (!personResult.error && !personResult.data) nextErrors.basic = true;

      setDetailErrors(nextErrors);
      if (!personResult.error && personResult.data) setSelected(personResult.data);
      if (!privateResult.error) setPrivateData(privateResult.data);
      if (!assignmentResult.error) setAssignments(assignmentResult.data || []);
      if (!stageResult.error) setStageHistory(stageResult.data || []);
      if (!invitationResult.error) setInvitations(invitationResult.data || []);
      if (!weeklyResult.error) setPersonWeekly(weeklyResult.data || []);

      if (manager) {
        const actorIds = [...new Set([
          ...(assignmentResult.data || []).flatMap((row) => [row.student_user_id, row.assigned_by]),
          ...(stageResult.data || []).map((row) => row.changed_by),
          ...(invitationResult.data || []).flatMap((row) => [row.created_by, row.updated_by]),
          ...(weeklyResult.data || []).flatMap((row) => [row.created_by, row.last_modified_by]),
        ].filter(Boolean))];

        if (actorIds.length) {
          const { data: actorRows, error: actorError } = await supabase
            .from("profiles")
            .select("id, display_name, student_number, role")
            .in("id", actorIds);
          if (requestId !== detailRequestId.current) return;
          if (actorError) {
            setDetailErrors((current) => ({ ...current, actors: true }));
          } else {
            setDetailActors(Object.fromEntries((actorRows || []).map((actor) => [
              actor.id,
              formatCreator(actor),
            ])));
          }
        }
      }
    } catch {
      if (requestId === detailRequestId.current) setDetailErrors({ detail: true });
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false);
    }
  }

  function startPersonEdit() {
    if (!manager || !selected) return;
    setPersonEditForm({
      full_name: selected.full_name || "",
      gender: selected.gender || "",
      congregation: selected.congregation || "",
      training_term_or_desire: selected.training_term_or_desire || "",
      current_contact_status: selected.current_contact_status || "",
      writing_status: selected.writing_status || "",
      responsible_elder_name: selected.responsible_elder_name || "",
      responsible_elder_contacted: selected.responsible_elder_contacted == null
        ? ""
        : String(selected.responsible_elder_contacted),
      responsible_elder_contact_date: selected.responsible_elder_contact_date || "",
      responsible_elder_feedback: selected.responsible_elder_feedback || "",
    });
    setPersonEditError("");
    setNotice("");
    setDetailTab("basic");
    setEditingPerson(true);
  }

  function cancelPersonEdit() {
    if (savingPersonRef.current) return;
    setEditingPerson(false);
    setPersonEditForm(null);
    setPersonEditError("");
  }

  function startPrivateDataEdit() {
    if (!manager || !selected || detailErrors.private) return;
    setPrivateDataForm({
      phone: privateData?.phone ?? "",
      line_id: privateData?.line_id ?? "",
      general_notes: privateData?.general_notes ?? "",
      past_status_notes: privateData?.past_status_notes ?? "",
      contact_restrictions: privateData?.contact_restrictions ?? "",
    });
    setPrivateDataEditError("");
    setNotice("");
    setEditingPrivateData(true);
  }

  function cancelPrivateDataEdit() {
    if (savingPrivateDataRef.current) return;
    setEditingPrivateData(false);
    setPrivateDataForm(null);
    setPrivateDataEditError("");
  }

  async function savePrivateDataEdit(event) {
    event.preventDefault();
    if (!manager || !selected || detailErrors.private || savingPrivateDataRef.current) return;

    savingPrivateDataRef.current = true;
    setSavingPrivateData(true);
    setPrivateDataEditError("");
    setNotice("");
    const personId = selected.id;
    const query = supabase.from("people_private");
    const request = privateData
      ? query.update(buildPrivateDataPayload(privateDataForm || {})).eq("person_id", personId)
      : query.insert(buildPrivateDataInsertPayload(personId, privateDataForm || {}));

    try {
      const { data, error: saveError } = await request
        .select(privateDataFields)
        .maybeSingle();

      if (saveError) throw saveError;
      if (!data || data.person_id !== personId) {
        setPrivateDataEditError("沒有儲存任何資料；對象可能已不存在或目前帳號沒有編輯權限。");
        return;
      }

      setPrivateData(data);
      setEditingPrivateData(false);
      setPrivateDataForm(null);
      setNotice("私人資料已儲存。");
    } catch {
      setPrivateDataEditError("儲存失敗，私人資料未更新。請確認編輯權限或稍後再試。");
    } finally {
      savingPrivateDataRef.current = false;
      setSavingPrivateData(false);
    }
  }

  async function savePersonEdit(event) {
    event.preventDefault();
    if (!manager || !selected || savingPersonRef.current) return;

    const validationError = validatePersonEditForm(personEditForm || {});
    if (validationError) {
      setPersonEditError(validationError);
      return;
    }

    savingPersonRef.current = true;
    setSavingPerson(true);
    setPersonEditError("");
    setNotice("");
    const personId = selected.id;
    const payload = buildPersonUpdatePayload(personEditForm);

    try {
      const { data, error: updateError } = await supabase
        .from("people")
        .update(payload)
        .eq("id", personId)
        .select(personDetailFields)
        .maybeSingle();

      if (updateError) throw updateError;
      if (!data) {
        setPersonEditError("沒有更新任何資料；對象可能已不存在或目前帳號沒有編輯權限。");
        return;
      }

      setSelected(data);
      setPeople((current) => current.map((person) => (
        person.id === personId ? { ...person, ...data } : person
      )));
      setEditingPerson(false);
      setPersonEditForm(null);
      setNotice("基本資料已儲存。");
    } catch {
      setPersonEditError("儲存失敗，資料未更新。請確認編輯權限或稍後再試。");
    } finally {
      savingPersonRef.current = false;
      setSavingPerson(false);
    }
  }

  async function loadCandidates(regionId) {
    setAssignRegion(regionId);
    setCandidates([]);
    setAssignStudent("");
    if (!regionId) return;
    const { data, error: rpcError } = await supabase.rpc("get_assignable_members_for_region", { target_region_id: regionId });
    if (rpcError) setError(assignmentOperationError(rpcError));
    else setCandidates(data || []);
  }

  async function createPerson(e) {
    e.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const payload = {
        full_name: personForm.full_name.trim(),
        gender: personForm.gender || null,
        region_id: personForm.region_id || null,
        congregation: personForm.congregation.trim() || null,
        training_term_or_desire: personForm.training_term_or_desire.trim() || null,
        is_active: true,
        created_by: profile.id,
      };
      if (!payload.full_name) throw new Error("請輸入姓名。");
      const { error: insertError } = await supabase.from("people").insert(payload);
      if (insertError) throw insertError;
      setNotice("呼牧對象已新增。");
      setPersonForm({ full_name: "", gender: "", region_id: "", congregation: "", training_term_or_desire: "" });
      setShowPersonForm(false);
      await loadBase();
    } catch (e2) { setError(e2.message || "新增失敗。"); }
    finally { setBusy(false); }
  }

  async function createAssignment(e) {
    e.preventDefault();
    if (!selected || !assignStudent) return;
    if (!selected.is_active) {
      setError("此呼牧對象已停用，不能新增指派。");
      setNotice("");
      return;
    }
    if (assignments.some((assignment) => assignment.is_active && assignment.student_user_id === assignStudent)) {
      setError("這位學員目前已負責此對象，無法重複新增有效指派。");
      setNotice("");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, error: insertError } = await supabase.from("shepherding_assignments").insert({
        person_id: selected.id,
        student_user_id: assignStudent,
        assignment_type: assignType,
        assigned_by: profile.id,
        is_active: true,
      }).select("id, person_id, student_user_id, assignment_type, assigned_by, assigned_at, ended_at, is_active, notes, created_at, updated_at").maybeSingle();
      if (insertError) {
        setError(assignmentOperationError(insertError));
        return;
      }
      if (!data || data.person_id !== selected.id || data.student_user_id !== assignStudent || !data.is_active) {
        setError("指派未建立，請重新整理後確認目前分配狀態。");
        return;
      }
      setAssignStudent("");
      setNotice("已成功新增指派。");
      await Promise.all([loadBase(), openPerson(selected, { preserveTab: true })]);
    } catch (operationError) { setError(assignmentOperationError(operationError)); }
    finally { setBusy(false); }
  }

  async function endAssignment(assignment) {
    const studentName = actorLabel(assignment.student_user_id);
    if (!window.confirm(`確定取消「${studentName}」對此對象的有效指派嗎？原始分配紀錄會保留。`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, error: updateError } = await supabase.from("shepherding_assignments")
        .update({ is_active: false, ended_at: new Date().toISOString().slice(0, 10) })
        .eq("id", assignment.id)
        .eq("is_active", true)
        .select("id, person_id, student_user_id, assignment_type, assigned_by, assigned_at, ended_at, is_active, notes, created_at, updated_at")
        .maybeSingle();
      if (updateError) {
        setError(assignmentOperationError(updateError));
        return;
      }
      if (!data || data.id !== assignment.id || data.is_active) {
        setError("指派未取消；記錄可能已變更或目前帳號沒有操作權限。原始歷史已保留。");
        return;
      }
      await Promise.all([loadBase(), openPerson(selected, { preserveTab: true })]);
      setNotice("指派已取消，歷史資料已保留。");
    } catch (operationError) { setError(assignmentOperationError(operationError)); }
    finally { setBusy(false); }
  }

  async function createWeekly(e) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (!weeklyForm.week_start_date) throw new Error("請選擇該週起始日期。");
      const { error: insertError } = await supabase.from("weekly_updates").insert({
        person_id: selected.id,
        week_start_date: weeklyForm.week_start_date,
        contact_status: weeklyForm.contact_status || null,
        progress_summary: weeklyForm.progress_summary.trim() || null,
        notes: weeklyForm.notes.trim() || null,
        created_by: profile.id,
        last_modified_by: profile.id,
      });
      if (insertError) throw insertError;
      setNotice("每週紀錄已新增。");
      setWeeklyForm({ week_start_date: "", contact_status: "", progress_summary: "", notes: "" });
      await Promise.all([loadBase(), openPerson(selected, { preserveTab: true })]);
    } catch (e2) { setError(e2.message || "新增每週紀錄失敗。"); }
    finally { setBusy(false); }
  }

  function canEditWeekly(row) {
    return manager || row.created_by === profile.id;
  }

  function startWeeklyEdit(row) {
    if (!canEditWeekly(row)) return;
    setEditingWeekly(row);
    setWeeklyEditForm({
      week_start_date: row.week_start_date || "",
      week_label: row.week_label || "",
      contact_status: row.contact_status || "",
      progress_summary: row.progress_summary || "",
      notes: row.notes || "",
    });
    setWeeklyEditError("");
    setNotice("");
  }

  function cancelWeeklyEdit() {
    if (savingWeeklyRef.current) return;
    setEditingWeekly(null);
    setWeeklyEditForm(null);
    setWeeklyEditError("");
  }

  async function saveWeeklyEdit(event) {
    event.preventDefault();
    if (!editingWeekly || !weeklyEditForm || savingWeeklyRef.current) return;
    if (!canEditWeekly(editingWeekly)) {
      setWeeklyEditError("目前帳號沒有編輯這筆記錄的權限。");
      return;
    }
    const validationError = validateWeeklyUpdateForm(weeklyEditForm);
    if (validationError) {
      setWeeklyEditError(validationError);
      return;
    }

    savingWeeklyRef.current = true;
    setSavingWeekly(true);
    setWeeklyEditError("");
    try {
      const { data, error: updateError } = await supabase
        .from("weekly_updates")
        .update(buildWeeklyUpdatePayload(weeklyEditForm))
        .eq("id", editingWeekly.id)
        .eq("person_id", editingWeekly.person_id)
        .select("id, person_id, week_start_date, week_label, contact_status, progress_summary, notes, created_by, last_modified_by, created_at, updated_at")
        .maybeSingle();

      if (updateError) {
        setWeeklyEditError("儲存失敗。請確認編輯權限或稍後再試；輸入內容仍保留。");
        return;
      }
      if (!data || data.id !== editingWeekly.id || data.person_id !== editingWeekly.person_id) {
        setWeeklyEditError("記錄未更新，可能已不存在或目前帳號沒有編輯權限；輸入內容仍保留。");
        return;
      }

      setWeekly((rows) => rows.map((row) => row.id === data.id ? { ...row, ...data } : row));
      setPersonWeekly((rows) => rows.map((row) => row.id === data.id ? { ...row, ...data } : row));
      if (data.last_modified_by && profile.display_name) {
        setDetailActors((actors) => ({ ...actors, [data.last_modified_by]: profile.display_name }));
      }
      setEditingWeekly(null);
      setWeeklyEditForm(null);
      setNotice("每週記錄已更新。");
    } catch {
      setWeeklyEditError("儲存失敗，請檢查網路連線後重試；輸入內容仍保留。");
    } finally {
      savingWeeklyRef.current = false;
      setSavingWeekly(false);
    }
  }

  function renderWeeklyEditor(row) {
    if (editingWeekly?.id !== row.id || !weeklyEditForm) return null;
    return <form className="workspace-form weekly-edit-form" noValidate onSubmit={saveWeeklyEdit}>
      <h4>編輯每週記錄</h4>
      <div className="workspace-form-grid">
        <label>週起始日<input aria-label="編輯週起始日" type="date" required value={weeklyEditForm.week_start_date} onChange={(event) => setWeeklyEditForm({ ...weeklyEditForm, week_start_date: event.target.value })} disabled={savingWeekly} /></label>
        <label>週次標籤<input aria-label="週次標籤" value={weeklyEditForm.week_label} onChange={(event) => setWeeklyEditForm({ ...weeklyEditForm, week_label: event.target.value })} disabled={savingWeekly} /></label>
        <label className="wide">接觸狀態<input aria-label="編輯接觸狀態" value={weeklyEditForm.contact_status} onChange={(event) => setWeeklyEditForm({ ...weeklyEditForm, contact_status: event.target.value })} disabled={savingWeekly} /></label>
        <label className="wide">進度摘要<textarea aria-label="編輯進度摘要" value={weeklyEditForm.progress_summary} onChange={(event) => setWeeklyEditForm({ ...weeklyEditForm, progress_summary: event.target.value })} disabled={savingWeekly} /></label>
        <label className="wide">備註<textarea aria-label="編輯每週備註" value={weeklyEditForm.notes} onChange={(event) => setWeeklyEditForm({ ...weeklyEditForm, notes: event.target.value })} disabled={savingWeekly} /></label>
      </div>
      {weeklyEditError && <p className="error" role="alert">{weeklyEditError}</p>}
      <div className="form-actions"><button type="button" className="light" onClick={cancelWeeklyEdit} disabled={savingWeekly}>取消</button><button className="primary" disabled={savingWeekly}>{savingWeekly ? "儲存中…" : "儲存變更"}</button></div>
    </form>;
  }

  const selectedWeekly = selected ? weekly.filter((x) => x.person_id === selected.id) : weekly;
  const availableAssignmentCandidates = candidates.filter((candidate) => (
    !assignments.some((assignment) => assignment.is_active && assignment.student_user_id === candidate.id)
  ));

  function actorLabel(userId) {
    if (!userId) return "未記錄";
    if (manager) return detailActors[userId] || "姓名無法讀取";
    if (userId === profile.id) return profile.display_name || "我";
    return weeklyCreators[userId] ? formatCreator(weeklyCreators[userId]) : "其他授權成員";
  }

  return (
    <section className="workspace-panel">
      <div className="workspace-toolbar">
        <div>
          <small>CALLING & SHEPHERDING</small>
          <h1>呼牧工作區</h1>
          <p className="hint">{profile.display_name || "學員"}｜{manager ? "管理角色" : "一般學員"}</p>
        </div>
        <div className="workspace-toolbar-actions">
          <button className="light" onClick={loadBase} disabled={busy}>{busy ? "讀取中…" : "↻ 重新整理"}</button>
          {onSignOut && <button className="light" onClick={onSignOut}>登出平台</button>}
        </div>
      </div>

      {error && <p className="error banner" role="alert">{error}</p>}
      {notice && <div className="success-banner" role="status">{notice}<button onClick={() => setNotice("")}>關閉</button></div>}

      <div className="workspace-tabs">
        <button className={tab === "people" ? "active" : ""} onClick={() => { detailRequestId.current++; setTab("people"); setSelected(null); }}>呼牧小卡</button>
        <button className={tab === "weekly" ? "active" : ""} onClick={() => setTab("weekly")}>每週進度</button>
        {manager && <button className={tab === "progress" ? "active" : ""}
          onClick={() => setTab("progress")}>跨區呼牧進程</button>}

      </div>

      {manager && tab === "progress" && <ProgressOverview27s people={people} regions={regions}
        assignments={activeAssignments} loading={busy} unavailable={overviewUnavailable} />}

      {tab === "people" && !selected && (
        <>
          <div className="workspace-list-head">
            <div><h2>呼牧對象清單</h2><span className="hint">顯示 {filteredPeople.length} / {people.length} 位</span></div>
            <div className="workspace-list-actions"><input aria-label="搜尋呼牧對象" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜尋姓名、編號、會所、階段或負責學員…" />
            {manager && <button className="primary" onClick={() => setShowPersonForm((v) => !v)}>{showPersonForm ? "取消新增" : "＋ 新增對象"}</button>}
            </div>
          </div>
          <div className="workspace-filters" aria-label="呼牧對象篩選與排序">
            <label>地區<select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)}><option value="">全部地區</option>{regions.filter((region) => region.is_active || people.some((person) => person.region_id === region.id)).map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}</select></label>
            <label>目前階段<select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}><option value="">全部階段</option>{stages.map((stage) => <option key={stage} value={stage}>{stage}</option>)}</select></label>
            <label>負責學員<select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)}><option value="">全部負責學員</option>{assigneeOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}{manager && <option value="unassigned">尚未指派</option>}</select></label>
            {manager && <label>對象狀態<select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="active">啟用中</option><option value="inactive">已停用</option><option value="all">全部狀態</option></select></label>}
            <label>排序<select value={sortBy} onChange={(e) => setSortBy(e.target.value)}><option value="name">姓名</option><option value="stage">目前階段</option><option value="updated">最近更新</option></select></label>
          </div>
          {showPersonForm && manager && (
            <form className="workspace-form" onSubmit={createPerson}>
              <h3>新增呼牧對象</h3>
              <div className="workspace-form-grid">
                <label>姓名<input required value={personForm.full_name} onChange={(e) => setPersonForm({ ...personForm, full_name: e.target.value })} /></label>
                <label>性別<select value={personForm.gender} onChange={(e) => setPersonForm({ ...personForm, gender: e.target.value })}><option value="">未設定</option><option value="弟兄">弟兄</option><option value="姊妹">姊妹</option></select></label>
                <label>地區<select value={personForm.region_id} onChange={(e) => setPersonForm({ ...personForm, region_id: e.target.value })}><option value="">選擇地區</option>{regions.filter((r) => r.is_active).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
                <label>會所<input value={personForm.congregation} onChange={(e) => setPersonForm({ ...personForm, congregation: e.target.value })} /></label>
                <label>預計期別／心願<input value={personForm.training_term_or_desire} onChange={(e) => setPersonForm({ ...personForm, training_term_or_desire: e.target.value })} /></label>
              </div>
              <div className="form-actions"><button className="primary" disabled={busy}>儲存對象</button></div>
            </form>
          )}
          {busy && !hasLoaded && <p className="hint" role="status">呼牧資料載入中…</p>}
          <div className="workspace-person-grid">
            {hasLoaded && filteredPeople.map((person) => {
              const personAssignments = assignmentsByPerson.get(person.id) || [];
              const assigneeLabel = personAssignments.length
                ? manager
                  ? personAssignments.map((assignment) => assigneeNames[assignment.student_user_id] || "未設定姓名").join("、")
                  : personAssignments.some((assignment) => assignment.student_user_id === profile.id) ? "我負責" : "已指派"
                : "尚未指派";
              return <button className="workspace-person-card" key={person.id} onClick={() => openPerson(person)}>
              <span className="person-card-top">{person.gender || "呼牧對象"}<small>{person.legacy_code || "未編號"}</small></span>
              <strong>{person.full_name}</strong>
              <span>{regions.find((region) => region.id === person.region_id)?.name || "未設定地區"}｜{person.congregation || "未設定會所"}</span>
              <span className="person-card-tags"><small className="person-stage-tag">{person.current_stage || "階段未設定"}</small><small className="person-contact-tag">{person.current_contact_status || "聯絡狀態未設定"}</small>{!person.is_active && <small className="person-inactive-tag">已停用</small>}</span>
              <small>負責學員：{assigneeLabel}</small>
              {person.training_term_or_desire && <small>{person.training_term_or_desire}</small>}
            </button>;
            })}
            {hasLoaded && !filteredPeople.length && !error && <p className="empty">{people.length ? "沒有符合目前搜尋及篩選條件的對象。" : "目前沒有可顯示的呼牧對象。"}</p>}
          </div>
        </>
      )}

      {tab === "people" && selected && (
        <div className="workspace-detail">
          <div className="workspace-detail-actions">
            <button className="light" onClick={() => { detailRequestId.current++; setEditingPerson(false); setPersonEditForm(null); setEditingPrivateData(false); setPrivateDataForm(null); setSelected(null); }} disabled={savingPerson || savingPrivateData}>← 返回清單</button>
            {manager && !editingPerson && !detailLoading && !detailErrors.basic && <button className="primary" onClick={startPersonEdit}>編輯基本資料</button>}
          </div>
          <div className="workspace-detail-heading"><div><small>{selected.legacy_code || "呼牧對象"}</small><h2>{selected.full_name}</h2><p>{selected.gender || "未設定性別"}｜{selected.congregation || "未設定會所"}</p></div><span className="tag-on">{selected.current_stage || "階段未設定"}</span></div>
          <div className="workspace-detail-tabs" role="tablist" aria-label={`${selected.full_name}詳細資料`}>
            {detailTabs.map(([key, label]) => <button
              key={key}
              id={`detail-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={detailTab === key}
              aria-controls="person-detail-panel"
              className={detailTab === key ? "active" : ""}
              onClick={() => setDetailTab(key)}
            >{label}</button>)}
          </div>
          <div id="person-detail-panel" role="tabpanel" aria-labelledby={`detail-tab-${detailTab}`} className="workspace-detail-content">
            {detailLoading && <p className="hint" role="status">正在載入對象詳細資料…</p>}
            {!detailLoading && detailErrors.detail && <p className="error" role="alert">詳細資料載入失敗，請稍後重新開啟。</p>}

            {!detailLoading && detailTab === "card27s" && (detailErrors.basic || detailErrors.detail
              ? <p className="error" role="alert">無法確認小卡資料，請重新開啟對象。</p>
              : <PersonCard27s person={selected} region={regions.find((region) => region.id === selected.region_id)?.name}
                  assignments={assignments} weekly={personWeekly} invitations={invitations}
                  errors={detailErrors} actorLabel={actorLabel} />)}

            {!detailLoading && detailTab === "basic" && (detailErrors.basic
              ? <p className="error" role="alert">基本資料無法載入，請稍後返回清單並重新開啟。</p>
              : editingPerson && personEditForm
                ? <form className="workspace-form person-edit-form" onSubmit={savePersonEdit}>
                  <h3>編輯基本資料</h3>
                  <div className="workspace-form-grid">
                    <label>姓名<input required value={personEditForm.full_name} onChange={(event) => setPersonEditForm({ ...personEditForm, full_name: event.target.value })} disabled={savingPerson} /></label>
                    <label>性別<select value={personEditForm.gender} onChange={(event) => setPersonEditForm({ ...personEditForm, gender: event.target.value })} disabled={savingPerson}><option value="">未設定</option>{PERSON_GENDER_OPTIONS.map((gender) => <option key={gender} value={gender}>{gender}</option>)}</select></label>
                    <label>會所<input value={personEditForm.congregation} onChange={(event) => setPersonEditForm({ ...personEditForm, congregation: event.target.value })} disabled={savingPerson} /></label>
                    <label>期別／心願<input value={personEditForm.training_term_or_desire} onChange={(event) => setPersonEditForm({ ...personEditForm, training_term_or_desire: event.target.value })} disabled={savingPerson} /></label>
                    <label>目前接觸狀態<input value={personEditForm.current_contact_status} onChange={(event) => setPersonEditForm({ ...personEditForm, current_contact_status: event.target.value })} disabled={savingPerson} /></label>
                    <label>書寫狀態<input value={personEditForm.writing_status} onChange={(event) => setPersonEditForm({ ...personEditForm, writing_status: event.target.value })} disabled={savingPerson} /></label>
                    <label>負責長老<input value={personEditForm.responsible_elder_name} onChange={(event) => setPersonEditForm({ ...personEditForm, responsible_elder_name: event.target.value })} disabled={savingPerson} /></label>
                    <label>長老是否已聯絡<select value={personEditForm.responsible_elder_contacted} onChange={(event) => setPersonEditForm({ ...personEditForm, responsible_elder_contacted: event.target.value })} disabled={savingPerson}><option value="">未設定</option><option value="true">是</option><option value="false">否</option></select></label>
                    <label>長老聯絡日期<input type="date" value={personEditForm.responsible_elder_contact_date} onChange={(event) => setPersonEditForm({ ...personEditForm, responsible_elder_contact_date: event.target.value })} disabled={savingPerson} /></label>
                    <label className="wide">長老回饋<textarea value={personEditForm.responsible_elder_feedback} onChange={(event) => setPersonEditForm({ ...personEditForm, responsible_elder_feedback: event.target.value })} disabled={savingPerson} /></label>
                  </div>
                  {personEditError && <p className="error" role="alert">{personEditError}</p>}
                  <div className="form-actions">
                    <button type="button" className="light" onClick={cancelPersonEdit} disabled={savingPerson}>取消</button>
                    <button type="submit" className="primary" disabled={savingPerson}>{savingPerson ? "儲存中…" : "儲存基本資料"}</button>
                  </div>
                </form>
                : <article className="panel">
                  <h3>基本資料</h3>
                  <p>姓名：{selected.full_name}</p>
                  <p>編號：{selected.legacy_code || "—"}</p>
                  <p>性別：{selected.gender || "—"}</p>
                  <p>地區：{regions.find((region) => region.id === selected.region_id)?.name || "未設定"}</p>
                  <p>會所：{selected.congregation || "—"}</p>
                  <p>預計期別／心願：{selected.training_term_or_desire || "—"}</p>
                  <p>目前階段：{selected.current_stage || "未設定"}</p>
                  <p>目前接觸狀態：{selected.current_contact_status || "未設定"}</p>
                  <p>書寫狀態：{selected.writing_status || "—"}</p>
                  <p>負責長老：{selected.responsible_elder_name || "—"}</p>
                  <p>長老是否已聯絡：{selected.responsible_elder_contacted == null ? "—" : selected.responsible_elder_contacted ? "是" : "否"}</p>
                  <p>長老聯絡日期：{formatDate(selected.responsible_elder_contact_date)}</p>
                  <p>長老回饋：{selected.responsible_elder_feedback || "—"}</p>
                  <p>對象狀態：{selected.is_active ? "啟用中" : "已停用"}</p>
                </article>)}

            {!detailLoading && detailTab === "private" && <article className="panel">
              <div className="detail-section-heading">
                <h3>私人聯絡資料</h3>
                {manager && !editingPrivateData && !detailErrors.private && <button className="primary" onClick={startPrivateDataEdit}>{privateData ? "編輯私人資料" : "新增私人資料"}</button>}
              </div>
              {detailErrors.private
                ? <p className="error" role="alert">私人資料無法載入；請確認目前帳號的資料存取權限。</p>
                : editingPrivateData && privateDataForm
                  ? <form className="workspace-form private-data-edit-form" onSubmit={savePrivateDataEdit}>
                    <div className="workspace-form-grid">
                      <label>電話<input type="tel" autoComplete="off" value={privateDataForm.phone} onChange={(event) => setPrivateDataForm({ ...privateDataForm, phone: event.target.value })} disabled={savingPrivateData} /></label>
                      <label>LINE<input autoComplete="off" value={privateDataForm.line_id} onChange={(event) => setPrivateDataForm({ ...privateDataForm, line_id: event.target.value })} disabled={savingPrivateData} /></label>
                      <label className="wide">一般備註<textarea value={privateDataForm.general_notes} onChange={(event) => setPrivateDataForm({ ...privateDataForm, general_notes: event.target.value })} disabled={savingPrivateData} /></label>
                      <label className="wide">過往狀態<textarea value={privateDataForm.past_status_notes} onChange={(event) => setPrivateDataForm({ ...privateDataForm, past_status_notes: event.target.value })} disabled={savingPrivateData} /></label>
                      <label className="wide">聯絡限制<textarea value={privateDataForm.contact_restrictions} onChange={(event) => setPrivateDataForm({ ...privateDataForm, contact_restrictions: event.target.value })} disabled={savingPrivateData} /></label>
                    </div>
                    {privateDataEditError && <p className="error" role="alert">{privateDataEditError}</p>}
                    <div className="form-actions">
                      <button type="button" className="light" onClick={cancelPrivateDataEdit} disabled={savingPrivateData}>取消</button>
                      <button type="submit" className="primary" disabled={savingPrivateData}>{savingPrivateData ? "儲存中…" : "儲存私人資料"}</button>
                    </div>
                  </form>
                  : privateData
                  ? <div className="detail-fields">
                    <p>電話：{privateData.phone || "—"}</p>
                    <p>LINE：{privateData.line_id || "—"}</p>
                    <p>一般備註：{privateData.general_notes || "—"}</p>
                    <p>過往狀態：{privateData.past_status_notes || "—"}</p>
                    <p>聯絡限制：{privateData.contact_restrictions || "—"}</p>
                  </div>
                  : <p className="hint">目前沒有可顯示的私人資料。</p>}
            </article>}

            {!detailLoading && detailTab === "stages" && <article className="panel">
              <h3>階段變更歷史</h3>
              {detailErrors.stages
                ? <p className="error" role="alert">階段歷史無法載入；請確認目前帳號的資料存取權限。</p>
                : stageHistory.length
                  ? <div className="history-list">{stageHistory.map((row) => <article className="history-card" key={row.id}>
                    <div className="history-card-heading"><strong>{row.previous_stage || "未記錄"} → {row.new_stage || "未設定"}</strong><time>{formatTimestamp(row.changed_at)}</time></div>
                    {row.change_reason && <p>變更原因：{row.change_reason}</p>}
                    <p>變更者：{actorLabel(row.changed_by)}</p>
                  </article>)}</div>
                  : <p className="empty">目前沒有可顯示的階段歷史。</p>}
            </article>}

            {!detailLoading && detailTab === "assignments" && <div className="workspace-detail-content">
              <article className="panel">
                <h3>指派歷史</h3>
                {detailErrors.assignments
                  ? <p className="error" role="alert">指派歷史無法載入；請確認目前帳號的資料存取權限。</p>
                  : assignments.length
                    ? <div className="history-list">{assignments.map((assignment) => <article className="history-card" key={assignment.id}>
                      <div className="history-card-heading">
                        <strong>{actorLabel(assignment.student_user_id)}｜{assignment.assignment_type}</strong>
                        <span className={assignment.is_active ? "history-status active" : "history-status inactive"}>{assignmentStatus(assignment)}</span>
                      </div>
                      <p>指派時間：{formatTimestamp(assignment.assigned_at)}</p>
                      <p>結束時間：{assignment.ended_at ? formatDate(assignment.ended_at) : "—"}</p>
                      {assignment.notes && <p>備註：{assignment.notes}</p>}
                      {manager && <p>指派者：{actorLabel(assignment.assigned_by)}</p>}
                      {manager && assignment.is_active && <button className="small-action" disabled={busy} onClick={() => endAssignment(assignment)}>取消指派</button>}
                    </article>)}</div>
                    : <p className="empty">目前沒有可顯示的指派歷史。</p>}
              </article>
              {manager && !selected.is_active && <p className="hint">此呼牧對象已停用，依產品規則不可新增指派；既有有效指派不受影響。</p>}
              {manager && selected.is_active && <form className="workspace-form compact" onSubmit={createAssignment}>
                <h4>新增指派</h4>
                <div className="workspace-form-grid">
                  <label>對象所在地區<select value={assignRegion} onChange={(e) => loadCandidates(e.target.value)}><option value="">選擇對象所在地區</option>{regions.filter((region) => region.is_active && region.id === selected.region_id).map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}</select></label>
                  <label>一般學員<select value={assignStudent} onChange={(e) => setAssignStudent(e.target.value)} disabled={!availableAssignmentCandidates.length}><option value="">選擇已授權學員</option>{availableAssignmentCandidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.display_name}（{candidate.student_number}）</option>)}</select></label>
                  <label>指派類型<select value={assignType} onChange={(e) => setAssignType(e.target.value)}><option value="primary">主要</option><option value="support">支援</option><option value="other">其他</option></select></label>
                </div>
                <div className="form-actions"><button className="primary" disabled={busy || !assignStudent}>新增指派</button></div>
                {assignRegion && !availableAssignmentCandidates.length && <p className="hint">此地區目前沒有可新增的已授權一般學員；可能尚無符合資格者，或所有符合資格者已負責此對象。</p>}
              </form>}
            </div>}

            {!detailLoading && <div hidden={detailTab !== "invitations"}>
              <InvitationPanel
                key={selected.id}
                personId={selected.id}
                profile={profile}
                manager={manager}
                canAccess={!detailErrors.basic}
                rows={invitations}
                onSaved={(row) => setInvitations((current) => current.some((item) => item.id === row.id)
                  ? current.map((item) => item.id === row.id ? row : item)
                  : [row, ...current])}
                loadError={detailErrors.invitations}
                actorLabel={actorLabel}
                formatDate={formatDate}
                formatTimestamp={formatTimestamp}
              />
            </div>}

            {!detailLoading && detailTab === "weekly" && <article className="panel">
              <h3>每週呼牧紀錄</h3>
              {detailErrors.weekly
                ? <p className="error" role="alert">每週紀錄無法載入；請確認目前帳號的資料存取權限。</p>
                : personWeekly.length
                  ? <div className="history-list">{personWeekly.map((row) => {
                    const canEdit = canEditWeekly(row);
                    if (editingWeekly?.id === row.id) return <article className="history-card" key={row.id}>{renderWeeklyEditor(row)}</article>;
                    return <article className="history-card" key={row.id}>
                      <div className="history-card-heading">
                        <strong>{row.week_label || `週起始日：${formatDate(row.week_start_date)}`}</strong>
                        <span className="history-status">{row.contact_status || "未記錄接觸狀態"}</span>
                      </div>
                      <p>進度摘要：{row.progress_summary || "—"}</p>
                      {row.notes && <p>備註：{row.notes}</p>}
                      <p>建立者：{actorLabel(row.created_by)}｜修改者：{actorLabel(row.last_modified_by)}</p>
                      <p>最後更新：{formatTimestamp(row.updated_at || row.created_at)}</p>
                      {canEdit && <button className="small-action" onClick={() => startWeeklyEdit(row)} disabled={savingWeekly}>編輯記錄</button>}
                    </article>;
                  })}</div>
                  : <p className="empty">目前沒有可顯示的每週紀錄。</p>}
              {detailErrors.actors && <p className="hint">部分修改者姓名目前無法讀取。</p>}
            </article>}
          </div>
        </div>
      )}

      {tab === "weekly" && (
        <>
          <div className="workspace-list-head"><h2>每週進度紀錄</h2><span className="hint">共 {weekly.length} 筆</span></div>
          {selected && <button className="light" onClick={() => setSelected(null)}>顯示全部紀錄</button>}
          <div className="scroll"><table><thead><tr><th>對象</th><th>週起始日</th><th>接觸狀態</th><th>進度摘要</th><th>建立者</th><th>操作</th></tr></thead><tbody>
            {selectedWeekly.map((row) => {
              const person = people.find((p) => p.id === row.person_id);
              const canEdit = canEditWeekly(row);
              const creator = weeklyCreators[row.created_by];
              if (editingWeekly?.id === row.id) return <tr key={row.id}><td colSpan="6">{renderWeeklyEditor(row)}</td></tr>;
              return <tr key={row.id}><td>{person?.full_name || "對象資料"}</td><td>{formatDate(row.week_start_date)}</td><td>{row.contact_status || "—"}</td><td>{row.progress_summary || "—"}</td><td>{formatCreator(creator)}</td><td>{canEdit && <button className="small-action" onClick={() => startWeeklyEdit(row)} disabled={savingWeekly}>編輯記錄</button>}</td></tr>;
            })}
            {!selectedWeekly.length && <tr><td colSpan="6" className="empty">目前沒有每週紀錄。</td></tr>}
          </tbody></table></div>
          {selected && <form className="workspace-form" onSubmit={createWeekly}><h3>新增每週紀錄：{selected.full_name}</h3><div className="workspace-form-grid"><label>週起始日<input type="date" required value={weeklyForm.week_start_date} onChange={(e) => setWeeklyForm({ ...weeklyForm, week_start_date: e.target.value })} /></label><label>接觸狀態<input value={weeklyForm.contact_status} onChange={(e) => setWeeklyForm({ ...weeklyForm, contact_status: e.target.value })} placeholder="輸入接觸狀態" /></label><label className="wide">進度摘要<textarea value={weeklyForm.progress_summary} onChange={(e) => setWeeklyForm({ ...weeklyForm, progress_summary: e.target.value })} /></label><label className="wide">備註<textarea value={weeklyForm.notes} onChange={(e) => setWeeklyForm({ ...weeklyForm, notes: e.target.value })} /></label></div><div className="form-actions"><button className="primary" disabled={busy}>新增紀錄</button></div></form>}
          {!selected && <p className="hint">請先到「呼牧小卡」選擇一位對象，再新增該對象的每週紀錄。</p>}
        </>
      )}
    </section>
  );
}
