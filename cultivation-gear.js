(() => {
  "use strict";
  // 名称、倍率、权重。品阶由定义决定，品质保存在每件装备上。
  const qualities = [
    ["普通", 1, 50], ["精良", 1.2, 30], ["稀有", 1.5, 15],
    ["史诗", 2, 4], ["传说", 3, 1]
  ];
  const thresholds = [[2, "speed", 5], [4, "yield", 10]];
  const stats = {
    speed: "修炼速度", offline: "离线修为", trial: "渡劫成功率", protection: "失败减损",
    attack: "攻击", defense: "防御", travel: "历练提速", luck: "稀有掉落", yield: "历练收益"
  };
  const slots = ["attack", "defense", "travel", "speed", "luck", "trial"];
  // 套装、品阶、基础攻击、六件套名称与效果、六部位名称。
  const sets = [
    ["青云","凡器",10,"初入仙途","speed",5,"青锋剑 青云道袍 逐风布履 清心木冠 养气玉佩 聚灵葫芦"],
    ["玄灵","灵器",30,"灵气汇聚","speed",10,"玄铁灵剑 玄灵法衣 踏云靴 凝神灵冠 碧落灵佩 青木灵鼎"],
    ["沧澜","宝器",80,"海纳百川","offline",15,"沧澜剑 沧海玄袍 凌波云靴 寒月宝冠 海心玉佩 镇海珠"],
    ["紫霄","法器",200,"雷霆庇护","trial",5,"紫霄雷剑 紫霞仙衣 惊雷履 紫霄星冠 护魂紫玉 九霄雷印"],
    ["太虚","道器",500,"道心通明","speed",20,"太虚斩魂剑 太虚无相袍 流光幻影靴 天心神冠 玲珑道心佩 太虚神镜"],
    ["破空","玄器",1200,"虚空穿梭","shorten",20,"破空裂天剑 虚空玄衣 咫尺天涯履 寰宇玄冠 乾坤虚空佩 山河乾坤图"],
    ["混元","圣器",3000,"阴阳相生","protection",50,"混元无极剑 混元圣袍 赤焰踏天靴 五行圣冠 阴阳双生佩 混元圣鼎"],
    ["九天","仙器",8000,"仙人指路","speed",30,"九天诛邪剑 九天金缕仙衣 御天仙履 金阙仙冠 天道长生佩 九转金莲"],
    ["鸿蒙","神器",20000,"万劫不灭","luck",50,"鸿蒙开天剑 万劫不灭仙衣 踏碎星河履 太初神冠 永恒天命佩 鸿蒙造化钟"]
  ].map(([name, rank, attack, title, key, value, names], index) => ({
    name, rank, title, names: names.split(" "), effects: [...thresholds, [6, key, value]],
    values: [attack, attack / 2, 2*(index+1), 3*(index+1), 2*(index+1), index+1]
  }));
  const definitions = sets.flatMap((set, tier) => set.names.map((name, slot) => {
    const id = 100001 + slot * 10000 + tier;
    return { id, name, tier, minLevel: 1 + tier * 10, icon: "assets/gear.svg#g" + id,
      bonuses: { [slots[slot]]: set.values[slot] } };
  }));

  const round = n => Math.round(n * 100) / 100;
  function detail(item) {
    const def = window.MoyuItems.get(item?.itemId);
    if (!Number.isInteger(def?.tier)) return null;
    const [quality, multiplier] = qualities.find(q => q[0] === item.quality) || qualities[0];
    const [key, base] = Object.entries(def.bonuses)[0];
    return { def, quality, key, value: round(base * multiplier), set: sets[def.tier] };
  }
  function summary(worn, level) {
    const counts = sets.map(() => 0);
    const totals = { speed:0, trial:0, offline:0, protection:0 };
    function add(key, value) { totals[key] = round((totals[key] || 0) + value); }
    for (const [slot, item] of Object.entries(worn)) {
      const part = detail(item);
      if (!part || part.def.slot !== slot || level < part.def.minLevel) continue;
      counts[part.def.tier]++;
      add(part.key, part.value);
    }
    counts.forEach((count, i) => {
      for (const [limit, key, value] of sets[i].effects) if (count >= limit) add(key, value);
    });
    return { totals, counts };
  }
  function label(key, value) {
    if (key === "shorten") return "历练时间 −" + value + "%";
    const unit = key === "trial" ? " 个百分点" : ["attack","defense"].includes(key) ? "" : "%";
    return stats[key] + " +" + value + unit;
  }
  function reward(level, random = Math.random) {
    const set = sets[Math.floor((level - 1) / 10)];
    const stage = (level - 1) % 10;
    const slot = stage < 6 ? stage : Math.floor(random() * 6);
    let roll = random() * qualities.reduce((sum, q) => sum + q[2], 0);
    const quality = qualities.find(q => (roll -= q[2]) < 0)[0];
    return { itemId: definitions[sets.indexOf(set)*6 + slot].id, quality, quantity: 1 };
  }
  window.MoyuGear = { definitions, qualities, sets, summary, detail, label, reward };
})();
