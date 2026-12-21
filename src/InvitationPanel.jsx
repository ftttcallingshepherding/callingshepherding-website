import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

export const invitationFields = "id, person_id, event_type, event_name, invitation_status, invited_at, response_notes, notes, created_by, updated_by, created_at, updated_at";

const unconfirmedWrite = "無法確認儲存結果。請先重新開啟對象確認紀錄，再決定是否重試。";

const labels = {
  event_type: "活動類型",
  event_name: "活動名稱",
  invitation_status: "邀請狀態",
  invited_at: "邀請日期",
  response_notes: "回覆內容",
  notes: "邀請備註",
};

function makeForm(row) {
  return Object.fromEntries(Object.keys(labels).map((field) => [field, row?.[field] ?? ""]));
}

function makePayload(form) {
  return Object.fromEntries(Object.keys(labels).map((field) => [field, form[field].trim() || null]));
}

export default function InvitationPanel({
  personId,
  profile,
  manager,
  canAccess,
  rows,
  onSaved,
  loadError,
  actorLabel,
  formatDate,
  formatTimestamp,
}) {
  const [editor, setEditor] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const savingRef = useRef(false);
  const canCreate = canAccess && Boolean(profile.id) && (manager || profile.role === "general_member");
  const canEdit = (row) => canCreate && (manager || row.created_by === profile.id);

  function openEditor(row) {
    setEditor(row || {});
    setForm(makeForm(row));
    setError("");
    setNotice("");
  }

  async function save(event) {
    event.preventDefault();
    if (!editor || savingRef.current || needsReload || loadError || !canCreate || (editor.id && !canEdit(editor))) return;

    const payload = makePayload(form);
    if (!payload.event_type) {
      setError("請輸入活動類型。");
      return;
    }

    if (payload.invited_at) {
      const date = new Date(`${payload.invited_at}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.invited_at) || Number.isNaN(date.getTime()) ||
          date.toISOString().slice(0, 10) !== payload.invited_at) {
        setError("請輸入有效的邀請日期。");
        return;
      }
    }

    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const table = supabase.from("event_invitations");
      let query;
      if (editor.id) {
        query = table.update(payload).eq("id", editor.id).eq("person_id", personId);
        if (editor.updated_at) query = query.eq("updated_at", editor.updated_at);
      } else {
        query = table.insert({ ...payload, person_id: personId });
      }

      const { data, error: writeError } = await query.select(invitationFields).maybeSingle();
      if (!mounted.current) return;
      if (writeError) {
        if (writeError.code === "42501") {
          setError("目前帳號沒有儲存這筆邀請的權限。");
        } else if (/^(22|23)[A-Z0-9]{3}$/.test(writeError.code || "")) {
          setError("資料庫拒絕儲存這筆邀請，已保留輸入內容。");
        } else {
          setNeedsReload(true);
          setError(unconfirmedWrite);
        }
        return;
      }

      if (!data?.id || data.person_id !== personId || (editor.id && data.id !== editor.id)) {
        setNeedsReload(true);
        setError(unconfirmedWrite);
        return;
      }

      onSaved(data);
      setEditor(null);
      setNotice(editor.id ? "已更新邀請紀錄。" : "已新增邀請紀錄。");
    } catch {
      if (!mounted.current) return;
      setNeedsReload(true);
      setError(unconfirmedWrite);
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  function showActor(id) {
    return id && id === profile.id ? (profile.display_name || "我") : actorLabel(id);
  }

  return <article className="panel">
    <h3>聚會邀請歷史</h3>
    {loadError ? <p className="error" role="alert">邀請歷史無法載入；請確認目前帳號的資料存取權限。</p> : <>
      {canCreate && !editor && !needsReload && <button type="button" className="light" onClick={() => openEditor()}>新增邀請紀錄</button>}
      {notice && <p role="status">{notice}</p>}
      {editor && <form className="workspace-form compact" onSubmit={save}>
        <h4>{editor.id ? "編輯邀請紀錄" : "新增邀請紀錄"}</h4>
        <p className="hint">僅記錄邀請與回覆，不會發送訊息。</p>
        <fieldset disabled={saving} style={{ border: 0, margin: 0, minWidth: 0, padding: 0 }}>
          <div className="workspace-form-grid">
            {Object.entries(labels).map(([field, label]) => {
              const props = { value: form[field], onChange: (e) => setForm({ ...form, [field]: e.target.value }) };
              return <label key={field}>{label}
                {field === "response_notes" || field === "notes"
                  ? <textarea rows={3} {...props} />
                  : <input type={field === "invited_at" ? "date" : "text"} required={field === "event_type"} {...props} />}
              </label>;
            })}
          </div>
        </fieldset>
        <div className="form-actions">
          <button type="button" className="light" onClick={() => { setEditor(null); if (!needsReload) setError(""); }} disabled={saving}>取消</button>
          <button className="primary" disabled={saving || needsReload}>{saving ? "儲存中…" : "儲存邀請紀錄"}</button>
        </div>
      </form>}
      {error && <p className="error" role="alert">{error}</p>}
      {rows.length ? <div className="history-list">{rows.map((invitation) => <article className="history-card" key={invitation.id}>
        <div className="history-card-heading">
          <strong>{invitation.event_name || invitation.event_type}</strong>
          <span className="history-status">{invitation.invitation_status || "未記錄狀態"}</span>
        </div>
        {invitation.event_name && <p>活動類型：{invitation.event_type}</p>}
        <p>邀請日期：{invitation.invited_at ? formatDate(invitation.invited_at) : "未記錄"}</p>
        {invitation.response_notes && <p>回覆：{invitation.response_notes}</p>}
        {invitation.notes && <p>備註：{invitation.notes}</p>}
        <p>建立者：{showActor(invitation.created_by)}｜最後更新：{showActor(invitation.updated_by)} · {formatTimestamp(invitation.updated_at || invitation.created_at)}</p>
        {canEdit(invitation) && !editor && !needsReload && <button type="button" className="light"
          aria-label={`編輯邀請：${invitation.event_name || invitation.event_type}`}
          onClick={() => openEditor(invitation)}>編輯</button>}
      </article>)}</div> : <p className="empty">目前沒有可顯示的邀請紀錄。</p>}
    </>}
  </article>;
}
