import React from "react";

type Props = {
  items: any[];
  onDownload: (item: any) => void;
};

export function ResultTable({ items, onDownload }: Props) {
  return (
    <table width="100%" border={1} cellPadding={6}>
      <thead>
        <tr>
          <th>Song</th>
          <th>Singers</th>
          <th>Source</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.item_id}>
            <td>{item.song_name}</td>
            <td>{item.singers}</td>
            <td>{item.source}</td>
            <td>
              <button onClick={() => onDownload(item)}>下载</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
