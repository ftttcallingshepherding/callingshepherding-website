
import React, { useEffect, useMemo, useState } from "react";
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
