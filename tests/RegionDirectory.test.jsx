import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RegionDirectory from "../src/RegionDirectory";

const regions = [
    { id: "test-a12", name: "測試北區 A", is_active: true },
    { id: "test-b25", name: "測試北區 B", is_active: false },
    { id: "test-c26", name: "測試南區", is_active: true },
];

describe("地區清單", () => {
    it("組合名稱搜尋和停用篩選，並可一鍵還原", () => {
        render(<RegionDirectory regions={regions} />);
        fireEvent.change(screen.getByLabelText("搜尋地區"), { target: { value: " 北區 " } });
        fireEvent.change(screen.getByLabelText("地區狀態"), { target: { value: "inactive" } });
        expect(screen.getByRole("heading", { name: "測試北區 B" })).toBeTruthy();
        expect(screen.queryByRole("heading", { name: "測試北區 A" })).toBeNull();
        expect(screen.getByRole("status").textContent).toContain("顯示 1 / 3 個地區");
        fireEvent.click(screen.getByRole("button", { name: "清除地區篩選" }));
        expect(screen.getAllByRole("heading")).toHaveLength(3);
    });

    it("識別碼搜尋支援全形和大小寫，區分沒有結果", () => {
        render(<RegionDirectory regions={regions} />);
        fireEvent.change(screen.getByLabelText("搜尋地區"), { target: { value: "ＴＥＳＴ－Ｃ" } });
        expect(screen.getAllByRole("heading")).toHaveLength(1);
        expect(screen.getByRole("heading", { name: "測試南區" })).toBeTruthy();
        fireEvent.change(screen.getByLabelText("搜尋地區"), { target: { value: "查無地區" } });
        expect(screen.getByText("找不到符合條件的地區。")).toBeTruthy();
    });

    it("區分載入中和沒有可見地區", () => {
        const { rerender } = render(<RegionDirectory regions={[]} refreshing />);
        expect(screen.getByRole("status").textContent).toContain("正在載入地區");
        rerender(<RegionDirectory regions={[]} refreshing={false} />);
        expect(screen.getByText("目前沒有可見的地區。")).toBeTruthy();
    });
});
