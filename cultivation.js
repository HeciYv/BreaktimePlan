(() => {
  // 每行依次为境界、每分钟修为、总修为、渡劫成功率、天雷数、天劫名。
  const realms = [
    ["炼气", 10, 600, 100, 1, "引灵劫"],
    ["筑基", 30, 7200, 95, 3, "三才劫"],
    ["金丹", 80, 57600, 90, 5, "五行劫"],
    ["元婴", 200, 288000, 80, 6, "六灵劫"],
    ["化神", 500, 2160000, 70, 9, "九霄劫"],
    ["炼虚", 1200, 8640000, 60, 18, "十八重雷劫"],
    ["合体", 3000, 43200000, 50, 27, "三九天劫"],
    ["大乘", 8000, 230400000, 40, 54, "六九天劫"],
    ["渡劫", 20000, 864000000]
  ];
  const UNIT = 60000; // 用修为 × 60000 保存整数，按毫秒结算小数部分。
  const OFFLINE = 8 * 3600000;
  const create = () => ({ level: 1, units: 0, lastAt: 0, failures: 0, events: [],
    inventory: window.MoyuInventory.normalize() });
  const format = value => value.toLocaleString("zh-CN");
  const name = level => realms[Math.floor((level - 1) / 10)][0] + "期 · " +
    (level % 10 ? "一二三四五六七八九"[level % 10 - 1] + "层" : "大圆满");

  function info(s) {
    const index = Math.floor((s.level - 1) / 10);
    const [, baseRate, total, base, bolts, trial] = realms[index];
    const { totals } = window.MoyuGear.summary(s.inventory.worn, s.level);
    const rate = Math.round(baseRate * (100 + totals.speed) * 100) / 10000;
    const lossPercent = 20 * (100 - totals.protection) / 100;
    const cost = total * UNIT / (index === 8 ? 9 : 10);
    const max = s.level === 90;
    const major = !max && s.level % 10 === 0;
    const cap = cost * (Math.min(90, index * 10 + 11) - s.level);
    return { rate, cost, cap, max, major, ready: !max && s.units >= cost,
      chance: Math.min(100, (base || 0) + s.failures * 10 + totals.trial), bolts, trial,
      offline: totals.offline, lossPercent, loss: cost * lossPercent / 100 };
  }

  function normalize(raw) {
    const s = create();
    s.inventory = window.MoyuInventory.normalize(raw?.inventory);
    if (!Number.isSafeInteger(raw?.lastAt) || raw.lastAt <= 0) return s;
    s.lastAt = Math.min(raw.lastAt, Date.now());
    if (Number.isInteger(raw.level) && raw.level >= 1 && raw.level <= 90) s.level = raw.level;
    const { cap, major } = info(s);
    if (Number.isSafeInteger(raw.units)) s.units = Math.max(0, Math.min(cap, raw.units));
    if (major && Number.isInteger(raw.failures)) s.failures = Math.max(0, Math.min(10, raw.failures));
    if (Array.isArray(raw.events)) s.events = raw.events.filter(e => typeof e === "string").slice(0, 3);
    return s;
  }

  function record(s, text) {
    s.events = [text, ...s.events].slice(0, 3);
  }

  function settle(s, now, offline = false) {
    if (!s.lastAt || now <= s.lastAt || s.level === 90) return 0;
    const details = info(s);
    const factor = offline ? 1 + details.offline / 100 : 1;
    const gain = Math.min(details.cap - s.units, Math.round(Math.min(OFFLINE, now - s.lastAt) * details.rate * factor));
    s.lastAt = now;
    s.units += gain;
    return gain;
  }

  function advance(s, storm, random = Math.random) {
    const { ready, major, chance, cost, trial, loss } = info(s);
    if (!s.lastAt || !ready || major !== storm) return false;
    if (major && random() * 100 >= chance) {
      s.units -= loss;
      s.failures++;
      record(s, trial + "失败，损失 " + format(loss / UNIT) + " 修为。下次成功率 " + info(s).chance + "%。");
    } else {
      s.units -= cost;
      s.level++;
      window.MoyuGifts.deliver(s);
      s.failures = 0;
      record(s, (major ? trial + "成功，晋升" : "突破至") + name(s.level) + "。");
    }
    return true;
  }

  function duration(ms) {
    const sec = Math.ceil(ms / 1000);
    return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
      .map(n => String(n).padStart(2, "0")).join(":");
  }
  function mount(api) {
    const page = document.getElementById("page-cultivation");
    const find = selector => page.querySelector(selector);
    const land = find(".dao-land");
    const action = find(".dao-status button");
    const cancel = find("#dao-cancel");
    const events = find("#dao-events");
    let state, lastSave, pending = false, error = false, scene = "meditate";
    let wasConnected = false;
    const inventory = window.MoyuInventory.mount(find(".dao-kit"), change => {
      if (state !== api.current() || pending || !api.isConnected()) return false;
      settle(state, Date.now());
      change();
      save();
      return true;
    });

    function save() {
      const target = state;
      lastSave = Date.now();
      pending = true;
      api.save().then(result => {
        if (target === state) error = !result;
      }).catch(() => {
        if (target === state) error = true;
      }).finally(() => {
        if (target === state) {
          pending = false;
          render();
        }
      });
    }

    function refresh() {
      const now = Date.now();
      const current = api.current();
      const connected = api.isConnected();
      if (state !== current || (connected && !wasConnected)) {
        state = current;
        scene = "meditate";
        pending = error = false;
        lastSave = now;
        if (connected) {
          const gained = settle(state, now, true);
          if (gained >= UNIT) record(state, "离线获得 " + format(Math.floor(gained / UNIT)) + " 修为（最多 8 小时）。");
        }
      }
      wasConnected = connected;
      if (connected && state.lastAt && state.level < 90) {
        const gain = settle(state, now);
        const checkpoint = now - lastSave >= UNIT && (gain || error);
        const reachedCap = gain && state.units === info(state).cap;
        if (!pending && !api.isManual() && (checkpoint || reachedCap)) save();
      }
      if (!page.hidden) render();
    }

    function put(el, text) {
      if (el.textContent !== text) el.textContent = text;
    }

    function render() {
      const s = state;
      inventory.refresh(s.inventory, name(s.level), api.isConnected(), pending, s.level);
      const { rate, cost, major, ready, max, chance, trial, bolts, cap, lossPercent, loss } = info(s);
      const connected = api.isConnected();
      const active = connected && s.lastAt > 0;
      const storm = scene === "storm";
      const travel = scene === "travel";
      const full = s.units >= cap;
      const next = max ? "已圆满" : name(s.level + 1);
      const remaining = duration(Math.max(0, cost - s.units) / rate);
      const showTrial = storm && major && ready;
      const text = (selector, value) => put(find(selector), value);
      cancel.hidden = !showTrial;
      land.dataset.scene = scene;
      find("#dao-connect").hidden = connected && !api.isManual();
      find("#dao-manual").hidden = connected;
      find("#dao-export").hidden = !api.isManual() && !error;
      text("#dao-save", error ? "保存失败，请导出备份" : pending ? "保存中…" :
        api.isManual() ? "退出前请导出" : connected ? "项目存档 · 离线上限 8 小时" : "请选择存档方式");
      text("header small", travel ? "南境　/　丹枫峡" : storm ? "天门山　/　引雷台" : "青云宗　/　听松崖");
      text("h1", travel ? "御剑寻幽" : storm ? "破境渡劫" : "云间问道");
      text("header p", travel ? "历练尚未开放，当前仅预览场景。" : max ? "九境圆满，静候仙缘。" :
        showTrial && chance === 100 ? "道基稳固，此劫必成。" :
        showTrial ? "失败损失本层修为的 " + lossPercent + "%，不掉境界。" :
        storm ? "大圆满修为满后，方可引雷渡劫。" :
        full ? "修为已满，请手动突破后继续修炼。" : "松风入定，吐纳天地灵气。");
      text(".dao-preview", travel ? "场景预览" : "等级 " + s.level + " / 90");
      text(".dao-status h2", name(s.level));
      const bar = find("progress");
      bar.max = cost;
      bar.value = max ? cost : Math.min(cost, s.units);
      text(".dao-exp b", max ? "已圆满" : format(Math.floor(bar.value / UNIT)) + " / " + format(cost / UNIT));
      text(".dao-exp span", max ? "" : showTrial ? "成功率 " + chance + "%" :
        full ? "已满" : "+" + format(rate) + " / 分钟");
      put(action, travel ? "返回修炼" : max ? "九境圆满" : !connected ? "连接存档" :
        !active ? "开始修炼" : showTrial ? "确认渡劫" : storm ? "返回修炼" :
        ready ? major ? "前往渡劫" : "手动突破" : "打坐修炼中");
      action.disabled = pending || (!travel && (max || (!storm && active && !ready)));
      const titles = page.querySelectorAll(".dao-detail h2");
      put(titles[0], storm && trial ? trial : "修炼进度");
      put(titles[1], "修行纪事");
      const stats = storm && trial ?
        [["天雷", bolts + " 道"], ["成功率", chance + "%"], ["失败损失", chance === 100 ? "无" : format(loss / UNIT)]] :
        [["下一境界", next], ["距修满", max ? "—" : ready ? "已满" : remaining],
         ["额外修为", format(Math.floor(Math.max(0, s.units - cost) / UNIT))]];
      page.querySelectorAll(".dao-detail dl div").forEach((row, i) => {
        put(row.firstElementChild, stats[i][0]);
        put(row.lastElementChild, stats[i][1]);
      });
      const tip = max ? "已达渡劫大圆满，当前版本修行结束。" :
        !connected ? "连接项目文件夹，或选择手动存档后导出 JSON。" :
        !active ? "点击开始修炼，关闭网页后最多结算 8 小时。" :
        showTrial && chance === 100 ? "确认渡劫后将晋升至" + next + "。" :
        storm ? showTrial ? "失败扣除本层修为的 " + lossPercent + "%，下次成功率提高 10 个百分点。" :
        "大圆满修为满后可渡劫，每次渡劫只判定一次。" :
        ready ? major ? "请前往渡劫，确认后进行判定。" : "修为已足，点击手动突破。多余修为将继承。" :
        "小境界需手动突破，修为可累积到本境大圆满。";
      const lines = [tip, ...s.events.slice(0, 2)];
      if (events.dataset.lines !== JSON.stringify(lines)) {
        events.dataset.lines = JSON.stringify(lines);
        events.replaceChildren(...lines.map(line => {
          const p = document.createElement("p");
          p.textContent = line;
          return p;
        }));
      }
    }

    cancel.onclick = () => {
      scene = "meditate";
      refresh();
    };
    find("#dao-connect").onclick = api.connect;
    find("#dao-manual").onclick = api.manual;
    find("#dao-export").onclick = api.exportData;
    action.onclick = () => {
      if (pending) return;
      if (scene === "travel") { scene = "meditate"; return refresh(); }
      if (!api.isConnected()) return api.connect();
      refresh();
      if (!state.lastAt) {
        state.lastAt = Date.now();
        record(state, "初入青云宗，开始修炼。");
      } else {
        const { major, ready } = info(state);
        if (scene === "storm" && !(major && ready)) {
          scene = "meditate";
          return render();
        }
        if (major && ready && scene !== "storm") {
          scene = "storm";
          return render();
        }
        if (!advance(state, scene === "storm")) return;
      }
      scene = "meditate";
      save();
      render();
    };
    return { refresh };
  }
  window.MoyuCultivation = { create, normalize, mount };
})();
