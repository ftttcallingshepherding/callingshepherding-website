import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import ShepherdingWorkspace from "./ShepherdingWorkspace";
import "./style.css";

const roles = {
    admin: "管理員",
    shepherding_member: "呼牧組學員",
    general_member: "一般學員",
};

const editableRoles = [
    { value: "general_member", label: "一般學員" },
    { value: "shepherding_member", label: "呼牧組學員" },
];

function getErrorMessage(error) {
    if (!error) return "發生未知錯誤。";

    if (error.context && typeof error.context.json === "function") {
        return error.context
            .json()
            .then((body) => body.error || body.message || error.message)
            .catch(() => error.message || "請稍後再試。");
    }

    return Promise.resolve(
        error.message || error.error_description || "請稍後再試。"
    );
}

function Login() {
    const [account, setAccount] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function submit(e) {
        e.preventDefault();
        setBusy(true);
        setError("");

        const accountValue = account.trim();

        try {
            if (!accountValue) {
                throw new Error("請輸入學號或管理員電子郵件。");
            }

            if (!password) {
                throw new Error("請輸入密碼。");
            }

            // 管理員：使用原本的 Gmail 登入方式
            if (accountValue.includes("@")) {
                const { data, error: loginError } =
                    await supabase.auth.signInWithPassword({
                        email: accountValue,
                        password,
                    });

                if (loginError) throw loginError;

                const { data: adminProfile, error: profileError } =
                    await supabase
                        .from("profiles")
                        .select("id, display_name, role, is_active")
                        .eq("id", data.user.id)
                        .maybeSingle();

                if (profileError) throw profileError;

                if (
                    !adminProfile ||
                    adminProfile.role !== "admin" ||
                    adminProfile.is_active !== true
                ) {
                    await supabase.auth.signOut();
                    throw new Error("此登入方式僅開放啟用中的管理員使用。");
                }

                return;
            }

            // 學員：使用學號登入 Edge Function
            const { data, error: loginError } =
                await supabase.functions.invoke("student-login", {
                    body: {
                        student_number: accountValue.toUpperCase(),
                        password,
                    },
                });

            if (loginError) {
                throw new Error(await getErrorMessage(loginError));
            }

            if (!data?.session?.access_token || !data?.session?.refresh_token) {
                throw new Error(data?.error || "登入服務沒有回傳有效的登入資訊。");
            }

            const { error: sessionError } = await supabase.auth.setSession({
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token,
            });

            if (sessionError) throw sessionError;
        } catch (err) {
            setError(
                typeof err?.message === "string"
                    ? err.message
                    : "登入失敗，請確認帳號及密碼。"
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="login">
            <section className="login-card">
                <div className="logo">牧</div>
                <h1>呼牧組管理平台</h1>
                <p className="muted">Calling & Shepherding Management</p>

                <form onSubmit={submit}>
                    <label>學號／管理員電子郵件</label>
                    <input
                        type="text"
                        value={account}
                        onChange={(e) => setAccount(e.target.value)}
                        placeholder="請輸入學號或管理員 Gmail"
                        autoComplete="username"
                        required
                    />

                    <label>密碼</label>
                    <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="請輸入密碼"
                        autoComplete="current-password"
                        required
                    />

                    {error && <p className="error">{error}</p>}

                    <button disabled={busy}>
                        {busy ? "登入中…" : "登入平台"}
                    </button>
                </form>

                <small>
                    管理員使用電子郵件登入；學員使用學號登入。
                </small>
            </section>
        </main>
    );
}

function Stat({ title, value, note }) {
    return (
        <article className="stat">
            <span>{title}</span>
            <strong>{value}</strong>
            <small>{note}</small>
        </article>
    );
}

function MemberStatus({ active }) {
    return (
        <i className={active ? "tag-on" : "tag-off"}>
            {active ? "啟用中" : "已停用"}
        </i>
    );
}

export default function App() {
    const [session, setSession] = useState(null);
    const [profile, setProfile] = useState(null);
    const [members, setMembers] = useState([]);
    const [regions, setRegions] = useState([]);

    const [page, setPage] = useState("dashboard");
    const [search, setSearch] = useState("");

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    // 新增會員表單
    const [showAddForm, setShowAddForm] = useState(false);
    const [newStudentNumber, setNewStudentNumber] = useState("");
    const [newDisplayName, setNewDisplayName] = useState("");
    const [newRole, setNewRole] = useState("general_member");
    const [adding, setAdding] = useState(false);

    // 會員操作狀態
    const [operatingMemberId, setOperatingMemberId] = useState("");

    // 顯示新增會員的初始密碼
    const [createdPassword, setCreatedPassword] = useState("");

    async function loadProfile(user) {
        if (!user) {
            setProfile(null);
            return null;
        }

        const { data, error: profileError } = await supabase
            .from("profiles")
            .select(
                "id, student_number, display_name, role, is_active, created_at"
            )
            .eq("id", user.id)
            .maybeSingle();

        if (profileError) throw profileError;

        setProfile(data);
        return data;
    }

    async function refresh() {
        setRefreshing(true);
        setError("");

        try {
            const [memberResult, regionResult] = await Promise.all([
                supabase
                    .from("profiles")
                    .select(
                        "id, student_number, display_name, role, is_active, created_at"
                    )
                    .order("created_at", { ascending: false }),

                supabase
                    .from("regions")
                    .select("id, name, is_active")
                    .order("name"),
            ]);

            if (memberResult.error) throw memberResult.error;
            if (regionResult.error) throw regionResult.error;

            setMembers(memberResult.data || []);
            setRegions(regionResult.data || []);
        } catch (err) {
            setError(err.message || "讀取資料失敗。");
        } finally {
            setRefreshing(false);
        }
    }

    useEffect(() => {
        let live = true;

        async function initialize() {
            try {
                const { data, error: sessionError } =
                    await supabase.auth.getSession();

                if (sessionError) throw sessionError;
                if (!live) return;

                const currentSession = data.session;
                setSession(currentSession);

                if (currentSession?.user) {
                    await loadProfile(currentSession.user);
                }
            } catch (err) {
                if (live) setError(err.message || "無法確認登入狀態。");
            } finally {
                if (live) setLoading(false);
            }
        }

        initialize();

        const { data: listener } = supabase.auth.onAuthStateChange(
            (_event, currentSession) => {
                setSession(currentSession);

                if (!currentSession) {
                    setProfile(null);
                    setMembers([]);
                    setRegions([]);
                    return;
                }

                setProfile(null);

                // 避免在 auth callback 中直接執行 Supabase 查詢
                setTimeout(() => {
                    loadProfile(currentSession.user).catch((err) => {
                        setError(err.message || "讀取會員資料失敗。");
                    });
                }, 0);
            }
        );

        return () => {
            live = false;
            listener.subscription.unsubscribe();
        };
    }, []);

    useEffect(() => {
        if (session && profile?.role === "admin" && profile.is_active) {
            refresh();
        }
    }, [session, profile]);

    const filtered = useMemo(() => {
        const q = search.toLowerCase().trim();

        return members.filter((member) => {
            const content = [
                member.display_name || "",
                member.student_number || "",
                roles[member.role] || member.role || "",
                member.id || "",
            ]
                .join(" ")
                .toLowerCase();

            return !q || content.includes(q);
        });
    }, [members, search]);

    async function signOut() {
        await supabase.auth.signOut();
        setProfile(null);
        setSession(null);
        setMembers([]);
        setRegions([]);
        setPage("dashboard");
    }

    // 管理員新增學員
    async function createMember(e) {
        e.preventDefault();
        setAdding(true);
        setError("");
        setNotice("");
        setCreatedPassword("");

        try {
            const studentNumber = newStudentNumber.trim().toUpperCase();
            const displayName = newDisplayName.trim();

            if (!/^[A-Z0-9]{6,20}$/.test(studentNumber)) {
                throw new Error("學號格式需為 6 至 20 位英數字。");
            }

            if (!displayName) {
                throw new Error("請輸入學員姓名。");
            }

            const { data, error: functionError } =
                await supabase.functions.invoke("admin-create-student", {
                    body: {
                        student_number: studentNumber,
                        display_name: displayName,
                        role: newRole,
                    },
                });

            if (functionError) {
                throw new Error(await getErrorMessage(functionError));
            }

            if (!data?.success) {
                throw new Error(data?.error || "新增會員失敗。");
            }

            setNotice(`已成功建立會員：${displayName}`);
            setCreatedPassword(data.initial_password || studentNumber);

            setNewStudentNumber("");
            setNewDisplayName("");
            setNewRole("general_member");

            await refresh();
        } catch (err) {
            setError(err.message || "新增會員失敗。");
        } finally {
            setAdding(false);
        }
    }

    // 管理員修改學員角色
    async function updateMemberRole(member, newRole) {
        if (!newRole || newRole === member.role) return;

        const confirmed = window.confirm(
            `確定將「${member.display_name || member.student_number}」的角色改為「${roles[newRole]}」嗎？`
        );

        if (!confirmed) return;

        setOperatingMemberId(member.id);
        setError("");
        setNotice("");

        try {
            const { data, error: functionError } =
                await supabase.functions.invoke("admin-update-member-role", {
                    body: {
                        member_id: member.id,
                        role: newRole,
                    },
                });

            if (functionError) {
                throw new Error(await getErrorMessage(functionError));
            }

            if (!data?.success) {
                throw new Error(data?.error || "修改角色失敗。");
            }

            setNotice(
                `${member.display_name || member.student_number} 的角色已更新為「${roles[newRole]}」。`
            );

            await refresh();
        } catch (err) {
            setError(err.message || "修改角色失敗。");
        } finally {
            setOperatingMemberId("");
        }
    }

    // 管理員重設學員密碼
    async function resetMemberPassword(member) {
        const confirmed = window.confirm(
            `確定將「${member.display_name || member.student_number}」的密碼重設為學號 ${member.student_number} 嗎？`
        );

        if (!confirmed) return;

        setOperatingMemberId(member.id);
        setError("");
        setNotice("");

        try {
            const { data, error: functionError } =
                await supabase.functions.invoke(
                    "admin-reset-student-password",
                    {
                        body: {
                            member_id: member.id,
                        },
                    }
                );

            if (functionError) {
                throw new Error(await getErrorMessage(functionError));
            }

            if (!data?.success) {
                throw new Error(data?.error || "重設密碼失敗。");
            }

            setNotice(
                `已將 ${member.display_name || member.student_number} 的密碼重設為學號：${data.initial_password || member.student_number}`
            );
        } catch (err) {
            setError(err.message || "重設密碼失敗。");
        } finally {
            setOperatingMemberId("");
        }
    }

    if (loading) {
        return <main className="center">正在確認登入狀態…</main>;
    }

    if (!session) return <Login />;

    if (!profile) {
        return (
            <main className="center">
                <h2>無法讀取會員資料</h2>
                <p>{error || "請聯絡管理員確認帳號資料。"}</p>
                <button onClick={signOut}>登出</button>
            </main>
        );
    }

    if (!profile.is_active) {
        return (
            <main className="center">
                <h2>帳號目前未啟用</h2>
                <p>如需重新啟用，請聯絡管理員。</p>
                <button onClick={signOut}>登出</button>
            </main>
        );
    }

    if (profile.role !== "admin") {
        return (
            <ShepherdingWorkspace
                profile={profile}
                onSignOut={signOut}
            />
        );
    }

    const active = members.filter((member) => member.is_active).length;
    const count = (role) =>
        members.filter((member) => member.role === role).length;

    return (
        <div className="shell">
            <aside className="sidebar">
                <div className="brand">
                    <b>牧</b>
                    <span>
                        呼牧組管理平台
                        <small>ADMIN WORKSPACE</small>
                    </span>
                </div>

                <p className="nav-label">工作空間</p>

                <button
                    className={page === "dashboard" ? "chosen" : ""}
                    onClick={() => setPage("dashboard")}
                >
                    {"▦\u3000總覽儀表板"}
                </button>

                <button
                    className={page === "members" ? "chosen" : ""}
                    onClick={() => setPage("members")}
                >
                    {"♙\u3000會員管理"}
                </button>

                <button
                    className={page === "regions" ? "chosen" : ""}
                    onClick={() => setPage("regions")}
                >
                    {"⌖\u3000地區管理"}
                </button>

                <button
                    className={page === "workspace" ? "chosen" : ""}
                    onClick={() => setPage("workspace")}
                >
                    {"▤\u3000呼牧工作區"}
                </button>

                <p className="nav-label">後續功能</p>


                <div className="disabled">
                    {"⚙\u3000系統設定"} <small>規劃中</small>
                </div>

                <div className="side-bottom">
                    <b>{profile.display_name || "管理員"}</b>
                    <small>系統管理員</small>
                    <button onClick={signOut}>登出平台 ↗</button>
                </div>
            </aside>

            <main className="main">
                <header>
                    <span>
                        {"工作空間\u3000/"}
                        {page === "dashboard"
                            ? "總覽儀表板"
                            : page === "members"
                                ? "會員管理"
                                : page === "regions"
                                    ? "地區管理"
                                    : "呼牧工作區"}
                    </span>

                    <span className="online">● 系統正常</span>
                </header>

                <div className="content">
                    {error && (
                        <p className="error banner" role="alert">
                            {error}
                        </p>
                    )}

                    {notice && (
                        <div className="success-banner" role="status">
                            <span>{notice}</span>
                            <button onClick={() => setNotice("")}>關閉</button>
                        </div>
                    )}

                    {page !== "workspace" && (
                        <div className="heading">
                            <div>
                                <small>CALLING & SHEPHERDING</small>
                                <h1>
                                    {page === "dashboard"
                                        ? "管理員總覽"
                                        : page === "members"
                                            ? "會員管理"
                                            : page === "regions"
                                                ? "地區管理"
                                                : "呼牧工作區"}
                                </h1>
                                <p>歡迎回到呼牧組管理平台。</p>
                            </div>

                            <button
                                className="light"
                                onClick={refresh}
                                disabled={refreshing}
                            >
                                {refreshing ? "讀取中…" : "↻ 重新整理"}
                            </button>
                        </div>
                    )}

                    {page === "dashboard" && (
                        <>
                            <div className="stats">
                                <Stat
                                    title="會員總數"
                                    value={members.length}
                                    note="已建立會員帳號"
                                />

                                <Stat
                                    title="啟用中帳號"
                                    value={active}
                                    note="目前可正常登入"
                                />

                                <Stat
                                    title="呼牧組學員"
                                    value={count("shepherding_member")}
                                    note="日常呼牧管理角色"
                                />

                                <Stat
                                    title="一般學員"
                                    value={count("general_member")}
                                    note="依授權地區檢視小卡"
                                />
                            </div>

                            <div className="columns">
                                <section className="panel">
                                    <h2>會員角色分布</h2>
                                    <p className="hint">依目前會員資料統計</p>

                                    {[
                                        ["管理員", count("admin")],
                                        ["呼牧組學員", count("shepherding_member")],
                                        ["一般學員", count("general_member")],
                                    ].map((item) => (
                                        <div className="role-row" key={item[0]}>
                                            <span>{item[0]}</span>
                                            <b>{item[1]}</b>
                                        </div>
                                    ))}
                                </section>

                                <section className="panel">
                                    <h2>地區概況</h2>
                                    <p className="hint">目前已建立的地區</p>

                                    {regions.map((region) => (
                                        <div className="role-row" key={region.id}>
                                            <span>{region.name}</span>
                                            <b className={region.is_active ? "green" : "red"}>
                                                {region.is_active ? "啟用" : "停用"}
                                            </b>
                                        </div>
                                    ))}
                                </section>
                            </div>

                            <section className="notice">
                                <b>管理平台</b>
                                <p>
                                    已連接 Supabase 會員與地區資料，並已整合學員登入、
                                    新增會員、角色調整及密碼重設功能。
                                    呼牧小卡與每週進度已整合至「呼牧工作區」。
                                </p>
                            </section>
                        </>
                    )}

                    {page === "members" && (
                        <>
                            <section className="panel table-panel">
                                <div className="table-head">
                                    <div>
                                        <h2>會員清單</h2>
                                        <p className="hint">共 {members.length} 位會員</p>
                                    </div>

                                    <div className="member-toolbar">
                                        <input
                                            placeholder="搜尋姓名、學號或角色…"
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                        />

                                        <button
                                            className="primary"
                                            onClick={() => {
                                                setShowAddForm((value) => !value);
                                                setCreatedPassword("");
                                                setError("");
                                            }}
                                        >
                                            {showAddForm ? "取消新增" : "＋ 新增會員"}
                                        </button>
                                    </div>
                                </div>

                                {showAddForm && (
                                    <form className="add-member-form" onSubmit={createMember}>
                                        <div className="form-title">
                                            <div>
                                                <h3>新增學員帳號</h3>
                                                <p className="hint">
                                                    初始密碼會自動設定為學號。
                                                </p>
                                            </div>
                                        </div>

                                        <div className="form-grid">
                                            <label>
                                                學號
                                                <input
                                                    value={newStudentNumber}
                                                    onChange={(e) =>
                                                        setNewStudentNumber(e.target.value.toUpperCase())
                                                    }
                                                    placeholder="例如：26F012"
                                                    minLength={6}
                                                    maxLength={20}
                                                    required
                                                />
                                            </label>

                                            <label>
                                                姓名
                                                <input
                                                    value={newDisplayName}
                                                    onChange={(e) =>
                                                        setNewDisplayName(e.target.value)
                                                    }
                                                    placeholder="請輸入學員姓名"
                                                    maxLength={50}
                                                    required
                                                />
                                            </label>

                                            <label>
                                                會員角色
                                                <select
                                                    value={newRole}
                                                    onChange={(e) => setNewRole(e.target.value)}
                                                >
                                                    {editableRoles.map((role) => (
                                                        <option key={role.value} value={role.value}>
                                                            {role.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        </div>

                                        <div className="form-actions">
                                            <button
                                                type="button"
                                                className="light"
                                                onClick={() => setShowAddForm(false)}
                                                disabled={adding}
                                            >
                                                取消
                                            </button>

                                            <button type="submit" className="primary" disabled={adding}>
                                                {adding ? "建立中…" : "建立會員帳號"}
                                            </button>
                                        </div>

                                        {createdPassword && (
                                            <div className="password-result">
                                                <b>會員建立成功</b>
                                                <p>
                                                    初始密碼：
                                                    <strong>{createdPassword}</strong>
                                                </p>
                                                <p className="hint">
                                                    請將學號及初始密碼安全地告知該學員。
                                                </p>
                                            </div>
                                        )}
                                    </form>
                                )}

                                <div className="scroll">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>會員名稱</th>
                                                <th>學號</th>
                                                <th>角色</th>
                                                <th>帳號狀態</th>
                                                <th>建立日期</th>
                                                <th>管理操作</th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {filtered.map((member) => {
                                                const isAdmin = member.role === "admin";
                                                const isBusy = operatingMemberId === member.id;

                                                return (
                                                    <tr key={member.id}>
                                                        <td>
                                                            <b>{member.display_name || "尚未設定名稱"}</b>
                                                            <small>{member.id.slice(0, 8)}…</small>
                                                        </td>

                                                        <td>{member.student_number || "—"}</td>

                                                        <td>
                                                            {isAdmin ? (
                                                                <span className="role-admin">
                                                                    {roles.admin}
                                                                </span>
                                                            ) : (
                                                                <select
                                                                    className="role-select"
                                                                    value={member.role}
                                                                    disabled={isBusy || !member.is_active}
                                                                    onChange={(e) =>
                                                                        updateMemberRole(member, e.target.value)
                                                                    }
                                                                >
                                                                    {editableRoles.map((role) => (
                                                                        <option
                                                                            key={role.value}
                                                                            value={role.value}
                                                                        >
                                                                            {role.label}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            )}
                                                        </td>

                                                        <td>
                                                            <MemberStatus active={member.is_active} />
                                                        </td>

                                                        <td>
                                                            {member.created_at
                                                                ? new Date(
                                                                    member.created_at
                                                                ).toLocaleDateString("zh-TW")
                                                                : "—"}
                                                        </td>

                                                        <td>
                                                            {isAdmin ? (
                                                                <span className="muted">管理員帳號</span>
                                                            ) : (
                                                                <button
                                                                    className="small-action"
                                                                    disabled={
                                                                        isBusy ||
                                                                        !member.is_active ||
                                                                        !member.student_number
                                                                    }
                                                                    onClick={() => resetMemberPassword(member)}
                                                                >
                                                                    {isBusy ? "處理中…" : "重設密碼"}
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}

                                            {!filtered.length && (
                                                <tr>
                                                    <td colSpan="6" className="empty">
                                                        沒有符合條件的會員
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>

                                <p className="footnote">
                                    管理員帳號不會出現在學員角色修改及密碼重設操作中。
                                    停用／啟用功能尚待建立專用後端服務。
                                </p>
                            </section>
                        </>
                    )}

                    {page === "regions" && (
                        <div className="region-list">
                            {regions.map((region) => (
                                <section className="panel region" key={region.id}>
                                    <b>⌖</b>

                                    <div>
                                        <h2>{region.name}</h2>
                                        <small>{region.id}</small>
                                    </div>

                                    <MemberStatus active={region.is_active} />
                                </section>
                            ))}
                        </div>
                    )}

                    {page === "workspace" && (
                        <ShepherdingWorkspace
                            profile={profile}
                            onSignOut={signOut}
                        />
                    )}
                </div>
            </main>
        </div>
    );
}
