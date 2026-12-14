# 變更紀錄

本文件記錄專案程式、文件、資料庫 migration 與正式部署變更。資料庫/部署條目須包含環境、核准狀態與 migration/Actions run 識別；不得包含 Secret 或個人資料。

## 2026-12-14

- 建立 AGENTS.md 及專案架構、資料庫、安全、開發、部署文件。
- 盤點既有 React/Vite 前端、Supabase schema/RLS/Edge Functions 與 GitHub Pages workflow。
- 僅新增文件，未修改應用程式、套件、部署 workflow 或 Supabase。
- 以原有 main 基線建立 develop 整合分支，並在 feature/agent-workflow-foundation 維護本次文件變更。
