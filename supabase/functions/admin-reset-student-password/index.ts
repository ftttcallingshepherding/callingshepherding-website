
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
    if (parsed.default) return parsed.default;
  } catch {
    return raw;
  }

  throw new Error(`Invalid key configuration: ${name}`);
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const PUBLISHABLE_KEY = getKey("SUPABASE_PUBLISHABLE_KEYS");
const SECRET_KEY = getKey("SUPABASE_SECRET_KEYS");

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
          (input instanceof Request ? input.headers : undefined),
        );

        headers.delete("Authorization");

        return fetch(input, {
          ...init,
          headers,
        });
      },
    },
  },
);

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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return reply(405, {
      error: "Method not allowed",
    });
  }

  try {
    // 1. 驗證管理員登入 Token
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
      return reply(401, {
        error: "登入已失效，請重新登入。",
      });
    }

    // 2. 確認操作者是啟用中的管理員
    const { data: adminProfile, error: adminError } =
      await adminClient
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", user.id)
        .maybeSingle();

    if (
      adminError ||
      !adminProfile ||
      adminProfile.role !== "admin" ||
      adminProfile.is_active !== true
    ) {
      return reply(403, {
        error: "只有啟用中的管理員可以重設學員密碼。",
      });
    }

    // 3. 取得目標會員 ID
    const body = await req.json();
    const memberId = String(body.member_id ?? "").trim();

    if (!memberId) {
      return reply(400, {
        error: "缺少會員 ID。",
      });
    }

    // 4. 查詢目標會員
    const { data: targetMember, error: targetError } =
      await adminClient
        .from("profiles")
        .select("id, student_number, display_name, role, is_active")
        .eq("id", memberId)
        .maybeSingle();

    if (targetError) {
      console.error("Target member query error:", targetError);

      return reply(500, {
        error: "查詢會員資料失敗。",
      });
    }

    if (!targetMember) {
      return reply(404, {
        error: "找不到這位會員。",
      });
    }

    // 5. 不允許重設管理員密碼
    if (targetMember.role === "admin") {
      return reply(403, {
        error: "不可透過此功能重設管理員密碼。",
      });
    }

    if (!targetMember.student_number) {
      return reply(400, {
        error: "此帳號沒有學號，無法重設密碼。",
      });
    }

    if (targetMember.is_active !== true) {
      return reply(400, {
        error: "此會員目前已停用，無法重設密碼。",
      });
    }

    // 6. 將密碼重設為學號
    const { error: passwordError } =
      await adminClient.auth.admin.updateUserById(
        memberId,
        {
          password: targetMember.student_number,
        },
      );

    if (passwordError) {
      console.error("Reset password error:", passwordError);

      return reply(500, {
        error: "密碼重設失敗，請稍後再試。",
      });
    }

    // 7. 回傳結果
    return reply(200, {
      success: true,
      message: "學員密碼已重設。",
      user: {
        id: targetMember.id,
        student_number: targetMember.student_number,
        display_name: targetMember.display_name,
      },
      initial_password: targetMember.student_number,
    });

  } catch (error) {
    console.error("admin-reset-student-password error:", error);

    return reply(500, {
      error: "伺服器發生錯誤，請稍後再試。",
    });
  }
});
