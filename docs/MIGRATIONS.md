# Supabase Migration 管理

## 目前狀態

- 本機 Supabase CLI 專案位於 `supabase/`；`supabase/config.jsonc` 已由 CLI 驗證有效。config validation 是本機檢查，不會連線或修改遠端。
- 正式 migration history 共 7 筆，見 [DATABASE.md](DATABASE.md)。2026-12-15 已由 Supabase MCP 對 `supabase_migrations.schema_migrations` 執行唯讀 SELECT，取回七筆原始 `statements`，還原至相同 version/name 的 `supabase/migrations/*.sql`。每筆 history row 均包含一份 statement，版本與名稱和 remote migration list 一致。
- Supabase CLI 3.6.0 help 確認 `migration fetch --remote` 是從 history table 取 migration files；實際 CLI fetch 因本機無 Supabase login token 未完成。替代擷取只讀取 migration ledger metadata 並寫入本機，沒有讀取業務資料列或修改遠端。
- 七份 migration SQL 是 history table 原文，不是根據目前 schema 生成或假造的歷史。它們仍不構成完整的初始 schema baseline；空白 DB 重播目前無法保證成功。
- 本次沒有執行 `db pull --remote`、`db push`、`migration repair --remote`、`migration up --remote` 或任何正式 migration。

## Schema-only baseline 候選盤點（2026-12-16）

- Docker Engine 29.10.1 / Compose 5.8.1 可用，Docker 記憶體上限約 7.61 GiB；Docker CLI 未在目前 PowerShell PATH，但以安裝路徑執行正常。Supabase CLI 3.6.0，`supabase/config.jsonc` validate 通過。
- 已查閱 CLI `db dump --help`：支援 `--remote=<ref|branch|url>`、`--schema`、`--file`、`--dry-run`。`--dry-run` 只印出 pg_dump 命令，不產生 schema dump。
- 本機沒有可用的 CLI access token、資料庫密碼或 project-ref 檔案。依安全限制未執行遠端 dump，候選 SQL **未取得**。若要重試，須先在本機安全完成 CLI 認證/提供安全連線方式，不得透過 ChatGPT 傳遞密碼。
- 已改由 Supabase MCP OAuth 執行唯讀 catalog `SELECT`，inventory 見 [SCHEMA_INVENTORY.md](SCHEMA_INVENTORY.md) 與 [`schema-inventory.json`](../supabase/baseline-candidates/schema-inventory.json)。該 JSON 只包含 catalog metadata 與標記狀態，不是 pg_dump、schema restore source 或 migration。
- 官方 `db dump` 預設不包含資料列與 custom roles，並忽略 Supabase managed `auth`、`storage` 及 extension 建立的 schemas。這代表標準候選不會完整保存 auth/storage 內的客製 triggers、policies 或其他物件，也不會完整呈現 extension-owned schemas；需另行盤點與補足。候選不能未經審查就當作完整 baseline。
- 預定候選位置為 `supabase/baseline-candidates/20261216_remote_schema.sql`，但目前沒有建立此檔。取得後須檢查 `public`、`private` 及其他 app-owned schemas 的 tables/columns/constraints/FK/PK/unique/indexes/RLS/policies/views/functions/triggers/grants/sequences，另列 extensions 依賴及 auth/storage 客製物件。內容需人工檢查硬編碼機密；無資料列不代表 SQL 一定沒有敏感文字。
- 若採目前 schema snapshot 方案，正式 migration 版本須待候選完成並審核後再以 `supabase migration new baseline_current_schema` 產生；不預先偽造或占用 timestamp。它會是新 lineage 的第一個活動版本，後續 migration 使用 CLI 產生的遞增 timestamp。七份舊檔仍原樣封存於 `supabase/migrations_archive/remote_history/`，不和 current-state snapshot 一起重播。正式環境已有舊七個版本，baseline 尚不可放入共用部署路徑或套用；須先另案審核 production history 對帳與部署隔離方式。
- 本階段未移動七份原始 migration，未建立 snapshot migration，未修改遠端 migration history。

### Baseline lineage 選擇

- 優先方案仍是找回可驗證的原始初始 schema migration，放在既有七份版本之前，保留原始七份原樣及其正式版本歷史。
- 若確認無法找回，才評估由完整、審核過的 schema-only 候選建立新的 snapshot lineage。建議候選審核檔先放 `supabase/baseline-candidates/`；定案前不要放進 CLI 活動 migration 目錄。若採 A 方案，將原始七份 SQL 原樣封存到活動目錄之外，例如 `supabase/migrations_archive/remote_history/`，活動 migration 只放新 baseline 及後續 migration。
- 取得候選時預計只匯出 app-owned schemas（例如 `public,private`）並指定本機候選檔；不帶 `--data-only` 或 `--role-only`。實際 schema 清單仍須依 schema catalog 審核後確認。先核對 CLI 的 `Target:` 輸出與 `--dry-run` 命令，再執行 dump；不得把任何候選 SQL 自動推送至遠端。
- 新 lineage 的正式版本需經獨立對帳方案核准後才能使用。因正式 migration ledger 已有七個舊版本，不能讓 baseline 在正式專案被視為待執行 migration；本階段不執行 `migration repair` 或其他 history 調整。
- Catalog inventory 顯示所有 11 張 public tables 上 `anon`、`authenticated`、`service_role` 都有 `TRUNCATE` 及其他額外 table grants；此 ACL 需先安全審查並決定如何表達於 baseline。Inventory 僅記錄狀態，沒有修改 grants。
- 未來本機驗證順序：baseline 候選人工審查 → 將核准 baseline 放入活動 migration 目錄 → 確認目標僅為本機 Docker → `supabase start` → `supabase db reset` 從空白 DB 重播 → schema/object diff → synthetic fixtures 的 pgTAP/RLS 測試。以上命令本次均未執行。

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
