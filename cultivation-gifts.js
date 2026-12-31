(() => {
  // 每个礼包独占一个特殊物品编号。已发布的编号不要复用。
  // 修改 rewards 只影响今后发出的礼包。停止发放用 enabled: false。
  const gifts = [
    {
      id: 900001, name: "新手礼包", enabled: true,
      minLevel: 1,
      rewards: [
        { itemId: 400001, quantity: 1 },
        { itemId: 400002, quantity: 1 },
      ]
    },
  ];

  const definitions = gifts.map(({ id, name }) => ({
    id, name, type: "special", icon: "assets/dao-gift.svg"
  }));

  function validRewards(rows) {
    return Array.isArray(rows) && rows.length > 0 && rows.every(row => {
      const def = window.MoyuItems.get(row?.itemId);
      return def && !def.slot && !gifts.some(g => g.id === row.itemId) &&
        Number.isSafeInteger(row.quantity) && row.quantity > 0 &&
        Math.ceil(row.quantity / def.maxStack) <= 10000;
    });
  }

  function deliver(state, now = Date.now()) {
    const { bag, issuedGifts } = state.inventory;
    for (const gift of gifts) {
      if (!gift.enabled || issuedGifts.includes(gift.id) || state.level < (gift.minLevel ?? 1)) continue;
      if (gift.startsAt && !(now >= Date.parse(gift.startsAt))) continue;
      if (gift.endsAt && !(now < Date.parse(gift.endsAt))) continue;
      if (!validRewards(gift.rewards)) {
        console.warn(gift.name + "内容无效，暂缓发放");
        continue;
      }
      bag.unshift({ itemId: gift.id, quantity: 1, rewards: gift.rewards.map(r => ({ ...r })) });
      issuedGifts.push(gift.id);
    }
  }

  function isGift(item) {
    return !!item && gifts.some(g => g.id === item.itemId);
  }

  function contents(item) {
    if (!isGift(item) || !validRewards(item.rewards)) return "";
    return item.rewards.map(r => window.MoyuItems.get(r.itemId).name + " ×" + r.quantity).join("、");
  }

  function open(inventory, item) {
    const index = inventory.bag.indexOf(item);
    if (index < 0 || !contents(item)) return false;
    const next = { bag: inventory.bag.map(entry => ({ ...entry })) };
    next.bag.splice(index, 1);
    for (const row of item.rewards) window.MoyuInventory.add(next, row.itemId, row.quantity);
    inventory.bag = next.bag;
    return true;
  }

  window.MoyuGifts = { definitions, deliver, isGift, contents, open };
})();
