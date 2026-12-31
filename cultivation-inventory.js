(() => {
  // 仓库保存物品实例。装备带 slot，普通物品可带 quantity，名称和描述只按文本展示。
  const slots = [
    ["weapon", "武器", "M5 27L12 20M5 17L15 27M10 17L23 4L29 3L28 9L15 22M14 18L24 8"],
    ["robe", "衣袍", "M11 4L3 9L5 17L9 15L7 28H25L23 15L27 17L29 9L21 4M11 4L17 13M21 4L12 17M10 17H22M11 20H22M14 20L12 28"],
    ["boots", "靴履", "M7 4H21L19 17L27 21Q30 23 28 27H5L7 14ZM7 9H20M6 23H28M14 16L19 18"],
    ["crown", "头冠", "M6 22L3 10L11 15L16 4L21 15L29 10L26 22ZM6 22V26H26V22M16 13L18 16L16 19L14 16Z"],
    ["pendant", "玉佩", "M10 3L16 9L22 3M16 9L25 17L16 25L7 17ZM16 14L19 17L16 20L13 17ZM16 25V30"],
    ["relic", "法宝", "M16 3L27 13L16 28L5 13ZM5 13H27M16 3L12 13L16 28L20 13Z"]
  ];
  const names = Object.fromEntries(slots);
  const size = 35;
  function normalize(raw) {
    const bag = [], worn = {};
    const valid = item => item && typeof item.name === "string" && item.name.trim();
    for (const item of Array.isArray(raw?.bag) ? raw.bag : []) {
      if (valid(item)) bag.push({ ...item });
    }
    for (const [key, item] of Object.entries(raw?.worn || {})) {
      if (!valid(item)) continue;
      if (Object.hasOwn(names, key) && item.slot === key) worn[key] = { ...item };
      else bag.push({ ...item });
    }
    return { bag, worn };
  }

  function mount(root, commit) {
    const get = selector => root.querySelector(selector);
    const grid = get(".bag-grid");
    const filters = root.querySelectorAll("[data-kind]");
    let data, kind, slot, selected, page, connected, pending, message;
    const isGear = item => Object.hasOwn(names, item.slot);
    const describe = item => [item.name, item.description].filter(Boolean).join(" · ");

    function browse(category, target = "") {
      kind = category;
      slot = target;
      page = 0;
      selected = null;
      message = "";
      draw();
    }

    const gearButtons = slots.map(([key, label, path], index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "kit-slot";
      button.style.gridArea = (index % 3 + 1) + " / " + (index < 3 ? 1 : 3);
      button.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="' + path + '"/></svg><span></span>';
      button.onclick = () => slot === key ? browse("all") : browse("gear", key);
      get(".kit-portrait").append(button);
      return button;
    });

    filters.forEach(b => b.onclick = () => browse(b.dataset.kind));
    get("#bag-prev").onclick = () => changePage(-1);
    get("#bag-next").onclick = () => changePage(1);
    function changePage(step) {
      page += step;
      selected = null;
      message = "";
      draw();
    }

    function update(change, result) {
      if (!connected || pending) return;
      if (!commit(change)) return;
      selected = null;
      message = result;
      draw();
    }

    get("#bag-equip").onclick = () => {
      const i = data.bag.indexOf(selected);
      if (i < 0 || !isGear(selected)) return;
      const key = selected.slot;
      const old = data.worn[key];
      update(() => {
        if (old) data.bag[i] = old;
        else data.bag.splice(i, 1);
        data.worn[key] = selected;
        slot = key;
        kind = "gear";
        page = 0;
      }, "已穿戴" + selected.name + (old ? "，原装备已放回仓库" : ""));
    };
    get("#kit-remove").onclick = () => {
      const item = data.worn[slot];
      if (!item) return;
      update(() => {
        delete data.worn[slot];
        data.bag.unshift(item);
        page = 0;
      }, item.name + "已放回仓库");
    };
    get("#bag-sort").onclick = () => {
      const rank = item => isGear(item) ? slots.findIndex(([key]) => item.slot === key) : slots.length;
      update(() => {
        data.bag.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "zh-CN"));
        page = 0;
      }, "已按装备部位和名称整理");
    };

    function draw() {
      const { bag, worn } = data;
      const locked = !connected || pending;
      const list = bag.filter(item => slot ? item.slot === slot :
        kind === "all" || (kind === "gear") === isGear(item));
      const pages = Math.max(1, Math.ceil(list.length / size));
      page = Math.min(page, pages - 1);
      get("#kit-count").textContent = "已穿戴 " + Object.keys(worn).length + " / 6";
      get("#bag-count").textContent = "已用 " + bag.length + " 格";
      gearButtons.forEach((button, i) => {
        const [key, label] = slots[i];
        button.setAttribute("aria-pressed", String(slot === key));
        button.classList.toggle("filled", !!worn[key]);
        button.lastElementChild.textContent = worn[key]?.name || label;
        button.title = label + " · " + (worn[key]?.name || "未穿戴");
        button.setAttribute("aria-label", button.title);
      });
      get("#kit-info").textContent = !slot ? "选择装备位，查看仓库中可穿戴的装备" :
        names[slot] + " · " + (worn[slot] ? describe(worn[slot]) : "未穿戴");
      get("#kit-remove").hidden = !worn[slot];
      get("#kit-remove").disabled = locked;
      get("#bag-sort").disabled = locked || bag.length < 2;
      filters.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.kind === kind)));
      get("#bag-slot").textContent = slot ? "仅看" + names[slot] : "";
      get(".bag-pages").hidden = pages === 1;
      get("#bag-page").textContent = (page + 1) + " / " + pages;
      get("#bag-prev").disabled = page === 0;
      get("#bag-next").disabled = page === pages - 1;
      grid.replaceChildren();
      for (let i = 0; i < size; i++) {
        const item = list[page * size + i];
        const cell = document.createElement(item ? "button" : "span");
        if (item) {
          cell.type = "button";
          cell.title = describe(item);
          cell.textContent = item.name;
          const tag = document.createElement("small");
          tag.textContent = isGear(item) ? names[item.slot] : "×" + (item.quantity || 1);
          cell.append(tag);
          cell.setAttribute("aria-pressed", String(selected === item));
          cell.onclick = () => {
            selected = item;
            message = "";
            draw();
            grid.children[i].focus({ preventScroll: true });
          };
        }
        grid.append(cell);
      }
      get("#bag-info").textContent = message || (selected ? describe(selected) :
        list.length ? "选择物品查看详情" : slot ? "暂无可穿戴的" + names[slot] :
        kind === "all" ? "仓库空空，尚未收纳物品" : kind === "gear" ? "暂无装备" : "暂无物品");
      const equip = get("#bag-equip");
      equip.hidden = !selected || !isGear(selected);
      equip.disabled = locked;
      equip.textContent = selected && worn[selected.slot] ? "替换" : "穿戴";
    }

    return {
      refresh(next, realm, online, busy) {
        get("#kit-realm").textContent = realm;
        const changed = connected !== online || pending !== busy;
        connected = online;
        pending = busy;
        if (data !== next) {
          data = next;
          browse("all");
        } else if (changed) draw();
      }
    };
  }
  window.MoyuInventory = { normalize, mount };
})();

