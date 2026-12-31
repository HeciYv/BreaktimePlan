(function () {
  "use strict";

  const config = {
    maxLevel: 40,
    idleUnlockLevel: 5,
    manualCoins: 1,
    chestChancePerGather: 0.05,
    idleChestIntervalSeconds: 1 * 60,
    idleChestChance: 0.45,
    chestTicketChance: 0.05,
    // 常驻抽奖独立于宝箱。先按权重选择奖项，同品质藏品等概率。
    draw: {
      cost: 100, pity: 180,
      rewards: [
        { name: "金色", weight: 0.5 },
        { name: "红色", weight: 2 },
        { name: "粉色", weight: 5.5 },
        { name: "紫色", weight: 10 },
        { name: "蓝色", weight: 15 },
        { name: "白色", weight: 23 },
        { name: "金币", weight: 26, currency: "coins", amount: 20 },
        { name: "抽奖券", weight: 18, currency: "lotteryTickets", amount: 5 }
      ]
    },
    shop: {
      chestPrice: 100,
      goldTicketPrice: 3,
      sellPrices: { "白色": 10, "蓝色": 25, "紫色": 60, "粉色": 120, "红色": 250, "金色": 600 }
    },
    collectionTiers: [
      { id: "white", name: "潮汐贝壳", tier: "白色", color: "#dce2dd", edge: "#91a69e", bonus: 0.01, weight: 45 },
      { id: "blue", name: "蓝海珊瑚", tier: "蓝色", color: "#80b6dc", edge: "#407fa9", bonus: 0.02, weight: 28 },
      { id: "purple", name: "月光晶石", tier: "紫色", color: "#b394dc", edge: "#7854a5", bonus: 0.04, weight: 16 },
      { id: "pink", name: "晚霞珍珠", tier: "粉色", color: "#e5a4bd", edge: "#b96c8b", bonus: 0.07, weight: 8 },
      { id: "red", name: "赤焰海螺", tier: "红色", color: "#db7b70", edge: "#a4473e", bonus: 0.12, weight: 3 }
    ],
    // 金色藏品逐件配置。新增条目时使用全局唯一的 id，可分别设置 bonus 和 art。
    goldCollections: [
      { id: "gold", art: "gold", name: "太阳之心", tier: "金色", color: "#e9c265", edge: "#a57c29", bonus: 0.20 },
      { id: "gold-diamond", art: "diamond", name: "钻石", tier: "金色", color: "#f0d88b", edge: "#ae8434", bonus: 0.21 },
      { id: "gold-ocean-tear", art: "tear", name: "海洋之泪", tier: "金色", color: "#eacb76", edge: "#a47b2b", bonus: 0.22 },
      { id: "gold-crown", art: "crown", name: "黄金王冠", tier: "金色", color: "#edc65f", edge: "#a47a25", bonus: 0.23 },
      { id: "gold-compass", art: "compass", name: "星海罗盘", tier: "金色", color: "#e8c978", edge: "#99712b", bonus: 0.24 },
      { id: "gold-anchor", art: "anchor", name: "远航船锚", tier: "金色", color: "#dfbc65", edge: "#9b7429", bonus: 0.25 },
      { id: "gold-scepter", art: "staff", name: "日曜权杖", tier: "金色", color: "#f2cf6e", edge: "#ac8029", bonus: 0.26 },
      { id: "gold-conch", art: "shell", name: "黄金海螺", tier: "金色", color: "#eac486", edge: "#aa7d39", bonus: 0.27 },
      { id: "gold-mirror", art: "mirror", name: "月轮宝镜", tier: "金色", color: "#ecd498", edge: "#a58a48", bonus: 0.28 },
      { id: "gold-ring", art: "ring", name: "深海王戒", tier: "金色", color: "#e6bd58", edge: "#987123", bonus: 0.29 },
      { id: "gold-wings", art: "wings", name: "黄金羽翼", tier: "金色", color: "#f2d385", edge: "#ae8434", bonus: 0.30 }
    ],
    ruinCollections: [
      { id: "ruin-shard", art: "ruin-shard", chestRarity: "white", name: "遗迹石片", tier: "白色", color: "#dce2dd", edge: "#91a69e", bonus: 0.01 },
      { id: "ruin-lantern", art: "ruin-lantern", chestRarity: "blue", name: "幽蓝灯盏", tier: "蓝色", color: "#80b6dc", edge: "#407fa9", bonus: 0.02 },
      { id: "ruin-tablet", art: "ruin-tablet", chestRarity: "purple", name: "符文石碑", tier: "紫色", color: "#b394dc", edge: "#7854a5", bonus: 0.04 },
      { id: "ruin-pearl", art: "ruin-pearl", chestRarity: "pink", name: "遗梦晶核", tier: "粉色", color: "#e5a4bd", edge: "#b96c8b", bonus: 0.07 },
      { id: "ruin-gate", art: "ruin-gate", chestRarity: "red", name: "赤潮之门", tier: "红色", color: "#db7b70", edge: "#a4473e", bonus: 0.12 }
    ],
    gardenCollections: [
      { id: "garden-dewflower", art: "garden-dewflower", chestRarity: "white", name: "星露花", tier: "白色", color: "#dce2dd", edge: "#91a69e", bonus: 0.01 },
      { id: "garden-bell", art: "garden-bell", chestRarity: "blue", name: "蔚蓝风铃", tier: "蓝色", color: "#80b6dc", edge: "#407fa9", bonus: 0.02 },
      { id: "garden-vine", art: "garden-vine", chestRarity: "purple", name: "紫晶藤", tier: "紫色", color: "#b394dc", edge: "#7854a5", bonus: 0.04 },
      { id: "garden-coronet", art: "garden-coronet", chestRarity: "pink", name: "霞光花冠", tier: "粉色", color: "#e5a4bd", edge: "#b96c8b", bonus: 0.07 },
      { id: "garden-rose", art: "garden-rose", chestRarity: "red", name: "赤曜玫瑰", tier: "红色", color: "#db7b70", edge: "#a4473e", bonus: 0.12 }
    ],
    // 金色珍藏勋章按不同金色藏品的收集比例升级。
    goldMedalTiers: [
      { name: "铜色", percent: 25, fill: "#bd8053", edge: "#86502e", light: "#f1c29a", ribbon: "#9b6846" },
      { name: "银色", percent: 50, fill: "#b7c6cf", edge: "#718894", light: "#edf5fa", ribbon: "#8099a7" },
      { name: "金色", percent: 75, fill: "#e0b451", edge: "#a57830", light: "#fff0b7", ribbon: "#ad853e" },
      { name: "钻石色", percent: 100, fill: "#8ed6e8", edge: "#538cac", light: "#e1fbff", ribbon: "#6a9fc0" }
    ],
    medalTiers: [
      { name: "白色", fill: "#e6e7e2", edge: "#9baba6", light: "#ffffff" },
      { name: "蓝色", fill: "#70acd4", edge: "#397da8", light: "#c9e8fb" },
      { name: "紫色", fill: "#ad88d2", edge: "#7853a0", light: "#e7d6fa" },
      { name: "粉色", fill: "#e6a0bd", edge: "#b86b91", light: "#ffe0ec" },
      { name: "红色", fill: "#d77569", edge: "#a74740", light: "#ffd1c2" }
    ],
    // 每轮增加首轮基础费用的百分比，不复利。
    upgradeIncreasePercent: 10,
    upgradeCost(level, completedRuns = 0) {
      const early = [3, 5, 7, 10];
      const step = level - 5;
      const base = level < 5 ? early[level - 1] : Math.ceil(10 + 2 * step + 0.16 * step * step);
      return Math.ceil(base * (100 + completedRuns * config.upgradeIncreasePercent) / 100);
    },
    coinsPerMinute(level, idleUnlocked = false) {
      return level < 5 ? (idleUnlocked ? 1 : 0) : 1 + 0.5 * (level - 5);
    }
  };
  // 新系列在这里注册。藏品 id 必须全局唯一，宝箱藏品用 chestRarity 对应品质权重。
  config.collectionSeries = [
    // 后续金色藏品统一添加到 goldCollections，书架会自动展示。
    { id: "gold-treasures", name: "金色珍藏", description: "金色品质藏品的专属系列。", alwaysVisible: true,
      chestWeight: 0, collections: config.goldCollections },
    { id: "island-original", name: "小岛初藏", description: "小岛出产的海岸藏品。", alwaysVisible: true,
      chestWeight: 75, collections: config.collectionTiers },
    { id: "deep-ruins", name: "深海遗迹", description: "沉入海底的古老遗迹藏品。",
      chestWeight: 25, collections: config.ruinCollections },
    { id: "starlight-garden", name: "星辉花园", description: "在星光下生长的花草珍藏。",
      chestWeight: 25, collections: config.gardenCollections }
  ];
  window.MoyuIslandConfig = config;
}());
