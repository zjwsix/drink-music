import React from "react";

type Props = {
  items: any[];
  onDownload: (item: any) => void;
  disableDownload?: boolean;
};

export function ResultTable({ items, onDownload, disableDownload = false }: Props) {
  const columns = [
    { key: "source", title: "source" },
    { key: "song_name", title: "song_name" },
    { key: "singers", title: "singers" },
    { key: "album", title: "album" },
    { key: "duration", title: "duration" },
    { key: "file_size", title: "file_size" },
    { key: "ext", title: "ext" },
  ];

  return (
    <div style={{ overflowX: "auto" }}>
      <table width="100%" border={1} cellPadding={6} style={{ minWidth: 1400, tableLayout: "fixed" }}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key}>{col.title}</th>
            ))}
            <th>action</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.item_id ?? `${item.source}-${item.song_name}-${item.download_url}`}>
              {columns.map((col) => {
                const value = item?.[col.key];
                const text = value === null || value === undefined || value === "" ? "-" : String(value);
                return (
                  <td
                    key={col.key}
                    title={text}
                    style={{
                      maxWidth: col.key === "download_url" || col.key === "work_dir" ? 320 : 180,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {text}
                  </td>
                );
              })}
              <td>
                <button onClick={() => onDownload(item)} disabled={disableDownload}>
                  {disableDownload ? "请稍候..." : "下载"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
