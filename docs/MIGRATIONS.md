# Supabase Migration 管理

## 目前狀態

- 本機 Supabase CLI 專案位於 `supabase/`；`supabase/config.jsonc` 已由 CLI 驗證有效。config validation 是本機檢查，不會連線或修改遠端。
- 已盤點正式 migration history 共 7 筆，詳見 [DATABASE.md](DATABASE.md)。目前 repository 沒有這 7 筆原始 migration 檔，也沒有可安全重播的初始 schema baseline。
- 遠端 ledger 仍可查閱 statement source，但不會在本機重建假 migration、不會用當前 schema 快照偽裝歷史，也不會在本階段執行 `db pull`、`db push`、`migration repair` 或任何 migration。
- `supabase/migrations/` 先保留為待 reconciliation 的目錄；目前新增的 schema migration 數量為 0。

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
