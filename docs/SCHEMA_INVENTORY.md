# Supabase Schema Inventory

盤點日期：2026-12-16

Supabase Project ID：`sbahbgbyvebovgnlmeiw`
專案狀態：`ACTIVE_HEALTHY`；PostgreSQL `17.12.0.002`（major 17）

## 資料來源與限制

- 使用已連接的 Supabase MCP OAuth，對指定 Project ID 執行唯讀 `SELECT`，來源限於 `pg_catalog`、`information_schema` 衍生的 `pg_policies` 及 catalog introspection functions（例如 `pg_get_functiondef`、`pg_get_triggerdef`）。
- 沒有查詢應用程式資料表的資料列；沒有讀取 Auth 使用者、私人資料、JWT、Secrets 或密碼欄位；沒有使用 `service_role key`。
- 沒有執行 DDL/DML、migration、`apply_migration`、`db pull`、`db push`、`db reset`、`migration repair` 或部署。
- 完整結構項目、每個項目的 `inventory_status`、資料來源、欄位/constraint/index/policy/function/trigger 定義、ACL、role membership、extension 和 sequence 資訊，存放在 [`supabase/baseline-candidates/schema-inventory.json`](../supabase/baseline-candidates/schema-inventory.json)。此 JSON 是 catalog metadata，**不是 pg_dump，也不是 migration SQL**。
- 已檢查輸出 inventory 的常見 JWT、private key、資料庫 URL 與明文 secret 樣式；沒有匹配。這不是對任意隱藏機密的數學保證，新增版本前仍應由 reviewer 檢查。

## Schema 與物件分類

Catalog 回傳 11 個非系統 schema：

| Schema | 分類 | 目錄物件摘要 | Inventory 狀態 |
|---|---|---|---|
| `public` | 應用程式 | 11 tables；100 columns；36 個 index 為 public/private 合計 | 已取得完整應用物件 metadata |
| `private` | 應用程式授權 helpers | 0 tables；4 個授權 helper functions | 已取得 functions/ACL；沒有 table |
| `auth` | Supabase managed | 27 tables | 僅盤點 RLS 狀態、policies、客製 trigger/function 關聯及 grants；未複製 managed schema |
| `storage` | Supabase managed | 10 tables | 僅盤點 RLS 狀態、policies、managed triggers/functions metadata 及 grants |
| `realtime` | Supabase managed | 3 tables | 僅盤點 RLS 狀態、policies、trigger/function metadata 及 grants |
| `vault` | Supabase managed / extension | 1 table、1 view | 僅列 catalog metadata；未取得 view definition 或任何 secret values |
| `extensions` | Extension namespace | 2 views | 僅列 extension 與 managed view metadata |
| `graphql` | 平台管理 | 無 tables/views | schema owner/ACL 已記錄 |
| `graphql_public` | 平台管理 | 無 tables/views | schema owner/ACL 已記錄 |
| `pgbouncer` | 平台管理 | 無 tables/views | schema owner/ACL 已記錄 |
| `supabase_migrations` | Supabase migration ledger | 1 table | 僅列 schema/ACL metadata；未讀取其資料列 |

應用程式的 11 張 `public` tables：`audit_logs`、`event_invitations`、`feature_settings`、`people`、`people_private`、`person_stage_history`、`profiles`、`regions`、`shepherding_assignments`、`user_region_access`、`weekly_updates`。完整欄位型態、nullable、default、identity、comments、34 個 constraints 及 36 個 indexes 見 JSON inventory。

`public/private` 僅發現資料表自動產生的 composite row types；未發現獨立 enum、domain 或 range type。`public/private` 沒有 view 或 materialized view。三個 managed views 為 `extensions.pg_stat_statements`、`extensions.pg_stat_statements_info`、`vault.decrypted_secrets`；其 definitions 未保留在 inventory。Catalog 的 view `reloptions` 為 null，故不能宣稱它們設定了 `security_invoker`。

## RLS 與 policies

- 所有 53 個非系統 tables 的 RLS/`FORCE RLS` 狀態已取得；沒有任何 table 啟用 `FORCE RLS`。
- `public`：11/11 tables 啟用 RLS；36 policies（SELECT 11、INSERT 9、UPDATE 9、DELETE 7）。
- `private`：沒有 tables。
- `auth`：27 tables 中 16 啟用 RLS；沒有 catalog policy rows。
- `storage`：10/10 tables 啟用 RLS；沒有 catalog policy rows。
- `realtime`：3 tables 中 1 啟用 RLS；沒有 catalog policy rows。
- `vault`：1 table，RLS 未啟用；沒有 catalog policy rows。
- `supabase_migrations`：1 table，RLS 未啟用；沒有 catalog policy rows。

「沒有 policy rows」只表示這次 catalog 查詢沒有回傳該 schema 的 policy；不代表 managed services 沒有其他權限控制。RLS catalog 狀態也不是各角色下的實際授權測試。

## 應用程式 functions / RPC

已取得 `public/private` 11 個 function 的完整 `pg_get_functiondef`、signature、arguments、return type、language、volatility、owner、security mode、function settings 及 EXECUTE grants，詳見 JSON。

- `private` 授權 helpers：`can_access_person(uuid)`、`can_manage_shepherding()`、`is_admin()`、`is_shepherding_member()`；均為 `SECURITY DEFINER`、`search_path=""`，EXECUTE 授予 `authenticated` 及 owner。
- `public` RPC：`get_assignable_members_for_region(uuid)`、`get_weekly_update_creators(uuid[])`；均為 `SECURITY DEFINER`、`search_path=""`，EXECUTE 授予 `authenticated` 及 owner。
- 其他 functions：`handle_new_user()`、`enforce_assignment_region_authorization()` 為 `SECURITY DEFINER`；前者 `search_path=""`，後者 `search_path=pg_catalog, public`。`set_event_invitation_actor()`、`set_shepherding_record_editor()`、`set_updated_at()` 為 `SECURITY INVOKER`。
- `set_event_invitation_actor()`、`set_shepherding_record_editor()`、`set_updated_at()` 的 catalog ACL 含 `PUBLIC EXECUTE`；本次只記錄，未調整。
- 這些 function definitions 來自 schema metadata，不代表所有 runtime 行為已測試。

## Triggers

共取得 22 個非內部 triggers 的 definitions、table、事件/timing、function 關聯及啟用狀態。10 個應用程式 triggers：

| Table | Trigger | Timing / event | Function |
|---|---|---|---|
| `auth.users` | `on_auth_user_created` | AFTER INSERT | `public.handle_new_user()` |
| `public.event_invitations` | `event_invitations_set_actor` | BEFORE INSERT OR UPDATE | `public.set_event_invitation_actor()` |
| `public.event_invitations` | `event_invitations_set_editor` | BEFORE UPDATE | `public.set_shepherding_record_editor()` |
| `public.event_invitations` | `event_invitations_set_updated_at` | BEFORE UPDATE | `public.set_updated_at()` |
| `public.people` | `people_set_updated_at` | BEFORE UPDATE | `public.set_updated_at()` |
| `public.people_private` | `people_private_set_updated_at` | BEFORE UPDATE | `public.set_updated_at()` |
| `public.shepherding_assignments` | `shepherding_assignments_set_updated_at` | BEFORE UPDATE | `public.set_updated_at()` |
| `public.shepherding_assignments` | `shepherding_assignments_validate_region` | BEFORE INSERT OR UPDATE | `public.enforce_assignment_region_authorization()` |
| `public.weekly_updates` | `weekly_updates_set_editor` | BEFORE UPDATE | `public.set_shepherding_record_editor()` |
| `public.weekly_updates` | `weekly_updates_set_updated_at` | BEFORE UPDATE | `public.set_updated_at()` |

另外 11 個 triggers 位於 `storage`（10）及 `realtime`（1），由對應的 Supabase managed roles/functions 擁有，列於 JSON metadata；沒有將它們分類為專案自訂 trigger。`on_auth_user_created` 是 auth managed table 上由應用程式 `public.handle_new_user()` 支援的客製 trigger。

## Grants、roles 與 sequences

- Inventory 記錄 30 個 PostgreSQL roles 的非密碼屬性、24 個 role memberships、65 筆 schema ACL、24 筆 default ACL、1,242 筆非系統 relation ACL 展開結果，以及所盤點 functions 的 41 筆 EXECUTE ACL。JSON 不包含 `rolpassword` 或憑證欄位。
- `public` schema 的 USAGE 授予 `PUBLIC`、`anon`、`authenticated`、`service_role`；`private` schema USAGE 授予 `authenticated`，CREATE/USAGE 由 `postgres` 持有。
- **需優先安全審查：** `anon`、`authenticated`、`service_role` 各自對全部 11 張 `public` tables 具有 `MAINTAIN`、`REFERENCES`、`TRIGGER`、`TRUNCATE` grants。`TRUNCATE` 不受 RLS 保護。這是 catalog 觀察到的授權狀態，不表示已確認其來源或必要性；本次未修改 grants。
- 直接 DML grants 中，`anon` 沒有 SELECT/INSERT/UPDATE/DELETE；`authenticated` 有 11 tables 的 SELECT，以及 9 tables 的 INSERT/UPDATE/DELETE；`service_role` 對 `profiles` 有 SELECT/INSERT/UPDATE。這些 grants 不會取代 RLS 檢查。
- `public.audit_logs_id_seq` 屬於 `public.audit_logs.id`，型態 bigint，identity kind `a`；另有 managed sequences `auth.refresh_tokens_id_seq` 及 `realtime.subscription_id_seq`。完整 sequence ACL 在 JSON。
- Managed schemas 的 grant 是否超出平台預設，僅憑目前 catalog 無法判定；JSON 保存 ACL 以供與平台基線後續比對。

## Extensions

已安裝五項 extensions：

| Extension | Version | Install schema | 說明 |
|---|---:|---|---|
| `pg_stat_statements` | 1.11 | `extensions` | Supabase/平台統計功能 |
| `pgcrypto` | 1.3 | `extensions` | 已安裝；catalog 未顯示 public/private 物件直接依賴 |
| `plpgsql` | 1.0 | `pg_catalog` | public PL/pgSQL functions 有直接 catalog dependency |
| `supabase_vault` | 0.3.2 | `vault` | managed secrets schema；未讀取 secret rows |
| `uuid-ossp` | 1.1 | `extensions` | 已安裝；catalog 未顯示 public/private 物件直接依賴 |

應用程式可見的直接 extension dependency 查詢回傳 `plpgsql`；`pgcrypto` 與 `uuid-ossp` 的目前使用情況仍應在完整 schema SQL/應用程式來源審查時再次確認，尤其動態 SQL 不一定形成 catalog dependency。

## 與原始七份 migration 比對

七份本機原始 migration 檔均存在且未修改；版本與 SHA-256 在 JSON inventory 中記錄。Catalog 可觀察的作用如下：

| Migration | Catalog 可對應的涵蓋範圍 |
|---|---|
| `20261214103032` | 撤銷 `public.handle_new_user()` 對 PUBLIC、anon、authenticated 的 EXECUTE |
| `20261214103624` | `public.get_assignable_members_for_region(uuid)` 的定義及安全設定 |
| `20261214103703` | profiles、regions、feature_settings、user_region_access、weekly_updates、person_stage_history、event_invitations、shepherding_assignments 上的 policy 調整 |
| `20261214103733` | feature_settings、regions、user_region_access 上分拆的 SELECT/admin policies |
| `20261214103751` | 8 個 FK supporting indexes；目前 catalog 均可見 |
| `20261214103955` | private schema、四個 helper 移入 private、兩個 public RPC 定義/grants |
| `20261214104012` | private `can_manage_shepherding()` 及 `can_access_person(uuid)` 定義 |

這些是增量安全、policy、function、index 變更。七份 migration 沒有建立 11 張應用程式 tables，也沒有提供完整欄位、constraints、foreign keys、初始 indexes、所有 policies/grants、sequence、全部 triggers 或 extensions 的初始建立內容。由於缺少可信的初始 SQL，無法從七份檔案重播到目前 schema。

## Baseline 判斷

目前**不能安全建立或執行初始 baseline**。Inventory 已提供 catalog 對照，但不是可直接 restore 的 SQL；受管 schemas 定義刻意未複製，managed ACL 的來源尚待確認，且已發現 public API-role grants 須安全審查。後續應先取得並審查完整 schema-only source，補足 auth.users 客製 trigger 等必要 object，與七份 migration 對帳，並決定新 lineage 對正式 migration history 的隔離/核准方式。

本次沒有產生 deployable SQL，也沒有修改正式資料庫、RLS、grants、Auth、RPC、trigger、migration history、Secrets 或 Edge Functions。
