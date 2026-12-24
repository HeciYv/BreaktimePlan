// Regenerate the local holiday artwork with Node.js and Google Chrome.
// The website uses the PNG files one directory above this script.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");

const outputDir = path.resolve(__dirname, "..");
const chrome = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const width = 720;
const height = 720;
const palettes = {
  "new-year": ["#435d91", "#a49bc8", "#f4bfa4", "#6376a6", "#394d78"],
  "spring-festival": ["#eeb69e", "#f4cba8", "#f8e0b5", "#c66054", "#9d4245"],
  "qingming": ["#c4dcd3", "#e0e9d5", "#f4e8c9", "#6da297", "#4e807b"],
  "labor-day": ["#f5d28b", "#f5dfaa", "#f8e7c1", "#9cae70", "#658b65"],
  "dragon-boat": ["#b5d8ce", "#dce8d1", "#f4e2b7", "#68a79d", "#487d7d"],
  "mid-autumn": ["#565c8c", "#9d91b0", "#e9bcaa", "#777da4", "#50577d"],
  "national-day": ["#eeb699", "#f3d0a4", "#f7e3bd", "#bd6b57", "#914d46"]
};

function random(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function circle(x, y, r, fill, opacity = 1) {
  return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '" opacity="' + opacity + '"/>';
}

function cloud(x, y, scale, color, opacity = 1) {
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + scale + ')" opacity="' + opacity + '">' +
    '<path d="M0 23 Q12 10 27 15 Q35 0 52 6 Q64 5 70 17 Q85 14 96 25 L108 29 H0Z" fill="' + color + '"/>' +
    '<path d="M8 34 H89 M32 39 H104" fill="none" stroke="' + color + '" stroke-width="3" stroke-linecap="round"/></g>';
}

function sparkle(x, y, r, color) {
  return '<path d="M' + x + ' ' + (y-r) + ' Q' + x + ' ' + y + ' ' + (x+r) + ' ' + y +
    ' Q' + x + ' ' + y + ' ' + x + ' ' + (y+r) + ' Q' + x + ' ' + y + ' ' + (x-r) + ' ' + y +
    ' Q' + x + ' ' + y + ' ' + x + ' ' + (y-r) + 'Z" fill="' + color + '"/>';
}

function flower(x, y, r, petal, center) {
  let petals = "";
  for (let i = 0; i < 5; i++) {
    petals += '<ellipse cx="' + x + '" cy="' + (y-r*0.6) + '" rx="' + (r*0.43) + '" ry="' + (r*0.7) +
      '" fill="' + petal + '" transform="rotate(' + (i*72) + ' ' + x + ' ' + y + ')"/>';
  }
  return petals + circle(x, y, r*0.26, center);
}

function hills(p) {
  return '<path d="M0 433 Q82 350 172 397 T336 367 Q425 295 514 365 T720 336 V720 H0Z" fill="' + p[3] + '" opacity=".64"/>' +
    '<path d="M0 479 Q100 403 216 454 T418 414 Q530 353 620 411 T720 400 V720 H0Z" fill="' + p[3] + '"/>' +
    '<path d="M0 545 Q114 467 245 509 T456 483 Q588 427 720 468 V720 H0Z" fill="' + p[4] + '"/>';
}

function ripples(color, start = 520) {
  let result = "";
  const rng = random(29);
  for (let i = 0; i < 44; i++) {
    const x = Math.round(rng()*720), y = Math.round(start+rng()*(720-start));
    const length = Math.round(13+rng()*54);
    result += '<path d="M' + x + ' ' + y + ' q' + (length/2) + ' -3 ' + length + ' 0" fill="none" stroke="' +
      color + '" stroke-width="2" stroke-linecap="round" opacity=".55"/>';
  }
  return result;
}

function fireworks(x, y, radius, color, seed) {
  const rng = random(seed);
  let result = "";
  for (let i = 0; i < 34; i++) {
    const angle = Math.PI*2*i/34, r = radius*(0.73+rng()*0.27);
    const x1 = x + Math.cos(angle)*r*0.25, y1 = y + Math.sin(angle)*r*0.25;
    const x2 = x + Math.cos(angle)*r, y2 = y + Math.sin(angle)*r + r*0.12;
    result += '<path d="M' + x1 + ' ' + y1 + ' Q' + ((x1+x2)/2) + ' ' + (y1+(y2-y1)*0.28) + ' ' + x2 + ' ' + y2 +
      '" fill="none" stroke="' + color + '" stroke-width="2.8" stroke-linecap="round" opacity=".9"/>';
    result += circle(x2, y2, 2.8, color);
  }
  return result + circle(x, y, 5, color);
}

function skyline(color, windows, baseline) {
  const rng = random(12);
  let result = "";
  for (let x = 245; x < 740; x += 29) {
    const h = 38 + Math.round(rng()*107), w = 22 + Math.round(rng()*7), top = baseline-h;
    result += '<path d="M' + x + ' ' + baseline + ' V' + top + ' h' + w + ' V' + baseline + 'Z" fill="' + color + '"/>';
    for (let yy = top+10; yy < baseline-8; yy += 14) {
      for (let xx = x+5; xx < x+w-3; xx += 9) {
        if (rng() > 0.28) result += '<rect x="' + xx + '" y="' + yy + '" width="3.5" height="5" rx="1" fill="' + windows + '" opacity=".8"/>';
      }
    }
  }
  return result;
}

function lantern(x, y, scale) {
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + scale + ')">' +
    '<path d="M0 -110 V-52" stroke="#9b5544" stroke-width="3"/>' +
    '<rect x="-22" y="-56" width="44" height="9" rx="3" fill="#e1b05e"/>' +
    '<ellipse cy="0" rx="48" ry="48" fill="url(#lantern)"/>' +
    '<ellipse cy="0" rx="29" ry="48" fill="none" stroke="#f5a17b" stroke-width="2"/>' +
    '<path d="M0 -47 V47 M-43 -18 Q0 -5 43 -18 M-43 18 Q0 30 43 18" stroke="#f7ae80" stroke-width="2" fill="none"/>' +
    '<rect x="-20" y="45" width="40" height="9" rx="3" fill="#e1b05e"/>' +
    '<path d="M0 54 V68 M-8 71 H8 L12 103 H-12Z" stroke="#d69b4f" stroke-width="3" fill="#c95040"/>' +
    '<path d="M-4 75 V98 M4 75 V98" stroke="#f5bf75" stroke-width="2"/></g>';
}

function scene(name, p) {
  if (name === "new-year") {
    const rng = random(31);
    let stars = "";
    for (let i = 0; i < 55; i++) stars += circle(Math.round(rng()*720), Math.round(rng()*360), 1.5+rng()*2, "#fff1cc", .8);
    return stars + fireworks(530, 150, 115, "#ffd991", 5) + fireworks(667, 278, 69, "#f5b8c6", 8) +
      sparkle(406, 78, 12, "#fff0bf") + skyline(p[4], "#f8d69c", 580) +
      '<path d="M0 580 Q170 552 350 592 T720 575 V720 H0Z" fill="#5f73a1"/>' + ripples("#efc6a5", 593);
  }
  if (name === "spring-festival") {
    let blossoms = "";
    [[628,38,14],[591,54,11],[555,77,13],[522,95,11],[673,67,15],[697,94,10],[641,91,9]].forEach(
      (v) => { blossoms += flower(v[0],v[1],v[2],"#e88a77","#f5cd80"); });
    return hills(p) + cloud(420, 312, 1.0, "#f8d9a7", .9) +
      '<path d="M720 28 Q650 24 592 54 Q556 74 508 105 M640 41 Q601 26 567 17 M682 30 Q675 73 647 95" fill="none" stroke="#814c42" stroke-width="8" stroke-linecap="round"/>' +
      blossoms + lantern(554, 175, .92) + lantern(682, 258, .68) +
      cloud(370, 520, 1.4, "#eebc86", .75) + ripples("#e7a778", 610);
  }
  if (name === "qingming") {
    let rain = "";
    const rng = random(56);
    for (let i = 0; i < 60; i++) {
      const x = Math.round(250+rng()*470), y = Math.round(rng()*450);
      rain += '<path d="M' + x + ' ' + y + ' l-5 13" stroke="#79a79e" stroke-width="2" opacity=".48" stroke-linecap="round"/>';
    }
    let leaves = "";
    for (let i = 0; i < 16; i++) {
      const x = 570+(i%4)*35, y = 60+Math.floor(i/4)*35+(i%3)*9;
      leaves += '<path d="M' + x + ' ' + y + ' q-22 24 -13 48 q16 -18 13 -48Z" fill="#679e75" opacity=".8"/>';
    }
    return hills(p) + cloud(365, 324, 1.45, "#e9edda", .84) + rain +
      '<path d="M720 19 Q643 15 556 74 M704 20 Q664 68 646 133 M661 33 Q613 71 582 144" fill="none" stroke="#527e62" stroke-width="7" stroke-linecap="round"/>' +
      leaves + '<path d="M0 594 Q150 564 320 603 T720 571 V720 H0Z" fill="#8dbeb1"/>' + ripples("#d6e7d5", 604);
  }
  if (name === "labor-day") {
    let blooms = "";
    const rng = random(77);
    for (let i = 0; i < 25; i++) {
      const x = 370+Math.round(rng()*345), y = 535+Math.round(rng()*180), r = 6+Math.round(rng()*10);
      blooms += '<path d="M' + x + ' ' + y + ' q-8 16 -5 34" stroke="#668259" stroke-width="3" fill="none"/>' +
        flower(x,y,r,["#fff1cd","#e89b7e","#f1c354"][i%3],"#b5823f");
    }
    return circle(562, 147, 67, "#f9e49d", .9) + cloud(363, 133, 1.12, "#fff0c9", .8) +
      cloud(610, 234, .85, "#fff0c9", .8) + hills(p) +
      '<path d="M0 598 Q150 525 320 565 T720 516 V720 H0Z" fill="#a7b578"/>' +
      '<path d="M0 653 Q160 570 337 609 T720 570" fill="none" stroke="#d4cc8d" stroke-width="13" opacity=".8"/>' + blooms;
  }
  if (name === "dragon-boat") {
    return hills(p) + cloud(406, 295, 1.15, "#eef0d9", .8) +
      '<path d="M0 514 Q180 485 340 524 T720 508 V720 H0Z" fill="#75aea5"/>' + ripples("#cce2c9", 531) +
      '<g transform="translate(298 421)"><path d="M0 72 Q96 110 303 66 L365 33 Q345 93 297 113 Q116 145 35 102Z" fill="#a85543" stroke="#704d41" stroke-width="4"/>' +
      '<path d="M21 79 Q128 116 300 80 L342 53" fill="none" stroke="#ebbb67" stroke-width="9"/>' +
      '<path d="M306 69 Q298 46 309 27 L321 9 332 24 353 18 362 30 347 44 359 53 341 70Z" fill="#d99447" stroke="#784f35" stroke-width="4"/>' +
      circle(342,30,4,"#514a3c") + '<path d="M322 19 l-4 -19 15 13 M349 46 l18 2 -15 6" fill="none" stroke="#eac477" stroke-width="5"/>' +
      Array.from({length: 7}, (_,i) => '<path d="M' + (46+i*34) + ' 88 l-18 57" stroke="#e3b56b" stroke-width="6" stroke-linecap="round"/>').join("") + '</g>';
  }
  if (name === "mid-autumn") {
    let stars = "";
    const rng = random(88);
    for (let i = 0; i < 30; i++) stars += sparkle(260+rng()*460, 15+rng()*260, 2+rng()*5, "#ffe7ad");
    return stars + circle(555, 163, 105, "#ffe5a4") + circle(578, 128, 15, "#f1cc87", .6) +
      circle(522, 183, 21, "#f1cc87", .5) + cloud(382, 245, 1.2, "#e4bbc0", .82) +
      hills(p) + '<path d="M0 580 Q170 541 336 590 T720 561 V720 H0Z" fill="#666c95"/>' + ripples("#e0b8b1", 600) +
      '<g transform="translate(601 467)" fill="#f4ddc4" stroke="#b9918a" stroke-width="3">' +
      '<ellipse cx="40" cy="93" rx="37" ry="24"/><ellipse cx="58" cy="65" rx="23" ry="21"/>' +
      '<ellipse cx="48" cy="32" rx="8" ry="29" transform="rotate(-13 48 32)"/>' +
      '<ellipse cx="66" cy="30" rx="8" ry="30" transform="rotate(12 66 30)"/>' +
      circle(66,62,3,"#685b70") + circle(7,86,10,"#f4ddc4") + '</g>';
  }
  return hills(p) + circle(550, 137, 72, "#f9d58c", .9) + cloud(387, 187, 1.2, "#f7d6ab", .88) +
    skyline(p[4], "#f1c084", 576) +
    '<g transform="translate(604 127)"><path d="M0 0 V340" stroke="#865a42" stroke-width="8" stroke-linecap="round"/>' +
    '<path d="M4 9 Q51 -8 107 12 L107 87 Q57 67 4 87Z" fill="#c7483c"/>' +
    '<path d="M18 22 l5 10 11 1 -8 7 3 11 -11 -6 -9 6 2 -11 -8 -7 11 -1Z" fill="#f4cc69"/>' +
    '<path d="M5 11 Q51 -5 105 13" fill="none" stroke="#e87559" stroke-width="3"/></g>' +
    '<path d="M0 589 Q180 550 351 596 T720 570 V720 H0Z" fill="#a96350"/>' + ripples("#e9b483", 606);
}

function svg(name, p) {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720">' +
    '<defs><linearGradient id="sky" x1="0" y1="0" x2="0.12" y2="1"><stop stop-color="' + p[0] + '"/>' +
    '<stop offset=".55" stop-color="' + p[1] + '"/><stop offset="1" stop-color="' + p[2] + '"/></linearGradient>' +
    '<radialGradient id="lantern" cx=".37" cy=".28" r=".8"><stop stop-color="#f59972"/><stop offset="1" stop-color="#b83d37"/></radialGradient>' +
    '<pattern id="paper" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".7" fill="#fff" opacity=".24"/>' +
    '<circle cx="9" cy="8" r=".6" fill="#604c3c" opacity=".13"/></pattern></defs>' +
    '<path d="M0 0 H720 V720 H0Z" fill="url(#sky)"/>' + scene(name,p) +
    '<path d="M0 0 H720 V720 H0Z" fill="url(#paper)" opacity=".55"/></svg>';
}

if (!fs.existsSync(chrome)) throw new Error("请安装 Chrome 或通过 CHROME_PATH 指定 Chrome 路径。");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "moyu-holiday-art-"));
try {
  for (const [name, palette] of Object.entries(palettes)) {
    const art = svg(name, palette);
    fs.writeFileSync(path.join(__dirname, name + ".svg"), art);
    const html = path.join(temp, "art.html");
    fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:720px;height:720px;overflow:hidden}svg{display:block}</style>' + art);
    const png = path.join(outputDir, name + ".png");
    const result = spawnSync(chrome, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run",
      "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=" + width + "," + height,
      "--user-data-dir=" + path.join(temp, "profile"), "--screenshot=" + png, pathToFileURL(html).href],
      { windowsHide: true, timeout: 45000, encoding: "utf8" });
    if (result.status !== 0 || !fs.existsSync(png)) throw new Error("生成 " + name + " 失败：" + (result.error || result.stderr));
    const bytes = fs.readFileSync(png);
    if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height) throw new Error(name + " 图片尺寸不正确");
    process.stdout.write(name + ".png\n");
  }
} finally {
  const resolved = path.resolve(temp);
  if (path.dirname(resolved) === path.resolve(os.tmpdir()) && path.basename(resolved).startsWith("moyu-holiday-art-")) {
    fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
