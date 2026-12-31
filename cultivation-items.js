(() => {
  "use strict";

  // 九境装备由 cultivation-gear.js 生成。已发布的 ID 永久保留。
  // 模板（仅示例，不参与游戏）：
  // { id: 100010, name: "示例剑", type: "weapon", quality: "普通",
  //   description: "", icon: "", bonuses: {}, minLevel: 1, maxStack: 1, sellPrice: 0 },
  const definitions = [
    ...window.MoyuGear.definitions,
    ...window.MoyuGifts.definitions,
    // 功法编号按境界顺序固定，后续新增请在末尾追加。
    ...["引气诀", "清心诀", "凝丹经", "养魂诀", "太虚心法", "洞虚经", "混元真诀", "九天仙典", "鸿蒙道经"]
      .map((name, i) => ({
        id: 400001 + i, name, type: "manual", icon: "assets/dao-manual.svg",
        description: "功法典籍，研习功能暂未开放"
      })),
  ];

  // 每段从起始编号到起始编号 + 9998，两个编号段之间的空号保留。
  const ranges = [
    [100001, "weapon", "武器", true],
    [110001, "robe", "衣袍", true],
    [120001, "boots", "靴履", true],
    [130001, "crown", "头冠", true],
    [140001, "pendant", "玉佩", true],
    [150001, "relic", "法宝", true],
    [200001, "pill", "丹药"],
    [300001, "material", "材料"],
    [400001, "manual", "功法"],
    [500001, "consumable", "消耗品"],
    [600001, "chest", "宝箱"],
    [900001, "special", "特殊物品"]
  ].map(([first, type, label, equipment = false]) =>
    Object.freeze({ first, last: first + 9998, type, label, equipment }));
  Object.freeze(ranges);

  function rangeOf(id) {
    return Number.isSafeInteger(id) && ranges.find(r => id >= r.first && id <= r.last) || null;
  }

  function build(rows) {
    const byId = new Map();
    for (const row of rows) {
      const id = row?.id;
      const fail = reason => { throw new Error("修仙物品 ID " + id + "：" + reason); };
      const range = rangeOf(id);
      if (!range) fail("编号不在允许范围内");
      if (byId.has(id)) fail("编号重复");
      const { name, type = range.type, quality = "普通", description = "", icon = "",
        bonuses = {}, minLevel = 1, maxStack = 1, sellPrice = 0 } = row;
      if (type !== range.type) fail("该编号属于" + range.label);
      if (typeof name !== "string" || !name.trim()) fail("缺少名称");
      if (typeof quality !== "string" || !quality.trim()) fail("品质无效");
      if (typeof description !== "string" || typeof icon !== "string") fail("描述和图标路径应为字符串");
      if (icon && (!/^assets\/[\w\u4e00-\u9fff./-]+(?:#g\d+)?$/u.test(icon) || icon.includes(".."))) fail("图标应位于 assets 目录");
      if (!bonuses || typeof bonuses !== "object" || Array.isArray(bonuses) ||
          !Object.values(bonuses).every(Number.isFinite)) fail("属性加成应为数值表");
      if (!Number.isInteger(minLevel) || minLevel < 1 || minLevel > 90) fail("等级应为 1 至 90");
      if (!Number.isSafeInteger(maxStack) || maxStack < 1 || (range.equipment && maxStack !== 1)) fail("堆叠上限无效，装备只能为 1");
      if (!Number.isSafeInteger(sellPrice) || sellPrice < 0) fail("售价应为非负整数");
      byId.set(id, Object.freeze({
        id, tier: row.tier, name: name.trim(), type, typeName: range.label, slot: range.equipment ? type : null,
        quality, description, icon, bonuses: Object.freeze({ ...bonuses }), minLevel, maxStack, sellPrice
      }));
    }
    return Object.freeze({
      ranges, rangeOf,
      get: id => byId.get(id) || null,
      list: type => Array.from(byId.values()).filter(item => !type || item.type === type),
      nextId(type) {
        const range = ranges.find(r => r.type === type);
        if (!range) return null;
        for (let id = range.first; id <= range.last; id++) if (!byId.has(id)) return id;
        return null;
      }
    });
  }

  window.MoyuItems = build(definitions);
})();
