# Database / RLS test plan (not yet executable)

目前沒有 Docker Desktop、獨立測試資料庫，也沒有已審核的 schema baseline。因此本目錄先定義 pgTAP 測試規格，不存放會在目前環境自動執行的 SQL。尚未執行 pgTAP、RLS integration tests 或 Supabase Edge Runtime integration tests。

## 啟用測試前置條件

1. 建立/核准與正式環境分離的測試 Supabase project，或備妥 Docker Desktop 的本機 Supabase stack。
2. 將完整且可審核的 baseline/migrations 放入 `supabase/migrations/`，以空白測試 DB 驗證 replay。
3. 使用虛構的 auth.users/profile/region/person/assignment fixture；不可複製正式資料或使用正式帳號。
4. 以 `supabase test db` 執行 pgTAP；先確認 CLI link/target 與 Supabase URL 是測試環境。沒有此條件不得執行資料庫整合測試。

## pgTAP 測試矩陣

| 身分 | 驗證案例 | 預期結果 |
|---|---|---|
| 未登入 / anon | 讀取 profiles、people、people_private、weekly_updates；呼叫管理 RPC | 無權讀取個資或執行管理 RPC。 |
| 一般學員 | 查看本人 profile、被指派對象、對象私密資料、週紀錄；嘗試讀取未指派對象/篡改角色 | 只可讀允許範圍；跨對象與管理操作被拒。 |
| 呼牧組學員 | 查詢授權對象、profiles/regions、讀寫範圍與非授權管理資料 | 僅有呼牧管理職責要求的範圍；不可使用 UI 隱藏替代 DB policy。 |
| 管理員 | 管理 people、regions、assignments、profiles、feature_settings；讀 audit_logs | 允許 policy 明訂的管理操作；不得任意讀取不必要 private data。 |
| 停用帳號 | 以 authenticated JWT 呼叫受保護資料/API | 停用身份不得繼續取得資料或執行管理操作。 |
| 任意角色 | 更新其他使用者 created_by、actor/modified_by 或改成未授權 region | `WITH CHECK`、trigger 和 FK 阻擋偽造/跨區寫入。 |

## 物件與安全斷言

- 11 張目前 public table 均啟用 RLS；新表也須有對應 assertion。
- helper/RPC：驗證 anon/authenticated/service_role 的 EXECUTE grants、`SECURITY DEFINER` 與 search_path；`handle_new_user` 僅由 Auth trigger 執行。
- trigger：驗證 assignment region authorization、actor/editor/updated_at 欄位，以及授權失敗時整筆交易回滾。
- 索引/外鍵：驗證 FK 約束存在且 referencing columns 有 leading index；唯一性/檢查約束拒絕非法 fixture。
- private data：以 `has_column_privilege`/角色切換和 RLS fixture 驗證 phone、LINE、private note 無越權存取。

## 現在可執行的非資料庫檢查

Edge Functions 的輸入 helper tests 是 Deno mock/unit tests，與 pgTAP/RLS/DB integration tests 分開報告。請勿把前者稱為資料庫整合測試。
