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
