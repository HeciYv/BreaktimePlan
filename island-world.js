(function () {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  let weatherProvider = null;
  let weatherRevision = 0;

  // 每行对应天空、水面、草地、光照遮罩和太阳颜色。
  const palettes = {
    night: {
      colors: ["#101b3c", "#34466a", "#365879", "#203854", "#54715e", "#354f48", "#172b55", "#ffd79b"],
      shade: .43, stars: .95, clouds: .24
    },
    dawn: {
      colors: ["#826d98", "#f5bc93", "#88aeb5", "#527e91", "#a8b67c", "#73855c", "#e6a381", "#ffd093"],
      shade: .15, stars: .17, clouds: .62
    },
    day: {
      colors: ["#a8d7d0", "#f5e6ba", "#79bcb4", "#377e80", "#a7c77e", "#648f63", "#ffffff", "#f9e7a7"],
      shade: 0, stars: 0, clouds: .78
    },
    noon: {
      colors: ["#8fcbdc", "#e3efcf", "#6db9bb", "#347e84", "#aed083", "#648f63", "#ffffff", "#ffedaa"],
      shade: 0, stars: 0, clouds: .78
    },
    dusk: {
      colors: ["#806a99", "#f3a47e", "#a28ca8", "#526d86", "#aaa775", "#697c59", "#d89482", "#ffbc78"],
      shade: .19, stars: .13, clouds: .57
    }
  };
  const timeline = [
    [0, "night"], [5, "night"], [6, "dawn"], [7, "day"], [12, "noon"],
    [17, "day"], [18, "dusk"], [19, "night"], [24, "night"]
  ];
  const seasons = {
    spring: { name: "春季", amount: .32, colors: ["#b5d8ea", "#fde5c5", "#75c2bd", "#3d8284", "#b4d18c", "#759565", "#fffaf0", "#ffe0a0"] },
    summer: { name: "夏季", amount: .22, colors: ["#a1d8dc", "#fff0c5", "#6ec6bf", "#2d7478", "#a9cf72", "#4d8054", "#ffffff", "#ffe68a"] },
    autumn: { name: "秋季", amount: .4, colors: ["#c0b0a3", "#f5c18e", "#719fa2", "#3c6871", "#d0b878", "#967951", "#fff1db", "#ffd28a"] },
    winter: { name: "冬季", amount: .44, colors: ["#a6bdd4", "#e1dce2", "#6c91a0", "#365a6f", "#dedacc", "#a2ada4", "#eaf2ff", "#e7edff"] }
  };
  const seasonArtwork = {
    spring: '<g fill="#f5c1cb" opacity=".96"><circle cx="207" cy="225" r="5"/><circle cx="215" cy="220" r="4"/><circle cx="223" cy="228" r="5"/><circle cx="250" cy="207" r="4"/><circle cx="258" cy="212" r="5"/><circle cx="498" cy="222" r="5"/><circle cx="508" cy="216" r="4"/><circle cx="517" cy="223" r="5"/><circle cx="555" cy="230" r="4"/><circle cx="565" cy="225" r="5"/></g><g fill="#fff4cf"><ellipse cx="181" cy="113" rx="4" ry="7" transform="rotate(24 181 113)"/><ellipse cx="603" cy="102" rx="4" ry="7" transform="rotate(-31 603 102)"/><ellipse cx="321" cy="127" rx="3" ry="6" transform="rotate(45 321 127)"/></g>',
    summer: '<g fill="#fff4bf" opacity=".8"><path d="M105 191h28m-14-8v16m493 2h31m-15-9v18M341 317h35m-17-10v20" stroke="#fff1ad" stroke-width="2"/><circle cx="145" cy="180" r="2"/><circle cx="643" cy="218" r="2"/><circle cx="610" cy="307" r="2"/></g><path d="M174 278q55 22 103 5m228 10q61-4 91-21" fill="none" stroke="#d9e998" stroke-width="3" opacity=".65"/>',
    autumn: '<g fill="#e6a05e" stroke="#b56d45" stroke-width="1"><path d="M201 245q-10-10 0-19 7 7 0 19zm32-13q-11-8-4-18 10 5 4 18zm269 14q-8-11 2-19 8 9-2 19zm34-16q-10-10-2-19 10 7 2 19z"/><path d="M181 125q-10-9-1-18 9 9 1 18zm102 22q-10-10 0-18 8 8 0 18zm225-35q-10-9-1-18 9 9 1 18zm72 59q-10-10 0-18 8 8 0 18z"/></g><g fill="#d98250" opacity=".8"><circle cx="280" cy="259" r="3"/><circle cx="541" cy="256" r="3"/><circle cx="601" cy="242" r="2"/></g>',
    winter: '<path d="M169 241q23-18 51-23l5 7q-31 8-44 25zm81-45q28-27 65-25l5 8q-35 0-60 25zm153 8q31-20 59-6l6 8q-29-12-57 5zm83 2q43 3 77 36l-9 4q-30-29-69-32z" fill="#f1f4ef" opacity=".9"/><path d="M200 166q18-12 31 0m6 6q16-11 28 1m206-4q16-12 28 1m-3 6q13-9 22 1" fill="none" stroke="#eef5f4" stroke-width="5" stroke-linecap="round"/><g class="season-snow" fill="#f2f6ff"><circle cx="106" cy="107" r="3"/><circle cx="165" cy="148" r="2"/><circle cx="285" cy="93" r="3"/><circle cx="381" cy="126" r="2"/><circle cx="464" cy="97" r="3"/><circle cx="574" cy="140" r="2"/><circle cx="656" cy="105" r="3"/><circle cx="705" cy="170" r="2"/></g>'
  };
  function seasonAt(date) {
    const month = date.getMonth();
    if (month >= 2 && month <= 4) return "spring";
    if (month >= 5 && month <= 7) return "summer";
    if (month >= 8 && month <= 10) return "autumn";
    return "winter";
  }

  function mixColor(a, b, t) {
    const from = parseInt(a.slice(1), 16);
    const to = parseInt(b.slice(1), 16);
    const channel = (shift) => Math.round(((from >> shift) & 255) * (1 - t) + ((to >> shift) & 255) * t);
    return "#" + [channel(16), channel(8), channel(0)].map((n) => n.toString(16).padStart(2, "0")).join("");
  }

  function lightAt(hour) {
    let index = 0;
    while (index < timeline.length - 2 && hour >= timeline[index + 1][0]) index += 1;
    const [start, first] = timeline[index];
    const [end, second] = timeline[index + 1];
    const a = palettes[first], b = palettes[second];
    const t = clamp((hour - start) / (end - start), 0, 1);
    const blend = (x, y) => x + (y - x) * t;
    return {
      colors: a.colors.map((color, i) => mixColor(color, b.colors[i], t)),
      shade: blend(a.shade, b.shade), stars: blend(a.stars, b.stars), clouds: blend(a.clouds, b.clouds)
    };
  }

  function phaseAt(hour) {
    if (hour >= 5 && hour < 7) return { id: "dawn", label: "清晨" };
    if (hour >= 7 && hour < 17) return { id: "day", label: "白天" };
    if (hour >= 17 && hour < 19) return { id: "dusk", label: "黄昏" };
    return { id: "night", label: "夜晚" };
  }

  function mount(options = {}) {
    let lastMinute = "";
    const attr = (id, name, value) => byId(id).setAttribute(name, String(value));
    function gradient(id, top, bottom) {
      const stops = byId(id).querySelectorAll("stop");
      stops[0].setAttribute("stop-color", top);
      stops[1].setAttribute("stop-color", bottom);
    }

    function weather(date, phase) {
      const layer = byId("island-weather-effects");
      layer.replaceChildren();
      attr("island-weather-tint", "opacity", 0);
      if (!weatherProvider) return;
      try {
        const result = weatherProvider({ date: new Date(date), phase: phase.id, layer }) || {};
        if (typeof result.tint === "string" && /^#[0-9a-f]{6}$/i.test(result.tint)) {
          attr("island-weather-tint", "fill", result.tint);
          attr("island-weather-tint", "opacity", clamp(Number(result.opacity) || 0, 0, 1));
        }
      } catch (_) {
        layer.replaceChildren();
      }
    }

    function refresh(date = new Date()) {
      const hour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
      const phase = phaseAt(hour);
      const override = typeof options.getSeasonOverride === "function" ? options.getSeasonOverride() : null;
      const seasonId = Object.hasOwn(seasons, override) ? override : seasonAt(date);
      const season = seasons[seasonId];
      const minute = Math.floor(date.getTime() / 60000) + ":" + weatherRevision + ":" + seasonId;
      if (minute !== lastMinute) {
        lastMinute = minute;
        const light = lightAt(hour);
        const c = light.colors.map((color, index) => mixColor(color, season.colors[index], season.amount));
        gradient("sky", c[0], c[1]);
        gradient("sea", c[2], c[3]);
        gradient("grass", c[4], c[5]);
        attr("island-light-overlay", "fill", c[6]);
        attr("island-light-overlay", "opacity", light.shade);
        attr("island-sun-disc", "fill", c[7]);
        attr("island-stars", "opacity", light.stars);
        attr("island-clouds", "opacity", light.clouds);
        const lamp = clamp(light.shade * 2.4, 0, 1);
        attr("island-hut-light", "opacity", lamp);
        attr("island-beacon", "opacity", lamp);
        const time = String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
        byId("island-time-badge").textContent = season.name + " · " + phase.label + " · " + time;
        byId("island-time-badge").dataset.phase = phase.id;
        byId("game-landscape").dataset.season = seasonId;
        byId("island-season-art").innerHTML = seasonArtwork[seasonId];
        weather(date, { ...phase, season: seasonId });
      }
      const sun = (hour - 5.5) / 13;
      const moon = hour >= 19 ? (hour - 19) / 10 : (hour + 5) / 10;
      function body(id, progress, visible, height) {
        const p = clamp(progress, 0, 1);
        const x = 52 + 656 * p;
        const y = 151 - height * Math.sin(Math.PI * p);
        attr(id, "transform", "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ")");
        attr(id, "opacity", visible ? clamp(Math.min(p, 1 - p) * 12, 0, 1) : 0);
      }
      body("island-sun", sun, hour >= 5.5 && hour < 18.5, 115);
      body("island-moon", moon, hour >= 19 || hour < 5, 105);
    }
    refresh();
    return { refresh };
  }

  function setWeatherProvider(provider) {
    weatherProvider = typeof provider === "function" ? provider : null;
    weatherRevision += 1;
  }

  window.MoyuIslandWorld = { mount, setWeatherProvider, seasonAt };
}());
