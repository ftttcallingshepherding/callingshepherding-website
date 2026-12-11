
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase.js";

const ROLE_NAMES = {
  admin: "管理員",
  shepherding_member: "呼牧組學員",
  general_member: "一般學員",
};

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // 讀取會員資料及驗證帳號狀態
  async function loadProfile(currentUser) {
    if (!currentUser) {
      setUser(null);
      setProfile(null);
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) {
      throw new Error("無法讀取會員資料：" + error.message);
    }

    if (!data) {
      await supabase.auth.signOut();
      setUser(null);
      setProfile(null);
      throw new Error("找不到會員資料，請聯絡管理員。");
    }

    if (!data.is_active) {
      await supabase.auth.signOut();
      setUser(null);
      setProfile(null);
      throw new Error("此帳號目前已停用，請聯絡管理員。");
    }

    if (!ROLE_NAMES[data.role]) {
      await supabase.auth.signOut();
      setUser(null);
      setProfile(null);
      throw new Error("會員角色設定不正確，請聯絡管理員。");
    }

    setUser(currentUser);
    setProfile(data);
  }

  // 初始化登入狀態及監聽登入變化
  useEffect(() => {
    let mounted = true;

    async function initialize() {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;

        if (data.session) {
          await loadProfile(data.session.user);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || "登入狀態讀取失敗。");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        setTimeout(async () => {
          if (!mounted) return;

          try {
            await loadProfile(session.user);
            setError("");
          } catch (err) {
            if (mounted) {
              setError(err.message || "會員驗證失敗。");
            }
          } finally {
            if (mounted) setLoading(false);
          }
        }, 0);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // 登入
  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSubmitting(true);

    try {
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (error) throw error;

      if (!data.user) {
        throw new Error("登入失敗，請重新嘗試。");
      }

      await loadProfile(data.user);
      setPassword("");
    } catch (err) {
      setError(
        err.message || "登入失敗，請檢查電子郵件及密碼。"
      );
    } finally {
      setSubmitting(false);
    }
  }

  // 登出
  async function handleLogout() {
    setError("");

    const { error } = await supabase.auth.signOut();

    if (error) {
      setError("登出失敗：" + error.message);
      return;
    }

    setUser(null);
    setProfile(null);
    setEmail("");
    setPassword("");
  }

  // 載入中
  if (loading) {
    return (
      <main className="login-page">
        <section className="login-card">
          <div className="logo">牧</div>
          <h1>呼牧組管理平台</h1>
          <p className="subtitle">正在確認登入狀態...</p>
        </section>
      </main>
    );
  }

  // 已登入：會員首頁
  if (user && profile) {
    return (
      <main className="login-page">
        <section className="login-card">
          <div className="logo">牧</div>

          <h1>呼牧組管理平台</h1>

          <p className="subtitle">
            Calling & Shepherding Management
          </p>

          <div style={{ margin: "28px 0", textAlign: "left" }}>
            <h2>登入成功</h2>

            <p>
              <strong>電子郵件：</strong>
              {user.email}
            </p>

            <p>
              <strong>會員角色：</strong>
              {ROLE_NAMES[profile.role]}
            </p>

            <p>
              <strong>帳號狀態：</strong>
              正常啟用
            </p>
          </div>

          <p className="login-note">
            身分驗證成功，歡迎使用呼牧組管理平台。
          </p>

          {error && (
            <p role="alert" style={{ color: "#b42318" }}>
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={handleLogout}
          >
            登出平台
          </button>
        </section>

        <footer>呼牧組專屬管理平台</footer>
      </main>
    );
  }

  // 尚未登入：登入頁面
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="logo">牧</div>

        <h1>呼牧組管理平台</h1>

        <p className="subtitle">
          Calling & Shepherding Management
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="email">電子郵件</label>

          <input
            id="email"
            type="email"
            placeholder="請輸入電子郵件"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
          />

          <label htmlFor="password">密碼</label>

          <input
            id="password"
            type="password"
            placeholder="請輸入密碼"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />

          {error && (
            <p
              role="alert"
              style={{
                color: "#b42318",
                fontSize: "14px",
                margin: "12px 0",
              }}
            >
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting}>
            {submitting ? "登入驗證中..." : "登入平台"}
          </button>
        </form>

        <p className="login-note">
          本平台僅供授權使用者登入
        </p>
      </section>

      <footer>呼牧組專屬管理平台</footer>
    </main>
  );
}
