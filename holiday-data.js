(function () {
  "use strict";

  // 中国大陆国务院办公厅公布的部分节假日放假安排。
  // 日期均为本地日历日期，开始和结束日期均包含在假期内。
  window.MoyuHolidayData = {
    sources: {
      2026: "https://www.kashi.gov.cn/ksdqxzgs/c115966/202511/563700be05434fc6b7cc5e032476ffe9.shtml",
      2027: "https://www.forestry.gov.cn/lyj/1/szxx/20261105/695102.html"
    },
    holidays: [
      { name: "元旦", start: "2026-01-01", end: "2026-01-03", workdays: ["2026-01-04"] },
      { name: "春节", start: "2026-02-15", end: "2026-02-23", workdays: ["2026-02-14", "2026-02-28"] },
      { name: "清明节", start: "2026-04-04", end: "2026-04-06", workdays: [] },
      { name: "劳动节", start: "2026-05-01", end: "2026-05-05", workdays: ["2026-05-09"] },
      { name: "端午节", start: "2026-06-19", end: "2026-06-21", workdays: [] },
      { name: "中秋节", start: "2026-09-25", end: "2026-09-27", workdays: [] },
      { name: "国庆节", start: "2026-10-01", end: "2026-10-07", workdays: ["2026-09-20", "2026-10-10"] },
      { name: "元旦", start: "2027-01-01", end: "2027-01-03", workdays: [] },
      { name: "春节", start: "2027-02-05", end: "2027-02-13", workdays: ["2027-01-31", "2027-02-14"] },
      { name: "清明节", start: "2027-04-03", end: "2027-04-05", workdays: [] },
      { name: "劳动节", start: "2027-05-01", end: "2027-05-05", workdays: ["2027-05-08"] },
      { name: "端午节", start: "2027-06-09", end: "2027-06-09", workdays: [] },
      { name: "中秋节", start: "2027-09-15", end: "2027-09-15", workdays: [] },
      { name: "国庆节", start: "2027-10-01", end: "2027-10-07", workdays: ["2027-09-26", "2027-10-09"] }
    ]
  };
}());
