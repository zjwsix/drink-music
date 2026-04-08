(function () {
  const invoke = window.__TAURI__.tauri.invoke;
  const listen = window.__TAURI__.event.listen;

  const elKeyword = document.getElementById("keyword");
  const elSearch = document.getElementById("btn-search");
  const elMsg = document.getElementById("search-msg");
  const elResults = document.getElementById("results");
  const elTasks = document.getElementById("tasks");

  const tasks = new Map();

  function renderTasks() {
    const html = [];
    for (const [id, t] of tasks.entries()) {
      html.push(`<div><b>${id}</b> ${t.status} ${t.percent == null ? "-" : t.percent + "%"} ${t.message || ""}</div>`);
    }
    elTasks.innerHTML = html.join("");
  }

  function selectedSources() {
    return Array.from(document.querySelectorAll("input[name='source']:checked")).map((x) => x.value);
  }

  async function search() {
    const keyword = elKeyword.value.trim();
    const sources = selectedSources();
    if (!keyword) {
      elMsg.className = "err";
      elMsg.textContent = "关键词不能为空";
      return;
    }
    if (!sources.length) {
      elMsg.className = "err";
      elMsg.textContent = "至少选择一个音源";
      return;
    }

    elMsg.className = "";
    elMsg.textContent = "搜索中...";
    try {
      const resp = await invoke("search_music", { req: { keyword, sources, timeout_sec: 20, limit_per_source: 10 } });
      const items = (resp && resp.data && resp.data.items) || [];
      elResults.innerHTML = items
        .map(
          (x) =>
            `<tr><td>${x.song_name || ""}</td><td>${x.singers || ""}</td><td>${x.source || ""}</td><td><button data-id='${x.item_id}'>下载</button></td></tr>`
        )
        .join("");

      const byId = new Map(items.map((x) => [x.item_id, x]));
      Array.from(elResults.querySelectorAll("button[data-id]")).forEach((btn) => {
        btn.addEventListener("click", async () => {
          const item = byId.get(btn.getAttribute("data-id"));
          const taskId = `task_${Date.now()}`;
          tasks.set(taskId, { status: "Pending", percent: 0, message: "" });
          renderTasks();
          await invoke("start_download", {
            req: {
              task_id: taskId,
              item,
              timeout_connect_sec: 10,
              timeout_read_sec: 30,
              overwrite: false,
              verify_tls: true,
            },
          });
        });
      });

      elMsg.className = "ok";
      elMsg.textContent = `完成，${items.length} 条`;
    } catch (e) {
      elMsg.className = "err";
      elMsg.textContent = String(e);
    }
  }

  listen("download_event", (e) => {
    const ev = e.payload || {};
    const id = ev.task_id;
    if (!id) return;
    const t = tasks.get(id) || { status: "Pending", percent: 0, message: "" };
    if (ev.event === "download_started") t.status = "Running";
    if (ev.event === "download_progress") {
      t.status = "Running";
      t.percent = ev.percent == null ? null : ev.percent;
    }
    if (ev.event === "download_done") {
      t.status = "Success";
      t.percent = 100;
      t.message = ev.file_path || "";
    }
    if (ev.event === "download_error") {
      t.status = "Failed";
      t.message = ev.message || ev.code || "download_error";
    }
    tasks.set(id, t);
    renderTasks();
  });

  elSearch.addEventListener("click", search);
})();
