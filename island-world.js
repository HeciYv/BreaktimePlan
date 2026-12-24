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

  function mount() {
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
      const minute = Math.floor(date.getTime() / 60000) + ":" + weatherRevision;
      if (minute !== lastMinute) {
        lastMinute = minute;
        const light = lightAt(hour);
        const c = light.colors;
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
        byId("island-time-badge").textContent = phase.label + " · " + time;
        byId("island-time-badge").dataset.phase = phase.id;
        weather(date, phase);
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

  window.MoyuIslandWorld = { mount, setWeatherProvider };
}());
