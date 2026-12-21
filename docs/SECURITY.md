# 安全與個人資料規範

## 威脅面與已確認現況

- GitHub repository 為公開 repository。
- 前端以 Vite 環境變數建立 Supabase client；任何 VITE_ 值會編入瀏覽器建置產物。
- 前端只可使用 Supabase publishable key。service_role、secret key、資料庫密碼或伺服器 token 絕不可進入前端、repository、issue、PR、文件或日誌。
- .env.example 列出前端設定欄位；本機沒有 .env 檔。GitHub Actions 有對應的 Secret 名稱；盤點時只確認名稱，沒有讀取值。
- public schema 的 11 張資料表皆啟用 RLS。
- people_private 保存電話、LINE、私人備註及聯絡限制，屬敏感個人資料。

## 個人資料最小化

- 只查詢功能必須的欄位與資料列。people_private 僅在選取對象後取得所需欄位。
- 不將個人資料、密碼、session/token、完整錯誤 payload 寫入 console、分析事件、測試快照或 PR。
- 測試使用虛構資料及測試帳號；不得直接對正式資料執行測試寫入。
- 支援/除錯時避免將真實姓名、電話、LINE、學號或私人備註貼入對話。

## RLS 與資料庫權限

- 所有 public tables 必須維持 RLS；每項 schema、view、function、trigger 或 policy 變更都要檢查權限及實際資料存取範圍。
- 必須考慮 SELECT policy 對 UPDATE 的影響，並檢查 UPDATE 的 USING 和 WITH CHECK 是否能維持授權者與目標身份。
- 不以單獨的 authenticated role 判定授權；使用明確 owner、role 或對象存取條件。
- SECURITY DEFINER 函式會提升執行權限。只有必要時採用，限制 EXECUTE 授權、固定 search_path，並在函式內驗證 auth.uid() 及角色/資源權限。
- 2026-12-14 grants inventory 發現 anon 等 API roles 在多張表上列有 `TRUNCATE`、`REFERENCES`、`TRIGGER` grants。TRUNCATE 不受 RLS 保護；需在正式安全審查核實 ACL 來源與必要性，未經核准不得直接調整。細節及核對範圍見 [DATABASE.md](DATABASE.md)。
- 不以 user-editable user_metadata 作為授權來源。
- Views、RPC、Edge Functions 都需要單獨檢查是否繞過 RLS 或回傳超出必要範圍的欄位。
- RLS 測試需至少覆蓋未登入、一般學員、呼牧組學員、管理員及無權存取的對象。

## 對象停用規則

以下是**已確認的產品規則，後端驗收候選未上線**：

- 對象停用後僅停止新指派。
- 已存在的有效指派不自動取消。
- 原負責學員仍保留原本依 RLS 取得的讀取權限。
- 停用不是撤銷讀取權限，也不代表刪除歷史資料。
- 未來必須在資料庫或受控後端阻止對停用對象新增指派，不能只隱藏前端按鈕。
- 重新啟用後恢復接受新指派的資格。

離線驗證用的候選 SQL 位於 [inactive-assignment-guard.sql](../supabase/baseline-candidates/inactive-assignment-guard.sql)，不在 migration 路徑。候選只在新指派 INSERT 時檢查對象並用列鎖與停用操作序列化，不新增或修改 RLS，也不取消任何舊指派。不擴充成更換既有指派對象或重新啟用舊指派的規則；這些不是本次 UI 流程。已在隔離 PostgreSQL 17.12 驗證兩種提交順序；仍須在獨立 Supabase 驗證完整角色與資料 API，才可另作正式 migration。若回復，僅移除本候選新增的 trigger 與函式，不更動既有指派或政策。

## 指派與交接的現況限制

以下為依 `docs/SCHEMA_INVENTORY.md` 及目前前端流程確認的狀態；本文件只記錄，不代表已完成資料庫補強：

- `shepherding_assignments` 的 INSERT/UPDATE RLS 僅允許 `private.can_manage_shepherding()`；一般學員不能建立或取消指派。SELECT 依管理角色或 `student_user_id = auth.uid()` 限制。
- `get_assignable_members_for_region(uuid)` 會檢查呼牧管理角色，僅回傳指定有效地區中、啟用且具該地區授權的一般學員。`enforce_assignment_region_authorization()` 在新增/更新有效指派時再次檢查對象地區、地區狀態、學員角色/啟用狀態及地區授權。
- 現有 trigger **未檢查 `people.is_active`**。目前前端會阻止停用對象新增指派，但有權限的 authenticated 管理角色仍可經其他 API 路徑寫入；要完整落實停用規則，需經核准補上資料庫或受控後端檢查。
- `shepherding_assignments_active_unique` 是 `(person_id, student_user_id, assignment_type)` 的有效列 partial unique index。它可防止同類型重複，但不阻止相同對象/學員以不同 `assignment_type` 同時有效。前端會隱藏已負責學員並阻擋重複操作；要涵蓋競態及直接 API 寫入，需核准後端唯一性規則。
- 正式環境尚無交接 RPC，不以兩次獨立 API 寫入代替交易。離線候選 [assignment-handoff.sql](../supabase/baseline-candidates/assignment-handoff.sql) 以單次交易關閉舊指派、保留舊列與備註、沿用指派類型建立新列，並由伺服器記錄操作者。候選仍需完整 Supabase 驗收；未啟用正式 RPC 或前端入口。
- `assigned_by` 欄位由目前前端以登入者 ID 寫入，但現有 trigger 未強制等於 `auth.uid()`。若需要抵抗管理角色直接 API 偽造操作者，應另行核准後端 actor enforcement。
- 結束指派使用 `is_active=false` 及 `ended_at`，保留原列；資料沒有取消原因欄位，不得推測或另造取消/交接原因。

## 階段管理規則

以下是已確認產品規則，後端與 UI 尚待開發：

- `current_stage` 是自由文字，不建立未經確認的正式階段清單；可提供目前可見的既有值作建議。
- 變更原因必填且不得只有空白；一般變更不可清空階段。原階段為 `NULL` 時可首次設定，歷史的前階段保持 `NULL`。
- 新舊階段相同時不建立歷史紀錄。
- 僅管理員及呼牧組學員可變更。一般學員只能依既有對象 RLS 查看其有權存取對象的階段與歷史。
- 一般管理介面不得直接寫入 `person_stage_history`；由受控後端從資料庫的 OLD/NEW、`auth.uid()` 與資料庫時間建立完整歷史。
- 階段與歷史必須原子提交；history 寫入失敗就回滾階段更新。沿用既有 SELECT RLS，不擴大資料讀取範圍。

目前資料庫仍有 manager-only 的 history INSERT policy 與 authenticated INSERT grant。此政策可以阻擋一般學員直接新增，但不能單獨保證 manager 建立的紀錄必定對應真實階段變更。後端 migration 必須以受控 RPC/trigger 取代直接寫入路徑、保護操作者與前後值；不得只依賴隱藏前端按鈕。設計比較與建議見 [DATABASE.md](DATABASE.md)。

## Supabase keys 與環境

- VITE_SUPABASE_URL 和 VITE_SUPABASE_PUBLISHABLE_KEY 可作為瀏覽器 client 設定；publishable key 不是資料授權機制，RLS 仍是必要控制。
- Edge Function secrets 僅配置於 Supabase 函式環境，不回傳到瀏覽器，不寫入 git。
- 正式與測試 Supabase 專案必須分離。盤點時 MCP 僅顯示一個相符專案，尚未確認獨立測試專案；每個本機/CI 環境需明確設定目標專案，避免預設指向正式專案。
- Schema dump 僅可使用安全認證方式，不能把資料庫密碼貼入對話、命令列歷史、Git、日誌或文件。CLI `db dump` 預設不含資料列或 custom roles，且排除 `auth`、`storage` 與 extension 建立的 schemas；不得因此假設 auth/storage 客製 policies、triggers 或其他物件已納入。Dump SQL 仍須檢查硬編碼 credentials、JWT、Secrets 或個資後，才可考慮納入 repository。
- 2026-12-16 Supabase MCP catalog inventory 發現 `anon`、`authenticated`、`service_role` 各自對全部 11 張 public tables 有 `TRUNCATE`、`TRIGGER`、`REFERENCES`、`MAINTAIN` grants。RLS 不限制 `TRUNCATE`。這是需優先核實 grant 來源及必要性的安全審查項目；本次未修改 grant、RLS 或其他正式設定。詳見 [SCHEMA_INVENTORY.md](SCHEMA_INVENTORY.md)。
- 新增或輪替 Secret 前檢查 GitHub Actions、Supabase function settings 和本機忽略檔；回報變更位置，不輸出 Secret 值。

## Edge Functions

- 四個 ACTIVE 部署函式原始碼已從 Supabase MCP 完整擷取並納入 `supabase/functions/`；版本與 `verify_jwt` 狀態記於 `docs/DATABASE.md`。原始碼包含 server-only 環境變數名稱，不含其值。
- 變更前下載/記錄現行版本、入口檔及必要環境變數名稱；以 Git 做差異審查。
- 管理操作需在伺服器驗證登入身份、有效 profile、角色、目標資源與輸入。前端按鈕狀態不是安全邊界。
- 不直接覆蓋正式部署版本；先在隔離測試專案部署，取得正式部署核准後再發布。
- 截至 2026-12-16 Docker Engine/Compose 已驗證可運作，但尚未完成 baseline 審核，也未確認獨立測試 Supabase 專案；Edge mock tests 不驗證遠端 Auth、RLS 或資料庫互動。不可對正式專案執行測試寫入或部署。

## 核准邊界

一般前端修改、文件、單元測試和可回復的本機變更可自主完成。

下列操作先取得使用者明確核准：

- 正式資料庫 schema、RLS、GRANT、Auth、trigger、function 或正式資料寫入。
- Supabase 正式 Edge Function 部署、Secret 變更或 rotation。
- 推送/合併 main、變更正式部署流程、GitHub Pages 設定、正式發布或回復正式版本。
- 可能導致大量刪除、資料遺失或難以回復的操作。

不要因一般程式修改反覆詢問核准；只在上列邊界前停下並說明受影響的資源。
