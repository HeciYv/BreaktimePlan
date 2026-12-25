(function () {
  "use strict";

  const config = window.MoyuIslandConfig;
  const allCollections = config.collectionSeries.flatMap((series) => series.collections);
  const byId = (id) => document.getElementById(id);
  const setText = (id, value) => {
    const element = byId(id);
    const text = String(value);
    if (element.textContent !== text) element.textContent = text;
  };
  const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const integer = (value, fallback = 0) => Math.max(0, Math.floor(number(value, fallback)));
  const wholeCoins = (value) => Math.floor(Math.max(0, value) + 1e-9);
  const formatTime = (seconds) => {
    const total = Math.max(0, Math.ceil(seconds));
    return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
      .map((part) => String(part).padStart(2, "0")).join(":");
  };

  function updateGoldMedal(s) {
    const total = config.goldCollections.length;
    const owned = config.goldCollections.filter((item) => s.collections[item.id] > 0).length;
    const reached = total ? config.goldMedalTiers.filter((tier) => owned * 100 >= total * tier.percent).length : 0;
    s.goldMedalTier = Math.min(config.goldMedalTiers.length, Math.max(integer(s.goldMedalTier), reached,
      Array.isArray(s.seriesMedals) && s.seriesMedals.includes("gold-treasures") ? config.goldMedalTiers.length : 0));
    return { owned, total, percent: total ? owned * 100 / total : 0 };
  }

  function updateSeriesMedals(s) {
    updateGoldMedal(s);
    const earned = new Set(Array.isArray(s.seriesMedals) ? s.seriesMedals.filter((id) => typeof id === "string") : []);
    const awarded = [];
    config.collectionSeries.forEach((series) => {
      if (!earned.has(series.id) && series.collections.length && series.collections.every((item) => s.collections[item.id] > 0)) {
        earned.add(series.id);
        awarded.push(series);
      }
    });
    s.seriesMedals = Array.from(earned);
    return awarded;
  }

  function normalizeGame(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const level = Math.min(config.maxLevel, Math.max(1, integer(source.level, 1)));
    const idleUnlocked = source.idleUnlocked === true || integer(source.completedRuns) > 0 ||
      level >= config.idleUnlockLevel;
    const wasRunning = source.idleStatus === "running" && idleUnlocked &&
      (level < config.maxLevel || number(source.gameVersion) >= 5) && number(source.lastSettledAt) > 0;
    const legacyEnd = number(source.idleEndsAt);
    const legacyExpired = wasRunning && number(source.gameVersion, 1) < 2 &&
      legacyEnd > 0 && Date.now() >= legacyEnd;
    const running = wasRunning && !legacyExpired;
    const ended = source.idleStatus === "ended" || legacyExpired;
    const legacyPending = legacyExpired
      ? Math.max(0, legacyEnd - number(source.lastSettledAt)) / 60000 * config.coinsPerMinute(level)
      : 0;
    const carriedCoins = Math.max(0, number(source.pendingCoins)) + legacyPending + Math.max(0, number(source.coinRemainder));
    const carriedWhole = wholeCoins(carriedCoins);
    const collections = { ...(source.collections || {}) };
    allCollections.forEach((tier) => {
      collections[tier.id] = integer(source.collections && source.collections[tier.id]);
    });
    const normalized = {
      ...source,
      gameVersion: 11,
      level,
      coins: integer(source.coins) + carriedWhole,
      coinRemainder: Math.max(0, carriedCoins - carriedWhole),
      pendingIdleChests: integer(source.pendingIdleChests),
      chests: integer(source.chests) + integer(source.lotteryChests),
      lotteryTickets: integer(source.lotteryTickets),
      collections,
      completedRuns: integer(source.completedRuns),
      roundAwarded: source.roundAwarded === true && level === config.maxLevel,
      idleUnlocked,
      idleAccumulatedMs: Math.max(0, number(source.idleAccumulatedMs)),
      idleStatus: running ? "running" : ended ? "ended" : "ready",
      idleStartedAt: running || ended ? number(source.idleStartedAt) || number(source.lastSettledAt) : 0,
      idleStoppedAt: ended ? number(source.idleStoppedAt) || number(source.idleEndsAt) || number(source.lastSettledAt) : 0,
      nextIdleChestAt: running
        ? (number(source.gameVersion) >= 4 && number(source.nextIdleChestAt) > 0
          ? number(source.nextIdleChestAt) : Date.now() + config.idleChestIntervalSeconds * 1000)
        : 0,
      lastSettledAt: running ? number(source.lastSettledAt) : 0
    };
    delete normalized.idleEndsAt;
    delete normalized.idleRemainingSeconds;
    delete normalized.lotteryChests;
    delete normalized.pendingCoins;
    updateSeriesMedals(normalized);
    return normalized;
  }

  function medalArt(tier, locked) {
    const colors = locked ? { fill: "#dce1d9", edge: "#aab5aa", light: "#f1f3ed" } : config.medalTiers[tier];
    return '<svg viewBox="0 0 100 108" aria-hidden="true">' +
      '<path d="M25 5h19l11 30-15 9z" fill="' + colors.edge + '"/>' +
      '<path d="M56 5h19L60 44 45 35z" fill="' + colors.fill + '"/>' +
      '<path d="M29 7h6l15 30-5 3zM65 7h5L55 40l-5-3z" fill="' + colors.light + '" opacity=".8"/>' +
      '<circle cx="50" cy="67" r="33" fill="' + colors.edge + '"/>' +
      '<circle cx="50" cy="65" r="30" fill="' + colors.fill + '" stroke="' + colors.light + '" stroke-width="2"/>' +
      '<circle cx="50" cy="65" r="23" fill="none" stroke="' + colors.edge + '" stroke-width="1.5"/>' +
      '<path d="m50 46 5.7 11.6 12.8 1.9-9.3 9 2.2 12.8L50 75.3l-11.4 6 2.2-12.8-9.3-9 12.8-1.9z" fill="' + colors.light + '" stroke="' + colors.edge + '" stroke-width="1.4"/>' +
      '</svg>';
  }

  function collectionArt(tier, locked) {
    const color = locked ? "#d6dcd4" : tier.color;
    const edge = locked ? "#a7b2a7" : tier.edge;
    const shapes = {
      "garden-dewflower": '<path d="M50 45Q27 20 42 16q9-1 10 19 14-25 25-13 4 9-18 23 29-4 27 10-5 10-28 0 15 22 1 26-12 1-12-23-21 17-27 6-4-12 22-18-25-8-19-20 9-9 27 15z"/><circle cx="50" cy="46" r="7" fill="none"/>',
      "garden-bell": '<path d="M29 29q21-22 42 0l7 32q-28 13-56 0z"/><path d="M22 61q28-9 56 0M50 67v8" fill="none"/><circle cx="50" cy="78" r="5"/><path d="M43 23q7-14 14 0" fill="none"/>',
      "garden-vine": '<path d="M35 81Q73 55 45 14q40 23 17 51-12 15-27 16z"/><path d="M49 37Q23 35 23 19q23-1 26 18zM59 51q17-23 28-17-2 21-28 17zM43 68Q24 65 20 53q20-2 23 15z"/>',
      "garden-coronet": '<path d="M22 61q28 12 56 0l-5 15H27z"/><path d="M26 61l-7-26 19 15 12-33 12 33 19-15-7 26q-24 12-48 0z"/><circle cx="50" cy="47" r="6" fill="none"/>',
      "garden-rose": '<path d="M48 61q-24 3-29-18 5-21 25-19 17-17 31 1 16 9 9 27-10 17-36 9z"/><path d="M31 40q7-14 21-9 16-3 19 12-5 14-19 12-13-2-12-12 5-9 15-5 7 5 0 11" fill="none"/><path d="M49 61l-5 22m4-12q18-14 30-5-11 13-30 5z"/>',
      "ruin-shard": '<path d="M24 68l5-35 20-21 23 17 5 36-26 15z"/><path d="M49 12l-4 27 17 13-11 28M29 33l16 6 27-10" fill="none"/>',
      "ruin-lantern": '<path d="M38 22q12-15 24 0M32 32h36l-5 36H37zM30 32l20-12 20 12M35 69h30l5 8H30z"/><path d="M50 38q-13 14 0 23 13-9 0-23z" fill="none"/>',
      "ruin-tablet": '<path d="M24 20l40-5 13 12-4 49-47 5-7-15z"/><path d="M34 32l28-4m-29 15 30-4m-29 15 26-4m-23 16 20-3" fill="none"/>',
      "ruin-pearl": '<path d="M50 12l27 24-6 31-21 15-23-15-5-31z"/><circle cx="50" cy="47" r="17" fill="none"/><path d="M42 41q4-7 11-7" fill="none"/>',
      "ruin-gate": '<path d="M19 77V37l13-19 18-7 18 7 13 19v40H63V43L50 32 37 43v34z"/><path d="M19 49h18m26 0h18M25 31l14 8m22 0 14-8" fill="none"/>',
      white: '<path d="M16 53Q8 32 29 24Q39 10 50 25Q64 11 73 26Q92 32 84 53L58 74H42Z"/><path d="M50 68L27 30M50 68L39 23M50 68L51 24M50 68L64 23M50 68L76 31" fill="none"/>',
      blue: '<path d="M44 77V53L27 40 20 23 28 22 38 37 45 41 40 19 48 16 55 41 62 31 65 17 73 19 72 37 56 56 56 77Z"/>',
      purple: '<path d="M50 12L76 34 68 68 50 82 28 65 22 35Z"/><path d="M50 12L39 38 50 82 61 38ZM22 35l17 3 22 0 15-4" fill="none"/>',
      pink: '<circle cx="50" cy="48" r="28"/><path d="M24 63q26 25 52 0l-8 15H32Z"/><path d="M34 37q5-9 15-10" fill="none" stroke-width="5" stroke-linecap="round"/>',
      red: '<path d="M20 63Q15 40 31 27Q45 15 63 25Q83 36 78 53Q75 72 55 76L39 81Z"/><path d="M57 63q-19 1-23-15 0-13 13-17 14-2 19 11 3 12-8 16-11 3-15-6-3-8 5-11 7-2 9 5" fill="none"/>',
      gold: '<path d="M50 10l8 18 20-7-5 20 17 10-20 8 3 21-20-9-13 15-8-20-21 2 10-19-11-17 22-1Z"/><circle cx="50" cy="49" r="18" fill="none"/>',
      crown: '<path d="M17 31l18 15 15-25 15 25 18-15-8 34H25z"/><path d="M25 70h50v8H25z"/><circle cx="50" cy="50" r="5" fill="none"/>',
      compass: '<circle cx="50" cy="48" r="31"/><circle cx="50" cy="48" r="24" fill="none"/><path d="M50 24l8 24-8 24-8-24z"/><path d="M26 48h48" fill="none"/>',
      anchor: '<circle cx="50" cy="20" r="8" fill="none"/><path d="M47 28h6v33q12-2 19-14l-1-7 13 8-12 9v-5q-8 19-22 25Q36 73 28 54v5l-12-9 13-8-1 7q7 12 19 14z"/><path d="M34 36h32" fill="none"/>',
      diamond: '<path d="M15 36l15-18h40l15 18-35 43z"/><path d="M15 36h70M30 18l10 18 10 43 10-43 10-18M40 36l10-18 10 18" fill="none"/>',
      tear: '<path d="M50 10Q20 43 22 59q2 20 28 22 26-2 28-22Q80 43 50 10Z"/><path d="M35 48q-8 16 6 22" fill="none" stroke-width="4" stroke-linecap="round"/>',
      staff: '<path d="M47 37h6v43h-6z"/><path d="M50 9l7 13 14 4-11 10 2 13-12-6-12 6 2-13-11-10 14-4z"/><circle cx="50" cy="29" r="5" fill="none"/>',
      shell: '<path d="M22 69Q9 45 26 29 39 17 55 24 77 27 79 48 80 67 61 76L38 79Z"/><path d="M59 65q-20 4-24-12-3-13 11-18 14-3 20 10 5 12-7 17-10 4-16-3-4-7 3-12 7-4 10 3" fill="none"/>',
      mirror: '<ellipse cx="50" cy="35" rx="23" ry="27"/><ellipse cx="50" cy="35" rx="17" ry="21" fill="none"/><path d="M46 61h8l4 17H42z"/><path d="M42 26l-5 12" fill="none"/>',
      ring: '<path d="M31 42q-8 8-8 19 0 19 27 20 27-1 27-20 0-11-8-19l-8 6q7 7 7 15 0 10-18 11-18-1-18-11 0-8 7-15z"/><path d="M38 29l6-11h12l6 11-12 14z"/><path d="M38 29h24M44 18l6 11 6-11" fill="none"/>',
      wings: '<path d="M47 55Q27 56 11 23q21 4 38 21zM53 55q20 1 36-32-21 4-38 21z"/><path d="M43 49L22 31m19 25L25 43m32 6l21-18M59 56l16-13" fill="none"/><path d="M50 41l8 13-8 15-8-15z"/>'
    };
    return '<svg viewBox="0 0 100 94" aria-hidden="true"><g fill="' + color + '" stroke="' + edge +
      '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">' + (shapes[tier.art || tier.id] || shapes.gold) + '</g></svg>';
  }

  function mount(api) {
    let rawRef = null;
    let state = null;
    let cabinetKey = "";
    let collectionKey = "";
    let activeSeries = "";
    let shopKey = "";
    let saving = false;
    let dirty = false;
    let saveFailed = false;
    const guide = byId("medal-guide");
    config.medalTiers.forEach((tier) => {
      const item = document.createElement("span");
      const color = document.createElement("i");
      color.style.backgroundColor = tier.fill;
      item.append(color, document.createTextNode(tier.name));
      guide.appendChild(item);
    });
    const help = byId("game-help-tip");
    const odds = config.collectionTiers.filter((tier) => tier.weight > 0);
    const totalWeight = odds.reduce((sum, tier) => sum + tier.weight, 0);
    const percent = (value) => Number((value * 100).toFixed(2)) + "%";
    help.innerHTML = '<strong>玩法说明</strong>' +
      '<p>手动采集有 ' + (config.chestChancePerGather * 100) + '% 概率获得宝箱。挂机每满 ' +
      (config.idleChestIntervalSeconds / 60) + ' 分钟有 ' + (config.idleChestChance * 100) +
      '% 概率产出 1 个待领取宝箱。挂机金币自动进入钱包，每次达到 40 级必得 1 个宝箱。</p>' +
      '<p>每个宝箱获得 1 件藏品或 1 张抽奖券。奖励概率如下。</p>' +
      '<div class="help-odds">' + config.collectionTiers.map((tier) =>
        '<span>' + tier.tier + ' ' + percent(tier.weight / totalWeight * (1 - config.chestTicketChance)) + '</span>').join("") +
        '<span>抽奖券 ' + percent(config.chestTicketChance) + '</span></div>' +
      '<p>金色藏品的宝箱概率为 0%。金色藏品仅能通过后续抽奖获得，抽奖玩法正在筹备。</p>' +
      '<p>普通藏品先判定品质，再按系列权重抽取。新系列首次获得后显示在书架。</p>' +
      '<p>小岛商店可出售重复藏品，也可用金币购买同一种宝箱。</p>' +
      '<p>每满级一次，勋章依次从白色升至蓝色、紫色、粉色、红色。完成红色后，下一次满级获得新白色勋章。</p>' +
      '<p>集齐一个系列的全部不同藏品，可获得同名系列勋章。金色珍藏始终显示在书架首位，其勋章按 25%、50%、75%、100% 升为铜色、银色、金色、钻石色。</p>' +
      '<p>首次达到 5 级永久开放挂机。开启下一轮只重置等级，金币和挂机时间保留。</p>' +
      '<p>藏品首次获得时增加挂机产量，重复藏品只累计数量。</p>' +
      '<p>小岛按本机月份呈现春季、夏季、秋季和冬季氛围，同时继续跟随一天中的昼夜变化。</p>';
    const helpButton = byId("game-help-button");
    let helpPinned = false;
    function showHelp(open) {
      help.classList.toggle("is-open", open);
      helpButton.setAttribute("aria-expanded", String(open));
    }
    helpButton.parentElement.addEventListener("mouseenter", () => showHelp(true));
    helpButton.parentElement.addEventListener("mouseleave", () => { if (!helpPinned) showHelp(false); });
    helpButton.addEventListener("focus", () => showHelp(true));
    helpButton.addEventListener("blur", () => { if (!helpPinned) showHelp(false); });
    helpButton.addEventListener("click", () => { helpPinned = !helpPinned; showHelp(helpPinned); });
    helpButton.parentElement.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { helpPinned = false; showHelp(false); }
    });

    function collectionBonus(s) {
      return allCollections.reduce((sum, tier) => sum + (s.collections[tier.id] > 0 ? tier.bonus : 0), 0);
    }

    function productionRate(s) {
      return config.coinsPerMinute(s.level, s.idleUnlocked) * (1 + collectionBonus(s));
    }

    function drawCollection(random) {
      let roll = random * totalWeight;
      for (const tier of odds) {
        roll -= tier.weight;
        if (roll < 0) return drawSeriesCollection(tier);
      }
      return drawSeriesCollection(odds[odds.length - 1]);
    }

    function drawSeriesCollection(rarity) {
      const candidates = config.collectionSeries.map((series) => ({
        weight: series.chestWeight,
        items: series.collections.filter((item) => item.id === rarity.id || item.chestRarity === rarity.id)
      })).filter((entry) => entry.weight > 0 && entry.items.length);
      if (!candidates.length) return rarity;
      let roll = Math.random() * candidates.reduce((sum, entry) => sum + entry.weight, 0);
      const choice = candidates.find((entry) => (roll -= entry.weight) < 0) || candidates[candidates.length - 1];
      return choice.items[Math.min(choice.items.length - 1, Math.floor(Math.random() * choice.items.length))];
    }

    function drawChestReward() {
      const roll = Math.random();
      const collectionChance = 1 - config.chestTicketChance;
      if (roll >= collectionChance) return { type: "ticket" };
      return { type: "collection", tier: drawCollection(roll / collectionChance) };
    }

    function renderCollections(s, playable) {
      byId("chest-count").textContent = s.chests.toLocaleString("zh-CN");
      byId("open-chest").disabled = !playable || s.chests < 1;
      byId("collection-bonus").textContent = "+" + Math.round(collectionBonus(s) * 100) + "%";
      const key = allCollections.map((tier) => s.collections[tier.id]).join(",");
      if (collectionKey === key) return;
      collectionKey = key;
      const shelf = byId("series-shelf");
      shelf.replaceChildren();
      config.collectionSeries.forEach((series) => {
        const stats = seriesStats(s, series);
        if (!series.alwaysVisible && !stats.owned) return;
        const card = document.createElement("button");
        card.type = "button";
        card.className = "series-card";
        const art = document.createElement("span");
        art.className = "series-cover";
        art.innerHTML = collectionArt(series.collections[0], false);
        const title = document.createElement("strong");
        title.textContent = series.name;
        const bonus = document.createElement("span");
        bonus.className = "series-bonus";
        bonus.textContent = "挂机加成 +" + stats.bonus + "%";
        const progress = document.createElement("small");
        progress.textContent = "已收集 " + stats.owned + " / " + series.collections.length + " · 查看详情";
        card.append(art, title, bonus, progress);
        card.addEventListener("click", () => openSeries(series.id));
        shelf.append(card);
      });
      if (activeSeries) renderSeriesDetails(s, activeSeries);
    }

    function seriesStats(s, series) {
      const owned = series.collections.filter((item) => s.collections[item.id] > 0);
      return {
        owned: owned.length,
        bonus: Math.round(owned.reduce((sum, item) => sum + item.bonus, 0) * 100),
        maximum: Math.round(series.collections.reduce((sum, item) => sum + item.bonus, 0) * 100)
      };
    }

    function renderSeriesDetails(s, id) {
      const series = config.collectionSeries.find((entry) => entry.id === id);
      if (!series) return;
      const stats = seriesStats(s, series);
      setText("series-detail-title", series.name);
      setText("series-detail-description", series.description);
      setText("series-detail-stats", "已收集 " + stats.owned + " / " + series.collections.length +
        " · 当前挂机加成 +" + stats.bonus + "% · 全收集 +" + stats.maximum + "%");
      byId("series-detail-stats").textContent += series.id === "gold-treasures"
        ? " · 勋章：" + (config.goldMedalTiers[s.goldMedalTier - 1]?.name || "未获得")
        : " · " + (s.seriesMedals.includes(series.id) ? "同名勋章已获得" : "集齐可获同名勋章");
      const grid = byId("series-detail-grid");
      grid.replaceChildren();
      series.collections.forEach((item) => {
        const count = s.collections[item.id];
        const card = document.createElement("article");
        card.className = "series-item" + (count ? "" : " is-locked") + (item.tier === "金色" ? " is-gold" : "");
        card.style.setProperty("--collection-color", item.color);
        card.style.setProperty("--collection-edge", item.edge);
        card.innerHTML = '<div class="series-item-art">' + collectionArt(item, !count) + '</div>';
        const title = document.createElement("strong");
        title.textContent = item.name;
        const status = document.createElement("span");
        status.textContent = item.tier + "品质 · " + (count ? "持有 " + count : "未获得");
        const bonus = document.createElement("small");
        bonus.textContent = "挂机 +" + Math.round(item.bonus * 100) + "%";
        card.append(title, status, bonus);
        grid.append(card);
      });
    }

    function openSeries(id) {
      const s = current();
      const series = config.collectionSeries.find((entry) => entry.id === id);
      if (!series || (!series.alwaysVisible && !seriesStats(s, series).owned)) return;
      activeSeries = id;
      renderSeriesDetails(s, id);
      byId("series-dialog").showModal();
    }

    byId("series-close").addEventListener("click", () => byId("series-dialog").close());
    byId("series-dialog").addEventListener("close", () => { activeSeries = ""; });
    byId("series-dialog").addEventListener("click", (event) => {
      if (event.target === byId("series-dialog")) byId("series-dialog").close();
    });

    function shopFeedback(message) {
      setText("shop-feedback", message);
      return message;
    }

    function sellCollection(s, id, all, currency) {
      const tier = allCollections.find((item) => item.id === id);
      if (!tier || s.collections[id] <= 1) return "";
      const amount = all ? s.collections[id] - 1 : 1;
      const ticketSale = currency === "tickets";
      if (ticketSale && tier.tier !== "金色") return "";
      const price = ticketSale ? config.shop.goldTicketPrice : config.shop.sellPrices[tier.tier];
      if (!price) return "";
      const unit = ticketSale ? "张抽奖券" : "金币";
      if (all && amount > 1 && !window.confirm("出售「" + tier.name + "」多余的 " + amount + " 件，换取 " + amount * price + " " + unit + "？首件会保留。")) return "";
      s.collections[id] -= amount;
      if (ticketSale) s.lotteryTickets += amount * price;
      else s.coins += amount * price;
      return shopFeedback("已出售 " + amount + " 件「" + tier.name + "」，获得 " + amount * price + " " + unit);
    }

    function renderShop(s, playable, wallet) {
      setText("shop-coins", wallet.toLocaleString("zh-CN"));
      setText("shop-chest-count", s.chests.toLocaleString("zh-CN"));
      setText("shop-ticket-count", s.lotteryTickets.toLocaleString("zh-CN"));
      setText("lottery-ticket-count", s.lotteryTickets.toLocaleString("zh-CN"));
      setText("shop-buy", "购买宝箱 · " + config.shop.chestPrice + " 金币");
      byId("shop-buy").disabled = !playable || wallet < config.shop.chestPrice;
      byId("shop-open").disabled = !playable || s.chests < 1;
      const key = allCollections.map((tier) => s.collections[tier.id]).join(",") + ":" + playable;
      if (key === shopKey) return;
      shopKey = key;
      const list = byId("shop-sell-list");
      const scroll = list.parentElement;
      const scrollTop = scroll.scrollTop;
      list.replaceChildren();
      const duplicates = allCollections.filter((tier) => s.collections[tier.id] > 1 && config.shop.sellPrices[tier.tier]);
      byId("shop-empty").hidden = duplicates.length > 0;
      duplicates.forEach((tier) => {
        const row = document.createElement("li");
        row.className = "shop-sell-row" + (tier.tier === "金色" ? " is-gold" : "");
        const details = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = tier.name;
        const meta = document.createElement("small");
        const gold = tier.tier === "金色";
        meta.textContent = tier.tier + " · 多余 " + (s.collections[tier.id] - 1) + " 件 · " + config.shop.sellPrices[tier.tier] + " 金币/件" +
          (gold ? " 或 " + config.shop.goldTicketPrice + " 张抽奖券/件" : "");
        details.append(title, meta);
        const buttons = document.createElement("div");
        buttons.className = "shop-actions";
        const options = gold
          ? [[false, "coins"], [true, "coins"], [false, "tickets"], [true, "tickets"]]
          : [[false, "coins"], [true, "coins"]];
        options.forEach(([all, currency]) => {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = (all ? "出售多余" : "出售 1 件") + (gold ? (currency === "tickets" ? "换抽奖券" : "换金币") : "");
          button.disabled = !playable || (all && s.collections[tier.id] === 2);
          button.addEventListener("click", action((state) => sellCollection(state, tier.id, all, currency)));
          buttons.append(button);
        });
        row.append(details, buttons);
        list.append(row);
      });
      scroll.scrollTop = scrollTop;
    }

    function current() {
      const raw = api.getGame();
      if (raw !== rawRef) {
        state = normalizeGame(raw);
        api.setGame(state);
        rawRef = state;
        cabinetKey = "";
      }
      return state;
    }

    function elapsedSeconds(s, now) {
      if (!s.idleStartedAt) return Math.floor(s.idleAccumulatedMs / 1000);
      const end = s.idleStatus === "running" ? now : s.idleStoppedAt;
      return Math.floor((s.idleAccumulatedMs + Math.max(0, end - s.idleStartedAt)) / 1000);
    }

    function resumeIdle(s, now) {
      if (s.idleStatus === "ended" && s.idleStartedAt && s.idleStoppedAt) {
        s.idleAccumulatedMs += Math.max(0, s.idleStoppedAt - s.idleStartedAt);
      }
      s.idleStatus = "running";
      s.idleStartedAt = now;
      s.lastSettledAt = now;
      s.idleStoppedAt = 0;
      s.nextIdleChestAt = now + config.idleChestIntervalSeconds * 1000;
    }

    function accruedAt(s, now) {
      if (s.idleStatus !== "running") return s.coinRemainder;
      const elapsed = Math.max(0, now - s.lastSettledAt);
      return s.coinRemainder + elapsed / 60000 * productionRate(s);
    }

    function walletAt(s, now) {
      return s.coins + wholeCoins(accruedAt(s, now));
    }

    function rollIdleChests(trials) {
      const chance = config.idleChestChance;
      if (trials <= 0 || chance <= 0) return 0;
      if (chance >= 1) return trials;
      let wins = 0;
      let remaining = trials;
      const logFailure = Math.log1p(-chance);
      while (remaining > 0) {
        const gap = Math.floor(Math.log1p(-Math.random()) / logFailure) + 1;
        if (gap > remaining) break;
        remaining -= gap;
        wins += 1;
      }
      return wins;
    }

    function chestRollDue(s, now) {
      return s.idleStatus === "running" && s.nextIdleChestAt > 0 && now >= s.nextIdleChestAt;
    }

    function settle(s, now) {
      if (s.idleStatus !== "running") return 0;
      if (now > s.lastSettledAt) {
        const accrued = accruedAt(s, now);
        const amount = wholeCoins(accrued);
        s.coins += amount;
        s.coinRemainder = Math.max(0, accrued - amount);
        s.lastSettledAt = now;
      }
      if (!chestRollDue(s, now)) return 0;
      const interval = config.idleChestIntervalSeconds * 1000;
      const trials = Math.floor((now - s.nextIdleChestAt) / interval) + 1;
      const awarded = rollIdleChests(trials);
      s.pendingIdleChests += awarded;
      s.nextIdleChestAt += trials * interval;
      return awarded;
    }

    function feedback(message) {
      byId("game-feedback").textContent = message;
    }

    let latestMessage = "";
    let announceSave = false;
    async function commit(message, silent = false) {
      if (!silent) {
        latestMessage = message;
        announceSave = true;
        feedback(message + " · 保存中");
      }
      dirty = true;
      render();
      if (saving) return;
      saving = true;
      try {
        while (dirty) {
          dirty = false;
          const result = await api.save();
          if (!result) throw new Error("存档未连接");
        }
        saveFailed = false;
        if (announceSave) feedback(latestMessage + (api.isManual() ? " · 请导出 JSON 保存" : " · 已保存"));
        announceSave = false;
      } catch (_) {
        dirty = true;
        saveFailed = true;
        feedback("保存失败，当前进度仍在页面中。请重试保存。");
      } finally {
        saving = false;
      }
      render();
    }

    function canPlay() {
      return api.isConnected() && !saveFailed;
    }

    function renderCabinet(s) {
      const key = s.completedRuns + "|" + s.goldMedalTier + "|" + s.seriesMedals.join(",") + "|" + allCollections.map((item) => s.collections[item.id]).join(",");
      if (cabinetKey === key) return;
      cabinetKey = key;
      const completed = s.completedRuns;
      const earnedCount = Math.ceil(completed / config.medalTiers.length);
      const slots = earnedCount + (completed % config.medalTiers.length === 0 ? 1 : 0);
      const shelves = byId("medal-shelves");
      shelves.replaceChildren();
      const goldSeries = config.collectionSeries.find((series) => series.id === "gold-treasures");
      const appendSeriesMedal = (series) => {
        if (!series) return;
        const isGoldSeries = series.id === "gold-treasures";
        if (isGoldSeries) {
          const tier = config.goldMedalTiers[s.goldMedalTier - 1];
          const total = config.goldCollections.length;
          const owned = config.goldCollections.filter((item) => s.collections[item.id] > 0).length;
          const item = document.createElement("article");
          item.className = "medal-slot series-medal-slot gold-medal-tier-" + s.goldMedalTier + (tier ? "" : " is-locked");
          const colors = tier || { fill: "#cbd0c8", edge: "#929c92", light: "#eef0e9", ribbon: "#a2ada1" };
          item.innerHTML = '<div class="medal-art">' + seriesMedalArt(colors, s.goldMedalTier === 4) + '</div>';
          const title = document.createElement("strong");
          title.textContent = series.name;
          const label = document.createElement("span");
          label.textContent = tier ? tier.name + "品质 · 系列勋章" : "尚未达到铜色 25%";
          const progress = document.createElement("small");
          progress.textContent = owned + " / " + total + " · " + (total ? (owned * 100 / total).toFixed(1).replace(/\.0$/, "") : "0") + "%";
          item.append(title, label, progress);
          shelves.append(item);
          return;
        }
        const earned = s.seriesMedals.includes(series.id);
        const stats = seriesStats(s, series);
        const item = document.createElement("article");
        item.className = "medal-slot series-medal-slot" + (earned ? "" : " is-locked");
        item.innerHTML = '<div class="medal-art">' + seriesMedalArt() + '</div>';
        const title = document.createElement("strong");
        title.textContent = series.name;
        const label = document.createElement("span");
        label.textContent = earned ? "系列集齐勋章" : "系列勋章 · 未获得";
        const progress = document.createElement("small");
        progress.textContent = earned ? "已获得" : "已收集 " + stats.owned + " / " + series.collections.length;
        item.append(title, label, progress);
        shelves.append(item);
      };
      appendSeriesMedal(goldSeries);
      for (let index = 0; index < slots; index += 1) {
        const progress = Math.min(5, Math.max(0, completed - index * 5));
        const locked = progress === 0;
        const tier = Math.max(0, progress - 1);
        const item = document.createElement("article");
        item.className = "medal-slot" + (locked ? " is-locked" : "") + (progress > 0 && progress < 5 ? " is-current" : "");
        item.innerHTML = '<div class="medal-art">' + medalArt(tier, locked) + '</div>' +
          '<strong>等级勋章 ' + String(index + 1).padStart(2, "0") + '</strong>' +
          '<span>' + (locked ? "尚未获得" : config.medalTiers[tier].name + "品质") + '</span>' +
          '<small>' + (locked ? "满级 1 次获得" : "满级 " + progress + " / 5 次") + '</small>';
        shelves.appendChild(item);
      }
      const earnedSeries = config.collectionSeries.filter((series) => s.seriesMedals.includes(series.id));
      earnedSeries.filter((series) => series.id !== "gold-treasures").forEach(appendSeriesMedal);
      const seriesCount = earnedSeries.filter((series) => series.id !== "gold-treasures").length + (s.goldMedalTier > 0 ? 1 : 0);
      byId("cabinet-count").textContent = "已获得 " + (earnedCount + seriesCount) + " 枚 · 等级 " + earnedCount + " 枚 · 系列 " + seriesCount + " 枚";
    }

    function seriesMedalArt(colors = config.goldMedalTiers[2], diamond = false) {
      return '<svg viewBox="0 0 100 108" aria-hidden="true">' +
        '<path d="M26 5h18l12 31-16 8z" fill="' + colors.edge + '"/><path d="M56 5h18L60 44 44 35z" fill="' + colors.ribbon + '"/>' +
        '<path d="m31 7 13 30m21-30L52 39" stroke="' + colors.light + '" stroke-width="4"/>' +
        '<path d="m50 29 9 5 11-1 5 9 9 6-1 11 4 10-7 8-4 10-11 2-9 7-10-5-11-1-6-9-9-7 2-10-3-11 8-8 5-10 11-1z" fill="' + colors.edge + '"/>' +
        '<circle cx="50" cy="63" r="26" fill="' + colors.fill + '" stroke="' + colors.light + '" stroke-width="2"/>' +
        '<circle cx="50" cy="63" r="20" fill="' + colors.fill + '" stroke="' + colors.edge + '" stroke-width="1.5"/>' +
        (diamond
          ? '<path d="m35 59 7-9h16l7 9-15 17z" fill="' + colors.light + '" stroke="' + colors.edge + '"/><path d="M35 59h30m-23-9 8 26 8-26" fill="none" stroke="' + colors.edge + '"/>'
          : '<path d="m50 46 5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" fill="' + colors.light + '" stroke="' + colors.edge + '" stroke-width="1.5"/>') +
        '</svg>';
    }

    function render() {
      const s = current();
      const now = Date.now();
      const seconds = elapsedSeconds(s, now);
      const wallet = walletAt(s, now);
      const connected = api.isConnected();
      const playable = canPlay();
      const unlocked = s.idleUnlocked;
      const maxed = s.level >= config.maxLevel;
      const running = s.idleStatus === "running";
      const cost = maxed ? 0 : config.upgradeCost(s.level);
      const baseRate = config.coinsPerMinute(s.level, unlocked);
      const bonus = collectionBonus(s);
      const bonusRate = baseRate * bonus;
      const rateText = (value) => value.toLocaleString("zh-CN", { maximumFractionDigits: 4 });
      const round = s.completedRuns + (maxed && s.roundAwarded ? 0 : 1);

      setText("game-round-label", "第 " + round + " 轮");
      setText("game-level-badge", "Lv. " + s.level + " / " + config.maxLevel);
      byId("game-landscape").dataset.stage = String(s.level < 5 ? 1 : s.level < 15 ? 2 : s.level < 30 ? 3 : 4);
      setText("game-coins", wallet.toLocaleString("zh-CN"));
      setText("game-pending", s.pendingIdleChests.toLocaleString("zh-CN"));
      setText("game-completions", s.completedRuns + " 次");
      setText("game-status", !connected ? "等待连接存档" : running ? "正在挂机" : maxed ? "本轮已满级" : unlocked ? "可以开始挂机" : "手动采集中");
      setText("game-idle-label", formatTime(seconds));
      setText("game-idle-rate", !unlocked ? "首次达到 5 级开放挂机" : running ? "挂机运行中" : "开始挂机后按以下速度产出");
      setText("rate-base", rateText(baseRate) + " 枚/分");
      setText("rate-bonus-percent", "+" + rateText(bonus * 100) + "%");
      setText("rate-bonus", "+" + rateText(bonusRate) + " 枚/分");
      setText("rate-total", rateText(baseRate + bonusRate) + " 枚/分");
      byId("game-idle-progress").classList.toggle("is-running", running);

      byId("game-connect").hidden = connected && !api.isManual();
      byId("game-manual").hidden = connected;
      byId("game-export").hidden = !api.isManual();
      byId("game-gather").disabled = !playable || maxed;
      setText("game-gather-amount", "+" + config.manualCoins + " 金币");
      byId("game-claim").disabled = !playable || s.pendingIdleChests < 1;
      byId("game-start").disabled = !playable || !unlocked || running;
      setText("game-start", !unlocked ? "5 级解锁挂机" : running ? "挂机中" : "开始挂机");
      byId("game-upgrade").hidden = maxed;
      byId("game-upgrade").disabled = !playable || wallet < cost;
      setText("game-upgrade", "升级小岛 · " + cost + " 金币");
      setText("game-upgrade-hint", maxed ? "本轮已满级，可以开启下一轮"
        : wallet >= cost ? "金币足够，可以升级"
        : "升级还差 " + (cost - wallet) + " 枚金币");
      byId("game-next").hidden = !maxed;
      byId("game-next").disabled = !playable;
      byId("game-retry").hidden = !saveFailed;
      setText("island-coins", wallet.toLocaleString("zh-CN"));
      setText("island-level", "Lv. " + s.level);
      setText("island-time", formatTime(seconds));
      setText("island-home-status", !connected ? "未连接" : running ? "挂机中" : maxed ? "已满级" : unlocked ? "已解锁" : "手动采集");
      renderCabinet(s);
      renderCollections(s, playable);
      renderShop(s, playable, wallet);
    }

    function refresh() {
      const s = current();
      const now = Date.now();
      const due = chestRollDue(s, now);
      const checkpoint = s.idleStatus === "running" && now - s.lastSettledAt >= 30000;
      if (api.isConnected() && !saveFailed && (due || checkpoint)) {
        const awarded = settle(s, now);
        if (awarded) byId("collection-feedback").textContent = "挂机产出 " + awarded + " 个宝箱，等待领取";
        void commit(awarded ? "挂机产出 " + awarded + " 个宝箱，等待领取" : "挂机金币已自动入账", !awarded);
      } else {
        render();
      }
    }

    function action(handler) {
      return () => {
        if (!canPlay()) return;
        const s = current();
        const now = Date.now();
        const due = chestRollDue(s, now);
        const awarded = settle(s, now);
        const previousGoldTier = s.goldMedalTier;
        const message = handler(s, now);
        const medals = updateSeriesMedals(s);
        const goldMessage = s.goldMedalTier > previousGoldTier
          ? "金色珍藏勋章提升至" + config.goldMedalTiers[s.goldMedalTier - 1].name : "";
        const medalMessage = [goldMessage, ...medals.filter((series) => series.id !== "gold-treasures")
          .map((series) => "集齐「" + series.name + "」，获得同名勋章")].filter(Boolean).join(" · ");
        const chestMessage = awarded ? "挂机产出 " + awarded + " 个宝箱" : "";
        if (chestMessage) byId("collection-feedback").textContent = chestMessage;
        if (message || due || medals.length || goldMessage) void commit([message, chestMessage, medalMessage].filter(Boolean).join(" · ") || "挂机宝箱判定已完成");
        else render();
      };
    }

    byId("game-connect").addEventListener("click", async () => {
      const connected = await api.connect();
      feedback(connected ? "存档已连接，可以开始游戏。" : "连接未完成，请选择项目文件夹后继续。");
      refresh();
    });
    byId("game-manual").addEventListener("click", () => {
      api.startManual();
      feedback("手动存档已开启。已有进度可在设置页导入，退出前请导出 JSON。");
      refresh();
    });
    byId("game-export").addEventListener("click", () => {
      api.exportData();
      feedback("JSON 已下载，请放回项目文件夹并替换原存档。");
    });
    byId("game-gather").addEventListener("click", action((s) => {
      if (s.level >= config.maxLevel) return "";
      s.coins += config.manualCoins;
      if (Math.random() < config.chestChancePerGather) {
        s.chests += 1;
        return "金币已入钱包，额外获得 1 个宝箱";
      }
      return "采集到 " + config.manualCoins + " 枚金币，已放入钱包";
    }));
    const openUnifiedChest = action((s) => {
      if (s.chests < 1) return "";
      const reward = drawChestReward();
      s.chests -= 1;
      let message;
      if (reward.type === "ticket") {
        s.lotteryTickets += 1;
        message = "开启宝箱，获得 1 张抽奖券";
      } else {
        const tier = reward.tier;
        const newlyDiscovered = config.collectionSeries.find((series) =>
          !series.alwaysVisible && series.collections.includes(tier) && !seriesStats(s, series).owned);
        s.collections[tier.id] += 1;
        message = "获得" + tier.tier + "藏品「" + tier.name + "」" +
          (s.collections[tier.id] === 1 ? "，挂机加成已生效" : "，已累计数量");
        if (newlyDiscovered) message += "，已解锁「" + newlyDiscovered.name + "」系列";
      }
      byId("collection-feedback").textContent = message;
      shopFeedback(message);
      return message;
    });
    byId("open-chest").addEventListener("click", openUnifiedChest);
    byId("shop-open").addEventListener("click", openUnifiedChest);
    byId("shop-buy").addEventListener("click", action((s) => {
      const price = config.shop.chestPrice;
      if (s.coins < price) return "";
      s.coins -= price;
      s.chests += 1;
      return shopFeedback("已购买 1 个宝箱，已加入共同库存");
    }));
    byId("game-claim").addEventListener("click", action((s) => {
      const amount = s.pendingIdleChests;
      if (!amount) return "";
      s.chests += amount;
      s.pendingIdleChests = 0;
      return "已领取 " + amount + " 个挂机宝箱";
    }));
    byId("game-start").addEventListener("click", action((s, now) => {
      if (!s.idleUnlocked || s.idleStatus === "running") return "";
      resumeIdle(s, now);
      return "挂机已开始，关闭网页后仍按时间结算";
    }));
    byId("game-upgrade").addEventListener("click", action((s, now) => {
      if (s.level >= config.maxLevel) return "";
      const cost = config.upgradeCost(s.level);
      if (s.coins < cost) return "";
      s.coins -= cost;
      s.level += 1;
      if (s.level >= config.idleUnlockLevel) s.idleUnlocked = true;
      if (s.level === config.maxLevel) {
        if (!s.roundAwarded) {
          s.completedRuns += 1;
          s.chests += 1;
          s.roundAwarded = true;
        }
        const tier = (s.completedRuns - 1) % config.medalTiers.length;
        return "达到满级，勋章晋升为" + config.medalTiers[tier].name + "品质，获得 1 个宝箱";
      }
      return s.level === config.idleUnlockLevel && s.completedRuns === 0 ? "升至 5 级，挂机功能已开放" : "小岛升至 " + s.level + " 级";
    }));
    byId("game-next").addEventListener("click", action((s, now) => {
      if (s.level < config.maxLevel || !s.roundAwarded) return "";
      if (!window.confirm("开启下一轮将等级重置为 1 级。金币、挂机时间和已解锁的挂机功能都会保留。继续吗？")) return "";
      s.level = 1;
      s.idleUnlocked = true;
      if (s.idleStatus === "ended" && s.idleStartedAt) resumeIdle(s, now);
      s.roundAwarded = false;
      return "新一轮已开启，从 1 级开始";
    }));
    byId("game-retry").addEventListener("click", () => { void commit("进度已重试保存"); });
    window.addEventListener("beforeunload", (event) => {
      if (saving || dirty || saveFailed) {
        event.preventDefault();
        event.returnValue = "";
      }
    });
    refresh();
    return { refresh };
  }

  window.MoyuIsland = { mount };
}());
