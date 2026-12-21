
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

// 驗證登入者身分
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

// 管理用戶端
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
    return reply(405, { error: "Method not allowed" });
  }

  try {
    // 1. 驗證管理員登入狀態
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
        error: "只有啟用中的管理員可以修改會員角色。",
      });
    }

    // 3. 取得目標會員與新角色
    const body = await req.json();

    const memberId = String(body.member_id ?? "").trim();
    const newRole = String(body.role ?? "").trim();

    if (!memberId) {
      return reply(400, {
        error: "缺少會員 ID。",
      });
    }

    if (
      !["general_member", "shepherding_member"].includes(newRole)
    ) {
      return reply(400, {
        error: "不允許設定此角色。",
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

    // 5. 不允許透過此功能修改管理員
    if (targetMember.role === "admin") {
      return reply(403, {
        error: "不可透過此功能修改管理員角色。",
      });
    }

    if (!targetMember.student_number) {
      return reply(400, {
        error: "目標帳號不是學員帳號，無法修改。",
      });
    }

    if (targetMember.is_active !== true) {
      return reply(400, {
        error: "此會員目前已停用，請先確認會員狀態。",
      });
    }

    // 6. 如果角色沒有變化，直接回傳
    if (targetMember.role === newRole) {
      return reply(200, {
        success: true,
        message: "會員目前已經是指定角色，無須修改。",
        user: targetMember,
      });
    }

    // 7. 更新會員角色
    const { data: updatedMember, error: updateError } =
      await adminClient
        .from("profiles")
        .update({
          role: newRole,
        })
        .eq("id", memberId)
        .select(
          "id, student_number, display_name, role, is_active",
        )
        .single();

    if (updateError || !updatedMember) {
      console.error("Update member role error:", updateError);

      return reply(500, {
        error: "會員角色更新失敗。",
      });
    }

    // 8. 回傳更新結果
    return reply(200, {
      success: true,
      message: "會員角色更新成功。",
      user: updatedMember,
    });

  } catch (error) {
    console.error("admin-update-member-role error:", error);

    return reply(500, {
      error: "伺服器發生錯誤，請稍後再試。",
    });
  }
});
