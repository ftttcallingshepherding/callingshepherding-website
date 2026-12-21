import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import App from "../src/App";

vi.mock("../src/supabase", () => {
    const admin = { id: "synthetic-admin", display_name: "測試管理員", role: "admin", is_active: true };
    return {
        supabase: {
            auth: {
                getSession: async () => ({ data: { session: { user: { id: admin.id } } } }),
                onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            },
            from: (table) => ({
                select: () => ({
                    eq: () => ({ maybeSingle: async () => ({ data: admin }) }),
                    order: async () => ({
                        data: table === "regions"
                            ? [
                                { id: "a", name: "測試啟用地區", is_active: true },
                                { id: "b", name: "測試停用地區", is_active: false },
                            ]
                            : [admin],
                    }),
                }),
            }),
        },
    };
});

it("管理員從側欄進入地區管理後可篩出停用地區", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: /地區管理/ }));
    expect(await screen.findByRole("heading", { name: "測試啟用地區" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("地區狀態"), { target: { value: "inactive" } });
    expect(screen.getByRole("heading", { name: "測試停用地區" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "測試啟用地區" })).toBeNull();
});
