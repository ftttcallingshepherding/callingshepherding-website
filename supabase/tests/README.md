# Database / RLS 測試

## 邀請紀錄：離線結構快照測試

本測試從版本庫的 schema inventory 擷取邀請相關定義，於記憶體 PostgreSQL 執行 RLS 和 trigger，角色、對象及指派均為合成資料。它不需要 Supabase 金鑰、Docker 或任何專案連線；不代表完整 Auth、PostgREST、所有 grant 或目前遠端環境已驗證。請在 repo 根目錄執行：

    npm install --prefix /tmp/invitation-pgtest --ignore-scripts @electric-sql/pglite@0.6.3
    PGLITE_TEST_PREFIX=/tmp/invitation-pgtest node supabase/tests/invitation-snapshot-smoke.mjs

停用對象的候選規則遵循同一個離線測試方式，可執行：

    PGLITE_TEST_PREFIX=/tmp/invitation-pgtest node supabase/tests/inactive-assignment-snapshot-smoke.mjs

測試新指派拒絕、既有指派及私人資料讀取保留、取消與重新啟用。雲端 Linux 可另跑原生 PostgreSQL 17.12 的雙連線競態，不需要 Docker 或 Supabase 憑證：

    npm install --prefix /tmp/fttt-native-test --ignore-scripts embedded-postgres@17.12.0-beta.19
    PG_NATIVE_TEST_PREFIX=/tmp/fttt-native-test node supabase/tests/inactive-assignment-snapshot-smoke.mjs --native

要同時驗收交接候選，將 `--handoff` 接在同一指令末尾；它會確認一般學員不能交接、不能交給已有有效指派的學員、建立新指派失敗會回滾舊指派，以及成功後的類型和操作者正確。

用同一支程式加上 `--stages` 可驗證階段管理候選：初始空值、空白輸入、一般學員不可更改、權限邊界、不重複寫歷史，以及歷史寫入失敗時原子回滾。

測試會明確檢查兩條連線確實互相等待，再驗證兩種提交先後。用完即停並清除暫存叢集。完整的 Supabase Auth、Data API、pgTAP 整合驗證仍待獨立測試環境及審核過的 baseline。

## 在已審閱的純結構候選上覆驗

若已取得並審閱純結構候選，可用相同的原生 PostgreSQL 測試還原完整的應用程式 schema。將 `remote-schema.sql` 與 `local-auth-bootstrap.sql` 放在 repo 之外的同一個資料夾，絕不能包含正式資料或憑證：

    PG_NATIVE_TEST_PREFIX=/tmp/fttt-native-test SHEPHERDING_SCHEMA_REVIEW_DIR=/path/to/reviewed-schema \
      node supabase/tests/inactive-assignment-snapshot-smoke.mjs --native --handoff --stages

測試會新建僅可本機連線的暫存叢集，不接受遠端資料庫 URL；以合成帳號確認 Auth trigger 建立 profile，並驗證呼牧組學員不能對停用對象新增指派、原負責學員仍可讀取、同區域但未受指派的學員讀不到私人資料。此路徑不驗證 Supabase Auth 登入、Data API、Edge Functions 或受管角色權限，也不會把候選加入 migration。

## 啟用測試前置條件

1. 建立/核准與正式環境分離的測試 Supabase project，或備妥 Docker Desktop 的本機 Supabase stack。
2. 將完整且可審核的 baseline/migrations 放入 `supabase/migrations/`，以空白測試 DB 驗證 replay。
3. 使用虛構的 auth.users/profile/region/person/assignment fixture；不可複製正式資料或使用正式帳號。
4. 以 `supabase test db` 執行 pgTAP；先確認 CLI link/target 與 Supabase URL 是測試環境。沒有此條件不得執行資料庫整合測試。

## pgTAP 測試矩陣

| 身分 | 驗證案例 | 預期結果 |
|---|---|---|
| 未登入 / anon | 讀取 profiles、people、people_private、weekly_updates；呼叫管理 RPC | 無權讀取個資或執行管理 RPC。 |
| 一般學員 | 查看本人 profile、被指派對象、對象私密資料、週紀錄；嘗試讀取未指派對象/篡改角色 | 只可讀允許範圍；跨對象與管理操作被拒。 |
| 呼牧組學員 | 查詢授權對象、profiles/regions、讀寫範圍與非授權管理資料 | 僅有呼牧管理職責要求的範圍；不可使用 UI 隱藏替代 DB policy。 |
| 管理員 | 管理 people、regions、assignments、profiles、feature_settings；讀 audit_logs | 允許 policy 明訂的管理操作；不得任意讀取不必要 private data。 |
| 停用帳號 | 以 authenticated JWT 呼叫受保護資料/API | 停用身份不得繼續取得資料或執行管理操作。 |
| 任意角色 | 更新其他使用者 created_by、actor/modified_by 或改成未授權 region | `WITH CHECK`、trigger 和 FK 阻擋偽造/跨區寫入。 |

## 物件與安全斷言

- 11 張目前 public table 均啟用 RLS；新表也須有對應 assertion。
- helper/RPC：驗證 anon/authenticated/service_role 的 EXECUTE grants、`SECURITY DEFINER` 與 search_path；`handle_new_user` 僅由 Auth trigger 執行。
- trigger：驗證 assignment region authorization、actor/editor/updated_at 欄位，以及授權失敗時整筆交易回滾。
- 索引/外鍵：驗證 FK 約束存在且 referencing columns 有 leading index；唯一性/檢查約束拒絕非法 fixture。
- private data：以 `has_column_privilege`/角色切換和 RLS fixture 驗證 phone、LINE、private note 無越權存取。

## 現在可執行的非資料庫檢查

Edge Functions 的輸入 helper tests 是 Deno mock/unit tests，與 pgTAP/RLS/DB integration tests 分開報告。請勿把前者稱為資料庫整合測試。
