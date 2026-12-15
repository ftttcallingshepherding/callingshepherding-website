import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ShepherdingWorkspace from "../src/ShepherdingWorkspace";

vi.mock("../src/supabase", () => {
  const createQuery = () => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      then: (resolve, reject) =>
        Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return query;
  };

  return {
    supabase: {
      from: () => createQuery(),
      rpc: async () => ({ data: [], error: null }),
    },
  };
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
