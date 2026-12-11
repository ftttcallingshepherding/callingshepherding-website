
import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import "./style.css";

const roles = {
  admin: "管理員",
  shepherding_member: "呼牧組學員",
  general_member: "一般學員"
};

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) setError(error.message);
    setBusy(false);
  }

  return (
    <main className="login">
      <section className="login-card">
        <div className="logo">牧</div>
        <h1>呼牧組管理平台</h1>
        <p className="muted">
          Calling & Shepherding Management
        </p>

        <form onSubmit={submit}>
          <label>電子郵件</label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />

          <label>密碼</label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />

          {error && <p className="error">{error}</p>}

          <button disabled={busy}>
            {busy ? "登入中…" : "登入平台"}
          </button>
        </form>

        <small>本平台僅供授權使用者登入</small>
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

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [members, setMembers] = useState([]);
  const [regions, setRegions] = useState([]);
  const [page, setPage] = useState("dashboard");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadProfile(user) {
    if (!user) {
      setProfile(null);
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("id, display_name, role, is_active, created_at")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;
    setProfile(data);
  }

  async function refresh() {
    setError("");

    const [m, r] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, display_name, role, is_active, created_at")
        .order("created_at", { ascending: false }),

      supabase
        .from("regions")
        .select("id, name, is_active")
        .order("name")
    ]);

    if (m.error || r.error) {
      setError(m.error?.message || r.error?.message);
    } else {
      setMembers(m.data || []);
      setRegions(r.data || []);
    }
  }

  useEffect(() => {
    let live = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!live) return;

      setSession(data.session);

      try {
        await loadProfile(data.session?.user);
      } catch (e) {
        setError(e.message);
      } finally {
        if (live) setLoading(false);
      }
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((_event, s) => {
        setSession(s);

        if (!s) {
          setProfile(null);
        } else {
          setTimeout(
            () => loadProfile(s.user).catch(e => setError(e.message)),
            0
          );
        }
      });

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

    return members.filter(m =>
      !q ||
      `${m.display_name || ""} ${roles[m.role] || m.role} ${m.id}`
        .toLowerCase()
        .includes(q)
    );
  }, [members, search]);

  if (loading) {
    return <main className="center">正在確認登入狀態…</main>;
  }

  if (!session) return <Login />;

  if (!profile) {
    return (
      <main className="center">
        <h2>無法讀取會員資料</h2>
        <p>{error || "請聯絡管理員確認帳號資料。"}</p>
        <button onClick={() => supabase.auth.signOut()}>
          登出
        </button>
      </main>
    );
  }

  if (!profile.is_active) {
    return (
      <main className="center">
        <h2>帳號目前未啟用</h2>
        <button onClick={() => supabase.auth.signOut()}>
          登出
        </button>
      </main>
    );
  }

  if (profile.role !== "admin") {
    return (
      <main className="center">
        <h2>登入成功</h2>
        <p>會員角色：{roles[profile.role] || profile.role}</p>
        <p>此階段先開放管理員控制台。</p>
        <button onClick={() => supabase.auth.signOut()}>
          登出平台
        </button>
      </main>
    );
  }

  const active = members.filter(m => m.is_active).length;
  const count = role => members.filter(m => m.role === role).length;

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
          ▦　總覽儀表板
        </button>

        <button
          className={page === "members" ? "chosen" : ""}
          onClick={() => setPage("members")}
        >
          ♙　會員管理
        </button>

        <button
          className={page === "regions" ? "chosen" : ""}
          onClick={() => setPage("regions")}
        >
          ⌖　地區管理
        </button>

        <p className="nav-label">後續功能</p>

        <div className="disabled">
          ▤　呼牧小卡 <small>規劃中</small>
        </div>

        <div className="disabled">
          ◷　每週進度 <small>規劃中</small>
        </div>

        <div className="disabled">
          ⚙　系統設定 <small>規劃中</small>
        </div>

        <div className="side-bottom">
          <b>{profile.display_name || "管理員"}</b>
          <small>系統管理員</small>
          <button onClick={() => supabase.auth.signOut()}>
            登出平台 ↗
          </button>
        </div>
      </aside>

      <main className="main">
        <header>
          <span>
            工作空間　/　
            {page === "dashboard"
              ? "總覽儀表板"
              : page === "members"
              ? "會員管理"
              : "地區管理"}
          </span>

          <span className="online">● 系統正常</span>
        </header>

        <div className="content">
          {error && <p className="error banner">{error}</p>}

          <div className="heading">
            <div>
              <small>CALLING & SHEPHERDING</small>
              <h1>
                {page === "dashboard"
                  ? "管理員總覽"
                  : page === "members"
                  ? "會員管理"
                  : "地區管理"}
              </h1>
              <p>歡迎回到呼牧組管理平台。</p>
            </div>

            <button className="light" onClick={refresh}>
              ↻ 重新整理
            </button>
          </div>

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
                    ["一般學員", count("general_member")]
                  ].map(x => (
                    <div className="role-row" key={x[0]}>
                      <span>{x[0]}</span>
                      <b>{x[1]}</b>
                    </div>
                  ))}
                </section>

                <section className="panel">
                  <h2>地區概況</h2>
                  <p className="hint">目前已建立的地區</p>

                  {regions.map(r => (
                    <div className="role-row" key={r.id}>
                      <span>{r.name}</span>
                      <b className={r.is_active ? "green" : "red"}>
                        {r.is_active ? "啟用" : "停用"}
                      </b>
                    </div>
                  ))}
                </section>
              </div>

              <section className="notice">
                <b>第一階段管理介面</b>
                <p>
                  目前已連接 Supabase 會員與地區資料。
                  呼牧小卡、每週進度及進階權限管理，
                  會在完成資料表與安全政策後逐步開放。
                </p>
              </section>
            </>
          )}

          {page === "members" && (
            <section className="panel table-panel">
              <div className="table-head">
                <div>
                  <h2>會員清單</h2>
                  <p className="hint">共 {members.length} 位會員</p>
                </div>

                <input
                  placeholder="搜尋姓名、角色或識別碼…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>

              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>會員名稱</th>
                      <th>角色</th>
                      <th>帳號狀態</th>
                      <th>建立日期</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filtered.map(m => (
                      <tr key={m.id}>
                        <td>
                          {m.display_name || "尚未設定名稱"}
                          <small>{m.id.slice(0, 8)}…</small>
                        </td>

                        <td>{roles[m.role] || m.role}</td>

                        <td>
                          <i className={m.is_active ? "tag-on" : "tag-off"}>
                            {m.is_active ? "啟用中" : "已停用"}
                          </i>
                        </td>

                        <td>
                          {m.created_at
                            ? new Date(m.created_at).toLocaleDateString("zh-TW")
                            : "—"}
                        </td>
                      </tr>
                    ))}

                    {!filtered.length && (
                      <tr>
                        <td colSpan="4">沒有符合條件的會員</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <p className="footnote">
                目前為唯讀清單。新增會員、調整角色及停用帳號，
                將透過管理員專用 Edge Function 執行，
                不直接開放前端修改角色。
              </p>
            </section>
          )}

          {page === "regions" && (
            <div className="region-list">
              {regions.map(r => (
                <section className="panel region" key={r.id}>
                  <b>⌖</b>

                  <div>
                    <h2>{r.name}</h2>
                    <small>{r.id}</small>
                  </div>

                  <i className={r.is_active ? "tag-on" : "tag-off"}>
                    {r.is_active ? "啟用中" : "已停用"}
                  </i>
                </section>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
