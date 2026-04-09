import React, { useState } from "react";

type Props = {
  onSearch: (keyword: string, sources: string[]) => void;
};

const ALL_SOURCES = [
  "QQMusicClient",
  "KuwoMusicClient",
  "MiguMusicClient",
  "QianqianMusicClient",
  "KugouMusicClient",
  "NeteaseMusicClient",
];

export function SearchForm({ onSearch }: Props) {
  const [keyword, setKeyword] = useState("");
  const [sources, setSources] = useState<string[]>(["NeteaseMusicClient"]);

  const toggleSource = (s: string) => {
    setSources((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const submit = () => {
    console.log("[drink-music][ui] search button clicked", { keyword, sources });
    if (!keyword.trim()) return alert("关键词不能为空");
    if (!sources.length) return alert("至少选择一个音源");
    onSearch(keyword, sources);
  };

  return (
    <div>
      <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="输入歌曲关键词" />
      <button onClick={submit}>搜索</button>
      <div>
        {ALL_SOURCES.map((s) => (
          <label key={s} style={{ marginRight: 12 }}>
            <input type="checkbox" checked={sources.includes(s)} onChange={() => toggleSource(s)} />
            {s}
          </label>
        ))}
      </div>
    </div>
  );
}
