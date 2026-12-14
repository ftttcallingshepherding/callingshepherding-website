# 變更紀錄

本文件記錄專案程式、文件、資料庫 migration 與正式部署變更。資料庫/部署條目須包含環境、核准狀態與 migration/Actions run 識別；不得包含 Secret 或個人資料。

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
