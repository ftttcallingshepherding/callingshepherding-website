import { describe, expect, it, vi } from "vitest";
import {
  buildPrivateDataInsertPayload,
  buildPrivateDataPayload,
  buildPersonUpdatePayload,
  PRIVATE_EDITABLE_FIELDS,
  PERSON_EDITABLE_FIELDS,
  validatePersonEditForm,
} from "../src/workspaceUtils";
import {
  formatCreator,
  formatDate,
  formatTimestamp,
  isManagerRole,
} from "../src/ShepherdingWorkspace";

vi.mock("../src/supabase", () => ({ supabase: {} }));

describe("isManagerRole", () => {
  it("allows admin and shepherding members to manage workspace records", () => {
    expect(isManagerRole("admin")).toBe(true);
    expect(isManagerRole("shepherding_member")).toBe(true);
  });

  it("does not grant manager controls to general members or unknown roles", () => {
    expect(isManagerRole("general_member")).toBe(false);
    expect(isManagerRole("unknown")).toBe(false);
  });
});

describe("formatDate", () => {
  it("returns a placeholder for a missing date", () => {
    expect(formatDate("")).toBe("—");
    expect(formatDate(null)).toBe("—");
  });

  it("formats a date in the existing zh-TW locale", () => {
    expect(formatDate("2026-12-14")).toContain("2026");
  });
});

describe("formatTimestamp", () => {
  it("returns a placeholder for missing or invalid timestamps", () => {
    expect(formatTimestamp(null)).toBe("—");
    expect(formatTimestamp("not-a-date")).toBe("—");
  });

  it("formats a valid timestamp", () => {
    expect(formatTimestamp("2026-12-14T08:00:00Z")).toContain("2026");
  });
});

describe("formatCreator", () => {
  it("labels admins without exposing a student number", () => {
    expect(
      formatCreator({
        role: "admin",
        display_name: "管理員姓名",
        student_number: "A12345",
      }),
    ).toBe("管理員");
  });

  it("formats shepherding and general member names with optional numbers", () => {
    expect(
      formatCreator({
        role: "shepherding_member",
        display_name: "呼牧同工",
        student_number: "S12345",
      }),
    ).toBe("呼牧組｜呼牧同工（S12345）");
    expect(
      formatCreator({ role: "general_member", display_name: "學員" }),
    ).toBe("學員");
  });

  it("handles missing creators and names", () => {
    expect(formatCreator(null)).toBe("未知建立者");
    expect(formatCreator({ role: "general_member" })).toBe("未設定姓名");
  });
});

describe("person basic-data edit helpers", () => {
  it("builds an explicit allowlisted update payload and maps blank optional values to null", () => {
    const payload = buildPersonUpdatePayload({
      full_name: "  呼牧對象  ",
      gender: "",
      congregation: " ",
      training_term_or_desire: "期別",
      current_contact_status: "狀態",
      writing_status: "",
      responsible_elder_name: "",
      responsible_elder_contacted: "",
      responsible_elder_contact_date: "",
      responsible_elder_feedback: "  回饋  ",
      id: "forbidden-id",
      region_id: "forbidden-region",
      updated_at: "forbidden-timestamp",
    });

    expect(Object.keys(payload).sort()).toEqual([...PERSON_EDITABLE_FIELDS].sort());
    expect(payload).toEqual({
      full_name: "呼牧對象",
      gender: null,
      congregation: null,
      training_term_or_desire: "期別",
      current_contact_status: "狀態",
      writing_status: null,
      responsible_elder_name: null,
      responsible_elder_contacted: null,
      responsible_elder_contact_date: null,
      responsible_elder_feedback: "回饋",
    });
  });

  it("validates required names, schema gender values, boolean selections, and date values", () => {
    const validForm = {
      full_name: "呼牧對象",
      gender: "未提供",
      responsible_elder_contacted: "false",
      responsible_elder_contact_date: "2026-12-14",
    };

    expect(validatePersonEditForm(validForm)).toBe("");
    expect(validatePersonEditForm({ ...validForm, full_name: "  " })).toBe("請輸入姓名。");
    expect(validatePersonEditForm({ ...validForm, gender: "其他" })).toContain("性別選項無效");
    expect(validatePersonEditForm({ ...validForm, responsible_elder_contacted: "yes" })).toContain("長老聯絡狀態無效");
    expect(validatePersonEditForm({ ...validForm, responsible_elder_contact_date: "2026-02-30" })).toContain("有效的長老聯絡日期");
  });
});

describe("private-data edit helpers", () => {
  it("builds an explicit private-data update allowlist and maps empty optional values to null", () => {
    const payload = buildPrivateDataPayload({
      phone: "  TEST-PHONE  ",
      line_id: " ",
      general_notes: " TEST-NOTE ",
      past_status_notes: "",
      contact_restrictions: " TEST-LIMIT ",
      person_id: "forbidden-id",
      source_private_data: { forbidden: true },
      created_at: "forbidden-created-at",
      updated_at: "forbidden-updated-at",
    });

    expect(Object.keys(payload).sort()).toEqual([...PRIVATE_EDITABLE_FIELDS].sort());
    expect(payload).toEqual({
      phone: "TEST-PHONE",
      line_id: null,
      general_notes: "TEST-NOTE",
      past_status_notes: null,
      contact_restrictions: "TEST-LIMIT",
    });
  });

  it("adds only the person_id to the allowlisted insert payload", () => {
    const payload = buildPrivateDataInsertPayload("person-1", {
      phone: "",
      line_id: "TEST-LINE",
      general_notes: "",
      past_status_notes: "TEST-PAST",
      contact_restrictions: "",
      source_private_data: { forbidden: true },
      updated_at: "forbidden-timestamp",
    });

    expect(Object.keys(payload).sort()).toEqual([
      "contact_restrictions",
      "general_notes",
      "line_id",
      "past_status_notes",
      "person_id",
      "phone",
    ]);
    expect(payload).toEqual({
      person_id: "person-1",
      phone: null,
      line_id: "TEST-LINE",
      general_notes: null,
      past_status_notes: "TEST-PAST",
      contact_restrictions: null,
    });
  });
});
