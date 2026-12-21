export const PROGRESS_27S = Object.freeze([
    ["1", "已交到訓練中心"], ["2", "已交給長老"], ["3", "已跟長老交通"],
    ["4", "要報名未交通"], ["5", "有心願有為難（心願強）"], ["6", "有心願有為難（心願弱）"],
    ["7", "有心願 27F"], ["8", "有心願 28S"], ["9", "無心願參訓"], ["10", "其他期別"],
]);

export function progress27sBucket(stage) {
    const value = String(stage ?? "").normalize("NFKC").trim();
    if (!value) return "blank";
    const coded = /^27S\s*:\s*(10|[1-9])$/i.exec(value);
    if (coded) return coded[1];
    const display = /^(10|[1-9])\s*[.、]\s*(.+)$/.exec(value);
    if (!display) return "review";
    const expected = PROGRESS_27S.find(([code]) => code === display[1])[1];
    const compact = (text) => text.normalize("NFKC").replace(/\s/g, "");
    const label = compact(display[2]);
    const hasCurrentTerm = /\(27S\)/i.test(label);
    const normalized = label.replace(/\(27S\)/i, "").replace("27S心願", "心願");
    // Old 26F/27F workbook labels must not silently roll into the 27S report.
    if (normalized !== compact(expected)) return "review";
    if (Number(display[1]) <= 6 && !hasCurrentTerm && !label.includes("27S心願")) return "review";
    return display[1];
}

const makeGroup = (name) => ({
    name, total: 0, brothers: 0, sisters: 0, otherGender: 0, firstThree: 0,
    firstSix: 0, unassigned: 0, blank: 0, review: 0,
    byStage: Object.fromEntries(PROGRESS_27S.map(([code]) => [code, 0])),
});

export function summarizeProgress27s({ people, regions, assignments, gender = "all" }) {
    const regionNames = new Map(regions.map((region) => [region.id, region.name]));
    const staffed = new Set(assignments.filter((assignment) =>
        assignment.is_active !== false && assignment.student_user_id).map((assignment) => assignment.person_id));
    const total = makeGroup("全部地區");
    const groups = new Map();
    const seen = new Set();
    for (const person of people) {
        if (person.is_active !== true || !person.id || seen.has(person.id)) continue;
        seen.add(person.id);
        if (gender !== "all" && person.gender !== gender) continue;
        const area = regionNames.has(person.region_id) ? person.region_id : null;
        if (!groups.has(area)) groups.set(area, makeGroup(area === null ? "未歸屬地區" : regionNames.get(area)));
        const stage = progress27sBucket(person.current_stage);
        for (const row of [total, groups.get(area)]) {
            row.total += 1;
            if (person.gender === "弟兄") row.brothers += 1;
            else if (person.gender === "姊妹") row.sisters += 1;
            else row.otherGender += 1;
            if (!staffed.has(person.id)) row.unassigned += 1;
            if (stage === "review" || stage === "blank") row[stage] += 1;
            else {
                row.byStage[stage] += 1;
                if (Number(stage) <= 3) row.firstThree += 1;
                if (Number(stage) <= 6) row.firstSix += 1;
            }
        }
    }
    return { total, groups: [...groups.values()].sort((a,b) => a.name.localeCompare(b.name,"zh-TW")) };
}

// All requests use the same monotonic, unique order. Reject obvious concurrent
// changes or partial results rather than displaying incorrect totals.
export async function readVisiblePages(fetchPage, pageSize = 400) {
    const rows = [];
    const seen = new Set();
    let expected = null;
    for (let start = 0; start < 100_000; start += pageSize) {
        const { data, error, count } = await fetchPage(start, start + pageSize - 1);
        if (error || !Array.isArray(data)) return { data: null, error: error || new Error("讀取清單失敗。") };
        if (Number.isInteger(count)) {
            if (expected !== null && count !== expected) break;
            expected = count;
        }
        for (const row of data) {
            if (!row.id || seen.has(row.id)) return { data: null, error: new Error("清單讀取期間變更，請重新整理。") };
            seen.add(row.id);
            rows.push(row);
        }
        if (rows.length === expected || (expected === null && data.length < pageSize)) {
            return { data: rows, error: null };
        }
        if (data.length !== pageSize || (expected !== null && rows.length > expected)) break;
    }
    return { data: null, error: new Error("清單筆數不完整，請重新整理。") };
}
