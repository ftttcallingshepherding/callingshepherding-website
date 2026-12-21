# 呼牧平台雲端開發

不需要 Windows 開機。用雲端 Linux 開發機從 GitHub 分支取程式、執行驗證，透過草稿 PR 保存變更並交接。GitHub 的正式 main、部署工作流程和正式 Supabase 都不作為測試環境。

## 開發與驗證分層

1. 日常改動：在 feature 或 fix 分支完成 ESLint、Vitest、Vite build；可使用模擬 API 跑瀏覽器流程。
2. 資料庫規則：用版本庫已保存的結構快照，啟動用完即刪的 PostgreSQL 17.12，使用合成資料和兩條連線驗證停用與新增指派的交易順序。資料庫只聽雲端機器的 loopback，不接正式 Supabase，不使用正式憑證。
3. 完整整合驗收：需要獨立 Supabase staging，或在 GitHub 託管 Ubuntu runner 上以 Docker 啟動完整測試堆疊。兩者都用純結構 baseline 和合成資料驗證 Auth、Data API、RLS 和 Edge Functions。雲端開發機的 PostgreSQL 結果不能代替這一層。
4. 交付：如有 GitHub 寫入權，只推送本專案 feature 或 fix 分支，送草稿 PR 給 develop。連接時只授權此 repo。不直接改既有 PR、不合併 main、不變更部署、工作流程或正式環境設定。無寫入權時，以可重放的 Git patch 交付。

Supabase staging 優先使用獨立專案，避免借正式專案測試；新資源若有費用，先確認預算。既有的本機 schema-only 候選可作為雲端測試輸入，但不是繼續前端和 PostgreSQL 規則開發的先決條件。用 `SHEPHERDING_SCHEMA_REVIEW_DIR` 指向已審閱且保存在版本庫外的純結構候選，就可在雲端覆驗；請勿上傳憑證、正式資料列或原始候選至公開 repo。

可重跑的 PostgreSQL 測試指令見 [supabase/tests/README.md](../supabase/tests/README.md)。
