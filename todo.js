(function () {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const priorities = { high: "高优先级", normal: "普通", low: "低优先级" };
  const rank = { high: 0, normal: 1, low: 2 };
  let sequence = 0;
  const newId = () => Date.now().toString(36) + "-" + (++sequence).toString(36) + "-" + Math.random().toString(36).slice(2, 9);
  const localDate = (date = new Date()) => [
    date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")
  ].join("-");

  function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
    const date = new Date(value + "T12:00:00");
    return Number.isFinite(date.getTime()) && localDate(date) === value ? value : "";
  }

  function normalize(raw) {
    if (!Array.isArray(raw)) return [];
    const ids = new Set();
    return raw.filter((item) => item && typeof item.title === "string" && item.title.trim()).map((item) => {
      let id = typeof item.id === "string" && item.id ? item.id : newId();
      while (ids.has(id)) id = newId();
      ids.add(id);
      return {
        id, title: item.title.trim().slice(0, 100), notes: String(item.notes || "").slice(0, 2000),
        priority: Object.prototype.hasOwnProperty.call(priorities, item.priority) ? item.priority : "normal",
        dueDate: validDate(item.dueDate), completed: item.completed === true,
        createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString(),
        completedAt: typeof item.completedAt === "string" ? item.completedAt : ""
      };
    });
  }

  function mount(api) {
    const form = byId("todo-form");
    const name = byId("todo-name");
    const notes = byId("todo-notes");
    const priority = byId("todo-priority");
    const due = byId("todo-due");
    const list = byId("todo-items");
    const message = byId("todo-message");
    const retry = byId("todo-retry");
    const filters = [...document.querySelectorAll("[data-todo-filter]")];
    let filter = "all", editing = "", lastRef, lastConnected, lastDay;
    let dirty = false, saving = false, failed = false;

    function resetEditor() {
      editing = "";
      form.reset();
      byId("todo-editor-title").textContent = "新增待办";
      byId("todo-submit").textContent = "添加待办";
      byId("todo-cancel").hidden = true;
      name.setCustomValidity("");
    }

    function edit(item) {
      editing = item.id;
      name.value = item.title;
      notes.value = item.notes;
      priority.value = item.priority;
      due.value = item.dueDate;
      byId("todo-editor-title").textContent = "编辑待办";
      byId("todo-submit").textContent = "保存修改";
      byId("todo-cancel").hidden = false;
      name.focus();
    }

    function element(tag, className, content) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (content !== undefined) node.textContent = content;
      return node;
    }

    function change(items) {
      api.setTodos(items);
      lastRef = items;
      dirty = true;
      render();
      void save();
    }

    async function save() {
      if (saving) return;
      saving = true;
      failed = false;
      retry.hidden = true;
      try {
        while (dirty) {
          dirty = false;
          message.textContent = "正在保存待办…";
          const result = await api.save();
          if (!result) throw new Error("存档未连接");
        }
        message.textContent = api.isManual() ? "已暂存本页，请导出 JSON 保存。" : "待办已保存到项目数据文件。";
      } catch (_) {
        dirty = true;
        failed = true;
        message.textContent = "保存失败，修改仍在本页。请重试保存。";
        retry.hidden = false;
      } finally {
        saving = false;
        byId("todo-fields").disabled = !api.isConnected() || failed;
        if (failed) render();
      }
    }

    function render() {
      const items = api.getTodos();
      const connected = api.isConnected();
      const today = localDate();
      const pending = items.filter((item) => !item.completed);
      byId("todo-pending-count").textContent = pending.length;
      byId("todo-today-count").textContent = pending.filter((item) => item.dueDate === today).length;
      byId("todo-overdue-count").textContent = pending.filter((item) => item.dueDate && item.dueDate < today).length;
      byId("todo-done-count").textContent = items.length - pending.length;
      byId("todo-fields").disabled = !connected || failed;
      byId("todo-connect").hidden = connected && !api.isManual();
      byId("todo-manual").hidden = connected;
      byId("todo-export").hidden = !api.isManual();
      filters.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.todoFilter === filter)));
      const query = byId("todo-search").value.trim().toLocaleLowerCase();
      const visible = items.filter((item) =>
        (filter === "all" || (filter === "done" ? item.completed : !item.completed)) &&
        (!query || (item.title + "\n" + item.notes).toLocaleLowerCase().includes(query))
      ).sort((a, b) => Number(a.completed) - Number(b.completed) ||
        (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31") ||
        rank[a.priority] - rank[b.priority] || a.createdAt.localeCompare(b.createdAt));
      list.replaceChildren();
      byId("todo-empty").hidden = visible.length > 0;
      byId("todo-empty").textContent = items.length ? "没有符合筛选条件的事项。" : "暂无待办事项，添加第一项吧。";
      visible.forEach((item) => {
        const row = element("li", "todo-item" + (item.completed ? " is-done" : ""));
        const checkbox = element("input", "todo-check");
        checkbox.type = "checkbox";
        checkbox.checked = item.completed;
        checkbox.disabled = !connected || failed;
        checkbox.setAttribute("aria-label", (item.completed ? "标记未完成 " : "完成 ") + item.title);
        checkbox.addEventListener("change", () => {
          change(api.getTodos().map((entry) => entry.id === item.id
            ? { ...entry, completed: checkbox.checked, completedAt: checkbox.checked ? new Date().toISOString() : "" } : entry));
        });
        const body = element("div", "todo-item-body");
        body.append(element("strong", "todo-item-title", item.title));
        const meta = element("div", "todo-meta");
        meta.append(element("span", "todo-priority is-" + item.priority, priorities[item.priority]));
        if (item.dueDate) {
          const overdue = !item.completed && item.dueDate < today;
          meta.append(element("span", overdue ? "todo-overdue" : "", (overdue ? "已逾期 · " : "截止 · ") + item.dueDate));
        }
        body.append(meta);
        if (item.notes) body.append(element("p", "todo-notes", item.notes));
        const actions = element("div", "todo-item-actions");
        const editButton = element("button", "", "编辑");
        const deleteButton = element("button", "todo-delete", "删除");
        editButton.type = deleteButton.type = "button";
        editButton.disabled = deleteButton.disabled = !connected || failed;
        editButton.addEventListener("click", () => edit(item));
        deleteButton.addEventListener("click", () => {
          if (!window.confirm("确定删除这条待办吗？")) return;
          if (editing === item.id) resetEditor();
          change(api.getTodos().filter((entry) => entry.id !== item.id));
        });
        actions.append(editButton, deleteButton);
        row.append(checkbox, body, actions);
        list.append(row);
      });
    }

    function refresh() {
      const ref = api.getTodos(), connected = api.isConnected(), day = localDate();
      if (ref !== lastRef || connected !== lastConnected || day !== lastDay) {
        if (ref !== lastRef) resetEditor();
        lastRef = ref;
        lastConnected = connected;
        lastDay = day;
        render();
        if (!dirty && !saving && !failed) {
          message.textContent = !connected ? "请先连接项目数据文件，或使用手动存档。"
            : api.isManual() ? "手动存档已开启，退出前请导出 JSON。" : "项目数据文件已连接。";
        }
      }
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!api.isConnected() || failed) return;
      const title = name.value.trim();
      if (!title) {
        name.setCustomValidity("请输入事项名称。");
        name.reportValidity();
        return;
      }
      const fields = { title, notes: notes.value.trim(), priority: priority.value, dueDate: validDate(due.value) };
      const items = api.getTodos();
      const adding = !editing;
      const next = editing ? items.map((item) => item.id === editing ? { ...item, ...fields } : item)
        : [...items, { id: newId(), ...fields, completed: false, createdAt: new Date().toISOString(), completedAt: "" }];
      if (adding) {
        filter = "all";
        byId("todo-search").value = "";
      }
      resetEditor();
      change(next);
      name.focus();
    });
    name.addEventListener("input", () => name.setCustomValidity(""));
    byId("todo-cancel").addEventListener("click", resetEditor);
    filters.forEach((button) => button.addEventListener("click", () => { filter = button.dataset.todoFilter; render(); }));
    byId("todo-search").addEventListener("input", render);
    byId("todo-connect").addEventListener("click", async () => { await api.connect(); refresh(); });
    byId("todo-manual").addEventListener("click", () => { api.startManual(); refresh(); });
    byId("todo-export").addEventListener("click", api.exportData);
    retry.addEventListener("click", () => { void save(); });
    window.addEventListener("beforeunload", (event) => {
      if (dirty || saving || failed) { event.preventDefault(); event.returnValue = ""; }
    });
    refresh();
    return { refresh, hasUnsaved: () => dirty || saving || failed };
  }

  window.MoyuTodo = { normalize, mount };
}());
