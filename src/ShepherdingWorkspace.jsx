import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { filterAndSortPeople } from "./workspaceUtils";

export const isManagerRole = (role) => role === "admin" || role === "shepherding_member";

export function formatDate(value) {
  if (!value) return "—";
  return new Date(`${value}T00:00:00`).toLocaleDateString("zh-TW");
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
        supabase.from("people").select("id, legacy_code, full_name, gender, region_id, congregation, training_term_or_desire, current_stage, current_contact_status, responsible_elder_name, responsible_elder_contacted, is_active, updated_at").order("full_name"),
        supabase.from("regions").select("id, name, is_active").order("name"),
        supabase.from("weekly_updates").select("id, person_id, week_start_date, week_label, contact_status, progress_summary, created_by, last_modified_by, created_at, updated_at").order("week_start_date", { ascending: false }),
        supabase.from("shepherding_assignments").select("id, person_id, student_user_id, assignment_type, assigned_at").eq("is_active", true).order("assigned_at", { ascending: false }),
      ]);
      if (peopleResult.error) throw peopleResult.error;
      if (regionResult.error) throw regionResult.error;
      if (weeklyResult.error) throw weeklyResult.error;
      if (assignmentListResult.error) throw assignmentListResult.error;

      const weeklyRows = weeklyResult.data || [];
      const activeAssignmentRows = assignmentListResult.data || [];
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
    status: manager ? statusFilter : "active",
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

  async function openPerson(person) {
    setSelected(person);
    setPrivateData(null);
    setAssignments([]);
    setError("");
    const [privateResult, assignmentResult] = await Promise.all([
      supabase.from("people_private").select("phone, line_id, general_notes, past_status_notes, contact_restrictions").eq("person_id", person.id).maybeSingle(),
      supabase.from("shepherding_assignments").select("id, student_user_id, assignment_type, assigned_at, ended_at, is_active, notes").eq("person_id", person.id).eq("is_active", true).order("assigned_at", { ascending: false }),
    ]);
    if (privateResult.error) setError(privateResult.error.message);
    else setPrivateData(privateResult.data);
    if (assignmentResult.error) setError(assignmentResult.error.message);
    else {
      const rows = assignmentResult.data || [];
      setAssignments(rows);
      const ids = [...new Set(rows.map((x) => x.student_user_id))];
      if (manager && ids.length) {
        const { data, error: namesError } = await supabase.from("profiles").select("id, display_name, student_number").in("id", ids);
        if (namesError) setError(namesError.message);
        else setAssigneeNames(Object.fromEntries((data || []).map((x) => [x.id, `${x.display_name || "未設定姓名"}${x.student_number ? `（${x.student_number}）` : ""}`])));
      }
    }
  }

  async function loadCandidates(regionId) {
    setAssignRegion(regionId);
    setCandidates([]);
    setAssignStudent("");
    if (!regionId) return;
    const { data, error: rpcError } = await supabase.rpc("get_assignable_members_for_region", { target_region_id: regionId });
    if (rpcError) setError(rpcError.message);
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
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: insertError } = await supabase.from("shepherding_assignments").insert({
        person_id: selected.id,
        student_user_id: assignStudent,
        assignment_type: assignType,
        assigned_by: profile.id,
        is_active: true,
      });
      if (insertError) throw insertError;
      setNotice("已成功新增指派。");
      await openPerson(selected);
    } catch (e) { setError(e.message || "新增指派失敗。"); }
    finally { setBusy(false); }
  }

  async function endAssignment(assignment) {
    if (!window.confirm("確定要取消這筆指派嗎？歷史紀錄會保留。")) return;
    setBusy(true); setError("");
    try {
      const { error: updateError } = await supabase.from("shepherding_assignments").update({ is_active: false, ended_at: new Date().toISOString().slice(0, 10) }).eq("id", assignment.id);
      if (updateError) throw updateError;
      await openPerson(selected);
      setNotice("指派已取消，歷史資料已保留。");
    } catch (e) { setError(e.message || "取消指派失敗。"); }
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
      await loadBase();
    } catch (e2) { setError(e2.message || "新增每週紀錄失敗。"); }
    finally { setBusy(false); }
  }

  async function updateWeekly(row) {
    const nextSummary = window.prompt("修改進度摘要", row.progress_summary || "");
    if (nextSummary === null) return;
    setBusy(true); setError("");
    try {
      const { error: updateError } = await supabase.from("weekly_updates").update({ progress_summary: nextSummary, last_modified_by: profile.id }).eq("id", row.id);
      if (updateError) throw updateError;
      setNotice("每週紀錄已更新。");
      await loadBase();
    } catch (e) { setError(e.message || "修改每週紀錄失敗。"); }
    finally { setBusy(false); }
  }

  const selectedWeekly = selected ? weekly.filter((x) => x.person_id === selected.id) : weekly;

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
        <button className={tab === "people" ? "active" : ""} onClick={() => { setTab("people"); setSelected(null); }}>呼牧小卡</button>
        <button className={tab === "weekly" ? "active" : ""} onClick={() => setTab("weekly")}>每週進度</button>
      </div>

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
          <button className="light" onClick={() => setSelected(null)}>← 返回清單</button>
          <div className="workspace-detail-heading"><div><small>{selected.legacy_code || "呼牧對象"}</small><h2>{selected.full_name}</h2><p>{selected.gender || "未設定性別"}｜{selected.congregation || "未設定會所"}</p></div><span className="tag-on">{selected.current_stage || "階段未設定"}</span></div>
          <div className="workspace-detail-grid">
            <article className="panel"><h3>基本資料</h3><p>地區：{regions.find((r) => r.id === selected.region_id)?.name || "未設定"}</p><p>預計期別／心願：{selected.training_term_or_desire || "—"}</p><p>目前接觸狀態：{selected.current_contact_status || "—"}</p><p>負責長老：{selected.responsible_elder_name || "—"}</p><p>長老是否已聯絡：{selected.responsible_elder_contacted == null ? "—" : selected.responsible_elder_contacted ? "是" : "否"}</p></article>
            <article className="panel"><h3>私人聯絡資料</h3>{privateData ? <><p>電話：{privateData.phone || "—"}</p><p>LINE：{privateData.line_id || "—"}</p><p>一般備註：{privateData.general_notes || "—"}</p><p>過往狀態：{privateData.past_status_notes || "—"}</p><p>聯絡限制：{privateData.contact_restrictions || "—"}</p></> : <p className="hint">沒有私人資料，或目前無法讀取。</p>}</article>
          </div>
          <article className="panel"><h3>目前指派</h3>{assignments.map((a) => <div className="role-row" key={a.id}><span>{assigneeNames[a.student_user_id] || (a.student_user_id === profile.id ? "我" : "負責學員")}｜{a.assignment_type}</span>{manager && <button className="small-action" disabled={busy} onClick={() => endAssignment(a)}>取消指派</button>}</div>)}{!assignments.length && <p className="hint">目前沒有有效指派。</p>}
            {manager && <form className="workspace-form compact" onSubmit={createAssignment}><h4>新增指派</h4><div className="workspace-form-grid"><label>授權地區<select value={assignRegion} onChange={(e) => loadCandidates(e.target.value)}><option value="">選擇對象所在地區</option>{regions.filter((r) => r.is_active && r.id === selected.region_id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label>一般學員<select value={assignStudent} onChange={(e) => setAssignStudent(e.target.value)} disabled={!candidates.length}><option value="">選擇已授權學員</option>{candidates.map((c) => <option key={c.id} value={c.id}>{c.display_name}（{c.student_number}）</option>)}</select></label><label>指派類型<select value={assignType} onChange={(e) => setAssignType(e.target.value)}><option value="primary">主要</option><option value="support">支援</option><option value="other">其他</option></select></label></div><div className="form-actions"><button className="primary" disabled={busy || !assignStudent}>新增指派</button></div>{assignRegion && !candidates.length && <p className="hint">此地區目前沒有已授權且啟用中的一般學員。</p>}</form>}
          </article>
        </div>
      )}

      {tab === "weekly" && (
        <>
          <div className="workspace-list-head"><h2>每週進度紀錄</h2><span className="hint">共 {weekly.length} 筆</span></div>
          {selected && <button className="light" onClick={() => setSelected(null)}>顯示全部紀錄</button>}
          <div className="scroll"><table><thead><tr><th>對象</th><th>週起始日</th><th>接觸狀態</th><th>進度摘要</th><th>建立者</th><th>操作</th></tr></thead><tbody>
            {selectedWeekly.map((row) => {
              const person = people.find((p) => p.id === row.person_id);
              const canEdit = manager || row.created_by === profile.id;
              const creator = weeklyCreators[row.created_by];
              return <tr key={row.id}><td>{person?.full_name || "對象資料"}</td><td>{formatDate(row.week_start_date)}</td><td>{row.contact_status || "—"}</td><td>{row.progress_summary || "—"}</td><td>{formatCreator(creator)}</td><td>{canEdit && <button className="small-action" onClick={() => updateWeekly(row)} disabled={busy}>修改摘要</button>}</td></tr>;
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
