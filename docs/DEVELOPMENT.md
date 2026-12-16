# 開發與測試

## 環境盤點

- package manager：npm；已提交 package-lock.json。
- 盤點當時本機 Node.js 26.15.0、npm 12.2.3；GitHub Actions 使用 Node.js 22。為貼近 CI，建議使用 Node.js 22。
- 本機沒有 node_modules 或 .env 設定檔；Supabase CLI 未安裝/不在 PATH。
- 目前 package scripts：dev、build、preview、deploy、lint、test、test:run。
- ESLint 10、Vitest 5、React Testing Library 16 與 jsdom 26 已加入；目前有 lint、test、test:run scripts。尚未導入 Playwright。
- Vitest 5 需要 Vite 6.4+ 與 Node 22.12+；ESLint 10 需要 Node 22.13+。目前鎖定的 Vite 為 6.4.6，CI 使用 Node 22 major。

## 本機啟動

在專案根目錄：

~~~powershell
Copy-Item .env.example .env.local
# 編輯 .env.local，設定 Supabase URL 與 publishable key
npm ci
npm run lint
npm run test:run
npm run build
npm run dev
~~~

開啟 Vite 終端機顯示的 Local URL。不要將 service_role 或 secret key 填入任何 VITE_ 變數。執行新增/修改操作前，確認 .env.local 指向測試 Supabase 專案；前端會對環境設定中的專案執行真實 API 呼叫。

## 目前可用驗證

~~~powershell
npm run build
npm run preview
npm run lint
npm run test
npm run test:run
~~~

npm run test 啟動 Vitest watch mode；npm run test:run 執行一次並以退出碼回報結果。npm run build 是 production build 檢查。手動冒煙測試應涵蓋：

- 登入、profile 不存在/停用及登出流程。
- 管理員 dashboard、搜尋會員、建立/改角色/重設密碼流程。
- 呼牧組學員與一般學員的資料範圍、對象卡片、私人資料及指派差異。
- 每週紀錄新增、建立者顯示和摘要修改。
- 無資料、權限錯誤、連線錯誤及小螢幕版面。

不要以正式資料或正式帳號執行會寫入的手動測試。

## 測試工具

1. **ESLint**：`npm run lint` 檢查 React/Vite 前端。
2. **Vitest**：`npm run test:run` 執行一次單元與元件測試；Supabase 呼叫採 mock，不會寫入資料庫。
3. **Edge Functions**：需要 Deno 2。於 `supabase/` 執行 `deno task edge:lint`、`deno task edge:check`、`deno task edge:test`。GitHub CI 會安裝 Deno；本機尚未安裝時，請依 Deno 官方方式安裝或使用可用的臨時執行環境。`deno.lock` 鎖定檢查時解析的 npm 依賴。
4. **Playwright**：尚未導入。之後針對關鍵登入與工作流程建立 E2E；使用專用測試 Supabase 專案或穩定 mock，不可指向正式資料。
5. **CI**：PR workflow 執行 npm ci → ESLint → Vitest → build，並執行 Deno lint → type check → Edge unit tests。Build 使用非機密 Supabase placeholder，不讀取 repository Secrets，也不部署或連線 Supabase。

## Supabase 本機開發狀態

- `supabase/config.jsonc` 是目前 CLI 設定格式；不需轉成 TOML。Supabase CLI 3.1+ 可讀 JSONC、3.2+ 支援 `config validate`。本機 `supabase` executable 不在 PATH；本次透過 npx 執行 CLI 3.6.0，並以 `npx --yes supabase@3.6.0 config validate --workdir .` 驗證成功。未加 `--resolve-env`，因此未讀取環境變數值或 secrets。
- 正式 migration history 的 7 份原始 statements 已從遠端 migration ledger 以唯讀 MCP 查詢還原至 `supabase/migrations/`。CLI `migration fetch --remote=<project-ref>` help 已確認命令用途，但本機未登入 Supabase，故 CLI fetch 因缺少登入 token 失敗；沒有執行 `db pull`、`db push`、`migration repair` 或遠端 migration。還原內容與遠端版本/名稱逐一核對。七份 migration 仍不是完整初始 schema baseline。
- 目前 Edge unit tests 僅測試抽離的輸入正規化/驗證邏輯，不是 Edge runtime、Supabase Auth 或資料庫整合測試。
- 截至 2026-12-16，Docker Desktop Engine 29.10.1、Compose 5.8.1 已驗證可運作，WSL 2 Ubuntu 正常，Docker 可用記憶體約 7.61 GiB。Docker CLI 不在目前 PowerShell PATH，但可從 Docker Desktop 安裝目錄執行。
- 七份遠端歷史 migration 仍不是完整空白資料庫 baseline。baseline 候選取得前，不執行 `supabase start`、`supabase db reset` 或任何 migration replay；勿改用正式 Supabase 專案代替測試資料庫。
- 2026-12-16 檢查時，本機未找到 CLI access token、資料庫密碼、或 project-ref 暫存檔，故未執行 `supabase db dump --remote`。若要重試，先由使用者在本機安全完成 Supabase CLI 登入或設定安全憑證，不得將密碼貼入對話、命令列明文、Git、日誌或文件。
- 2026-12-16 已使用 Supabase MCP OAuth 對指定正式 Project 執行唯讀 catalog `SELECT`，產生 `docs/SCHEMA_INVENTORY.md` 及 `supabase/baseline-candidates/schema-inventory.json`。這不是資料列讀取、pg_dump 或 migration；inventory 保留 managed schemas 的邊界，並標示完整性待確認項目。
- 每個本機 Web API 寫入測試都必須確認 `.env.local` 指向獨立測試專案；目前尚未確認此專案存在，所以只執行 mock/純函式測試。
- pgTAP / RLS 測試規格見 [tests README](../supabase/tests/README.md)。尚未執行的 schema/RLS 測試不得標示為通過。

### 隔離資料庫建議

- Docker Desktop 可用於本機 migration replay、Postgres/pgTAP 與 RLS 測試，能避免測試指向正式環境；本次只驗證 Engine/Compose/資源狀態，沒有啟動 Supabase 容器。
- Supabase Staging 專案值得用於 Auth、Data API/RLS、Edge Runtime 等雲端整合驗證，應只載入合成測試資料並使用獨立 secrets。建立前由專案負責人確認方案/費用與維護責任；本次沒有建立專案。
- 建議流程：先以本機 Docker replay migration 與 pgTAP；再把同一組 migrations 部署到隔離 staging，驗證 Auth、RPC、RLS 和 Edge Functions；最後 PR review。正式資料庫只在另行核准後套用，不能當測試目標。

## Git 流程

1. 同步 develop，檢查 git status。
2. 建立 feature/* 或 fix/* 分支。
3. 分析影響範圍，修改及驗證。
4. 建立清楚的 Conventional Commit。
5. 建 Draft PR 指向 develop，包含驗證結果及資料庫/部署影響。
6. CI 通過及人工 review 後合併 develop。
7. Release PR 從 develop 到 main；正式部署核准及 GitHub protection 設定完成前不得合併。
