
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  isValidPassword,
  isValidStudentNumber,
  normalizeStudentNumber,
} from "../_shared/student-input.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://ftttcallingshepherding.github.io",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return reply(405, { error: "不支援此請求方式。" });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");

    const publishableKeys = JSON.parse(
      Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}"
    );

    const secretKeys = JSON.parse(
      Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"
    );

    const publishableKey = publishableKeys.default;
    const secretKey = secretKeys.default;

    if (!supabaseUrl || !publishableKey || !secretKey) {
      return reply(500, {
        error: "伺服器環境設定不完整。",
      });
    }

    const body = await req.json();

    const studentNumber = normalizeStudentNumber(body.student_number);

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    if (!isValidStudentNumber(studentNumber)) {
      return reply(400, { error: "請輸入正確的學號。" });
    }

    if (!isValidPassword(password)) {
      return reply(400, { error: "請輸入正確的密碼。" });
    }

    const adminClient = createClient(
      supabaseUrl,
      secretKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const { data: profile, error: profileError } =
      await adminClient
        .from("profiles")
        .select("id, student_number, display_name, role, is_active")
        .ilike("student_number", studentNumber)
        .maybeSingle();

    if (profileError || !profile) {
      return reply(401, {
        error: "學號或密碼錯誤。",
      });
    }

    if (!profile.is_active) {
      return reply(403, {
        error: "此帳號目前已停用，請聯絡管理員。",
      });
    }

    // 管理員只能使用原本的 FTTT Gmail 登入。
    if (profile.role === "admin") {
      return reply(403, {
        error: "管理員請使用指定的電子郵件登入。",
      });
    }

    const internalEmail =
      `${studentNumber.toLowerCase()}@login.sbahbgbyvebovgnlmeiw.supabase.co`;

    const loginClient = createClient(
      supabaseUrl,
      publishableKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );

    const { data: loginData, error: loginError } =
      await loginClient.auth.signInWithPassword({
        email: internalEmail,
        password,
      });

    if (loginError || !loginData.session) {
      return reply(401, {
        error: "學號或密碼錯誤。",
      });
    }

    return reply(200, {
      success: true,
      session: loginData.session,
      user: {
        id: profile.id,
        student_number: profile.student_number,
        display_name: profile.display_name,
        role: profile.role,
      },
    });

  } catch (error) {
    console.error("student-login error:", error);

    return reply(500, {
      error: "登入服務發生錯誤，請稍後再試。",
    });
  }
});
