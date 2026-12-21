# 建置與部署

## 現行正式發布路徑

盤點日期：2026-12-14。保留既有 GitHub Pages 發布方式；本文件不變更 workflow 或 GitHub 設定。

- workflow：.github/workflows/deploy.yml，名稱為 Deploy to GitHub Pages。
- PR 驗證另由 .github/workflows/ci.yml 執行；只在 pull_request 指向 develop 或 main 時跑 npm ci、ESLint、Vitest、build，以及 Edge Functions 的 Deno lint、type check、unit tests。Build 使用非機密 placeholder，不讀取正式 Secrets；不部署、不連線 Supabase、不執行 migration 或 Edge Function deployment。
- 觸發：推送 main 或 workflow_dispatch。
- build job：GitHub-hosted Ubuntu、Node.js 22、npm install、npm run build；Supabase 前端設定由 Actions Secrets 注入。
- deploy job：使用 configure-pages、upload-pages-artifact、deploy-pages actions，透過 github-pages environment 發布 dist。
- Pages build type 為 workflow；網站為公開且 HTTPS 強制。
- Pages 環境 branch policy 目前只允許 main；無 required reviewers 規則。管理員可 bypass environment protection。
- workflow permissions 預設為 read；workflow 對 Pages 部署另宣告所需 pages/id-token permissions。
- 最近查得的 5 次 deploy runs 均成功，最新一次對應盤點時 main HEAD。
- package.json 另有 gh-pages -d dist 的 npm run deploy script；目前 Actions workflow 不使用它。不要建立或執行另一條正式發布路徑。

## GitHub 目前控制缺口

- main 尚未設定 branch protection/ruleset；推送 main 會直接啟動正式部署。
- 初始盤點時遠端只有 main；本次基礎建置以相同基線建立 develop 整合分支，未修改 main 或 Pages 設定。
- github-pages environment 限制 main，但沒有部署核准人或 required reviewers。
- workflow_dispatch 已存在；正式部署審核需求尚未由 environment approval 強制執行。
- Actions 允許所有 actions，未要求 SHA pinning。
- GitHub Actions Secret 清單有前端建置所需項目；只核對名稱，未讀取值。
- 已有獨立 PR validation workflow，涵蓋 ESLint、Vitest、build 及 Deno Edge Function checks；目前仍沒有 E2E workflow 或自訂失敗通知。Edge Function workflow job 只在 CI runner 安裝 Deno 並對本機原始碼檢查，不需要 Docker/Supabase secrets。

以上設定改變會影響正式發布與維運。先取得使用者核准，再配置 main protection、develop、required checks、environment reviewers 及 workflow dispatch policy。不可為了加檢查而重複部署或改變 Pages 發布方式。

## 建置驗證

本機先建立 .env.local 並確認它指向測試專案，再執行：

~~~powershell
npm ci
npm run build
npm run preview
~~~

現行 workflow 使用 npm install；後續可評估改為 npm ci 以利用 lockfile 重現安裝，但須在獨立 PR 驗證，且不改 Pages deploy action。

PR CI 也會在 `supabase/` 設定 Deno 2，執行 `deno task edge:lint`、`deno task edge:check`、`deno task edge:test`。該 job 僅檢查 Git 中的函式 source，不需要 Docker、Supabase credentials 或資料庫連線；不會發布 Edge Functions。

## 核准後的目標流程

- PR 到 develop：執行 lint、unit test、build、e2e；CI workflow 只驗證，不發布。
- develop 到 main：需要 PR review、required checks，正式發布 job 綁定 main-only environment 和 required reviewers。
- 部署後：確認 Actions run 與 Pages deployment 結果；失敗時回報 run 連結與修復/回復計畫。
- 保留現有 GitHub Pages workflow 作為唯一正式發布器；不要從 feature branch 或其他 workflow 部署。

## 回復程序

1. 從 Actions/Deployments 找到失敗部署、提交及前一個穩定版本。
2. 在 fix/* 或 revert 分支以 git revert 建立反向提交，避免重寫 main 歷史。
3. 建 PR 並執行相同驗證；經正式發布核准後合併到 main，由既有 workflow 重新建置與部署。
4. 確認 Pages 回復結果，再補記 CHANGELOG 和 incident 記錄。

不得直接 force push、手動覆蓋 Pages artifact、執行另一套部署命令或未經核准回復正式網站。
