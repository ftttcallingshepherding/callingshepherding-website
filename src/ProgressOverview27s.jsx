import { useId, useState } from "react";
import { PROGRESS_27S, summarizeProgress27s } from "./progress27s";

const head = [
    ["total", "啟用人數"], ["brothers", "弟兄"], ["sisters", "姊妹"], ["otherGender", "未分類"],
    ["firstThree", "第 1–3 類"], ["firstSix", "第 1–6 類"], ["unassigned", "尚無學員"],
    ["blank", "無進程"], ["review", "階段待確認"],
];

export default function ProgressOverview27s({ people, regions, assignments, loading, unavailable }) {
    const filterId = useId();
    const [gender, setGender] = useState("all");
    if (loading) return <p role="status">正在載入跨區進程…</p>;
    if (unavailable) return <p className="error" role="alert">資料讀取失敗或筆數不完整，暫不顯示統計。請重新整理。</p>;
    const { total, groups } = summarizeProgress27s({ people, regions, assignments, gender });
    return (
        <section className="panel" aria-label="27S 跨區呼牧進程">
            <h2>27S 跨區呼牧進程</h2>
            <p className="hint">只統計目前有權讀取的啟用對象。未辨識的階段列為待確認，不猜測或併入其他類別。</p>
            <div className="region-toolbar">
                <label htmlFor={filterId}>名單類別
                    <select id={filterId} value={gender} onChange={(e) => setGender(e.target.value)}>
                        <option value="all">全部</option><option>弟兄</option><option>姊妹</option>
                    </select>
                </label>
            </div>
            {total.total === 0 && <p className="empty">沒有符合範圍的啟用對象。</p>}
            <div className="scroll" tabIndex={0} role="region" aria-label="可橫向捲動的跨區進程表">
                <table>
                    <caption>分區進程、缺少分配和待確認數</caption>
                    <thead><tr><th scope="col">地區</th>
                        {head.map(([key, label]) => <th key={key} scope="col">{label}</th>)}
                        {PROGRESS_27S.map(([code,label]) => <th key={code} scope="col">{code}. {label}</th>)}
                    </tr></thead>
                    <tbody>{[total, ...groups].map((row, index) => (
                        <tr key={index}><th scope="row">{row.name}</th>
                            {head.map(([key]) => <td key={key}>{row[key]}</td>)}
                            {PROGRESS_27S.map(([code]) => <td key={code}>{row.byStage[code]}</td>)}
                        </tr>
                    ))}</tbody>
                </table>
            </div>
        </section>
    );
}
