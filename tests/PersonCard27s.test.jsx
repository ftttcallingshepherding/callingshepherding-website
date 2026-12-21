import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import PersonCard27s, { taipeiWeekStart } from "../src/PersonCard27s";

it("starts the week on Monday in Taiwan, not in the browser's UTC day", () => {
    expect(taipeiWeekStart(new Date("2026-12-20T16:05:00Z"))).toBe("2026-12-21");
    expect(taipeiWeekStart(new Date("2026-12-20T15:59:00Z"))).toBe("2026-12-14");
});

it("shows this week's entries and pending mappings without revealing contact data", () => {
    render(<PersonCard27s person={{ full_name:"合成對象", responsible_elder_contacted:false }}
        region="測試區" errors={{}} actorLabel={(id)=>id} week="2026-12-21"
        assignments={[
            {student_user_id:"配搭測試員",is_active:true,assignment_type:"support"},
            {student_user_id:"歷史測試員",is_active:false,assignment_type:"primary"},
        ]}
        weekly={[
            {week_start_date:"2026-12-14",notes:"上週測試"},
            {week_start_date:"2026-12-21",notes:"本週測試"},
        ]}
        invitations={[{event_type:"呼召聚會",invitation_status:"邀約中"}]} />);
    expect(screen.getByText("配搭測試員")).toBeTruthy();
    expect(screen.queryByText("歷史測試員")).toBeNull();
    expect(screen.getByText("本週測試")).toBeTruthy();
    expect(screen.queryByText("上週測試")).toBeNull();
    expect(screen.getByText("邀約中")).toBeTruthy();
    expect(screen.getAllByText("待接資料").length).toBeGreaterThan(4);
    expect(screen.getAllByText("請查看「私人資料」分頁")).toHaveLength(2);
    expect(screen.getByText("否",{exact:true})).toBeTruthy();
});
