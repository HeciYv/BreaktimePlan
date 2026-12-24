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
  window.MoyuHolidays = { mount };
}());
