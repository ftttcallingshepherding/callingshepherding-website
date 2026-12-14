# 開發與測試

## 環境盤點

- package manager：npm；已提交 package-lock.json。
- 盤點當時本機 Node.js 26.15.0、npm 12.2.3；GitHub Actions 使用 Node.js 22。為貼近 CI，建議使用 Node.js 22。
- 本機沒有 node_modules 或 .env 設定檔；Supabase CLI 未安裝/不在 PATH。
- 目前 package scripts：dev、build、preview、deploy。
- 尚無 ESLint、Vitest、Playwright、React Testing Library、test/lint scripts 或 GitHub PR 檢查 workflow。

## 本機啟動

在專案根目錄：

~~~powershell
Copy-Item .env.example .env.local
# 編輯 .env.local，設定 Supabase URL 與 publishable key
npm ci
npm run dev
~~~

開啟 Vite 終端機顯示的 Local URL。不要將 service_role 或 secret key 填入任何 VITE_ 變數。執行新增/修改操作前，確認 .env.local 指向測試 Supabase 專案；前端會對環境設定中的專案執行真實 API 呼叫。

## 目前可用驗證

~~~powershell
npm run build
npm run preview
~~~

npm run build 是 production build 檢查，不是 Unit Test。當前沒有已設定的自動化 test/lint 命令。手動冒煙測試應涵蓋：

- 登入、profile 不存在/停用及登出流程。
- 管理員 dashboard、搜尋會員、建立/改角色/重設密碼流程。
- 呼牧組學員與一般學員的資料範圍、對象卡片、私人資料及指派差異。
- 每週紀錄新增、建立者顯示和摘要修改。
- 無資料、權限錯誤、連線錯誤及小螢幕版面。

不要以正式資料或正式帳號執行會寫入的手動測試。

## 測試工具導入路線

依小步驟導入，不在本階段增加依賴或重寫功能：

1. **ESLint**：先確認 Vite/React JSX 相容設定，加入 lint script，修正現有 lint 問題以小 PR 提交。
2. **Vitest**：建立 Vite 相容的單元測試設定，先測純函式、輸入驗證和角色/狀態判斷；Supabase 呼叫以 mock 隔離。
3. **Playwright**：針對關鍵登入與工作流程建立 E2E；使用專用測試 Supabase 專案或穩定 mock，不可指向正式資料。
4. **CI**：獨立驗證 workflow 對 PR 執行 npm ci → lint → unit test → build → e2e；不得另外觸發第二次正式部署。

每一階段先檢查相容性、鎖定套件版本、更新 lockfile、執行既有 build，再以小 PR 漸進導入。

## Git 流程

1. 同步 develop，檢查 git status。
2. 建立 feature/* 或 fix/* 分支。
3. 分析影響範圍，修改及驗證。
4. 建立清楚的 Conventional Commit。
5. 建 Draft PR 指向 develop，包含驗證結果及資料庫/部署影響。
6. CI 通過及人工 review 後合併 develop。
7. Release PR 從 develop 到 main；正式部署核准及 GitHub protection 設定完成前不得合併。
