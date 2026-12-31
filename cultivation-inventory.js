(() => {
  const catalog = window.MoyuItems;
  const gear = window.MoyuGear;
  const gifts = window.MoyuGifts;
  const slots = [
    ["weapon", "武器", "M5 27L12 20M5 17L15 27M10 17L23 4L29 3L28 9L15 22M14 18L24 8"],
    ["robe", "衣袍", "M11 4L3 9L5 17L9 15L7 28H25L23 15L27 17L29 9L21 4M11 4L17 13M21 4L12 17M10 17H22M11 20H22M14 20L12 28"],
    ["boots", "靴履", "M7 4H21L19 17L27 21Q30 23 28 27H5L7 14ZM7 9H20M6 23H28M14 16L19 18"],
    ["crown", "头冠", "M6 22L3 10L11 15L16 4L21 15L29 10L26 22ZM6 22V26H26V22M16 13L18 16L16 19L14 16Z"],
    ["pendant", "玉佩", "M10 3L16 9L22 3M16 9L25 17L16 25L7 17ZM16 14L19 17L16 20L13 17ZM16 25V30"],
    ["relic", "法宝", "M16 3L27 13L16 28L5 13ZM5 13H27M16 3L12 13L16 28L20 13Z"]
  ];
  const names = Object.fromEntries(catalog.ranges.filter(r => r.equipment).map(r => [r.type, r.label]));
  const size = 35;
  // 存档只保存物品引用和实例数据。旧记录按原名称展示，不按同名猜测 ID。
  function info(item) {
    if (!Object.hasOwn(item, "itemId")) return item;
    return catalog.get(item.itemId) || { name: "未知物品", description: "配置暂缺，原记录已保留" };
  }

  function add(inventory, itemId, quantity = 1, quality) {
    const def = catalog.get(itemId);
    if (!def) throw new RangeError("未登记的物品 ID " + itemId);
    if (quality !== undefined && (!Number.isInteger(def.tier) || !gear.qualities.some(q => q[0] === quality)))
      throw new RangeError("装备品质无效");
    if (!Number.isSafeInteger(quantity) || quantity < 1 || Math.ceil(quantity / def.maxStack) > 10000)
      throw new RangeError("数量应为正整数，每批最多 10000 组");
    if (def.maxStack > 1) {
      for (const stack of inventory.bag) {
        if (stack.itemId !== itemId || Object.keys(stack).some(k => k !== "itemId" && k !== "quantity")) continue;
        const count = stack.quantity ?? 1;
        if (!Number.isSafeInteger(count) || count < 1 || count >= def.maxStack) continue;
        const amount = Math.min(quantity, def.maxStack - count);
        stack.quantity = count + amount;
        quantity -= amount;
        if (!quantity) return;
      }
    }
    while (quantity > 0) {
      const amount = Math.min(quantity, def.maxStack);
      const item = { itemId, quantity: amount };
      if (Number.isInteger(def.tier)) item.quality = quality ?? def.quality;
      inventory.bag.push(item);
      quantity -= amount;
    }
  }

  function normalize(raw) {
    const bag = [], worn = {};
    const valid = item => item && (Number.isSafeInteger(item.itemId) ||
      (!Object.hasOwn(item, "itemId") && typeof item.name === "string" && item.name.trim()));
    for (const item of Array.isArray(raw?.bag) ? raw.bag : []) {
      if (valid(item)) bag.push({ ...item });
    }
    for (const [key, item] of Object.entries(raw?.worn || {})) {
      if (!valid(item)) continue;
      if (Object.hasOwn(names, key) && info(item).slot === key && (item.quantity ?? 1) === 1) worn[key] = { ...item };
      else bag.push({ ...item });
    }
    const issued = new Set(Array.isArray(raw?.issuedGifts) ? raw.issuedGifts.filter(Number.isSafeInteger) : []);
    for (const item of bag) if (gifts.isGift(item)) issued.add(item.itemId);
    return { bag, worn, issuedGifts: [...issued] };
  }

  function mount(root, commit) {
    const get = selector => root.querySelector(selector);
    const grid = get(".bag-grid");
    const tools = get(".bag-tools");
    for (const [key, label] of slots) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.kind = "gear";
      button.dataset.slot = key;
      button.textContent = label;
      tools.insertBefore(button, get('[data-kind="item"]'));
    }
    const filters = tools.querySelectorAll("[data-kind]");
    let data, kind, slot, selected, page, connected, pending, message, level;
    const isGear = item => Object.hasOwn(names, info(item).slot);
    const describe = item => {
      const def = info(item);
      if (gifts.isGift(item)) return def.name + " · " + (gifts.contents(item) || "奖励配置暂缺，礼包已保留");
      const g = gear.detail(item);
      if (g) return [def.name, g.quality, g.set.rank, g.set.name + "套装",
        gear.label(g.key, g.value), "需 " + def.minLevel + " 级"].join(" · ");
      return [def.name, def.typeName, def.quality,
        def.minLevel > 1 && "需 " + def.minLevel + " 级", def.description].filter(Boolean).join(" · ");
    };

    function imageFor(def) {
      const icon = document.createElement("img");
      icon.alt = def.name;
      icon.onerror = () => icon.replaceWith(def.name);
      icon.src = def.icon;
      return icon;
    }
    const guide = document.getElementById("kit-guide");
    document.getElementById("kit-odds").textContent = "品质与主属性倍率　" +
      gear.qualities.map(([q, mult]) => q + " ×" + mult).join(" · ");
    gear.sets.forEach((set, tier) => {
      const group = document.createElement("section");
      const title = document.createElement("strong");
      title.textContent = set.name + " · " + set.rank + "　" + (tier * 10 + 1) + " 级";
      const effect = document.createElement("p");
      effect.textContent = set.title + " · " + gear.label(...set.effects[2].slice(1));
      group.append(title, effect);
      for (const def of catalog.list().filter(d => d.tier === tier)) {
        const row = document.createElement("div");
        row.append(imageFor(def), def.name, "　", gear.label(...Object.entries(def.bonuses)[0]));
        group.append(row);
      }
      guide.append(group);
    });

    function renderBonuses(worn) {
      const { totals, counts } = gear.summary(worn, level);
      const panel = get("#kit-bonus");
      panel.replaceChildren();
      function line(text, muted = false) {
        const p = document.createElement("div");
        p.textContent = text;
        if (muted) p.className = "kit-future";
        panel.append(p);
      }
      const stats = keys => keys.filter(k => totals[k]).map(k => gear.label(k, totals[k])).join(" · ");
      line(stats(["speed","offline","trial","protection"]) || "暂无修炼或渡劫加成");
      const future = stats(["attack","defense","travel","shorten","luck","yield"]);
      if (future) line("待开放 · " + future, true);
      counts.forEach((count, i) => {
        if (!count) return;
        const set = gear.sets[i];
        const effects = set.effects.filter(([n]) => count >= n)
          .map(([n,key,value]) => (n === 6 ? set.title + " " : "") + gear.label(key,value));
        line(set.name + " " + count + "/6　" + (effects.join(" · ") || "再穿一件激活修炼加成"));
      });
    }

    get("#bag-open").onclick = () => {
      const contents = gifts.contents(selected);
      if (!contents || !data.bag.includes(selected)) return;
      update(() => gifts.open(data, selected), "获得 " + contents);
    };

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

    filters.forEach(b => b.onclick = () => browse(b.dataset.kind, b.dataset.slot));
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
      if (i < 0 || !isGear(selected) || info(selected).minLevel > level || (selected.quantity ?? 1) !== 1) return;
      const key = info(selected).slot;
      const old = data.worn[key];
      update(() => {
        if (old) data.bag[i] = old;
        else data.bag.splice(i, 1);
        data.worn[key] = selected;
      }, "已穿戴" + info(selected).name + (old ? "，原装备已放回仓库" : ""));
    };
    get("#kit-remove").onclick = () => {
      const item = data.worn[slot];
      if (!item) return;
      update(() => {
        delete data.worn[slot];
        data.bag.unshift(item);
        page = 0;
      }, info(item).name + "已放回仓库");
    };
    get("#bag-sort").onclick = () => {
      const rank = item => isGear(item) ? slots.findIndex(([key]) => info(item).slot === key) : slots.length;
      update(() => {
        data.bag.sort((a, b) => rank(a) - rank(b) || info(a).name.localeCompare(info(b).name, "zh-CN"));
        page = 0;
      }, "已按装备部位和名称整理");
    };

    function draw() {
      const { bag, worn } = data;
      const locked = !connected || pending;
      renderBonuses(worn);
      const list = bag.filter(item => {
        if (slot) return info(item).slot === slot;
        if (kind === "all") return true;
        if (kind === "manual") return info(item).type === "manual";
        return !isGear(item) && info(item).type !== "manual";
      });
      const pages = Math.max(1, Math.ceil(list.length / size));
      page = Math.min(page, pages - 1);
      get("#kit-count").textContent = "已穿戴 " + Object.keys(worn).length + " / 6";
      get("#bag-count").textContent = "已用 " + bag.length + " 格";
      gearButtons.forEach((button, i) => {
        const [key, label] = slots[i];
        button.setAttribute("aria-pressed", String(slot === key));
        button.classList.toggle("filled", !!worn[key]);
        const icon = button.querySelector("img");
        const part = gear.detail(worn[key]);
        button.dataset.quality = part?.quality || "";
        button.querySelector("svg").style.display = part ? "none" : "";
        if (!part) icon?.remove();
        else if (!icon) button.insertBefore(imageFor(part.def), button.lastElementChild);
        else if (icon.getAttribute("src") !== part.def.icon) {
          icon.alt = part.def.name;
          icon.src = part.def.icon;
        }
        button.lastElementChild.textContent = worn[key] ? info(worn[key]).name : label;
        button.title = label + " · " + (worn[key] ? describe(worn[key]) : "未穿戴");
        button.setAttribute("aria-label", button.title);
      });
      get("#kit-info").textContent = !slot ? "选择装备位，查看仓库中可穿戴的装备" :
        names[slot] + " · " + (worn[slot] ? describe(worn[slot]) : "未穿戴");
      get("#kit-remove").hidden = !worn[slot];
      get("#kit-remove").disabled = locked;
      get("#bag-sort").disabled = locked || bag.length < 2;
      filters.forEach(b => b.setAttribute("aria-pressed",
        String(b.dataset.kind === kind && (b.dataset.slot || "") === slot)));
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
          const def = info(item);
          const part = gear.detail(item);
          cell.dataset.quality = part?.quality || "";
          cell.textContent = def.name;
          if (catalog.get(item.itemId)?.icon) {
            cell.replaceChildren(imageFor(def));
          }
          const tag = document.createElement("small");
          tag.textContent = part ? part.set.name : isGear(item) ? names[def.slot] :
            gifts.isGift(item) || def.type === "manual" ? def.name : "×" + (item.quantity || 1);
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
        kind === "all" ? "仓库空空，尚未收纳物品" : kind === "manual" ? "暂无功法" : "暂无物品");
      const open = get("#bag-open");
      open.hidden = !gifts.isGift(selected);
      open.disabled = locked || !gifts.contents(selected);
      const equip = get("#bag-equip");
      equip.hidden = !selected || !isGear(selected);
      const limited = selected && info(selected).minLevel > level;
      equip.disabled = locked || limited || (selected?.quantity ?? 1) !== 1;
      equip.textContent = limited ? "等级不足" : selected && worn[info(selected).slot] ? "替换" : "穿戴";
    }

    return {
      refresh(next, realm, online, busy, currentLevel) {
        get("#kit-realm").textContent = realm;
        const changed = connected !== online || pending !== busy || level !== currentLevel;
        level = currentLevel;
        connected = online;
        pending = busy;
        if (data !== next) {
          data = next;
          browse("all");
        } else if (changed) draw();
      }
    };
  }
  window.MoyuInventory = { normalize, add, mount };
})();

