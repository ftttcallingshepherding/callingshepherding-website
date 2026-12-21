# 變更紀錄

本文件記錄專案程式、文件、資料庫 migration 與正式部署變更。資料庫/部署條目須包含環境、核准狀態與 migration/Actions run 識別；不得包含 Secret 或個人資料。

## 2026-12-21 — 27S 跨區進程、小卡總覽與匯入前盤點

- 管理角色可看已授權啟用名單的十類進程、未填與待確認統計；支援跨頁讀取並拒絕不完整總數。
- 小卡依 27S 欄位分組；舊資料不能直接對應的欄位保留待接狀態，不新增敏感欄位讀寫權限。
- 新增只輸出計數的 Excel 唯讀盤點工具。尚未執行正式匯入、設定變更或部署。

## 2026-12-21 — 27S 跨區進程、小卡總覽與匯入前盤點

- 管理角色可看已授權啟用名單的十類進程、未填與待確認統計；支援跨頁讀取並拒絕不完整總數。
- 小卡依 27S 欄位分組；舊資料不能直接對應的欄位保留待接狀態，不新增敏感欄位讀寫權限。
- 新增只輸出計數的 Excel 唯讀盤點工具。尚未執行正式匯入、設定變更或部署。

## 2026-12-21 — 地區清單篩選

- 地區管理可依名稱、識別碼及啟用狀態篩選，顯示結果數，支援清除篩選；不新增寫入操作或更動資料庫權限。

## 2026-12-21 — 停用對象指派限制候選

- 一般學員的清單不再隱藏其已被授權讀取的停用對象，仍由既有 RLS 決定資料範圍；指派新增遭後端拒絕時顯示明確訊息。
- 以候選 SQL 和離線合成資料測試「停用只禁止新增指派，不取消既有指派或移除讀取權限」。沒有變更活動 migration、正式資料或部署。

## 2026-12-21 — 活動邀請管理

- 在對象詳細頁新增活動邀請的建立及編輯流程，沿用 event_invitations、既有列級權限與操作者 trigger。
- 新增、編輯成功以資料庫回傳為準；同時編輯時避免覆寫較新的紀錄。沒有新增發送、刪除、正式資料庫變更或部署。
- 增加前端互動測試及以結構快照建立的隔離 PostgreSQL 授權測試。完整 Supabase Auth、Data API 與 staging 驗證仍待執行。

## 2026-12-16 — 呼牧對象分配與取消

- 完善管理角色的分配表單，候選人沿用 `get_assignable_members_for_region`，同時受既有地區、一般學員角色及啟用狀態檢查；已有有效分配的學員不再列為新候選人。
- 前端阻止對已停用對象新增分配，顯示明確產品規則提示；取消前顯示學員名稱，更新以 assignment id 和有效狀態為條件，成功須收到更新列，並保留歷史紀錄。
- 分配錯誤以固定訊息呈現，不直接顯示資料庫錯誤內容。一般學員不會看到新增或取消操作。
- Schema inventory 顯示現有 trigger 驗證地區/學員授權但未檢查 `people.is_active`；partial unique index 僅禁止相同 person/student/type 重複。已在 SECURITY 文件列出需要後端核准補強的邊界。
- 交接未實作：現有架構沒有舊指派結束與新指派建立的交易 RPC，無法在不改資料庫的前提保證原子性。沒有任何正式資料庫或正式資料變更。

## 2026-12-16 — 每週牧養記錄編輯

- 將原本僅能以 prompt 修改摘要的操作改為完整編輯表單，支援週起始日、週次標籤、接觸狀態、進度摘要及備註。
- 管理員及呼牧組學員可編輯 RLS 可見記錄；一般學員只可編輯自己建立且目前仍可存取對象的記錄。資料庫 RLS 仍是最終授權依據。
- 更新 payload 僅包含五個業務欄位，使用 `id` 與 `person_id` 定位記錄，並要求回傳更新列；`created_by`、`last_modified_by`、`created_at`、`updated_at` 等欄位不由表單修改。
- 更新失敗或零筆更新時保留輸入並顯示不含資料庫錯誤細節的訊息；無刪除功能。
- 新增 Supabase mock 元件測試；未修改資料庫、RLS、functions、triggers、正式資料、Secrets、Edge Functions 或部署設定。Mock 測試不是 RLS/資料庫整合測試。

## 2026-12-14

- 建立 AGENTS.md 及專案架構、資料庫、安全、開發、部署文件。
- 盤點既有 React/Vite 前端、Supabase schema/RLS/Edge Functions 與 GitHub Pages workflow。
- 僅新增文件，未修改應用程式、套件、部署 workflow 或 Supabase。
- 以原有 main 基線建立 develop 整合分支，並在 feature/agent-workflow-foundation 維護本次文件變更。

## 2026-12-14 — PR 品質檢查

- 新增 ESLint 10 flat config、Vitest 5 + jsdom/React Testing Library 設定、單元及元件測試。
- 新增獨立 Pull Request CI，執行 lint、test:run、build；不連線 Supabase、不部署。
- build job 使用非機密 placeholder 設定，不讀取 GitHub production Secrets。
- 移除 React 19 自動 JSX runtime 不需要的 default imports，將導覽全形空格改為 JSX 字串，保留顯示結果。
- 驗證結果：ESLint 通過，Vitest 10/10 通過，production build 通過；乾淨暫存副本中的 npm ci 通過。

## 2026-12-14 — Supabase 無 Docker 開發基礎

- 新增 Supabase CLI 本機設定與四支已部署 Edge Function 的完整 source snapshot；僅抽取 student-login 原有輸入正規化/驗證至共用 helper，驗證規則不變。
- 新增 Deno lint、TypeScript check、5 個純函式單元測試及 PR CI job；不連線 Supabase、不讀取正式 secrets、不部署。
- 新增 migration 歷史/目前 schema 對帳、migration 管理文件與未執行 pgTAP/RLS 測試規格；seed 預設關閉。
- 驗證：Supabase CLI config validate 通過；Deno lint/type check/unit tests 通過。Docker、正式 DB migration、pgTAP/RLS 整合測試均未執行。
- 無正式 Supabase、GitHub Pages、Auth、RLS 或資料列變更。

## 2026-12-15 — 呼牧對象清單

- 呼牧工作區加入對象列表搜尋、地區/階段/負責學員篩選、姓名/階段/更新時間排序，以及管理角色的啟用狀態篩選。
- 對象卡片顯示地區、會所、目前階段、聯絡狀態與負責學員；一般學員只使用 RLS 回傳的資料，隱藏無權讀取的學員姓名。
- 讀取改為選取畫面所需欄位；沒有新增資料庫、RLS 或 Edge Function 變更。
- Vitest 加入搜尋、篩選、排序及角色畫面測試。

## 2026-12-15 — 呼牧對象詳細資料

- 從既有對象卡片開啟詳細資料，新增基本資料、私人資料、階段歷史、指派歷史、邀請歷史及每週紀錄分頁；返回清單時保留原搜尋與篩選。
- 歷史資料只查詢選取對象並使用一般 authenticated Supabase client，依賴既有 RLS；私人欄位僅讀取畫面所需內容，個人資料未輸出至 console。
- 一般學員不查詢其他成員 profiles；非本人歷史操作人員顯示通用標籤。指派資料的現有欄位無法區分「取消」與「結束」，畫面如實標示此限制。
- 新增 mock 元件測試，涵蓋分頁顯示、歷史/空狀態、私人資料拒絕讀取、對象範圍查詢、角色隱私及返回篩選狀態。
- 未修改資料庫、RLS、RPC、Edge Functions、正式資料或部署設定；mock 測試不是 RLS 整合測試。

## 2026-12-15 — 呼牧對象基本資料編輯

- 管理員及呼牧組學員可在詳細資料頁編輯指定的 10 個 `people` 基本資料欄位；一般學員維持唯讀。
- 更新 payload 由明確欄位 allowlist 建立，使用登入中的 Supabase client，依 `id` 限定單一對象；成功且取得更新列後才同步詳細頁與清單，失敗保留表單輸入。
- 保留資料庫 `updated_at` trigger；未把操作者或其他禁止欄位送入更新 payload。
- 使用 mock 增加角色顯示、預填、payload、驗證、儲存成功/失敗、無更新列、取消及重複送出的測試。
- `docs/SECURITY.md` 記錄已確認的停用產品規則，標明後端實作待後續；未實作啟用／停用功能。
- 未修改 Supabase schema、RLS、RPC、Edge Functions、正式資料、Secrets 或部署設定；mock 測試不是 RLS/資料庫整合測試。

## 2026-12-15 — 呼牧對象私人資料編輯

- 管理員及呼牧組學員可在詳細資料頁編輯電話、LINE、一般備註、過往狀態及聯絡限制；一般學員仍為唯讀。
- 沿用登入中的 Supabase client 和現有 RLS。已有 `people_private` 列時依 `person_id` 更新；無列時明確新增並帶入 `person_id`，未使用 upsert。
- 新增/更新 payload 均由欄位 allowlist 組成；不送出 `source_private_data`、`created_at` 或 `updated_at`，更新時間由現有資料庫 trigger 維護。僅在取得對應 person_id 的成功資料列後更新畫面。
- 新增 mock 測試涵蓋角色、既有資料更新、缺列新增、欄位 allowlist、錯誤保留輸入、取消及重複送出；這些測試不驗證真實 RLS 或資料庫整合。
- 未修改資料庫、RLS、trigger、RPC、Edge Functions、正式資料、Secrets 或部署設定；未使用瀏覽器執行寫入。

## 2026-12-15 — 階段管理規則與 Migration 歷史復原

- 記錄階段自由文字、原因必填、不得清空、首次設定、相同階段 no-op、角色、history 欄位、原子性及保留 SELECT RLS 等已確認產品規則。
- 比較階段管理後端方案，文件建議 SECURITY INVOKER RPC 搭配受控 trigger；尚未建立/部署 RPC、trigger、grant 或 policy。
- npx Supabase CLI 3.6.0 config validate 通過，設定仍為 `supabase/config.jsonc`。CLI migration fetch 因本機未登入 Supabase 而失敗；之後以 Supabase MCP 唯讀讀取 migration ledger 取得完整 SQL statements，還原 7 個對應 migration 檔並比對版本/名稱。
- 七個原始 migration 檔不等同完整空白資料庫 baseline；無 Docker/Staging，未執行 migration replay、pgTAP 或 RLS 整合測試。
- 僅修改文件及新增本機歷史 migration source；沒有讀取業務資料列，沒有修改正式 schema、migration history、RLS、RPC、trigger、資料列、Secrets、Edge Functions 或部署。

## 2026-12-16 — Schema baseline 候選前置檢查

- Docker Engine 29.10.1、Compose 5.8.1、Supabase CLI 3.6.0 已驗證；`supabase/config.jsonc` 驗證通過。Docker 可用記憶體約 7.61 GiB，Docker CLI 不在目前執行環境 PATH，但安裝路徑可執行。
- 檢查 CLI `db dump --help` 及官方文件：支援 remote/schema/file/dry-run；預設不含資料列或 custom roles，排除 auth、storage 及 extension 建立的 schemas。
- 本機沒有可安全使用的 CLI token、資料庫密碼或 project-ref，故依限制停止遠端 dump；未建立候選 SQL。文件記錄後續候選審核範圍及 auth/storage custom objects 補足需求。
- 未啟動 Supabase、未執行 db reset/pull/push 或任何 migration；未讀取/匯出正式資料列、個資、Auth 使用者或 secrets，未修改正式 schema/history/設定。

## 2026-12-16 — Supabase Catalog Schema Inventory

- 使用 OAuth Supabase MCP 對 Project `sbahbgbyvebovgnlmeiw` 執行唯讀 `pg_catalog`/`pg_policies` 查詢；確認專案 `ACTIVE_HEALTHY`。沒有查詢業務資料列、Auth 使用者、私人資料或 secrets。
- 新增 `docs/SCHEMA_INVENTORY.md` 與 `supabase/baseline-candidates/schema-inventory.json`，記錄 11 schemas、應用欄位/constraints/indexes/RLS/policies/functions/triggers/views、ACLs、roles、extensions、sequences、7 份 migration 對照，以及缺失/待確認狀態。JSON 是 catalog metadata，不是 pg_dump 或部署 SQL。
- 發現三個 API roles 對 11 張 public tables 均有 `TRUNCATE`、`TRIGGER`、`REFERENCES`、`MAINTAIN` grants；RLS 不保護 TRUNCATE。只記錄供安全審查，未修改 grants。
- CLI `db dump --remote` 仍未執行；沒有候選 schema SQL。未執行 DDL/DML、migration、reset、pull/push、RLS/Auth/RPC/trigger/Secrets/Edge Function 或部署變更。
