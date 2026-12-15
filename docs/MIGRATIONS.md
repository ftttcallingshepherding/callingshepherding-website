# Supabase Migration 管理

## 目前狀態

- 本機 Supabase CLI 專案位於 `supabase/`；`supabase/config.jsonc` 已由 CLI 驗證有效。config validation 是本機檢查，不會連線或修改遠端。
- 正式 migration history 共 7 筆，見 [DATABASE.md](DATABASE.md)。2026-12-15 已由 Supabase MCP 對 `supabase_migrations.schema_migrations` 執行唯讀 SELECT，取回七筆原始 `statements`，還原至相同 version/name 的 `supabase/migrations/*.sql`。每筆 history row 均包含一份 statement，版本與名稱和 remote migration list 一致。
- Supabase CLI 3.6.0 help 確認 `migration fetch --remote` 是從 history table 取 migration files；實際 CLI fetch 因本機無 Supabase login token 未完成。替代擷取只讀取 migration ledger metadata 並寫入本機，沒有讀取業務資料列或修改遠端。
- 七份 migration SQL 是 history table 原文，不是根據目前 schema 生成或假造的歷史。它們仍不構成完整的初始 schema baseline；空白 DB 重播目前無法保證成功。
- 本次沒有執行 `db pull --remote`、`db push`、`migration repair --remote`、`migration up --remote` 或任何正式 migration。

還原的遠端版本與檔名：

| Version | Migration file |
|---|---|
| `20261214103032` | `20261214103032_revoke_public_execute_handle_new_user.sql` |
| `20261214103624` | `20261214103624_harden_assignable_members_function_search_path.sql` |
| `20261214103703` | `20261214103703_optimize_rls_policy_initplans_and_merge_select_policies.sql` |
| `20261214103733` | `20261214103733_split_admin_all_policies_to_remove_select_overlap.sql` |
| `20261214103751` | `20261214103751_add_missing_foreign_key_indexes.sql` |
| `20261214103955` | `20261214103955_move_internal_authorization_helpers_to_private_schema.sql` |
| `20261214104012` | `20261214104012_repair_private_authorization_helper_references.sql` |

## 新增 migration 的標準流程

1. 先確認有獨立測試 Supabase project 或本機 Docker Supabase，且不連向正式資料。
2. 盤點目的 schema、外鍵、索引、RLS、GRANT、function/trigger 權限和個資範圍；採用 Supabase skills 與 postgres best-practices。
3. 由已核准的起始 schema 建立 migration，檔名採 `YYYYMMDDHHMMSS_short_description.sql`；僅提交 SQL source，不放資料列、Secret 或 credentials。
4. migration 同一 PR 附上正向行為、RLS/角色測試、效能影響、回復方式。破壞性改動採 expand/migrate/contract，避免直接刪除欄位或資料。
5. 在隔離 DB 執行 migration、pgTAP/RLS cases、schema diff，並記錄測試 project 確認資訊和結果。
6. CI 通過並經 review 後，正式環境 migration 仍需明確核准；部署工作流不得自動執行正式 migration。

## RLS / pgTAP 必檢項目

- 每張新/變更的 exposed table 啟用 RLS，policy 限定預期角色及 row scope。
- 分別檢查 SELECT、INSERT `WITH CHECK`、UPDATE `USING` + `WITH CHECK`、DELETE；測試 anonymous、一般學員、呼牧組學員、管理員、停用帳號及無權對象。
- 對 `people_private` 驗證未授權使用者無法讀寫電話、LINE、備註與聯絡限制欄位。
- 檢查 SECURITY DEFINER 的必要性、EXECUTE grants、固定 search_path、auth 身分和資源授權；驗證 trigger 不可被用來偽造 actor。
- 檢查 foreign key leading indexes、unique constraints、policy 查詢效能以及 role table grants。
- 測試資料只能是虛構 fixture，並由測試交易 rollback/清理；不下載或複製正式資料列。

pgTAP / RLS 測試案例與執行前置條件見 [`supabase/tests/README.md`](../supabase/tests/README.md)。目前這些資料庫測試尚未建立為可執行 SQL，也尚未執行。

## 階段管理 migration 待辦

階段管理產品規則與建議後端設計見 [DATABASE.md](DATABASE.md)。未來實作前至少需：

- 先修復/建立完整且審查通過的初始 schema baseline；不得把現行 schema dump 標記成遠端過去 migration。
- 在隔離環境驗證 `SECURITY INVOKER` RPC、受控 trigger、history direct-write grants、RLS SELECT 保留與 API role `TRUNCATE` 權限。
- pgTAP 覆蓋管理/一般角色、停用 profile、history 偽造拒絕、同階段 no-op、並行轉換及 history insert 失敗時整筆 rollback。
- 對 production schema/RLS/grants/function/trigger 的任何套用另行審查及核准；CI 不應自動對正式資料庫執行 migration。
