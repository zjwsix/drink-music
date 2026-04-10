import React, { useState } from "react";

type Props = {
  onSearch: (keyword: string, sources: string[]) => void;
  loading?: boolean;
};

const ALL_SOURCES = [
  "QQMusicClient",
  "KuwoMusicClient",
  "MiguMusicClient",
  "QianqianMusicClient",
  "KugouMusicClient",
  "NeteaseMusicClient",
];

export function SearchForm({ onSearch, loading = false }: Props) {
  const [keyword, setKeyword] = useState("");
  const [sources, setSources] = useState<string[]>(["NeteaseMusicClient"]);

  const toggleSource = (s: string) => {
    setSources((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const submit = () => {
    if (loading) return;
    console.log("[drink-music][ui] search button clicked", { keyword, sources });
    if (!keyword.trim()) return alert("关键词不能为空");
    if (!sources.length) return alert("至少选择一个音源");
    onSearch(keyword, sources);
  };

  return (
    <div>
      <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="输入歌曲关键词" disabled={loading} />
      <button onClick={submit} disabled={loading}>
        {loading ? "搜索中..." : "搜索"}
      </button>
      {loading ? <span style={{ marginLeft: 8, color: "#555" }}>正在搜索，请稍候</span> : null}
      <div>
        {ALL_SOURCES.map((s) => (
          <label key={s} style={{ marginRight: 12 }}>
            <input type="checkbox" checked={sources.includes(s)} onChange={() => toggleSource(s)} disabled={loading} />
            {s}
          </label>
        ))}
      </div>
    </div>
  );
}
