# 專案架構

盤點日期：2026-12-14。內容根據 repository、GitHub 設定及 Supabase MCP 的唯讀檢視整理；不含 Secret 值或資料列。

## 系統概觀

此專案是由 GitHub Pages 託管的 React 單頁前端，使用 Supabase 提供 Auth、PostgreSQL Data API、RLS、RPC 及 Edge Functions。repository 沒有自建 Node/Express 後端。前端狀態路由由 React state 控制，沒有 React Router。

~~~mermaid
flowchart LR
  Browser[React 19 + Vite 6]
  Auth[Supabase Auth]
  Rest[Postgres Data API + RLS]
  RPC[Postgres RPC]
  Functions[Supabase Edge Functions]
  Database[(PostgreSQL)]
  Actions[GitHub Actions]
  Pages[GitHub Pages]

  Browser --> Auth
  Browser --> Rest
  Browser --> RPC
  Browser --> Functions
  Rest --> Database
  RPC --> Database
  Functions --> Auth
  Functions --> Database
  Actions --> Pages
~~~

## 本機程式結構

| 檔案 | 職責 |
|---|---|
| src/main.jsx | 建立 React root、載入 App。 |
| src/App.jsx | 登入、Auth session 監聽、profile 載入、角色分流、管理員總覽、會員及地區頁面。 |
| src/ShepherdingWorkspace.jsx | 呼牧小卡、對象詳細資料、私人資料、指派、邀請和每週紀錄。 |
| src/supabase.js | 以 Vite 環境變數建立 Supabase client；Auth 啟用 session persistence、token refresh、URL session detection。 |
| src/style.css | 共用及工作區樣式、響應式版面。 |
| index.html | Vite HTML 入口及頁面 metadata。 |
| vite.config.js | React plugin 及 GitHub Pages base path。 |
| package.json / package-lock.json | npm scripts、套件宣告及鎖定依賴。 |
| .github/workflows/deploy.yml | 既有 GitHub Pages 建置及部署流程。 |
| .github/workflows/ci.yml | develop/main PR 的前端品質檢查及 Edge Function 靜態/unit checks；不部署。 |
| supabase/config.jsonc | Supabase CLI 本機設定；未連結遠端，尚無可重播 schema baseline。 |
| supabase/functions/ | 四支已部署 Edge Function 的 source snapshot。 |
| supabase/deno.json / deno.lock | Deno lint/type check/unit test 工作及鎖定依賴。 |
| docs/MIGRATIONS.md / supabase/tests/README.md | Migration 流程及尚未執行的 pgTAP/RLS 測試規格。 |

技術依賴：React 19、React DOM 19、Vite 6、@vitejs/plugin-react、@supabase/supabase-js 2、gh-pages。版本範圍及實際鎖定套件以 package.json 和 package-lock.json 為準。

## 畫面與功能

- 未登入：登入頁。管理員以電子郵件及密碼登入；學員以學號及密碼呼叫 student-login Edge Function。
- 登入後：載入 profiles。profile 不存在或帳號停用會顯示受限狀態。
- admin：總覽儀表板、會員管理、地區清單、呼牧工作區。
- 非 admin：進入呼牧工作區；工作區管理操作依角色顯示，實際授權仍由 RLS/Edge Function 驗證。
- 呼牧工作區分成呼牧小卡和每週進度兩個分頁；小卡可開啟對象詳細頁。
- 對象詳細頁的「邀請歷史」可新增及編輯紀錄，不會發送邀請或通知。
- UI 可見的未完成項目：會員停用/啟用、地區維護、系統設定和階段變更。

## 資料流

1. src/supabase.js 建立使用 publishable key 的瀏覽器 client。
2. 使用者資料透過 supabase-js 直接讀寫 exposed public tables；RLS 決定可見與可修改資料。
3. 建立/修改會員與登入流程透過 Edge Functions。
4. 工作區使用 get_assignable_members_for_region 取得指派候選人，使用 get_weekly_update_creators 顯示每週紀錄建立者。
5. Supabase MCP 顯示目前有 4 個 ACTIVE Edge Functions；原始碼已納入 `supabase/functions/`，部署版本沒有因本階段而變更。

## 託管

GitHub Pages 使用 workflow build 型態；Vite base path 設定為 repository path。既有 deploy workflow 僅有一份。不要另建重複正式部署流程；package.json 的 gh-pages deploy script 是另一種發布命令，目前不是現有 Actions workflow 使用的部署方式。

## 目前邊界

- 本機已有 CLI 設定及 Edge Function 原始碼，但還沒有已審核的 migration baseline/seed，也沒有本機資料庫；正式 DB 7 筆 migration 還未進 Git。
- ESLint、Vitest、Edge Deno lint/type checks/unit tests 已建立；Playwright/E2E 尚未導入。
- README 目前只有專案名稱，開發流程以 docs 及 AGENTS.md 補足。
