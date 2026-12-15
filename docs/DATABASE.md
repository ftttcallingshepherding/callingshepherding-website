# Supabase 資料庫與資料存取

盤點日期：2026-12-14。只讀取 schema、函式 metadata 和 RLS policies；沒有查詢資料列、寫入資料、執行 migration 或修改資料庫。

## 專案與本機狀態

- Supabase MCP 找到名稱相符的專案，狀態為 ACTIVE_HEALTHY。
- 目前 MCP project listing 只顯示這個相符專案，沒有確認到獨立測試專案。
- MCP 回報 public schema 的 11 張資料表均啟用 RLS。
- 此 repository 使用 `supabase/config.jsonc`，沒有 `supabase/config.toml`；四支 Edge Function 原始碼在 `supabase/functions/`。
- 遠端 migration history 有 7 筆記錄。2026-12-15 已從唯讀 migration ledger 取回其完整 `statements`，還原為 `supabase/migrations/*.sql` 七個原始 migration 檔；未修改遠端。
- 這 7 筆是已記錄的增量 migration，不包含完整初始 schema baseline，不能單獨視為可從空白資料庫重建正式 schema 的完整歷史。
- 本機已建立 `supabase/config.jsonc`、`supabase/functions/` 及 Deno 檢查設定。CLI config validate 通過；目前無 Docker、未確認獨立測試專案，未執行 migration。
- 遠端版本為 PostgreSQL 17.x；本機 CLI 設定指定 major version 17。seed 預設關閉，避免 reset 時載入未審核資料。

遠端 migration history 中可見的名稱包括：

- revoke_public_execute_handle_new_user
- harden_assignable_members_function_search_path
- optimize_rls_policy_initplans_and_merge_select_policies
- split_admin_all_policies_to_remove_select_overlap
- add_missing_foreign_key_indexes
- move_internal_authorization_helpers_to_private_schema
- repair_private_authorization_helper_references

這些名稱只表示遠端 migration 記錄，不代表本機有相同內容。不得根據名稱自行重建 migration。

2026-12-15 已將上列 7 筆的遠端原始 `statements` 還原至同版本、同名稱的 migration 檔。CLI `migration fetch` 指令本身因本機未登入而未能完成；還原使用 Supabase MCP 對 `supabase_migrations.schema_migrations` 的唯讀查詢。這些 migration 檔是 ledger 所保存的 SQL statements，不是依目前 schema 重新生成的 snapshot。完整狀態與限制見 [MIGRATIONS.md](MIGRATIONS.md)。

## 目前唯讀目錄盤點

2026-12-14 以 Supabase MCP 唯讀查詢 schema catalog、migration statement metadata 和遠端 migration SQL 的物件名稱；未輸出或複製 migration SQL 內容，未讀取資料列，未寫入資料庫。

- 11 張 public table 均啟用 RLS；共 36 條 policy（SELECT 11、INSERT 9、UPDATE 9、DELETE 7）。四個已部署 migration 的最終 policy 名稱與目前 catalog 可對上；policy 條件仍須在隔離資料庫以不同角色實際驗證。
- public schema 共 36 個 index。`add_missing_foreign_key_indexes` migration 建立的 8 個 index 現在都存在；catalog 共 17 個 foreign key，逐一檢查均有以外鍵欄位開頭的有效 index。
- 共 10 個非內部 trigger：1 個 `auth.users` 新帳號 trigger，9 個 public table trigger。
- public/private schema 共 11 個 function。4 個授權 helper 位於 private：`is_admin`、`is_shepherding_member`、`can_manage_shepherding`、`can_access_person`；這些及受保護 public definer functions 設定空 `search_path`。兩個前端 RPC 只授予 authenticated role 執行；`handle_new_user` 的 anon/authenticated/service_role 執行權限均為 false。
- 對 11 張表、三個 API role 的 table grants 共檢視 33 組。anon 沒有 SELECT/INSERT/UPDATE/DELETE，但 catalog 仍列出三種角色在多張表上有 `REFERENCES`、`TRIGGER`、`TRUNCATE` grants；尤其 TRUNCATE 不受 RLS 保護，需在正式安全審查中確認這些 grants 的來源/必要性。此階段沒有修改 grants。authenticated 的 DML 也必須由 RLS 限制，不能只看 UI 或單一 GRANT。
- `profiles` 及其他業務表的 public RLS policy 都只授予 authenticated；RLS 邏輯測試尚未執行。

### Migration 與現況比對結論

遠端 migration ledger 有 7 筆、每筆 1 個 SQL statement。逐筆讀取 statement 僅用於擷取受影響的物件名稱/變更類型，沒有將 SQL source 存入本機。已核對的可觀察結果符合 migration 目的：

| Migration | 可觀察的目前狀態 | 結果 |
|---|---|---|
| `revoke_public_execute_handle_new_user` | `handle_new_user` 對 anon/authenticated/service_role 均不可直接執行。 | 相符 |
| `harden_assignable_members_function_search_path` | `get_assignable_members_for_region` 為 SECURITY DEFINER 且空 search_path。 | 相符 |
| `optimize_rls_policy_initplans_and_merge_select_policies` | SELECT policy 使用合併後名稱；目前 policy catalog 有 36 條。 | 相符；條件未以角色執行測試 |
| `split_admin_all_policies_to_remove_select_overlap` | settings、regions、region access 的 select 與 admin insert/update/delete policy 分開存在。 | 相符 |
| `add_missing_foreign_key_indexes` | migration 建立的 8 個 index 均存在；17 個 FK 欄位均有有效 leading index。 | 相符 |
| `move_internal_authorization_helpers_to_private_schema` | 4 個授權 helper 位於 private schema，並採空 search_path。 | 相符 |
| `repair_private_authorization_helper_references` | public policy 與 2 個 public function 定義仍參照 private helpers。 | 相符 |

這是基於遠端 migration 內容與目前 catalog 的物件級對帳，不等同從空白資料庫重播整套 schema。完整 replay、pgTAP 及 RLS 授權驗證待獨立測試資料庫/Docker 與經審核的初始 schema baseline。

## 資料表與前端用途

| 資料表 | 核心用途 | 前端使用 |
|---|---|---|
| profiles | Auth profile、學號、顯示名稱、角色、啟用狀態；id 對應 auth.users.id。 | 登入後身份確認、管理員會員清單、指派者名稱。 |
| regions | 地區資料。 | 管理員地區清單、對象資料及指派地區選項。 |
| user_region_access | profiles 與 regions 的多對多授權。 | 區域存取政策及可指派學員 RPC 依據。 |
| people | 呼牧對象基本資料、地區、階段、聯絡狀態等。 | 小卡清單、對象詳細資料、新增對象。 |
| people_private | 對象電話、LINE、一般備註、過往狀態及聯絡限制；person_id 對 people 為一對一關聯。 | 開啟對象詳細頁時才讀取指定欄位；目前沒有編輯介面。 |
| shepherding_assignments | people 與 profiles 的指派關聯，含類型、指派者、有效狀態及結束日期。 | 查詢有效指派、新增指派、取消指派。 |
| weekly_updates | 對象每週接觸狀態、進度摘要、備註及建立/修改者。 | 每週紀錄列表、新增紀錄、修改摘要。 |
| person_stage_history | 對象階段變更歷程及變更者。 | 目前沒有直接前端操作。 |
| event_invitations | 對象活動邀請、回覆及建立/修改者。 | 目前沒有直接前端操作。 |
| feature_settings | 功能開關及 JSON 設定。 | 目前未使用；設定介面為規劃中。 |
| audit_logs | 操作者、動作、目標及細節。 | 目前沒有直接前端操作。 |

### 關聯摘要

~~~mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : identity
  PROFILES ||--o{ USER_REGION_ACCESS : access
  REGIONS ||--o{ USER_REGION_ACCESS : grants
  REGIONS ||--o{ PEOPLE : contains
  PROFILES ||--o{ PEOPLE : creates
  PEOPLE ||--|| PEOPLE_PRIVATE : private_details
  PEOPLE ||--o{ SHEPHERDING_ASSIGNMENTS : assigned
  PROFILES ||--o{ SHEPHERDING_ASSIGNMENTS : student_or_assigner
  PEOPLE ||--o{ WEEKLY_UPDATES : progress
  PROFILES ||--o{ WEEKLY_UPDATES : authorship
  PEOPLE ||--o{ PERSON_STAGE_HISTORY : stage_changes
  PEOPLE ||--o{ EVENT_INVITATIONS : invitations
~~~

## 目前 RLS 授權模型

- private.is_admin、private.is_shepherding_member、private.can_manage_shepherding 是角色判斷 helper；can_manage_shepherding 對應 admin 或 shepherding_member。
- private.can_access_person 允許上述管理角色存取對象；一般學員需有本人有效指派，且指派未停用、未結束或結束日期尚未到。
- people、people_private、weekly_updates 和 event_invitations 的讀取政策會使用對象存取 helper。
- profiles 可讀範圍依登入者本人、管理員或呼牧組學員角色限制；profile 修改政策限管理員。
- regions 的讀取政策包含管理角色及 user_region_access；區域新增、修改、刪除政策限管理員。
- shepherding_assignments 的讀取允許管理角色或被指派學員；新增/修改政策限管理角色，刪除限管理員。
- weekly_updates 新增要求 created_by 為目前登入者且對象可存取；更新允許管理角色，或可存取該對象的原建立者。
- people_private 的新增/修改限管理角色，刪除限管理員；select 仍依對象存取政策。
- feature_settings 可讀取啟用設定或管理員；寫入政策限管理員。audit_logs 的 select policy 限管理員。
- person_stage_history 與 event_invitations 依對象存取及管理角色/建立者政策管理。

UI 中隱藏操作不是授權控制；每項新增/修改功能仍需由資料庫 RLS 或 Edge Function 後端驗證。

## RPC、trigger 與 Edge Functions

目前前端呼叫的 RPC：

| 函式 | 回傳/目的 | DB 定義特徵 |
|---|---|---|
| get_assignable_members_for_region(target_region_id uuid) | 依地區取得可指派會員。 | SECURITY DEFINER；設定固定空 search_path。 |
| get_weekly_update_creators(target_user_ids uuid[]) | 回傳指定建立者的 id、學號、姓名及角色。 | SECURITY DEFINER；設定固定空 search_path。 |

資料庫另有 RLS helper、handle_new_user、set_updated_at、set_shepherding_record_editor、set_event_invitation_actor、enforce_assignment_region_authorization 等函式/trigger。變更前須從正式資料庫讀取完整定義，與 migration 原始碼核對。

Supabase MCP 回報的部署函式：

| Function | 狀態 | 部署版本 | verify_jwt |
|---|---|---:|---|
| student-login | ACTIVE | 2 | false |
| admin-create-student | ACTIVE | 7 | true |
| admin-update-member-role | ACTIVE | 2 | true |
| admin-reset-student-password | ACTIVE | 2 | true |

四個函式 `index.ts` 均已完整從 MCP 擷取納入 `supabase/functions/`。目前 Git 原始碼的基準即本次擷取內容（student-login 僅將原有輸入正規化/檢查抽成共用 helper，規則不變）；部署版本仍是原版本，沒有執行部署。正式部署前必須再核對 MCP 版本和差異。

functions 使用的 Supabase 環境變數名稱是 `SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEYS`、`SUPABASE_SECRET_KEYS`；只記錄名稱，未讀取/保存值。Secret key 僅能供 Edge Function server-side client 使用。

## 呼牧對象階段管理：已確認產品規則

以下產品規則已確認；後端及 UI 尚未實作：

1. `people.current_stage` 保留 nullable `text`，使用自由文字，不新增 enum 或自行制定正式階段清單。介面可對目前可見的既有階段提供建議值。
2. 階段變更原因必填；空字串或只有空白不接受。
3. 一般階段變更不可清空 `current_stage`。若舊值為 `NULL`，允許首次設定，history 的 `previous_stage` 記錄 `NULL`。
4. 新階段與舊階段相同時不建立重複歷史。判斷應在資料庫交易內進行，而非只靠前端比較。
5. 僅管理員及呼牧組學員可變更；一般學員依既有 `can_access_person(person_id)` SELECT 規則查看授權對象的階段與歷史。
6. 一般管理介面不得直接 INSERT、UPDATE 或 DELETE `person_stage_history`。history 必須由受控後端操作建立，至少保存真實 `previous_stage`、`new_stage`、必填 `change_reason`、登入操作者 `changed_by` 及資料庫時間 `changed_at`。
7. `people.current_stage` 更新與 history 建立必須在同一交易。歷史寫入失敗時，階段更新一併回滾。
8. 保留現有 `people` 和 `person_stage_history` SELECT RLS，不擴張一般學員資料範圍。

### 待實作後端方案

建議採 `SECURITY INVOKER` RPC + 受控 trigger。RPC 以 `auth.uid()` 確認登入，並呼叫 `private.can_manage_shepherding()` 確認管理角色；更新 `people.current_stage` 時仍經過既有 people RLS。RPC 驗證自由文字階段及非空原因，將原因設為交易區域內的操作上下文，然後只更新指定 person。此上下文只傳遞原因，不可作為身份或授權依據；trigger 仍須自行確認 `auth.uid()` 及管理 helper。trigger 僅在 `OLD.current_stage IS DISTINCT FROM NEW.current_stage` 時，使用資料庫的 OLD/NEW、`auth.uid()` 和 `now()` 建立 history。若無受控原因上下文，trigger 應拒絕階段更新，避免直接 table update 繞過記錄。

為避免偽造，migration 需撤銷 API role 對 history 的直接 INSERT/UPDATE/DELETE，保留 SELECT；必要時由極窄的 `SECURITY DEFINER` trigger 只負責插入 history，並在函式內再次確認 `auth.uid()` 與 `private.can_manage_shepherding()`。固定空 `search_path`、schema-qualified 物件、不得接收 caller 提供的 previous stage/actor/time，並限制函式執行權限。同步檢查既有 API role `TRUNCATE` grants，因其不受 RLS 保護。

另一方案是單一 `SECURITY DEFINER` RPC 作唯一入口。它可以鎖定對象、驗證角色、更新與新增歷史並提供原子性，但會繞過 RLS，須手動重做全部對象與身份授權；同時還需撤銷一般 table stage UPDATE，否則可繞過 RPC。相較之下，invoker RPC 搭配單一用途 trigger 可保留 people RLS，限制提升權限的範圍，因此優先建議此方案。兩方案都必須在隔離資料庫驗證，不可直接套用正式環境。

RPC 應在交易中鎖定目前對象列後比較階段；並行變更會序列化，後一筆以先一筆已提交的新階段作 `previous_stage`。history trigger 的 INSERT 與 UPDATE 共用資料庫交易，任何錯誤均應使整筆呼叫回滾。EXECUTE 只授予 `authenticated` 並在 RPC 內再次檢查管理角色；history table 保留 SELECT policy，不讓 API roles 直接寫入。上述均為設計，尚未建立 RPC、trigger、grant 或 policy。

## Migration 流程要求

1. 依 [Migration 管理文件](MIGRATIONS.md)先對帳遠端 migration 與目前 schema，確認環境與版本；勿從名稱推造 baseline。
2. 測試資料庫與正式資料庫分離；新增 schema 只以可審查 migration 進版控。
3. 變更前後檢查 RLS、GRANT、foreign keys、索引、函式權限、search_path、回復策略。
4. 在測試專案套用並驗證，再提出 PR。
5. 正式 DDL、RLS、Auth、trigger 或 production data 操作須取得使用者明確核准。
