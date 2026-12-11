
import React, { useState } from "react";

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    alert("登入功能尚未連接，下一步將整合 Supabase。");
  }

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
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label htmlFor="password">密碼</label>
          <input
            id="password"
            type="password"
            placeholder="請輸入密碼"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button type="submit">登入平台</button>
        </form>

        <p className="login-note">
          本平台僅供授權使用者登入
        </p>
      </section>

      <footer>
        呼牧組專屬管理平台
      </footer>
    </main>
  );
}
