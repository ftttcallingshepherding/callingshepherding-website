import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ShepherdingWorkspace from "../src/ShepherdingWorkspace";

const mockSupabase = vi.hoisted(() => ({
  tables: {},
  errors: {},
  queries: [],
  rpcResults: {},
  rpcCalls: [],
}));

vi.mock("../src/supabase", () => ({
  supabase: {
    from: (table) => {
      const filters = [];
      const includes = [];
      const query = {
        select: () => query,
        eq: (column, value) => {
          filters.push([column, value]);
          return query;
        },
        in: (column, values) => {
          includes.push([column, values]);
          return query;
        },
        order: () => query,
        maybeSingle: () => {
          const result = resolveQuery();
          return Promise.resolve({ ...result, data: result.data?.[0] || null });
        },
        then: (resolve, reject) => Promise.resolve(resolveQuery()).then(resolve, reject),
      };

      function resolveQuery() {
        mockSupabase.queries.push({ table, filters: [...filters], includes: [...includes] });
        let rows = [...(mockSupabase.tables[table] || [])];
        for (const [column, value] of filters) {
          rows = rows.filter((row) => row[column] === value);
        }
        for (const [column, values] of includes) {
          rows = rows.filter((row) => values.includes(row[column]));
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
      responsible_elder_name: "負責長老",
      responsible_elder_contacted: true,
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
});
