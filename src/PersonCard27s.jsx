const missing = "未填寫";
const notConnected = "待接資料";
const unavailable = "無法確認";

export function taipeiWeekStart(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(now);
    const value = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
    const taipei = new Date(Date.UTC(Number(value.year), Number(value.month)-1, Number(value.day)));
    taipei.setUTCDate(taipei.getUTCDate() - (taipei.getUTCDay() + 6) % 7);
    return taipei.toISOString().slice(0, 10);
}

function FieldGroup({ title, fields }) {
    return <section className="panel">
        <h3>{title}</h3>
        <dl className="person-27s-fields">
            {fields.map(([label,value]) => <div key={label}>
                <dt>{label}</dt><dd>{value == null || value === "" ? missing : value}</dd>
            </div>)}
        </dl>
    </section>;
}

export default function PersonCard27s({
    person, region, assignments, weekly, invitations, errors, actorLabel,
    week = taipeiWeekStart(),
}) {
    const today = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).format();
    const active = assignments.filter((a) => a.is_active && (!a.ended_at || String(a.ended_at).slice(0,10) >= today));
    const assignees = (type) => errors.assignments ? unavailable :
        [...new Set(active.filter((row) => row.assignment_type === type).map((row) => row.student_user_id))]
            .map(actorLabel).join("、");
    const current = weekly.filter((row) => row.week_start_date === week);
    const elder = person.responsible_elder_contacted;
    const invitationsFor = (label) => errors.invitations ? unavailable :
        invitations.filter((row) => row.event_type === label)
            .map((row) => row.invitation_status || missing).join("、");
    return <div className="workspace-detail-content">
        <p className="hint">此頁是 27S 小卡欄位總覽。未填寫與尚未接資料分開標示；既有編輯操作仍在原分頁。</p>
        <FieldGroup title="基本資料與分工" fields={[
            ["編號", person.legacy_code], ["姓名", person.full_name],
            ["主要呼牧學員", assignees("primary")], ["配搭呼牧學員", assignees("support")],
            ["地區", region], ["會所", person.congregation], ["出生", notConnected],
            ["年紀", notConnected], ["電話", "請查看「私人資料」分頁"],
            ["LINE", "請查看「私人資料」分頁"], ["Email", notConnected],
            ["預計期別／心願", person.training_term_or_desire],
        ]} />
        <FieldGroup title="當週回訪" fields={[
            ["週起始日", week],
            ["填寫情形", errors.weekly ? unavailable : current.length ? "有當週紀錄" : "尚無當週紀錄"],
            ["是否聯絡", errors.weekly ? unavailable : current.map((row) => row.contact_status).filter(Boolean).join("、")],
            ["聯絡日期", notConnected],
            ["備註", errors.weekly ? unavailable : current.map((row) => row.notes).filter(Boolean).join("\n")],
            ["已過回訪總備註", notConnected],
        ]} />
        <FieldGroup title="輔訓欄" fields={[
            ["確認聯絡不上", notConnected], ["確認日期", notConnected],
            ["備註", notConnected], ["名單新增日期", notConnected],
        ]} />
        <FieldGroup title="邀約情形" fields={[
            ["呼召聚會", invitationsFor("呼召聚會")],
            ["家開日", invitationsFor("家開日")],
            ["畢業聚會", invitationsFor("畢業聚會")],
        ]} />
        <FieldGroup title="與負責弟兄交通" fields={[
            ["是否交通", elder == null ? null : elder ? "是" : "否"],
            ["交通日期", person.responsible_elder_contact_date],
            ["負責弟兄姓名", person.responsible_elder_name],
            ["交通情形", person.responsible_elder_feedback],
        ]} />
    </div>;
}
