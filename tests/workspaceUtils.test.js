import { describe, expect, it, vi } from "vitest";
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
