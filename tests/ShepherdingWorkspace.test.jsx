import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ShepherdingWorkspace from "../src/ShepherdingWorkspace";

const mockSupabase = vi.hoisted(() => ({
  tables: {},
  errors: {},
  queries: [],
  updates: [],
  inserts: [],
  updateGate: null,
  emptyUpdate: false,
  rpcResults: {},
  rpcCalls: [],
}));

vi.mock("../src/supabase", () => ({
  supabase: {
    from: (table) => {
      const filters = [];
      const includes = [];
      let updatePayload = null;
      let insertPayload = null;
      const query = {
        select: () => query,
        update: (payload) => {
          updatePayload = payload;
          return query;
        },
        insert: (payload) => {
          insertPayload = payload;
          return query;
        },
        eq: (column, value) => {
          filters.push([column, value]);
          return query;
        },
        in: (column, values) => {
          includes.push([column, values]);
          return query;
        },
        order: () => query,
        range: () => query,
        maybeSingle: async () => {
          const result = await resolveQuery();
          return { ...result, data: result.data?.[0] || null };
        },
        then: (resolve, reject) => resolveQuery().then(resolve, reject),
      };

      async function resolveQuery() {
        mockSupabase.queries.push({ table, filters: [...filters], includes: [...includes], isUpdate: Boolean(updatePayload), isInsert: Boolean(insertPayload) });
        let rows = [...(mockSupabase.tables[table] || [])];
        for (const [column, value] of filters) {
          rows = rows.filter((row) => row[column] === value);
        }
        for (const [column, values] of includes) {
          rows = rows.filter((row) => values.includes(row[column]));
        }
        if (updatePayload) {
          mockSupabase.updates.push({ table, filters: [...filters], payload: { ...updatePayload } });
          if (mockSupabase.updateGate) await mockSupabase.updateGate;
          if (!mockSupabase.errors[table] && !mockSupabase.emptyUpdate) {
            const key = table === "people_private" ? "person_id" : "id";
            const matchingIds = new Set(rows.map((row) => row[key]));
            rows = rows.map((row) => matchingIds.has(row[key]) ? { ...row, ...updatePayload } : row);
            mockSupabase.tables[table] = (mockSupabase.tables[table] || []).map((row) => (
              matchingIds.has(row[key]) ? { ...row, ...updatePayload } : row
            ));
          }
          if (mockSupabase.emptyUpdate) rows = [];
        }
        if (insertPayload) {
          mockSupabase.inserts.push({ table, filters: [...filters], payload: { ...insertPayload } });
          if (!mockSupabase.errors[table]) {
            const insertedRow = table === "shepherding_assignments"
              ? { id: `assignment-${mockSupabase.inserts.length}`, assigned_at: "2026-12-16T00:00:00Z", ...insertPayload }
              : table === "event_invitations"
                ? { id: "invitation-new", created_by: "admin-id", updated_by: "admin-id", ...insertPayload }
                : { ...insertPayload };
            mockSupabase.tables[table] = [...(mockSupabase.tables[table] || []), insertedRow];
            rows = [insertedRow];
          }
        }
        return { data: mockSupabase.errors[table] ? null : rows, error: mockSupabase.errors[table] || null };
      }

      return query;
    },
    rpc: async (name, args) => {
      mockSupabase.rpcCalls.push({ name, args });
      return { data: mockSupabase.rpcResults[name] || [], error: null };
    },
  },
}));

beforeEach(() => {
  mockSupabase.tables = {};
  mockSupabase.errors = {};
  mockSupabase.queries = [];
  mockSupabase.updates = [];
  mockSupabase.inserts = [];
  mockSupabase.updateGate = null;
  mockSupabase.emptyUpdate = false;
  mockSupabase.rpcResults = {};
  mockSupabase.rpcCalls = [];
});

function setDetailFixtures(overrides = {}) {
  mockSupabase.tables = {
    people: [{
      id: "person-1",
      legacy_code: "P-001",
      full_name: "林小安",
      gender: "姊妹",
      region_id: "region-1",
      congregation: "一會所",
      training_term_or_desire: "穩定聚會",
      current_stage: "初次接觸",
      current_contact_status: "已聯絡",
      writing_status: "尚未書寫",
      responsible_elder_name: "負責長老",
      responsible_elder_contacted: true,
      responsible_elder_contact_date: "2026-12-09",
      responsible_elder_feedback: "測試回饋",
      is_active: true,
      updated_at: "2026-12-10T00:00:00Z",
    }],
    regions: [{ id: "region-1", name: "北區", is_active: true }],
    weekly_updates: [],
    shepherding_assignments: [],
    people_private: [],
    person_stage_history: [],
    event_invitations: [],
    profiles: [],
    ...overrides,
  };
}

const admin = { id: "admin-id", role: "admin", display_name: "管理員" };

function openPersonCard() {
  fireEvent.click(screen.getByRole("button", { name: /林小安/ }));
}

describe("ShepherdingWorkspace details", () => {
  it("opens a person's detail view and displays basic and RLS-visible private fields", async () => {
    setDetailFixtures({
      people_private: [{
        person_id: "person-1",
        phone: "TEST-PHONE",
        line_id: "TEST-LINE",
        general_notes: "TEST-PRIVATE-NOTE",
        past_status_notes: null,
        contact_restrictions: null,
      }],
    });

    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();

    expect(await screen.findByText(/地區：北區/)).toBeTruthy();
    expect(screen.getByText(/預計期別／心願：穩定聚會/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "私人資料" }));
    expect(await screen.findByText(/電話：TEST-PHONE/)).toBeTruthy();
    expect(screen.getByText(/一般備註：TEST-PRIVATE-NOTE/)).toBeTruthy();
  });

  it("loads and displays stage, assignment, invitation, and weekly history", async () => {
    setDetailFixtures({
      person_stage_history: [{
        id: "stage-1",
        person_id: "person-1",
        previous_stage: "初次接觸",
        new_stage: "穩定聚會",
        change_reason: "測試階段原因",
        changed_by: "admin-id",
        changed_at: "2026-12-14T08:00:00Z",
      }],
      shepherding_assignments: [{
        id: "assignment-1",
        person_id: "person-1",
        student_user_id: "student-1",
        assigned_by: "admin-id",
        assignment_type: "primary",
        assigned_at: "2026-12-01T08:00:00Z",
        ended_at: null,
        is_active: true,
      }, {
        id: "assignment-2",
        person_id: "person-1",
        student_user_id: "student-2",
        assigned_by: "admin-id",
        assignment_type: "support",
        assigned_at: "2026-11-01T08:00:00Z",
        ended_at: "2026-11-20",
        is_active: false,
      }],
      event_invitations: [{
        id: "invite-1",
        person_id: "person-1",
        event_type: "home_meeting",
        event_name: "測試聚會邀請",
        invitation_status: "已回覆",
        invited_at: "2026-12-05",
        response_notes: "測試回覆",
        notes: null,
        created_by: "admin-id",
        updated_by: "admin-id",
        created_at: "2026-12-04T08:00:00Z",
        updated_at: "2026-12-05T08:00:00Z",
      }],
      weekly_updates: [{
        id: "weekly-1",
        person_id: "person-1",
        week_start_date: "2026-12-07",
        week_label: null,
        contact_status: "已聯絡",
        progress_summary: "測試每週摘要",
        notes: "測試每週備註",
        created_by: "admin-id",
        last_modified_by: "admin-id",
        created_at: "2026-12-08T08:00:00Z",
        updated_at: "2026-12-09T08:00:00Z",
      }],
      profiles: [
        { id: "admin-id", display_name: "管理員", student_number: null, role: "admin" },
        { id: "student-1", display_name: "學員甲", student_number: "S10001", role: "general_member" },
        { id: "student-2", display_name: "學員乙", student_number: "S10002", role: "general_member" },
      ],
    });

    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();

    fireEvent.click(await screen.findByRole("tab", { name: "階段歷史" }));
    expect(await screen.findByText(/初次接觸.*穩定聚會/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "指派歷史" }));
    expect(await screen.findByText("有效")).toBeTruthy();
    expect(screen.getByText(/已結束／取消/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "邀請歷史" }));
    expect(await screen.findByText("測試聚會邀請")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "每週紀錄" }));
    expect(await screen.findByText(/進度摘要：\s*測試每週摘要/)).toBeTruthy();
    expect(screen.getByText(/備註：\s*測試每週備註/)).toBeTruthy();
  });

  it("shows empty history states and keeps the original list filters when returning", async () => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={admin} />);

    await screen.findByRole("button", { name: /林小安/ });
    fireEvent.change(screen.getByLabelText("搜尋呼牧對象"), { target: { value: "林小安" } });
    fireEvent.change(screen.getByLabelText("地區"), { target: { value: "region-1" } });
    openPersonCard();

    fireEvent.click(await screen.findByRole("tab", { name: "階段歷史" }));
    expect(await screen.findByText("目前沒有可顯示的階段歷史。")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "指派歷史" }));
    expect(await screen.findByText("目前沒有可顯示的指派歷史。")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "邀請歷史" }));
    expect(await screen.findByText("目前沒有可顯示的邀請紀錄。")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "每週紀錄" }));
    expect(await screen.findByText("目前沒有可顯示的每週紀錄。")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /返回清單/ }));
    expect(screen.getByLabelText("搜尋呼牧對象").value).toBe("林小安");
    expect(screen.getByLabelText("地區").value).toBe("region-1");
  });

  it("does not query peer profiles for general members and uses generic actor labels", async () => {
    setDetailFixtures({
      person_stage_history: [{
        id: "stage-1",
        person_id: "person-1",
        previous_stage: "初次接觸",
        new_stage: "穩定聚會",
        changed_by: "other-user",
        changed_at: "2026-12-14T08:00:00Z",
      }],
      profiles: [{ id: "other-user", display_name: "不可查詢的姓名", student_number: "S00000", role: "general_member" }],
    });
    const member = { id: "member-id", role: "general_member", display_name: "學員本人" };

    render(<ShepherdingWorkspace profile={member} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "階段歷史" }));

    expect(await screen.findByText(/變更者：其他授權成員/)).toBeTruthy();
    expect(screen.queryByText("不可查詢的姓名")).toBeNull();
    expect(mockSupabase.queries.some((query) => query.table === "profiles")).toBe(false);
  });

  it("shows an access error for private data and scopes detail reads to the selected person", async () => {
    setDetailFixtures({
      people_private: [{ person_id: "person-1", phone: "TEST-PRIVATE-VALUE" }],
    });
    mockSupabase.errors.people_private = { message: "permission denied" };

    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));

    expect((await screen.findByRole("alert")).textContent).toContain("私人資料無法載入");
    expect(screen.queryByText(/TEST-PRIVATE-VALUE/)).toBeNull();
    for (const table of [
      "people_private",
      "shepherding_assignments",
      "person_stage_history",
      "event_invitations",
      "weekly_updates",
    ]) {
      const detailQuery = mockSupabase.queries.find((query) => query.table === table && query.filters.some(([column]) => column === "person_id"));
      expect(detailQuery?.filters).toContainEqual(["person_id", "person-1"]);
    }
  });

  it.each(["admin", "shepherding_member"])("allows %s to edit private data", async (role) => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={{ ...admin, role }} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));

    expect(await screen.findByRole("button", { name: "新增私人資料" })).toBeTruthy();
  });

  it("keeps private data read-only for general members", async () => {
    setDetailFixtures({ people_private: [{ person_id: "person-1", phone: "TEST-PRIVATE-PHONE" }] });
    render(<ShepherdingWorkspace profile={{ id: "member-id", role: "general_member" }} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));

    expect(await screen.findByText("電話：TEST-PRIVATE-PHONE")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /編輯私人資料|新增私人資料/ })).toBeNull();
  });

  it("prefills and updates only allowlisted private fields, then refreshes the detail", async () => {
    setDetailFixtures({ people_private: [{
      person_id: "person-1",
      phone: "TEST-OLD-PHONE",
      line_id: null,
      general_notes: "TEST-OLD-NOTE",
      past_status_notes: null,
      contact_restrictions: null,
      source_private_data: { retained: true },
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-02T00:00:00Z",
    }] });
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));
    expect(screen.getByText("過往狀態：—")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "編輯私人資料" }));

    expect(screen.getByLabelText("電話").value).toBe("TEST-OLD-PHONE");
    expect(screen.getByLabelText("LINE").value).toBe("");
    fireEvent.change(screen.getByLabelText("電話"), { target: { value: "TEST-NEW-PHONE" } });
    fireEvent.change(screen.getByLabelText("LINE"), { target: { value: "TEST-LINE-ID" } });
    fireEvent.change(screen.getByLabelText("一般備註"), { target: { value: "TEST-NEW-NOTE" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存私人資料" }));

    expect(await screen.findByText("電話：TEST-NEW-PHONE")).toBeTruthy();
    expect(screen.getByText("LINE：TEST-LINE-ID")).toBeTruthy();
    expect(screen.getByText("私人資料已儲存。")).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(1);
    expect(mockSupabase.updates[0]).toEqual({
      table: "people_private",
      filters: [["person_id", "person-1"]],
      payload: {
        phone: "TEST-NEW-PHONE",
        line_id: "TEST-LINE-ID",
        general_notes: "TEST-NEW-NOTE",
        past_status_notes: null,
        contact_restrictions: null,
      },
    });
    expect(mockSupabase.inserts).toHaveLength(0);
    const payload = mockSupabase.updates[0].payload;
    expect(Object.keys(payload).sort()).toEqual(["contact_restrictions", "general_notes", "line_id", "past_status_notes", "phone"]);
    expect(["person_id", "source_private_data", "created_at", "updated_at"].some((field) => Object.hasOwn(payload, field))).toBe(false);
  });

  it("creates a missing private data row with its person_id and only approved fields", async () => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));
    fireEvent.click(await screen.findByRole("button", { name: "新增私人資料" }));
    fireEvent.change(screen.getByLabelText("LINE"), { target: { value: "TEST-LINE-ID" } });
    fireEvent.change(screen.getByLabelText("聯絡限制"), { target: { value: "TEST-CONTACT-LIMIT" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存私人資料" }));

    expect(await screen.findByText("LINE：TEST-LINE-ID")).toBeTruthy();
    expect(screen.getByText("聯絡限制：TEST-CONTACT-LIMIT")).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(0);
    expect(mockSupabase.inserts).toHaveLength(1);
    expect(mockSupabase.inserts[0]).toEqual({
      table: "people_private",
      filters: [],
      payload: {
        person_id: "person-1",
        phone: null,
        line_id: "TEST-LINE-ID",
        general_notes: null,
        past_status_notes: null,
        contact_restrictions: "TEST-CONTACT-LIMIT",
      },
    });
  });

  it("retains private form input after a failed save without exposing database error details", async () => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));
    fireEvent.click(await screen.findByRole("button", { name: "新增私人資料" }));
    fireEvent.change(screen.getByLabelText("電話"), { target: { value: "TEST-PRIVATE-INPUT" } });
    mockSupabase.errors.people_private = { message: "RLS_DENIED_TEST_PRIVATE_ERROR" };
    fireEvent.click(screen.getByRole("button", { name: "儲存私人資料" }));

    expect(await screen.findByText(/儲存失敗，私人資料未更新/)).toBeTruthy();
    expect(screen.getByLabelText("電話").value).toBe("TEST-PRIVATE-INPUT");
    expect(screen.queryByText(/RLS_DENIED_TEST_PRIVATE_ERROR|TEST-PRIVATE-INPUT/)).toBeNull();
    expect(mockSupabase.inserts).toHaveLength(1);
  });

  it("keeps the form open when an update returns no row", async () => {
    setDetailFixtures({ people_private: [{ person_id: "person-1", phone: "TEST-OLD-PHONE" }] });
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));
    fireEvent.click(await screen.findByRole("button", { name: "編輯私人資料" }));
    fireEvent.change(screen.getByLabelText("電話"), { target: { value: "TEST-RETAINED-PHONE" } });
    mockSupabase.emptyUpdate = true;
    fireEvent.click(screen.getByRole("button", { name: "儲存私人資料" }));

    expect(await screen.findByText(/沒有儲存任何資料/)).toBeTruthy();
    expect(screen.getByLabelText("電話").value).toBe("TEST-RETAINED-PHONE");
    expect(mockSupabase.updates).toHaveLength(1);
    expect(mockSupabase.inserts).toHaveLength(0);
  });

  it("cancels private-data editing without writing to Supabase", async () => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));
    fireEvent.click(await screen.findByRole("button", { name: "新增私人資料" }));
    fireEvent.change(screen.getByLabelText("電話"), { target: { value: "TEST-CANCELLED" } });
    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(await screen.findByText("目前沒有可顯示的私人資料。")).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(0);
    expect(mockSupabase.inserts).toHaveLength(0);
  });

  it("prevents duplicate private-data submissions while a save is pending", async () => {
    setDetailFixtures();
    let releaseUpdate;
    mockSupabase.updateGate = new Promise((resolve) => { releaseUpdate = resolve; });
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));
    fireEvent.click(await screen.findByRole("button", { name: "新增私人資料" }));
    fireEvent.click(screen.getByRole("button", { name: "儲存私人資料" }));

    const savingButton = await screen.findByRole("button", { name: "儲存中…" });
    expect(savingButton.disabled).toBe(true);
    fireEvent.click(savingButton);
    expect(mockSupabase.inserts).toHaveLength(1);
    expect(mockSupabase.updates).toHaveLength(0);
    releaseUpdate();
    expect(await screen.findByText("私人資料已儲存。")).toBeTruthy();
  });

  it.each(["admin", "shepherding_member"])("shows the basic-data edit action for %s", async (role) => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={{ ...admin, role }} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    expect(await screen.findByRole("button", { name: "編輯基本資料" })).toBeTruthy();
  });

  it("keeps basic-data editing unavailable to general members", async () => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={{ id: "member-id", role: "general_member", display_name: "學員" }} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    expect(await screen.findByText(/姓名：林小安/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "編輯基本資料" })).toBeNull();
  });

  it("prefills fields, submits only the approved payload, and updates detail and list after success", async () => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("button", { name: "編輯基本資料" }));

    expect(screen.getByLabelText("姓名").value).toBe("林小安");
    expect(screen.getByLabelText("性別").value).toBe("姊妹");
    expect(screen.getByLabelText("目前接觸狀態").value).toBe("已聯絡");
    expect(screen.getByLabelText("書寫狀態").value).toBe("尚未書寫");
    expect(screen.getByLabelText("長老是否已聯絡").value).toBe("true");
    expect(screen.getByLabelText("長老聯絡日期").value).toBe("2026-12-09");

    fireEvent.change(screen.getByLabelText("姓名"), { target: { value: "林小安新名字" } });
    fireEvent.change(screen.getByLabelText("性別"), { target: { value: "未提供" } });
    fireEvent.change(screen.getByLabelText("會所"), { target: { value: "新會所" } });
    fireEvent.change(screen.getByLabelText("期別／心願"), { target: { value: "訓練二期" } });
    fireEvent.change(screen.getByLabelText("目前接觸狀態"), { target: { value: "待回覆" } });
    fireEvent.change(screen.getByLabelText("書寫狀態"), { target: { value: "已完成" } });
    fireEvent.change(screen.getByLabelText("負責長老"), { target: { value: "新長老" } });
    fireEvent.change(screen.getByLabelText("長老是否已聯絡"), { target: { value: "false" } });
    fireEvent.change(screen.getByLabelText("長老聯絡日期"), { target: { value: "2026-12-12" } });
    fireEvent.change(screen.getByLabelText("長老回饋"), { target: { value: "已完成聯絡" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存基本資料" }));

    expect(await screen.findByText(/姓名：林小安新名字/)).toBeTruthy();
    expect(screen.getByText("基本資料已儲存。")).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(1);
    expect(mockSupabase.updates[0]).toEqual({
      table: "people",
      filters: [["id", "person-1"]],
      payload: {
        full_name: "林小安新名字",
        gender: "未提供",
        congregation: "新會所",
        training_term_or_desire: "訓練二期",
        current_contact_status: "待回覆",
        writing_status: "已完成",
        responsible_elder_name: "新長老",
        responsible_elder_contacted: false,
        responsible_elder_contact_date: "2026-12-12",
        responsible_elder_feedback: "已完成聯絡",
      },
    });

    const forbiddenFields = ["id", "region_id", "legacy_code", "current_stage", "is_active", "created_by", "created_at", "updated_at", "source_workbook", "source_sheet", "source_row_number", "home_meeting_invitation", "graduation_meeting_invitation"];
    expect(forbiddenFields.some((field) => Object.hasOwn(mockSupabase.updates[0].payload, field))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /返回清單/ }));
    expect(await screen.findByRole("button", { name: /林小安新名字/ })).toBeTruthy();
  });

  it("cancels without writing and validates a non-empty trimmed name", async () => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("button", { name: "編輯基本資料" }));
    fireEvent.change(screen.getByLabelText("姓名"), { target: { value: "   " } });
    fireEvent.submit(screen.getByRole("button", { name: "儲存基本資料" }).closest("form"));
    expect(await screen.findByText("請輸入姓名。")).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(await screen.findByText(/姓名：林小安/)).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(0);
  });

  it("keeps form input when RLS rejects the update and displays no raw database error", async () => {
    setDetailFixtures();
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("button", { name: "編輯基本資料" }));
    fireEvent.change(screen.getByLabelText("姓名"), { target: { value: "保留輸入" } });
    mockSupabase.errors.people = { message: "RLS_DENIED_PRIVATE_TEST_VALUE" };
    fireEvent.click(screen.getByRole("button", { name: "儲存基本資料" }));

    expect(await screen.findByText(/儲存失敗，資料未更新/)).toBeTruthy();
    expect(screen.getByLabelText("姓名").value).toBe("保留輸入");
    expect(screen.queryByText(/RLS_DENIED_PRIVATE_TEST_VALUE/)).toBeNull();
    expect(mockSupabase.updates).toHaveLength(1);
  });

  it("handles an update filtered out by RLS without closing or clearing the form", async () => {
    setDetailFixtures();
    mockSupabase.emptyUpdate = true;
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("button", { name: "編輯基本資料" }));
    fireEvent.change(screen.getByLabelText("姓名"), { target: { value: "未更新" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存基本資料" }));

    expect(await screen.findByText(/沒有更新任何資料/)).toBeTruthy();
    expect(screen.getByLabelText("姓名").value).toBe("未更新");
    expect(mockSupabase.updates).toHaveLength(1);
  });

  it("disables repeated submissions while an update is pending", async () => {
    setDetailFixtures();
    let releaseUpdate;
    mockSupabase.updateGate = new Promise((resolve) => { releaseUpdate = resolve; });
    render(<ShepherdingWorkspace profile={admin} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("button", { name: "編輯基本資料" }));
    fireEvent.click(screen.getByRole("button", { name: "儲存基本資料" }));

    const savingButton = await screen.findByRole("button", { name: "儲存中…" });
    expect(savingButton.disabled).toBe(true);
    fireEvent.click(savingButton);
    expect(mockSupabase.updates).toHaveLength(1);

    releaseUpdate();
    expect(await screen.findByText("基本資料已儲存。")).toBeTruthy();
  });
});

describe("ShepherdingWorkspace", () => {
  it("shows person creation controls to manager roles", async () => {
    render(
      <ShepherdingWorkspace
        profile={{ id: "admin-id", role: "admin", display_name: "管理員" }}
      />,
    );

    expect(
      await screen.findByRole("button", { name: /新增對象/ }),
    ).toBeTruthy();
  });

  it("renders list search, region, stage, assignee, status, and sort controls for managers", async () => {
    render(
      <ShepherdingWorkspace
        profile={{ id: "admin-id", role: "admin", display_name: "管理員" }}
      />,
    );

    await screen.findByRole("heading", { name: "呼牧工作區" });
    expect(screen.getByLabelText("搜尋呼牧對象")).toBeTruthy();
    expect(screen.getByLabelText("地區")).toBeTruthy();
    expect(screen.getByLabelText("目前階段")).toBeTruthy();
    expect(screen.getByLabelText("負責學員")).toBeTruthy();
    expect(screen.getByLabelText("對象狀態")).toBeTruthy();
    expect(screen.getByLabelText("排序")).toBeTruthy();
  });

  it("hides manager controls from general members", async () => {
    render(
      <ShepherdingWorkspace
        profile={{
          id: "member-id",
          role: "general_member",
          display_name: "學員",
        }}
      />,
    );

    await screen.findByRole("heading", { name: "呼牧工作區" });
    expect(screen.queryByRole("button", { name: /新增對象/ })).toBeNull();
    expect(screen.queryByLabelText("對象狀態")).toBeNull();
  });

  it("renders the empty weekly state without making database writes", async () => {
    render(
      <ShepherdingWorkspace
        profile={{
          id: "member-id",
          role: "general_member",
          display_name: "學員",
        }}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "每週進度" }),
    );

    expect(await screen.findByText("目前沒有每週紀錄。")).toBeTruthy();
  });

  function weeklyFixture(createdBy = "student-1") {
    setDetailFixtures({
      weekly_updates: [{
        id: "weekly-edit-1",
        person_id: "person-1",
        week_start_date: "2026-12-07",
        week_label: "第 10 週",
        contact_status: "已聯絡",
        progress_summary: "原摘要",
        notes: "原備註",
        created_by: createdBy,
        last_modified_by: createdBy,
        created_at: "2026-12-08T08:00:00Z",
        updated_at: "2026-12-09T08:00:00Z",
      }],
      profiles: [{ id: createdBy, display_name: "學員甲", student_number: "S10001", role: "general_member" }],
    });
  }

  async function openWeeklyDetails(profile) {
    render(<ShepherdingWorkspace profile={profile} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "每週紀錄" }));
    await screen.findByText("進度摘要：原摘要");
  }

  it.each([
    ["管理員", admin, "student-1"],
    ["呼牧組學員", { id: "shepherd-id", role: "shepherding_member", display_name: "呼牧同工" }, "student-1"],
    ["建立者本人", { id: "student-1", role: "general_member", display_name: "學員甲" }, "student-1"],
  ])("allows %s to open the complete weekly editor", async (_label, profile, createdBy) => {
    weeklyFixture(createdBy);
    await openWeeklyDetails(profile);
    fireEvent.click(screen.getByRole("button", { name: "編輯記錄" }));
    expect(screen.getByLabelText("編輯週起始日").value).toBe("2026-12-07");
    expect(screen.getByLabelText("週次標籤").value).toBe("第 10 週");
    expect(screen.getByLabelText("編輯接觸狀態").value).toBe("已聯絡");
    expect(screen.getByLabelText("編輯進度摘要").value).toBe("原摘要");
    expect(screen.getByLabelText("編輯每週備註").value).toBe("原備註");
  });

  it("saves only editable weekly fields and updates the view from returned data", async () => {
    weeklyFixture("student-1");
    await openWeeklyDetails({ id: "admin-id", role: "admin", display_name: "管理員" });
    fireEvent.click(screen.getByRole("button", { name: "編輯記錄" }));
    fireEvent.change(screen.getByLabelText("編輯週起始日"), { target: { value: "2026-12-14" } });
    fireEvent.change(screen.getByLabelText("週次標籤"), { target: { value: "第 11 週" } });
    fireEvent.change(screen.getByLabelText("編輯接觸狀態"), { target: { value: "已回訪" } });
    fireEvent.change(screen.getByLabelText("編輯進度摘要"), { target: { value: "更新摘要" } });
    fireEvent.change(screen.getByLabelText("編輯每週備註"), { target: { value: "更新備註" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存變更" }));

    expect(await screen.findByText("進度摘要：更新摘要")).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(1);
    expect(mockSupabase.updates[0].filters).toContainEqual(["id", "weekly-edit-1"]);
    expect(mockSupabase.updates[0].filters).toContainEqual(["person_id", "person-1"]);
    expect(mockSupabase.updates[0].payload).toEqual({
      week_start_date: "2026-12-14",
      week_label: "第 11 週",
      contact_status: "已回訪",
      progress_summary: "更新摘要",
      notes: "更新備註",
    });
    expect(Object.keys(mockSupabase.updates[0].payload)).not.toContain("created_by");
    expect(Object.keys(mockSupabase.updates[0].payload)).not.toContain("last_modified_by");
    expect(Object.keys(mockSupabase.updates[0].payload)).not.toContain("created_at");
    expect(Object.keys(mockSupabase.updates[0].payload)).not.toContain("updated_at");
  });

  it("keeps a general member read-only for another user's weekly record", async () => {
    weeklyFixture("student-1");
    await openWeeklyDetails({ id: "student-2", role: "general_member", display_name: "學員乙" });
    expect(screen.queryByRole("button", { name: "編輯記錄" })).toBeNull();
  });

  it.each([
    ["RLS rejection", { code: "42501", message: "sensitive database detail" }, false],
    ["zero updated rows", null, true],
  ])("preserves the edit form after %s", async (_label, errorValue, emptyUpdate) => {
    weeklyFixture("student-1");
    await openWeeklyDetails(admin);
    fireEvent.click(screen.getByRole("button", { name: "編輯記錄" }));
    mockSupabase.errors.weekly_updates = errorValue;
    mockSupabase.emptyUpdate = emptyUpdate;
    fireEvent.change(screen.getByLabelText("編輯進度摘要"), { target: { value: "尚未儲存的摘要" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存變更" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByLabelText("編輯進度摘要").value).toBe("尚未儲存的摘要");
    expect(screen.queryByText("sensitive database detail")).toBeNull();
  });

  it("cancels without a database write and prevents duplicate submission", async () => {
    weeklyFixture("student-1");
    await openWeeklyDetails(admin);
    fireEvent.click(screen.getByRole("button", { name: "編輯記錄" }));
    fireEvent.change(screen.getByLabelText("編輯進度摘要"), { target: { value: "取消內容" } });
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(mockSupabase.updates).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "編輯記錄" }));
    let releaseUpdate;
    mockSupabase.updateGate = new Promise((resolve) => { releaseUpdate = resolve; });
    fireEvent.click(screen.getByRole("button", { name: "儲存變更" }));
    fireEvent.click(screen.getByRole("button", { name: "儲存中…" }));
    expect(mockSupabase.updates).toHaveLength(1);
    releaseUpdate();
    await screen.findByText("每週記錄已更新。");
  });

  it("requires a weekly date without sending an update", async () => {
    weeklyFixture("student-1");
    await openWeeklyDetails(admin);
    fireEvent.click(screen.getByRole("button", { name: "編輯記錄" }));
    fireEvent.change(screen.getByLabelText("編輯週起始日"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存變更" }));
    expect(await screen.findByText("請選擇週起始日。")).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(0);
  });

  async function openAssignmentManagement({ active = true, assignments = [] } = {}) {
    setDetailFixtures({
      people: [{
        id: "person-1", legacy_code: "P-001", full_name: "林小安", gender: "姊妹",
        region_id: "region-1", congregation: "一會所", training_term_or_desire: "穩定聚會",
        current_stage: "初次接觸", current_contact_status: "已聯絡", writing_status: "尚未書寫",
        responsible_elder_name: "負責長老", responsible_elder_contacted: true,
        responsible_elder_contact_date: "2026-12-09", responsible_elder_feedback: "測試回饋",
        is_active: active, updated_at: "2026-12-10T00:00:00Z",
      }],
      shepherding_assignments: assignments,
      profiles: [
        { id: "admin-id", display_name: "管理員", student_number: null, role: "admin" },
        { id: "student-1", display_name: "學員甲", student_number: "S10001", role: "general_member" },
      ],
    });
    mockSupabase.rpcResults.get_assignable_members_for_region = [{
      id: "student-1", display_name: "學員甲", student_number: "S10001",
    }];
    render(<ShepherdingWorkspace profile={admin} />);
    if (!active) fireEvent.change(screen.getByLabelText("對象狀態"), { target: { value: "inactive" } });
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "指派歷史" }));
  }

  it("creates an authorized active assignment and displays it in history", async () => {
    await openAssignmentManagement();
    fireEvent.change(screen.getByLabelText("對象所在地區"), { target: { value: "region-1" } });
    await screen.findByRole("option", { name: /學員甲/ });
    fireEvent.change(screen.getByLabelText("一般學員"), { target: { value: "student-1" } });
    fireEvent.click(screen.getByRole("button", { name: "新增指派" }));

    expect(await screen.findByText("已成功新增指派。")).toBeTruthy();
    expect(mockSupabase.inserts).toHaveLength(1);
    expect(mockSupabase.inserts[0].table).toBe("shepherding_assignments");
    expect(mockSupabase.inserts[0].payload).toEqual({
      person_id: "person-1",
      student_user_id: "student-1",
      assignment_type: "primary",
      assigned_by: "admin-id",
      is_active: true,
    });
    expect(await screen.findByText(/學員甲.*primary/)).toBeTruthy();
  });

  it("blocks new assignments for an inactive person", async () => {
    await openAssignmentManagement({ active: false });
    expect(await screen.findByText(/已停用，依產品規則不可新增指派/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "新增指派" })).toBeNull();
    expect(mockSupabase.inserts).toHaveLength(0);
  });

  it("shows an assigned inactive person to a general member when RLS returns the person", async () => {
    setDetailFixtures({
      shepherding_assignments: [{
        id: "assignment-existing", person_id: "person-1", student_user_id: "student-1", is_active: true,
      }],
      people_private: [{ person_id: "person-1", general_notes: "測試既有授權備註" }],
    });
    mockSupabase.tables.people[0].is_active = false;
    render(<ShepherdingWorkspace profile={{ id: "student-1", role: "general_member", display_name: "學員甲" }} />);
    expect(await screen.findByRole("button", { name: /林小安.*已停用/ })).toBeTruthy();
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "私人資料" }));
    expect(await screen.findByText(/測試既有授權備註/)).toBeTruthy();
  });

  it("shows a sanitized rejection when a person becomes inactive before saving", async () => {
    await openAssignmentManagement();
    fireEvent.change(screen.getByLabelText("對象所在地區"), { target: { value: "region-1" } });
    await screen.findByRole("option", { name: /學員甲/ });
    fireEvent.change(screen.getByLabelText("一般學員"), { target: { value: "student-1" } });
    mockSupabase.errors.shepherding_assignments = {
      code: "P0001", message: "Assignment rejected: person is inactive.",
    };
    fireEvent.click(screen.getByRole("button", { name: "新增指派" }));
    expect(await screen.findByText("此呼牧對象已停用，無法新增指派。")).toBeTruthy();
    expect(screen.queryByText(/Assignment rejected/)).toBeNull();
  });

  it("excludes an already assigned student from new assignment choices", async () => {
    await openAssignmentManagement({ assignments: [{
      id: "assignment-existing", person_id: "person-1", student_user_id: "student-1",
      assigned_by: "admin-id", assignment_type: "primary", assigned_at: "2026-12-10T00:00:00Z",
      ended_at: null, is_active: true, notes: null, created_at: "2026-12-10T00:00:00Z", updated_at: "2026-12-10T00:00:00Z",
    }] });
    fireEvent.change(screen.getByLabelText("對象所在地區"), { target: { value: "region-1" } });
    expect(await screen.findByText(/已負責此對象/)).toBeTruthy();
    expect(screen.queryByRole("option", { name: /學員甲/ })).toBeNull();
    expect(mockSupabase.inserts).toHaveLength(0);
  });

  it("shows a sanitized region authorization rejection from the database", async () => {
    await openAssignmentManagement();
    fireEvent.change(screen.getByLabelText("對象所在地區"), { target: { value: "region-1" } });
    await screen.findByRole("option", { name: /學員甲/ });
    fireEvent.change(screen.getByLabelText("一般學員"), { target: { value: "student-1" } });
    mockSupabase.errors.shepherding_assignments = {
      code: "P0001", message: "Assignment rejected: member is not authorized for this region.",
    };
    fireEvent.click(screen.getByRole("button", { name: "新增指派" }));
    expect(await screen.findByText("所選學員尚未取得對象所在地區的授權。")).toBeTruthy();
    expect(screen.queryByText(/Assignment rejected/)).toBeNull();
  });

  it("shows the database unique-index rejection without exposing raw details", async () => {
    await openAssignmentManagement();
    fireEvent.change(screen.getByLabelText("對象所在地區"), { target: { value: "region-1" } });
    await screen.findByRole("option", { name: /學員甲/ });
    fireEvent.change(screen.getByLabelText("一般學員"), { target: { value: "student-1" } });
    mockSupabase.errors.shepherding_assignments = { code: "23505", message: "private index detail" };
    fireEvent.click(screen.getByRole("button", { name: "新增指派" }));
    expect(await screen.findByText("這位學員已有相同類型的有效指派。")).toBeTruthy();
    expect(screen.queryByText("private index detail")).toBeNull();
  });

  it("does not expose assignment creation or cancellation to general members", async () => {
    setDetailFixtures({
      shepherding_assignments: [{
        id: "assignment-own", person_id: "person-1", student_user_id: "student-1",
        assigned_by: "admin-id", assignment_type: "primary", assigned_at: "2026-12-10T00:00:00Z",
        ended_at: null, is_active: true, notes: null, created_at: "2026-12-10T00:00:00Z", updated_at: "2026-12-10T00:00:00Z",
      }],
    });
    render(<ShepherdingWorkspace profile={{ id: "student-1", role: "general_member", display_name: "學員甲" }} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "指派歷史" }));
    expect(await screen.findByText("有效")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "新增指派" })).toBeNull();
    expect(screen.queryByRole("button", { name: "取消指派" })).toBeNull();
  });

  it("cancels by updating the current assignment and keeps its history", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await openAssignmentManagement({ assignments: [{
      id: "assignment-current", person_id: "person-1", student_user_id: "student-1",
      assigned_by: "admin-id", assignment_type: "primary", assigned_at: "2026-12-10T00:00:00Z",
      ended_at: null, is_active: true, notes: null, created_at: "2026-12-10T00:00:00Z", updated_at: "2026-12-10T00:00:00Z",
    }] });
    fireEvent.click(await screen.findByRole("button", { name: "取消指派" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("學員甲"));
    expect(await screen.findByText(/已結束／取消/)).toBeTruthy();
    expect(mockSupabase.updates).toHaveLength(1);
    expect(mockSupabase.updates[0].table).toBe("shepherding_assignments");
    expect(mockSupabase.updates[0].filters).toContainEqual(["id", "assignment-current"]);
    expect(mockSupabase.updates[0].payload).toEqual({ is_active: false, ended_at: expect.any(String) });
    expect(mockSupabase.tables.shepherding_assignments).toHaveLength(1);
    expect(mockSupabase.tables.shepherding_assignments[0].is_active).toBe(false);
    confirm.mockRestore();
  });

  it("keeps an active assignment in history when cancellation is rejected", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await openAssignmentManagement({ assignments: [{
      id: "assignment-current", person_id: "person-1", student_user_id: "student-1",
      assigned_by: "admin-id", assignment_type: "primary", assigned_at: "2026-12-10T00:00:00Z",
      ended_at: null, is_active: true, notes: null, created_at: "2026-12-10T00:00:00Z", updated_at: "2026-12-10T00:00:00Z",
    }] });
    mockSupabase.errors.shepherding_assignments = { code: "42501", message: "private database details" };
    fireEvent.click(await screen.findByRole("button", { name: "取消指派" }));
    expect(await screen.findByText("目前帳號沒有執行此指派操作的權限。")).toBeTruthy();
    expect(screen.getByText("有效")).toBeTruthy();
    expect(screen.queryByText("private database details")).toBeNull();
    expect(mockSupabase.tables.shepherding_assignments[0].is_active).toBe(true);
    confirm.mockRestore();
  });
});

describe("invitation management through the person detail", () => {
  const current = {
    id: "inv-1",
    person_id: "person-1",
    event_type: "小排",
    event_name: "週五聚會",
    invitation_status: "待回覆",
    invited_at: "2026-12-20",
    created_by: "student-id",
    updated_at: "2026-12-21T00:00:00.000Z",
  };
  const other = { ...current, id: "inv-2", event_name: "其他邀請", created_by: "other-id" };
  const student = { id: "student-id", role: "general_member", display_name: "測試學員" };
  const loadPanel = async (profile = admin, rows = [current]) => {
    setDetailFixtures({ event_invitations: rows });
    render(<ShepherdingWorkspace profile={profile} />);
    await screen.findByRole("button", { name: /林小安/ });
    openPersonCard();
    fireEvent.click(await screen.findByRole("tab", { name: "邀請歷史" }));
    await screen.findByRole("heading", { name: "聚會邀請歷史" });
  };

  it("stores a new invitation against the selected person without client-supplied actors", async () => {
    await loadPanel(admin, []);
    fireEvent.click(screen.getByRole("button", { name: "新增邀請紀錄" }));
    fireEvent.change(screen.getByLabelText("活動類型"), { target: { value: "  相調  " } });
    fireEvent.change(screen.getByLabelText("活動名稱"), { target: { value: "新年聚會" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存邀請紀錄" }));
    expect(await screen.findByText("新年聚會")).toBeTruthy();
    expect(mockSupabase.inserts).toEqual([{
      table: "event_invitations",
      filters: [],
      payload: {
        person_id: "person-1", event_type: "相調", event_name: "新年聚會", invitation_status: null,
        invited_at: null, response_notes: null, notes: null,
      },
    }]);
  });

  it("lets a general member edit their own invitation but not another creator's", async () => {
    await loadPanel(student, [current, other]);
    expect(screen.queryByRole("button", { name: "編輯邀請：其他邀請" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "編輯邀請：週五聚會" }));
    expect(screen.getByLabelText("活動類型").value).toBe("小排");
    fireEvent.change(screen.getByLabelText("邀請狀態"), { target: { value: "已接受" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存邀請紀錄" }));
    expect(await screen.findByText("已接受")).toBeTruthy();
    expect(mockSupabase.updates[0]).toEqual({
      table: "event_invitations",
      filters: [["id", "inv-1"], ["person_id", "person-1"], ["updated_at", current.updated_at]],
      payload: {
        event_type: "小排", event_name: "週五聚會", invitation_status: "已接受",
        invited_at: "2026-12-20", response_notes: null, notes: null,
      },
    });
  });

  it("blocks whitespace validation before making a request", async () => {
    await loadPanel();
    fireEvent.click(screen.getByRole("button", { name: "新增邀請紀錄" }));
    fireEvent.change(screen.getByLabelText("活動類型"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "儲存邀請紀錄" }));
    expect(await screen.findByText("請輸入活動類型。")).toBeTruthy();
    expect(mockSupabase.inserts).toHaveLength(0);
  });

  it("reports server denial without exposing raw error and retains form inputs", async () => {
    await loadPanel();
    fireEvent.click(screen.getByRole("button", { name: "編輯邀請：週五聚會" }));
    fireEvent.change(screen.getByLabelText("回覆內容"), { target: { value: "測試回覆" } });
    mockSupabase.errors.event_invitations = { code: "42501", message: "private SQL error" };
    fireEvent.click(screen.getByRole("button", { name: "儲存邀請紀錄" }));
    expect(await screen.findByText("目前帳號沒有儲存這筆邀請的權限。")).toBeTruthy();
    expect(screen.queryByText("private SQL error")).toBeNull();
    expect(screen.getByLabelText("回覆內容").value).toBe("測試回覆");
  });

  it("requires reopening before retrying after an unconfirmed update", async () => {
    await loadPanel();
    fireEvent.click(screen.getByRole("button", { name: "編輯邀請：週五聚會" }));
    mockSupabase.emptyUpdate = true;
    fireEvent.click(screen.getByRole("button", { name: "儲存邀請紀錄" }));
    expect(await screen.findByText(/無法確認儲存結果/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "儲存邀請紀錄" }).disabled).toBe(true);
    expect(screen.queryByText("已更新邀請紀錄。")).toBeNull();
  });
});

it("管理角色可開啟 27S 跨區進程，一般學員沒有入口", async () => {
  setDetailFixtures();
  const manager = render(<ShepherdingWorkspace profile={{ id: "admin-id", role: "admin" }} />);
  fireEvent.click(screen.getByRole("button", { name: "跨區呼牧進程" }));
  expect(await screen.findByRole("heading", { name: "27S 跨區呼牧進程" })).toBeTruthy();
  expect(screen.getByRole("columnheader", { name: "尚無學員" })).toBeTruthy();
  manager.unmount();
  render(<ShepherdingWorkspace profile={{ id: "student-id", role: "general_member" }} />);
  expect(screen.queryByRole("button", { name: "跨區呼牧進程" })).toBeNull();
});
