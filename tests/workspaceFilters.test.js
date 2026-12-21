import { describe, expect, it } from "vitest";
import { filterAndSortPeople } from "../src/workspaceUtils";

const regions = [
  { id: "north", name: "北區" },
  { id: "south", name: "南區" },
];

const people = [
  {
    id: "person-1",
    full_name: "林小安",
    region_id: "north",
    congregation: "一會所",
    current_stage: "初次接觸",
    current_contact_status: "已聯絡",
    is_active: true,
    updated_at: "2026-12-10T00:00:00Z",
  },
  {
    id: "person-2",
    full_name: "陳小美",
    region_id: "south",
    congregation: "二會所",
    current_stage: "穩定聚會",
    current_contact_status: "待回覆",
    is_active: true,
    updated_at: "2026-12-12T00:00:00Z",
  },
  {
    id: "person-3",
    full_name: "王小明",
    region_id: "north",
    congregation: "一會所",
    current_stage: "初次接觸",
    current_contact_status: "暫停聯絡",
    is_active: false,
    updated_at: "2026-12-11T00:00:00Z",
  },
];

const assignments = [
  { person_id: "person-1", student_user_id: "student-1" },
  { person_id: "person-2", student_user_id: "student-2" },
];

function filterPeople(options = {}) {
  return filterAndSortPeople({
    people,
    regions,
    assignments,
    assigneeNames: { "student-1": "學員甲", "student-2": "學員乙" },
    ...options,
  });
}

describe("filterAndSortPeople", () => {
  it("filters by region and current stage", () => {
    expect(filterPeople({ regionId: "north", stage: "初次接觸" }).map((row) => row.id))
      .toEqual(["person-1"]);
  });

  it("filters by the responsible student and unassigned state", () => {
    expect(filterPeople({ assigneeId: "student-2" }).map((row) => row.id))
      .toEqual(["person-2"]);
    expect(filterPeople({ assigneeId: "unassigned", status: "all" }).map((row) => row.id))
      .toEqual(["person-3"]);
  });

  it("searches visible list fields, region names, and assigned student names", () => {
    expect(filterPeople({ search: "北區" }).map((row) => row.id)).toEqual(["person-1"]);
    expect(filterPeople({ search: "學員乙" }).map((row) => row.id)).toEqual(["person-2"]);
    expect(filterPeople({ search: "待回覆" }).map((row) => row.id)).toEqual(["person-2"]);
  });

  it("shows active records by default and supports manager status filters", () => {
    expect(filterPeople().map((row) => row.id)).toEqual(["person-1", "person-2"]);
    expect(filterPeople({ status: "inactive" }).map((row) => row.id)).toEqual(["person-3"]);
    expect(filterPeople({ status: "all" })).toHaveLength(3);
  });

  it("sorts by name, stage, or most recently updated", () => {
    expect(filterPeople({ sortBy: "updated" }).map((row) => row.id))
      .toEqual(["person-2", "person-1"]);
    expect(filterPeople({ sortBy: "name" }).map((row) => row.full_name))
      .toEqual(["林小安", "陳小美"]);
    expect(filterPeople({ sortBy: "stage" }).map((row) => row.id))
      .toEqual(["person-1", "person-2"]);
  });
});
