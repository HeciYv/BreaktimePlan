(function () {
  "use strict";

  const dayMs = 86400000;
  const byId = (id) => document.getElementById(id);
  const localDate = (date) => [
    date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")
  ].join("-");
  const dayNumber = (date) => Date.parse(date + "T00:00:00Z") / dayMs;
  const shortDate = (date) => date.slice(5).replace("-", ".");
  const fullDate = (date) => date.replaceAll("-", ".");
  const holidayImages = new Map([
    ["元旦", "new-year.png"],
    ["春节", "spring-festival.png"],
    ["清明节", "qingming.png"],
    ["劳动节", "labor-day.png"],
    ["端午节", "dragon-boat.png"],
    ["中秋节", "mid-autumn.png"],
    ["国庆节", "national-day.png"]
  ]);

  function showHolidayImage(holiday) {
    const card = byId("holiday-next");
    const filename = holiday && holidayImages.get(holiday.name);
    card.classList.toggle("has-holiday-art", Boolean(filename));
    if (filename) card.style.setProperty("--holiday-art", 'url("assets/holidays/' + filename + '")');
    else card.style.removeProperty("--holiday-art");
  }

  function yearLater(date) {
    const year = date.getFullYear() + 1;
    const month = date.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    return localDate(new Date(year, month, Math.min(date.getDate(), lastDay)));
  }

  function range(holiday) {
    if (holiday.start === holiday.end) return fullDate(holiday.start);
    return fullDate(holiday.start) + " – " +
      (holiday.start.slice(0, 4) === holiday.end.slice(0, 4) ? shortDate(holiday.end) : fullDate(holiday.end));
  }

  function mount() {
    const data = window.MoyuHolidayData;
    const holidays = [...data.holidays].sort((a, b) => a.start.localeCompare(b.start));
    let lastDay = "";

    function refresh() {
      const now = new Date();
      const today = localDate(now);
      if (today === lastDay) return;
      lastDay = today;
      const horizon = yearLater(now);
      const upcoming = holidays.filter((item) => item.end >= today);
      const next = upcoming[0];
      showHolidayImage(next);
      const list = byId("holiday-list");
      list.replaceChildren();
      if (next) {
        const active = next.start <= today;
        byId("holiday-next-label").textContent = active ? "当前假期" : "最近的假期";
        byId("holiday-next-name").textContent = next.name;
        byId("holiday-days").textContent = active ? dayNumber(next.end) - dayNumber(today) + 1
          : dayNumber(next.start) - dayNumber(today);
        byId("holiday-days-unit").textContent = active ? "天剩余（含今天）" : "天后开始";
        byId("holiday-next-range").textContent = range(next);
      } else {
        byId("holiday-next-label").textContent = "最近的假期";
        byId("holiday-next-name").textContent = "暂无已收录安排";
        byId("holiday-days").textContent = "—";
        byId("holiday-days-unit").textContent = "";
        byId("holiday-next-range").textContent = "请更新本地节假日数据";
      }
      const visible = upcoming.filter((item) => item.start <= horizon);
      byId("holiday-list-empty").hidden = visible.length > 0;
      visible.forEach((item) => {
        const row = document.createElement("li");
        row.className = "holiday-row";
        const details = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = item.name;
        const dates = document.createElement("span");
        dates.textContent = range(item) + " · " + (dayNumber(item.end) - dayNumber(item.start) + 1) + " 天";
        details.append(name, dates);
        if (item.workdays.length) {
          const work = document.createElement("small");
          work.textContent = "调休上班 " + item.workdays.map(shortDate).join("、");
          details.append(work);
        }
        const badge = document.createElement("span");
        badge.className = "holiday-badge";
        badge.textContent = item.start <= today ? "假期中" :
          dayNumber(item.start) === dayNumber(today) ? "今天开始" :
            "还有 " + (dayNumber(item.start) - dayNumber(today)) + " 天";
        row.append(details, badge);
        list.append(row);
      });
      const note = byId("holiday-note");
      note.replaceChildren(document.createTextNode("按日历天计算。仅展示本地收录的已公布安排，后续年份需更新数据。来源 "));
      Object.entries(data.sources).forEach(([year, url], index) => {
        if (index) note.append(document.createTextNode(" · "));
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = year + " 年通知";
        note.append(link);
      });
    }
    refresh();
    return { refresh };
  }
  function normalizeCheckIns(raw) {
    if (!Array.isArray(raw)) return [];
    return [...new Set(raw.filter(day => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)
      && localDate(new Date(day + "T12:00:00")) === day))].sort();
  }

  function mountCalendar(api) {
    const grid = byId("calendar-days");
    const sign = byId("checkin-button");
    const notice = byId("checkin-notice");
    const entries = window.MoyuHolidayData.holidays;
    const shifts = new Map(entries.flatMap(h => h.workdays.map(day => [day, h.name])));
    let selected = new Date(), today = "", records, saving = false, failed = false;

    function describe(key, date) {
      const holiday = entries.find(h => h.start <= key && key <= h.end);
      if (holiday) return ["休", holiday.name + "放假"];
      if (shifts.has(key)) return ["班", shifts.get(key) + "调休上班"];
      return ["", [0, 6].includes(date.getDay()) ? "周末" : "周" + "日一二三四五六"[date.getDay()]];
    }

    function render() {
      const year = selected.getFullYear(), month = selected.getMonth();
      const first = new Date(year, month, 1, 12);
      const offset = (first.getDay() + 6) % 7;
      const signed = new Set(records);
      const chosen = localDate(selected);
      const done = signed.has(today);
      byId("calendar-month").textContent = year + " 年 " + (month + 1) + " 月";
      const cells = document.createDocumentFragment();
      let count = 0;
      for (let i = 0; i < 42; i++) {
        const date = new Date(year, month, i + 1 - offset, 12);
        const key = localDate(date);
        const [mark, label] = describe(key, date);
        const checked = signed.has(key);
        const outside = date.getMonth() !== month;
        if (checked && !outside) count++;
        const cell = document.createElement("button");
        cell.type = "button";
        cell.dataset.day = key;
        cell.textContent = date.getDate();
        cell.classList.toggle("outside", outside);
        cell.classList.toggle("signed", checked);
        if (key === today) cell.setAttribute("aria-current", "date");
        cell.setAttribute("aria-pressed", String(key === chosen));
        cell.title = key + " · " + label + (checked ? " · 已签到" : "");
        cell.setAttribute("aria-label", cell.title);
        if (mark) {
          const flag = document.createElement("small");
          flag.textContent = mark;
          flag.className = mark === "休" ? "rest" : "shift";
          cell.append(flag);
        }
        cells.append(cell);
      }
      grid.replaceChildren(cells);
      byId("calendar-detail").textContent = (selected.getMonth()+1) + " 月 " + selected.getDate() + " 日 · "
        + describe(chosen, selected)[1] + (signed.has(chosen) ? " · 已签到" : "");
      byId("checkin-count").textContent = (month+1) + " 月已签到 " + count + " 天";
      sign.disabled = saving || (done && !failed);
      sign.textContent = saving ? "保存中…" : failed ? "重试保存" : done ? "今日已签到 ✓" : "今日签到";
      notice.replaceChildren();
      if (saving) notice.textContent = "正在保存签到记录";
      else if (failed) notice.textContent = "保存失败，请重试";
      else if (api.connected()) notice.textContent = done ? "已签到，明天见" : "每天可签到一次";
      else {
        const link = document.createElement("button");
        link.type = "button";
        link.textContent = done ? "导出 JSON" : "连接存档";
        link.onclick = done ? api.exportData : api.connect;
        notice.append(done ? "退出前请" : "自动保存请", link);
      }
    }

    function refresh(now = new Date()) {
      const key = localDate(now);
      if (key === today && records === api.records()) return;
      selected = now;
      if (records !== api.records()) failed = false;
      today = key;
      records = api.records();
      render();
    }
    function move(step) {
      selected = new Date(selected.getFullYear(), selected.getMonth() + step, 1, 12);
      render();
    }
    byId("calendar-prev").onclick = () => move(-1);
    byId("calendar-next").onclick = () => move(1);
    byId("calendar-today").onclick = () => { selected = new Date(); render(); };
    grid.onclick = event => {
      const cell = event.target.closest("[data-day]");
      if (!cell) return;
      selected = new Date(cell.dataset.day + "T12:00:00");
      render();
      grid.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    };
    sign.onclick = async () => {
      refresh();
      if (saving || (records.includes(today) && !failed)) return;
      const target = records;
      if (!failed) target.push(today);
      selected = new Date();
      saving = true;
      render();
      try {
        await api.save();
        failed = false;
      } catch {
        failed = target === api.records();
      } finally {
        saving = false;
        render();
      }
    };
    refresh();
    return { refresh };
  }

  window.MoyuHolidays = { mount, mountCalendar, normalizeCheckIns };
}());
