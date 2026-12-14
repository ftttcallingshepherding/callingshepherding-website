
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://ftttcallingshepherding.github.io",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function getKey(name: string): string {
  const raw = Deno.env.get(name);

  if (!raw) {
    throw new Error(`Missing environment variable: ${name}`);
  }

  try {
    const parsed = JSON.parse(raw);

    if (typeof parsed === "string") return parsed;

    if (
      parsed &&
      typeof parsed.default === "string" &&
      parsed.default
    ) {
      return parsed.default;
    }
  } catch {
    return raw;
  }

  throw new Error(`Invalid key configuration: ${name}`);
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");

if (!SUPABASE_URL) {
  throw new Error("Missing SUPABASE_URL");
}

const PUBLISHABLE_KEY = getKey("SUPABASE_PUBLISHABLE_KEYS");
const SECRET_KEY = getKey("SUPABASE_SECRET_KEYS");

const internalEmail = (studentNumber: string) =>
  `${studentNumber.toLowerCase()}@login.sbahbgbyvebovgnlmeiw.supabase.co`;

function reply(
  status: number,
  body: Record<string, unknown>,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

// 驗證使用者登入身分
const authClient = createClient(
  SUPABASE_URL,
  PUBLISHABLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

// 管理端用戶端
// 新版 Secret Key 必須透過 apikey 標頭傳送
const adminClient = createClient(
  SUPABASE_URL,
  SECRET_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(
          init?.headers ??
          (input instanceof Request
            ? input.headers
            : undefined),
        );

        // 不將新版 Secret Key 當作 JWT 傳送
        headers.delete("Authorization");

        // 明確指定 Secret Key
        headers.set("apikey", SECRET_KEY);

        return fetch(input, {
          ...init,
          headers,
        });
      },
    },
  },
);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  if (req.method !== "POST") {
    return reply(405, {
      error: "Method not allowed",
    });
  }

  try {
    // 1. 驗證登入 Token
    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return reply(401, {
        error: "請先登入管理員帳號。",
      });
    }

    const accessToken = authHeader.slice(7);

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(accessToken);

    if (authError || !user) {
      console.error("Admin authentication failed:", {
        message: authError?.message,
      });

      return reply(401, {
        error: "登入已失效，請重新登入。",
      });
    }

    console.log("Authenticated user:", user.id);

    // 2. 查詢管理員 Profile
    const {
      data: adminProfile,
      error: profileError,
    } = await adminClient
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Admin profile query failed:", {
        code: profileError.code,
        message: profileError.message,
        details: profileError.details,
        hint: profileError.hint,
      });

      return reply(500, {
        error: "管理員資料查詢失敗，請檢查伺服器設定。",
      });
    }

    if (!adminProfile) {
      console.error("Admin profile not found:", user.id);

      return reply(403, {
        error: "找不到此使用者的會員資料。",
      });
    }

    console.log("Admin profile verified:", {
      id: adminProfile.id,
      role: adminProfile.role,
      is_active: adminProfile.is_active,
    });

    if (
      adminProfile.role !== "admin" ||
      adminProfile.is_active !== true
    ) {
      return reply(403, {
        error: "只有啟用中的管理員可以新增學員。",
      });
    }

    // 3. 取得輸入資料
    const body = await req.json();

    const studentNumber = String(
      body.student_number ?? "",
    ).trim().toUpperCase();

    const displayName = String(
      body.display_name ?? "",
    ).trim();

    const role = String(body.role ?? "");

    if (!/^[A-Z0-9]{6,20}$/.test(studentNumber)) {
      return reply(400, {
        error: "學號格式錯誤，請輸入 6 至 20 位英數字。",
      });
    }

    if (!displayName || displayName.length > 50) {
      return reply(400, {
        error: "姓名不可空白，且不可超過 50 個字。",
      });
    }

    if (
      !["general_member", "shepherding_member"].includes(role)
    ) {
      return reply(400, {
        error: "會員角色設定錯誤。",
      });
    }

    // 4. 檢查學號是否已存在
    const {
      data: existingProfile,
      error: existingError,
    } = await adminClient
      .from("profiles")
      .select("id")
      .eq("student_number", studentNumber)
      .maybeSingle();

    if (existingError) {
      console.error("Check existing profile error:", {
        code: existingError.code,
        message: existingError.message,
      });

      return reply(500, {
        error: "無法檢查學號，請稍後再試。",
      });
    }

    if (existingProfile) {
      return reply(409, {
        error: "這個學號已經建立過帳號。",
      });
    }

    // 5. 建立 Auth 帳號
    const email = internalEmail(studentNumber);

    const {
      data: createdUser,
      error: createError,
    } = await adminClient.auth.admin.createUser({
      email,
      password: studentNumber,
      email_confirm: true,
      user_metadata: {
        student_number: studentNumber,
        display_name: displayName,
      },
    });

    if (createError || !createdUser.user) {
      console.error("Create auth user error:", {
        message: createError?.message,
        status: createError?.status,
      });

      return reply(400, {
        error: createError?.message ?? "建立登入帳號失敗。",
      });
    }

    const newUserId = createdUser.user.id;

    // 6. 建立會員資料
    const { error: insertError } = await adminClient
      .from("profiles")
      .upsert(
        {
          id: newUserId,
          student_number: studentNumber,
          display_name: displayName,
          role,
          is_active: true,
          must_change_password: false,
        },
        {
          onConflict: "id",
        },
      );

    // 7. 失敗時清除 Auth 帳號
    if (insertError) {
      console.error("Insert profile error:", {
        code: insertError.code,
        message: insertError.message,
        details: insertError.details,
      });

      const { error: deleteError } =
        await adminClient.auth.admin.deleteUser(newUserId);

      if (deleteError) {
        console.error("Rollback auth user failed:", {
          message: deleteError.message,
        });
      }

      return reply(500, {
        error: "會員資料建立失敗，請檢查資料庫設定。",
      });
    }

    // 8. 回傳成功結果
    console.log("Student account created:", {
      id: newUserId,
      student_number: studentNumber,
      role,
    });

    return reply(200, {
      success: true,
      message: "學員帳號建立成功。",
      user: {
        id: newUserId,
        student_number: studentNumber,
        display_name: displayName,
        role,
        is_active: true,
      },
      initial_password: studentNumber,
    });

  } catch (error) {
    console.error("admin-create-student error:", error);

    return reply(500, {
      error: "伺服器發生錯誤，請稍後再試。",
    });
  }
});
