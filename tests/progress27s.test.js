import { describe, expect, it } from "vitest";
import { progress27sBucket, readVisiblePages, summarizeProgress27s } from "../src/progress27s";

describe("27S stage totals", () => {
    it("separates this term, other terms, blank, and unreviewed stage values", () => {
        expect(progress27sBucket("２７Ｓ：１")).toBe("1");
        expect(progress27sBucket("1. 已交到訓練中心(27S)")).toBe("1");
        expect(progress27sBucket("5. 有心願有為難(27S心願強)")).toBe("5");
        expect(progress27sBucket("7. 有心願27F")).toBe("7");
        expect(progress27sBucket("1. 已交到訓練中心(26F)")).toBe("review");
        expect(progress27sBucket("待確認")).toBe("review");
        expect(progress27sBucket(" ")).toBe("blank");
    });

    it("counts each active person once, separates gender, and does not count ended assignments", () => {
        const data = {
            people:[
                { id:"a", gender:"姊妹", region_id:"north", current_stage:"27S:1", is_active:true },
                { id:"a", gender:"姊妹", region_id:"north", current_stage:"27S:1", is_active:true },
                { id:"b", gender:"弟兄", current_stage:"未確認", is_active:true },
                { id:"c", gender:"姊妹", region_id:"north", current_stage:"27S:4", is_active:false },
                { id:"d", gender:null, region_id:"north", current_stage:"", is_active:true },
            ],
            regions:[{id:"north", name:"示範北區"}],
            assignments:[
                { person_id:"a", student_user_id:"s1" }, { person_id:"a", student_user_id:"s2" },
                { person_id:"b", student_user_id:"s3", is_active:false },
            ],
        };
        const all = summarizeProgress27s(data);
        expect(all.total).toMatchObject({ total:3, firstThree:1, firstSix:1, unassigned:2, blank:1, review:1, otherGender:1 });
        expect(all.groups.find((r)=>r.name==="未歸屬地區").total).toBe(1);
        expect(summarizeProgress27s({ ...data, gender:"姊妹" }).total.total).toBe(1);
    });
});

describe("27S range loading", () => {
    it("loads all 1,366 rows rather than stopping at the server's default cap", async () => {
        const fixture = Array.from({ length:1366 }, (_,i)=>({id:String(i)}));
        const result = await readVisiblePages(async (start, end) => ({
            count:fixture.length, data:fixture.slice(start, end+1), error:null,
        }));
        expect(result.error).toBeNull();
        expect(result.data).toHaveLength(1366);
    });

    it("rejects changing counts and duplicate or short pages", async () => {
        const cases = [
            [async (start)=>({count:start ? 4 : 3, data:[{id:String(start)}]}), 1],
            [async ()=>({count:3,data:[{id:"x"}]}), 1],
            [async ()=>({count:3,data:[{id:"x"}]}), 2],
        ];
        for (const [page, size] of cases) expect((await readVisiblePages(page,size)).error).toBeTruthy();
    });
});
