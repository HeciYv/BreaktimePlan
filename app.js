(function () {
  "use strict";

  const LEGACY_STORAGE_KEY = "moyu-plan-settings-v1";
  const DATA_FILE_NAME = "moyu-data.json";
  const defaults = { monthlySalary: 12000, payDay: 10, workStart: "09:00", workEnd: "18:00", breakStart: "12:00", breakEnd: "13:00" };
  const pages = ["home", "game", "cultivation", "todo", "settings"];
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const form = document.getElementById("settings-form");
  const inputs = {
    monthlySalary: document.getElementById("monthly-salary"),
    payDay: document.getElementById("pay-day"),
    workStart: document.getElementById("work-start"),
    workEnd: document.getElementById("work-end"),
    breakStart: document.getElementById("break-start"),
    breakEnd: document.getElementById("break-end")
  };
  let dataStore = createDefaultData();
  const rateInput = document.getElementById("ot-rate");
  let draftMonths = {};
  let editingMonth = new Date();
  let settings = dataStore.settings;
  let hideFinancials = true;
  let dataFileHandle = null;
  let manualSession = false;
  let manualDirty = false;
  let writeQueue = Promise.resolve();
  let island = null;
  let islandWorld = null;
  let todo = null;
  let holidays = null;
  let calendar = null;
  let lastClock = { hours: "", minutes: "", seconds: "" };

  function createDefaultData() {
    return {
      schemaVersion: 2,
      updatedAt: null,
      settings: { ...defaults },
      preferences: { hideWages: true },
      todos: [],
      checkIns: [],
      cultivation: window.MoyuCultivation.create(),
      game: {
        gameVersion: 11, coins: 0, coinRemainder: 0, level: 1, pendingIdleChests: 0, completedRuns: 0, chests: 0, collections: {}, seriesMedals: [], goldMedalTier: 0,
        lotteryTickets: 0,
        idleUnlocked: false, idleAccumulatedMs: 0,
        roundAwarded: false, idleStatus: "ready", idleStartedAt: 0, idleStoppedAt: 0, nextIdleChestAt: 0, lastSettledAt: 0
      }
    };
  }

  function normalizeSettings(candidate) {
    const value = candidate || {};
    return {
      monthlySalary: Number.isFinite(Number(value.monthlySalary)) ? Math.max(0, Number(value.monthlySalary)) : defaults.monthlySalary,
      payDay: normalizePayDay(value.payDay),
      workStart: validTime(value.workStart) ? value.workStart : defaults.workStart,
      workEnd: validTime(value.workEnd) ? value.workEnd : defaults.workEnd,
      breakStart: validTime(value.breakStart) ? value.breakStart : defaults.breakStart,
      breakEnd: validTime(value.breakEnd) ? value.breakEnd : defaults.breakEnd,
      overtime: normalizeOvertime(value.overtime)
    };
  }

  function normalizeProjectData(source) {
    const base = createDefaultData();
    const value = source && typeof source === "object" ? source : {};
    return {
      ...base,
      ...value,
      schemaVersion: 2,
      settings: normalizeSettings(value.settings),
      preferences: { ...base.preferences, ...(value.preferences || {}) },
      todos: window.MoyuTodo.normalize(value.todos),
      checkIns: window.MoyuHolidays.normalizeCheckIns(value.checkIns),
      cultivation: window.MoyuCultivation.normalize(value.cultivation),
      game: { ...base.game, ...(value.game || {}) }
    };
  }

  function loadLegacySettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || "null");
      return saved ? normalizeSettings(saved) : null;
    } catch (_) {
      return null;
    }
  }

  function validTime(value) {
    return typeof value === "string" && /^\d{2}:\d{2}$/.test(value) && timeToMinutes(value) < 1440;
  }

  function timeToMinutes(value) {
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
  }

  function normalizePayDay(value) {
    const day = Number(value);
    return Number.isInteger(day) && day >= 1 && day <= 31 ? day : defaults.payDay;
  }

  function money(value, digits) {
    return "¥" + (Number.isFinite(value) ? value : 0).toLocaleString("zh-CN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  const monthId = date => date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  const weekend = date => date.getDay() === 0 || date.getDay() === 6;

  function normalizeOvertime(raw) {
    const result = {};
    for (const [key, entry] of Object.entries(raw || {})) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key) || !Array.isArray(entry?.days)) continue;
      const days = [...new Set(entry.days)].filter(n => {
        if (!Number.isInteger(n) || n < 1 || n > 31) return false;
        const date = new Date(key + "-" + String(n).padStart(2, "0") + "T12:00:00");
        return monthId(date) === key && weekend(date);
      }).sort((a,b) => a-b);
      const rate = Number.isFinite(entry.rate) && entry.rate >= 0 ? entry.rate : 2;
      if (days.length || rate !== 2) result[key] = { days, rate };
    }
    return result;
  }

  function overtimeRate(date) {
    const plan = settings.overtime?.[monthId(date)];
    return weekend(date) && plan?.days.includes(date.getDate()) ? plan.rate : null;
  }

  function monthWorkdays(date) {
    const year = date.getFullYear();
    const month = date.getMonth();
    const totalDays = new Date(year, month + 1, 0).getDate();
    let count = 0;
    for (let day = 1; day <= totalDays; day += 1) {
      const dow = new Date(year, month, day).getDay();
      if (dow !== 0 && dow !== 6) count += 1;
    }
    return count;
  }

  function timeAt(date, minuteOfDay) {
    const result = new Date(date);
    result.setHours(Math.floor(minuteOfDay / 60), minuteOfDay % 60, 0, 0);
    return result;
  }

  function overlapSeconds(startA, endA, startB, endB) {
    return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB)) / 1000;
  }

  function scheduleStats() {
    const startMin = timeToMinutes(settings.workStart);
    const endMin = timeToMinutes(settings.workEnd);
    const breakStartMin = timeToMinutes(settings.breakStart);
    const breakEndMin = timeToMinutes(settings.breakEnd);
    const validShift = endMin > startMin;
    const start = timeAt(new Date(), startMin);
    const end = timeAt(new Date(), endMin);
    let dailySeconds = validShift ? (endMin - startMin) * 60 : 0;
    if (validShift && breakEndMin > breakStartMin) {
      dailySeconds -= Math.max(0, Math.min(endMin, breakEndMin) - Math.max(startMin, breakStartMin)) * 60;
    }
    return { start, end, dailySeconds: Math.max(0, dailySeconds), startMin, endMin, breakStartMin, breakEndMin, validShift };
  }

  function paydayInMonth(year, month, day) {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(day, lastDay));
  }

  function periodEarnings(startDate, endDate, now, schedule) {
    let earned = 0;
    let projected = 0;
    let overtimeEarned = 0, overtimeProjected = 0;
    const workdaysByMonth = new Map();

    for (const day = new Date(startDate); day < endDate; day.setDate(day.getDate() + 1)) {
      const rate = overtimeRate(day);
      if ((weekend(day) && rate === null) || !schedule.dailySeconds) continue;
      const monthKey = day.getFullYear() + "-" + day.getMonth();
      if (!workdaysByMonth.has(monthKey)) workdaysByMonth.set(monthKey, monthWorkdays(day));
      const dailyPay = settings.monthlySalary / workdaysByMonth.get(monthKey) * (rate ?? 1);
      projected += dailyPay;
      let dayEarned = 0;

      const nextDay = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      if (now >= nextDay) {
        dayEarned = dailyPay;
      } else if (now > day) {
        const start = timeAt(day, schedule.startMin).getTime();
        const end = Math.min(now.getTime(), timeAt(day, schedule.endMin).getTime());
        let elapsed = Math.max(0, end - start) / 1000;
        if (schedule.breakEndMin > schedule.breakStartMin) {
          elapsed -= overlapSeconds(start, end, timeAt(day, schedule.breakStartMin).getTime(), timeAt(day, schedule.breakEndMin).getTime());
        }
        dayEarned = dailyPay * Math.min(1, Math.max(0, elapsed / schedule.dailySeconds));
      }
      earned += dayEarned;
      if (rate !== null) {
        overtimeEarned += dayEarned;
        overtimeProjected += dailyPay;
      }
    }
    return { earned, projected, overtimeEarned, overtimeProjected };
  }

  function payCycleStats(now, schedule) {
    const year = now.getFullYear();
    const month = now.getMonth();
    const today = new Date(year, month, now.getDate());
    let payday = paydayInMonth(year, month, settings.payDay);
    if (payday < today) payday = paydayInMonth(year, month + 1, settings.payDay);

    const monthStart = new Date(year, month, 1);
    const nextMonth = new Date(year, month + 1, 1);
    const current = periodEarnings(monthStart, nextMonth, now, schedule);
    const paydayMonthStart = new Date(payday.getFullYear(), payday.getMonth(), 1);
    const afterPayday = new Date(payday.getFullYear(), payday.getMonth(), payday.getDate() + 1);
    const throughPayday = periodEarnings(paydayMonthStart, afterPayday, now, schedule);
    return { payday, ...current, paydayProjected: throughPayday.projected };
  }

  function formatPayCountdown(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const days = Math.floor(total / 86400);
    const parts = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60]
      .map((part) => String(part).padStart(2, "0"));
    return days + " 天 " + parts.join(":");
  }

  function updateClockDigit(name, value) {
    const element = document.querySelector(`[data-clock="${name}"]`);
    if (lastClock[name] !== value) {
      element.textContent = value;
      if (lastClock[name] !== "") {
        element.classList.remove("tick");
        void element.offsetWidth;
        element.classList.add("tick");
      }
      lastClock[name] = value;
    }
  }

  function renderMoney(elementId, value, digits) {
    const element = document.getElementById(elementId);
    const fullValue = money(value, digits);
    element.textContent = hideFinancials ? "¥*****" : fullValue;
  }

  function applyFinancialVisibility() {
    const button = document.getElementById("toggle-financials");
    if (!button) return;
    button.classList.toggle("is-hidden", hideFinancials);
    button.setAttribute("aria-pressed", String(!hideFinancials));
    button.setAttribute("aria-label", hideFinancials ? "显示工资金额" : "隐藏工资金额");
    button.title = hideFinancials ? "点击显示工资金额" : "点击隐藏工资金额";
  }

  function setDataStatus(label, helpText) {
    const status = document.getElementById("data-status");
    const help = document.getElementById("storage-help");
    if (status) status.textContent = label;
    if (help && helpText) help.textContent = helpText;
    const button = document.getElementById("connect-data");
    if (button) button.title = helpText || "连接项目数据文件";
  }

  async function writeProjectData() {
    if (!dataFileHandle) return false;
    dataStore.updatedAt = new Date().toISOString();
    const handle = dataFileHandle;
    const contents = JSON.stringify(dataStore, null, 2);
    const pendingWrite = writeQueue.catch(() => {}).then(async () => {
      const writable = await handle.createWritable();
      await writable.write(contents);
      await writable.close();
    });
    writeQueue = pendingWrite;
    await pendingWrite;
    setDataStatus("数据已连接", `已保存到 ${DATA_FILE_NAME}。下次打开网页时，请再次选择项目文件夹。`);
    return true;
  }

  async function connectProjectFolder() {
    if (todo && todo.hasUnsaved()) {
      setDataStatus("待办尚未保存", "请先在待办页重试保存，再连接其他文件。");
      return false;
    }
    if (manualDirty && !window.confirm("本页有尚未导出的进度。连接文件会载入文件中的数据，继续吗？")) return false;
    try {
      let handle;
      if (typeof window.showDirectoryPicker === "function") {
        const directory = await window.showDirectoryPicker({ id: "moyu-plan-data", mode: "readwrite" });
        handle = await directory.getFileHandle(DATA_FILE_NAME, { create: true });
      } else if (typeof window.showSaveFilePicker === "function") {
        handle = await window.showSaveFilePicker({
          id: "moyu-plan-data-file",
          suggestedName: DATA_FILE_NAME,
          types: [{ description: "摸鱼计划数据", accept: { "application/json": [".json"] } }]
        });
      } else {
        setDataStatus("需导入/导出", "此浏览器不能直接写本地文件。请用导出 JSON 下载数据，再将文件放回项目文件夹。 ");
        return false;
      }

      const file = await handle.getFile();
      let loaded = null;
      if (file.size > 0) {
        loaded = JSON.parse(await file.text());
      }
      const legacySettings = loadLegacySettings();
      dataStore = loaded ? normalizeProjectData(loaded) : createDefaultData();
      window.MoyuGifts.deliver(dataStore.cultivation);
      const migratedLegacy = Boolean(legacySettings && (!loaded || loaded.updatedAt == null));
      if (migratedLegacy) dataStore.settings = legacySettings;
      settings = dataStore.settings;
      hideFinancials = dataStore.preferences.hideWages !== false;
      dataFileHandle = handle;
      manualSession = false;
      manualDirty = false;
      renderSettings();
      update();
      await writeProjectData();
      if (migratedLegacy) {
        try { localStorage.removeItem(LEGACY_STORAGE_KEY); } catch (_) { /* 已将旧设置迁入项目 JSON 文件 */ }
      }
      setDataStatus("数据已连接", `数据文件：${DATA_FILE_NAME}。设置与未来小游戏进度会写入所选项目文件夹。`);
      return true;
    } catch (error) {
      if (error && error.name === "AbortError") {
        setDataStatus("尚未连接", `选择网页所在的项目文件夹，网页会读写其中的 ${DATA_FILE_NAME}。`);
      } else {
        setDataStatus("连接失败", `无法连接 ${DATA_FILE_NAME}：${error && error.message ? error.message : "请检查文件权限或 JSON 内容"}`);
      }
      return false;
    }
  }

  function downloadProjectData() {
    dataStore.updatedAt = new Date().toISOString();
    const blob = new Blob([JSON.stringify(dataStore, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = DATA_FILE_NAME;
    document.body.appendChild(link);
    link.click();
    link.remove();
    manualDirty = false;
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDataStatus("JSON 已下载", `请将下载的 ${DATA_FILE_NAME} 移到项目文件夹，并替换旧数据文件。`);
  }

  function update() {
    const now = new Date();
    const rate = overtimeRate(now);
    const workday = !weekend(now) || rate !== null;
    const stats = scheduleStats();
    const days = monthWorkdays(now);
    const dailyPay = days ? settings.monthlySalary / days : 0;
    const hourlyPay = stats.dailySeconds ? dailyPay / (stats.dailySeconds / 3600) : 0;
    const perSecond = stats.dailySeconds ? dailyPay * (rate ?? 1) / stats.dailySeconds : 0;

    document.getElementById("today-label").textContent = `${now.getFullYear()}年${String(now.getMonth() + 1).padStart(2, "0")}月${String(now.getDate()).padStart(2, "0")}日 · 本地时间`;
    document.getElementById("weekday-label").textContent = `${weekdays[now.getDay()]} · ${now.toLocaleDateString("zh-CN", { month: "long", day: "numeric" })}`;
    document.getElementById("workdays-value").textContent = String(days);
    if (island) island.refresh();
    cultivation.refresh();
    if (islandWorld) islandWorld.refresh(now);
    if (todo) todo.refresh();
    if (holidays) holidays.refresh();
    if (calendar) calendar.refresh(now);
    renderMoney("daily-value", dailyPay, 2);
    renderMoney("hourly-value", hourlyPay, 2);
    renderMoney("monthly-value", settings.monthlySalary, 0);
    renderMoney("per-second-value", perSecond, 5);
    const payCycle = payCycleStats(now, stats);
    const plan = settings.overtime?.[monthId(now)];
    document.getElementById("ot-count").textContent = (plan?.days.length || 0) + " 天";
    document.getElementById("ot-note").textContent = plan?.days.length
      ? "加班日期 " + plan.days.join("、") + " 日 · 按基础时薪的 " + plan.rate + " 倍另计"
      : "基础工资按周一至周五计算，可在设置中勾选周末加班日期。";
    renderMoney("ot-earned", payCycle.overtimeEarned, 2);
    renderMoney("ot-projected", payCycle.overtimeProjected, 2);
    const paydayToday = payCycle.payday.toDateString() === now.toDateString();
    document.getElementById("payday-countdown").textContent = paydayToday
      ? "今天发薪" : formatPayCountdown((payCycle.payday.getTime() - now.getTime()) / 1000);
    document.getElementById("payday-date").textContent = payCycle.payday.toLocaleDateString("zh-CN", {
      year: "numeric", month: "long", day: "numeric", weekday: "short"
    });
    renderMoney("paycycle-earned", payCycle.earned, 2);
    renderMoney("month-projected", payCycle.projected, 2);
    renderMoney("payday-projected", payCycle.paydayProjected, 2);
    document.getElementById("end-time-label").textContent = `下班时间 ${settings.workEnd}`;

    const status = document.getElementById("work-status");
    status.className = "status-pill";
    let remaining = 0;
    let progress = 0;
    if (!stats.validShift) {
      status.classList.add("is-rest");
      status.innerHTML = '<span class="status-dot"></span>请检查上下班时间';
    } else if (!workday) {
      status.classList.add("is-rest");
      status.innerHTML = '<span class="status-dot"></span>周末休息';
    } else {
      remaining = Math.max(0, Math.ceil((stats.end.getTime() - now.getTime()) / 1000));
      if (now < stats.start) {
        status.innerHTML = '<span class="status-dot"></span>还没到上班时间';
      } else if (now < stats.end) {
        status.innerHTML = '<span class="status-dot"></span>' + (rate !== null ? "周末加班中" : "正在上班");
      } else {
        status.classList.add("is-done");
        status.innerHTML = '<span class="status-dot"></span>今天下班啦';
        remaining = 0;
      }
      if (now >= stats.start && stats.dailySeconds > 0) {
        let elapsed = Math.max(0, Math.min(now.getTime(), stats.end.getTime()) - stats.start.getTime()) / 1000;
        if (stats.breakEndMin > stats.breakStartMin) {
          const breakStart = timeAt(now, stats.breakStartMin).getTime();
          const breakEnd = timeAt(now, stats.breakEndMin).getTime();
          elapsed -= overlapSeconds(stats.start.getTime(), Math.min(now.getTime(), stats.end.getTime()), breakStart, breakEnd);
        }
        progress = Math.min(1, Math.max(0, elapsed / stats.dailySeconds));
      }
    }
    if (!stats.validShift || !workday) remaining = 0;
    const hours = String(Math.floor(remaining / 3600)).padStart(2, "0");
    const minutes = String(Math.floor((remaining % 3600) / 60)).padStart(2, "0");
    const seconds = String(remaining % 60).padStart(2, "0");
    updateClockDigit("hours", hours);
    updateClockDigit("minutes", minutes);
    updateClockDigit("seconds", seconds);
    document.querySelector(".clock-face").setAttribute("aria-label", `距离下班还有${hours}小时${minutes}分${seconds}秒`);
    document.getElementById("work-progress").style.width = `${(progress * 100).toFixed(1)}%`;
    document.getElementById("progress-label").textContent = `${Math.round(progress * 100)}%`;

    let earnedSeconds = 0;
    if (workday && stats.validShift && now > stats.start) {
      const clippedEnd = Math.min(now.getTime(), stats.end.getTime());
      earnedSeconds = Math.max(0, clippedEnd - stats.start.getTime()) / 1000;
      if (stats.breakEndMin > stats.breakStartMin) {
        earnedSeconds -= overlapSeconds(stats.start.getTime(), clippedEnd, timeAt(now, stats.breakStartMin).getTime(), timeAt(now, stats.breakEndMin).getTime());
      }
    }
    renderMoney("earned-value", Math.max(0, earnedSeconds) * perSecond, 2);
    applyFinancialVisibility();
  }

  function renderOvertime() {
    const key = monthId(editingMonth);
    const entry = draftMonths[key] ??= { days: [], rate: 2 };
    const year = editingMonth.getFullYear(), month = editingMonth.getMonth();
    document.getElementById("ot-month").textContent = year + " 年 " + (month + 1) + " 月";
    rateInput.value = entry.rate;
    const picker = document.getElementById("ot-dates");
    picker.replaceChildren();
    const saturdays = [];
    const boxes = new Map();
    const presets = document.querySelectorAll(".ot-presets button");
    function presetDays(mode) {
      if (mode === "double") return [];
      if (mode === "single") return [...saturdays];
      return saturdays.filter((_, i) => i % 2 === (mode === "odd" ? 0 : 1));
    }
    function syncPreset() {
      for (const button of presets) {
        const days = presetDays(button.dataset.rest);
        const matches = days.length === entry.days.length && days.every(n => entry.days.includes(n));
        button.setAttribute("aria-pressed", String(matches));
      }
      document.getElementById("ot-summary").textContent =
        "大小周从本月首个周六（" + saturdays[0] + " 日）起交替。单休只休周日。已选加班 " + entry.days.length + " 天。";
    }
    for (const dow of [6, 0]) {
      const row = document.createElement("div");
      row.textContent = weekdays[dow];
      for (let n = 1; n <= new Date(year, month + 1, 0).getDate(); n++) {
        if (new Date(year, month, n).getDay() !== dow) continue;
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        if (dow === 6) saturdays.push(n);
        boxes.set(n, box);
        box.checked = entry.days.includes(n);
        box.setAttribute("aria-label", (month+1) + " 月 " + n + " 日 " + weekdays[dow] + "加班");
        box.onchange = () => {
          if (box.checked) entry.days.push(n);
          else entry.days = entry.days.filter(day => day !== n);
          syncPreset();
        };
        label.append(box, String(n));
        row.append(label);
      }
      picker.append(row);
    }
    for (const button of presets) {
      button.onclick = () => {
        entry.days = presetDays(button.dataset.rest);
        for (const [day, box] of boxes) box.checked = entry.days.includes(day);
        syncPreset();
      };
    }
    syncPreset();
  }
  rateInput.oninput = () => { draftMonths[monthId(editingMonth)].rate = rateInput.valueAsNumber; };
  for (const [id, step] of [["ot-prev", -1], ["ot-next", 1]]) {
    document.getElementById(id).onclick = () => {
      if (!rateInput.reportValidity()) return;
      editingMonth = new Date(editingMonth.getFullYear(), editingMonth.getMonth() + step, 1);
      renderOvertime();
    };
  }

  function renderSettings() {
    Object.keys(inputs).forEach((key) => { inputs[key].value = settings[key]; });
    draftMonths = normalizeOvertime(settings.overtime);
    renderOvertime();
  }

  async function persistSettings(next) {
    settings = { ...next };
    dataStore.settings = settings;
    update();
    if (manualSession) {
      manualDirty = true;
      renderSettings();
      return "manual";
    }
    if (!dataFileHandle) {
      const connected = await connectProjectFolder();
      if (!connected) {
        settings = { ...next };
        dataStore.settings = settings;
        update();
        if (typeof window.showDirectoryPicker !== "function" && typeof window.showSaveFilePicker !== "function") {
          downloadProjectData();
        }
        return false;
      }
    }
    settings = { ...next };
    dataStore.settings = settings;
    renderSettings();
    update();
    await writeProjectData();
    return true;
  }

  function showPage(page) {
    if (!pages.includes(page)) return;
    pages.forEach((name) => {
      const section = document.getElementById(`page-${name}`);
      const visible = name === page;
      section.hidden = !visible;
      section.classList.toggle("is-visible", visible);
    });
    document.querySelectorAll("[data-tab]").forEach((button) => {
      if (button.classList.contains("tab")) {
        const active = button.dataset.tab === page;
        button.classList.toggle("is-active", active);
        if (active) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      }
    });
    history.replaceState(null, "", `#${page}`);
    if (page === "cultivation") cultivation.refresh();
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }

  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      showPage(button.dataset.tab);
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const next = {
      monthlySalary: Number(inputs.monthlySalary.value),
      payDay: normalizePayDay(inputs.payDay.value),
      workStart: inputs.workStart.value,
      workEnd: inputs.workEnd.value,
      breakStart: inputs.breakStart.value,
      breakEnd: inputs.breakEnd.value,
      overtime: normalizeOvertime(draftMonths)
    };
    if (!form.reportValidity()) return;
    if (timeToMinutes(next.workEnd) <= timeToMinutes(next.workStart)) {
      inputs.workEnd.setCustomValidity("下班时间需要晚于上班时间（暂不支持跨午夜班次）");
      inputs.workEnd.reportValidity();
      inputs.workEnd.setCustomValidity("");
      return;
    }
    if (timeToMinutes(next.breakEnd) < timeToMinutes(next.breakStart)) {
      inputs.breakEnd.setCustomValidity("休息结束时间需要晚于休息开始时间");
      inputs.breakEnd.reportValidity();
      inputs.breakEnd.setCustomValidity("");
      return;
    }
    try {
      const saved = await persistSettings(next);
      if (saved === "manual") {
        document.getElementById("save-message").textContent = "已暂存本页，请导出 JSON";
        return;
      }
      document.getElementById("save-message").textContent = saved ? `已保存到 ${DATA_FILE_NAME} ✓` : "尚未连接文件；请连接后再保存";
    } catch (error) {
      document.getElementById("save-message").textContent = `保存失败：${error && error.message ? error.message : "请重试"}`;
    }
    window.setTimeout(() => { document.getElementById("save-message").textContent = ""; }, 2600);
  });

  document.getElementById("reset-settings").addEventListener("click", async () => {
    try {
      const saved = await persistSettings(defaults);
      if (saved === "manual") {
        document.getElementById("save-message").textContent = "已恢复默认值，请导出 JSON";
        return;
      }
      document.getElementById("save-message").textContent = saved ? "已恢复默认设置并保存" : "已恢复本次默认值；连接文件后可保存";
    } catch (error) {
      document.getElementById("save-message").textContent = `保存失败：${error && error.message ? error.message : "请重试"}`;
    }
    window.setTimeout(() => { document.getElementById("save-message").textContent = ""; }, 2600);
  });

  document.getElementById("connect-data").addEventListener("click", connectProjectFolder);
  document.getElementById("connect-data-settings").addEventListener("click", connectProjectFolder);
  document.getElementById("toggle-financials").addEventListener("click", async () => {
    hideFinancials = !hideFinancials;
    dataStore.preferences.hideWages = hideFinancials;
    update();
    if (manualSession) {
      manualDirty = true;
      setDataStatus("手动存档", "金额显示状态已暂存本页，请导出 JSON 保存到项目文件夹。");
    } else if (dataFileHandle) {
      try { await writeProjectData(); } catch (_) { setDataStatus("保存失败", "金额显示状态未能写入数据文件。请重新连接项目文件夹。"); }
    } else {
      setDataStatus("尚未连接", "金额显示状态目前只在本次打开期间生效；连接项目文件夹后会保存到 moyu-data.json。");
    }
  });

  document.getElementById("export-data").addEventListener("click", () => {
    downloadProjectData();
  });
  document.getElementById("import-data").addEventListener("click", () => document.getElementById("import-data-file").click());
  document.getElementById("import-data-file").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (todo && todo.hasUnsaved()) {
      setDataStatus("待办尚未保存", "请先在待办页重试保存，再导入文件。");
      event.target.value = "";
      return;
    }
    try {
      dataStore = normalizeProjectData(JSON.parse(await file.text()));
      window.MoyuGifts.deliver(dataStore.cultivation);
      settings = dataStore.settings;
      hideFinancials = dataStore.preferences.hideWages !== false;
      if (manualSession) manualDirty = true;
      renderSettings();
      update();
      if (dataFileHandle) {
        await writeProjectData();
      } else {
        setDataStatus("JSON 已导入", "导入的数据目前仅在本次打开期间可用。请导出 JSON 并替换项目文件，或先连接文件夹再导入。");
      }
    } catch (error) {
      setDataStatus("导入失败", `无法读取 JSON：${error && error.message ? error.message : "文件格式无效"}`);
    } finally {
      event.target.value = "";
    }
  });

  function startManualSession() {
    manualSession = true;
    window.MoyuGifts.deliver(dataStore.cultivation);
    setDataStatus("手动存档", "进度暂存在本页。退出前请导出 JSON 并放回项目文件夹。");
    update();
  }

  async function saveFeatureData() {
    if (manualSession) {
      manualDirty = true;
      return "manual";
    }
    return writeProjectData();
  }

  islandWorld = window.MoyuIslandWorld.mount({
    getSeasonOverride: () => dataStore.game.seasonOverride || null
  });
  const cultivation = window.MoyuCultivation.mount({
    current: () => dataStore.cultivation,
    isConnected: () => Boolean(dataFileHandle) || manualSession,
    isManual: () => manualSession,
    connect: connectProjectFolder,
    manual: startManualSession,
    exportData: downloadProjectData,
    save: saveFeatureData
  });
  holidays = window.MoyuHolidays.mount();
  calendar = window.MoyuHolidays.mountCalendar({
    records: () => dataStore.checkIns,
    connected: () => Boolean(dataFileHandle),
    save: () => {
      if (!dataFileHandle) manualDirty = true;
      return dataFileHandle ? writeProjectData() : Promise.resolve("manual");
    },
    exportData: downloadProjectData,
    connect: connectProjectFolder
  });
  todo = window.MoyuTodo.mount({
    getTodos: () => dataStore.todos,
    setTodos: (items) => { dataStore.todos = items; },
    isConnected: () => Boolean(dataFileHandle) || manualSession,
    isManual: () => manualSession,
    save: saveFeatureData,
    connect: connectProjectFolder,
    startManual: startManualSession,
    exportData: downloadProjectData
  });
  island = window.MoyuIsland.mount({
    getGame: () => dataStore.game,
    setGame: (game) => { dataStore.game = game; },
    isConnected: () => Boolean(dataFileHandle) || manualSession,
    isManual: () => manualSession,
    save: saveFeatureData,
    connect: connectProjectFolder,
    startManual: startManualSession,
    exportData: downloadProjectData
  });
  window.addEventListener("beforeunload", (event) => {
    if (manualDirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  renderSettings();
  applyFinancialVisibility();
  setDataStatus("连接数据文件", `设置和游戏数据保存在项目目录的 ${DATA_FILE_NAME} 中。点击后选择 D:\\Html 文件夹。`);
  const requestedPage = window.location.hash.slice(1);
  showPage(pages.includes(requestedPage) ? requestedPage : "home");
  update();
  window.setInterval(update, 1000);
}());
