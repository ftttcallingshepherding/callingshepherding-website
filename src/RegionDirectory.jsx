import { useId, useState } from "react";

const normalize = (value) => String(value ?? "").normalize("NFKC").trim().toLowerCase();

export default function RegionDirectory({ regions, refreshing }) {
    const searchId = useId();
    const statusId = useId();
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("all");
    const term = normalize(query);
    const filtered = regions.filter((region) =>
        (status === "all" || region.is_active === (status === "active")) &&
        (normalize(region.name).includes(term) || normalize(region.id).includes(term))
    );

    function reset() {
        setQuery("");
        setStatus("all");
    }

    return (
        <section aria-label="地區清單" aria-busy={refreshing}>
            <div className="region-toolbar">
                <label htmlFor={searchId}>
                    搜尋地區
                    <input id={searchId} type="search" value={query}
                        placeholder="輸入地區名稱或識別碼"
                        onChange={(event) => setQuery(event.target.value)} />
                </label>
                <label htmlFor={statusId}>
                    地區狀態
                    <select id={statusId} value={status} onChange={(event) => setStatus(event.target.value)}>
                        <option value="all">全部</option>
                        <option value="active">啟用中</option>
                        <option value="inactive">已停用</option>
                    </select>
                </label>
                {(query !== "" || status !== "all") && (
                    <button type="button" className="small-action" onClick={reset}>清除地區篩選</button>
                )}
            </div>

            {refreshing && regions.length === 0 ? (
                <p className="empty" role="status">正在載入地區…</p>
            ) : (
                <>
                    <p className="footnote" role="status">顯示 {filtered.length} / {regions.length} 個地區</p>
                    {filtered.length === 0 ? (
                        <p className="empty">
                            {regions.length === 0 ? "目前沒有可見的地區。" : "找不到符合條件的地區。"}
                        </p>
                    ) : (
                        <div className="region-list">
                            {filtered.map((region) => (
                                <section className="panel region" key={region.id}>
                                    <b aria-hidden="true">⌖</b>
                                    <div>
                                        <h2>{region.name}</h2>
                                        <small>{region.id}</small>
                                    </div>
                                    <i className={region.is_active ? "tag-on" : "tag-off"}>
                                        {region.is_active ? "啟用中" : "已停用"}
                                    </i>
                                </section>
                            ))}
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
