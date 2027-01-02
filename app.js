import { Vector3 } from "three";
import { generate, presets, clamp } from "./city-core.js";
import { View } from "./renderer.js";
import { icons } from "./icons.js";
const $ = (id) => document.getElementById(id);
const ranges = [
  ["size", "规模", "scaling", 16, 40, 2, "格"],
  ["density", "密度", "grid-3x3", 30, 100, 1, "%"],
  ["height", "限高", "building", 40, 520, 1, " m"],
  ["hills", "山地", "mountain", 0, 100, 1, "%"],
  ["river", "河宽", "waves", 0, 480, 5, " m"],
  ["cars", "车流", "car-front", 0, 1600, 10, "辆"],
];
const params = new URLSearchParams(location.search || location.hash.slice(1));
let index = Number(params.get("p")) || 0;
if (!Number.isInteger(index) || index < 0 || index > 3) index = 0;
let options = { ...presets[index] },
  fog = params.get("fog") === "1",
  rain = params.get("rain") === "1",
  snow = params.get("snow") === "1";
if (snow) rain = false;
options.seed = params.get("seed")?.trim().slice(0, 60) || options.seed;
for (let [key, , , min, max, step] of [
  ...ranges,
  ["time", "", "", 0, 23.95, 0.05],
]) {
  if (params.has(key) && Number.isFinite(+params.get(key)))
    options[key] = +clamp(
      Math.round(+params.get(key) / step) * step,
      min,
      max,
    ).toFixed(2);
}
let toastTimer;
function tip(text, ms = 1900) {
  clearTimeout(toastTimer);
  $("toast").textContent = text;
  $("toast").classList.add("show");
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), ms);
}
const panel = $("panel"),
  canvas = $("city");
let view;
try {
  view = new View(canvas);
} catch (e) {
  tip("需要支持 WebGL 2 的浏览器，请开启硬件加速", 1e8);
  throw e;
}
panel.classList.toggle("folded", innerWidth <= 940 || innerHeight < 580);
$("fold").onclick = () => panel.classList.toggle("folded");
function url() {
  const data = { p: index, seed: options.seed };
  for (let [key] of [...ranges, ["time"]]) data[key] = options[key];
  if (fog) data.fog = 1;
  if (rain) data.rain = 1;
  if (snow) data.snow = 1;
  if (params.get("quality") === "full") data.quality = "full";
  const query = "?" + new URLSearchParams(data);
  try {
    history.replaceState(null, "", query);
  } catch {
    location.hash = query;
  }
}
function fill(key) {
  const el = $(key);
  el.value = options[key];
  el.style.setProperty(
    "--val",
    ((el.value - el.min) / (el.max - el.min)) * 100 + "%",
  );
  if (key === "time") {
    const t = Math.round(options.time * 60);
    $("hour").textContent = [Math.floor(t / 60), t % 60]
      .map((i) => String(i).padStart(2, "0"))
      .join(":");
    $("sun").innerHTML =
      icons[
        t < 360 || t > 1110
          ? "moon-star"
          : t < 480
            ? "sunrise"
            : t > 990
              ? "sunset"
              : "sun"
      ];
  } else
    $(key + "Val").textContent =
      el.value + ranges.find((row) => row[0] === key)[6];
}
function render() {
  $("seed").value = options.seed;
  for (let [key] of [...ranges, ["time"]]) fill(key);
  Array.from($("presets").children).forEach((el, i) =>
    el.classList.toggle("active", i === index),
  );
  Array.from($("showcase").children).forEach((el, i) => {
    const e = showcase[i];
    el.classList.toggle(
      "active",
      e.p === index && e.seed === options.seed && e.time === options.time && !!e.fog === fog && !!e.snow === snow,
    );
  });
  $("mist").classList.toggle("active", fog);
  $("rain").classList.toggle("active", rain);
  $("snow").classList.toggle("active", snow);
  let c = generate({ ...options });
  view.fog = fog;
  view.rainOn = rain;
  view.snowOn = snow;
  view.setCity(c);
  $("count").textContent = c.buildings.length.toLocaleString("en-US");
  $("km").textContent = c.roadKm.toFixed(1);
  $("pop").textContent = (c.population / 1e4).toFixed(1);
  mode(0);
  url();
}
function preset(i) {
  options = { ...presets[i] };
  index = i;
  fog = false;
  rain = false;
  snow = false;
  if (innerWidth <= 940) panel.classList.add("folded");
  render();
}
presets.forEach((p, i) => {
  const btn = document.createElement("button");
  btn.style.backgroundImage =
    'linear-gradient(transparent 26%,#08101cb0 76%,#08101cf0),url("./scenes/' +
    i +
    '.jpg")';
  btn.textContent = p.name;
  btn.dataset.i = "check";
  btn.onclick = () => preset(i);
  $("presets").append(btn);
});
const showcase = [
  { name: "夜航滨江", p: 0, seed: "MIST-0707", time: 21.5, fog: 1 },
  { name: "日出山城", p: 1, seed: "DAWN-0512", time: 6.5 },
  { name: "霓虹网格", p: 2, seed: "NEON-2087", time: 22 },
  { name: "砖巷黄昏", p: 3, seed: "LANE-1908", time: 17.8 },
  { name: "江风新城", p: 0, seed: "BREEZE-2026", time: 10 },
  { name: "云上老城", p: 3, seed: "CLOUD-1314", time: 7.2, fog: 1 },
  { name: "雪落滨江", p: 0, seed: "SNOW-0102", time: 16.4, snow: 1 },
];
showcase.forEach((e) => {
  const btn = document.createElement("button");
  btn.innerHTML = "<span>" + e.name + "</span><small>" + e.seed + "</small>";
  btn.title = "打开种子 " + e.seed;
  btn.onclick = () => {
    options = { ...presets[e.p], seed: e.seed, time: e.time };
    index = e.p;
    fog = !!e.fog;
    rain = false;
    snow = !!e.snow;
    if (innerWidth <= 940) panel.classList.add("folded");
    render();
  };
  $("showcase").append(btn);
});
$("reset").onclick = () => preset(index);
$("generator").onsubmit = (e) => {
  e.preventDefault();
  options.seed = $("seed").value.trim() || presets[index].seed;
  render();
  $("seed").blur();
  if (innerWidth <= 940) panel.classList.add("folded");
};
$("random").onclick = () => {
  options.seed = crypto
    .getRandomValues(new Uint32Array(1))[0]
    .toString(36)
    .toUpperCase()
    .padStart(7, "0");
  if (innerWidth <= 940) panel.classList.add("folded");
  render();
};
for (let [key, name, icon, min, max, step] of ranges) {
  let el = document.createElement("label");
  el.innerHTML =
    '<i data-i="' +
    icon +
    '"></i>' +
    name +
    '<input id="' +
    key +
    '" type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '"><output id="' +
    key +
    'Val"></output>';
  $("sliders").append(el);
  $(key).oninput = () => {
    options[key] = +$(key).value;
    fill(key);
  };
  $(key).onchange = () => {
    if (key === "cars") {
      view.setCars(options.cars);
      url();
      return;
    }
    const pose = [view.yaw, view.pitch, view.radius, view.target.clone()];
    const orbital = view.mode === 0;
    render();
    if (orbital) {
      [view.yaw, view.pitch, view.radius, view.target] = pose;
      view.orbit();
    }
  };
}
document
  .querySelectorAll("[data-i]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icons[el.dataset.i]));
$("time").oninput = () => {
  view.moving = true;
  options.time = +$("time").value;
  fill("time");
  view.setTime(options.time, fog, rain, snow);
};
$("time").onchange = url;
$("mist").onclick = () => {
  fog = !fog;
  $("mist").classList.toggle("active", fog);
  view.setTime(options.time, fog, rain, snow);
  url();
  tip(fog ? "浓雾已开启" : "已恢复晴空");
};
$("rain").onclick = () => {
  rain = !rain;
  if (rain) snow = false;
  $("rain").classList.toggle("active", rain);
  $("snow").classList.toggle("active", snow);
  view.rainOn = rain;
  view.snowOn = snow;
  view.setTime(options.time, fog, rain, snow);
  url();
  tip(rain ? "雨效已开启" : "雨停了");
};
$("snow").onclick = () => {
  snow = !snow;
  if (snow) rain = false;
  $("snow").classList.toggle("active", snow);
  $("rain").classList.toggle("active", rain);
  view.snowOn = snow;
  view.rainOn = rain;
  view.setTime(options.time, fog, rain, snow);
  url();
  tip(snow ? "雪效已开启" : "雪停了");
};
$("share").onclick = async () => {
  url();
  try {
    if (location.protocol === "file:") throw Error();
    await navigator.clipboard.writeText(location.href);
    tip("已复制城市链接");
  } catch {
    $("link").value =
      location.protocol === "file:"
        ? location.search || location.hash.slice(1)
        : location.href;
    document.querySelector("dialog").showModal();
    $("link").select();
  }
};
$("photo").onclick = () => {
  view.draw(0, true);
  canvas.toBlob((blob) => {
    if (!blob) {
      tip("截图失败");
      return;
    }
    let a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download =
      "Citygen-" + options.seed.replace(/[^a-z0-9_-]/gi, "_") + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    tip("已导出 PNG");
  });
};
$("full").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    tip("当前浏览器不支持全屏");
  }
};
document.onfullscreenchange = () =>
  ($("full").innerHTML =
    icons[document.fullscreenElement ? "minimize" : "maximize"]);
const keys = new Set(),
  touches = new Map(),
  cam = view.cam;
let travel = 0;
function mode(i) {
  if (view.mode === 1 && i === 0) {
    view.radius = clamp(cam.position.length(), 160, 2500);
    view.target
      .copy(cam.position)
      .addScaledVector(cam.getWorldDirection(new Vector3()), view.radius);
    if (view.pitch < 0.05 || view.target.y > 420 || view.target.y < -40)
      view.reset();
  }
  if (i === 2) travel = 0;
  view.mode = i;
  view.dirty = true;
  if (i === 1) aim();
  [...$("modes").children].forEach((el, j) =>
    el.classList.toggle("active", i === j),
  );
  $("pad").classList.toggle("show", i === 1);
  $("tips").textContent = [
    "拖动旋转　·　滚轮缩放　·　右键平移",
    "WASD 移动　·　Q / E 升降　·　拖动转向　·　Shift 加速",
    "电影巡游中　·　拖动画面退出",
  ][i];
}
function aim() {
  cam.rotation.set(-view.pitch, view.yaw, 0, "YXZ");
}
[...$("modes").children].forEach(
  (el, i) => (el.onclick = () => mode(i === view.mode ? 0 : i)),
);
function manual() {
  view.moving = true;
  if (view.mode === 2) mode(0);
  view.dirty = true;
}
function zoom(f) {
  manual();
  if (view.mode === 1)
    cam.position.addScaledVector(
      cam.getWorldDirection(new Vector3()),
      (1 - f) * 145,
    );
  else view.radius = clamp(view.radius * f, 36, 5200);
}
function pan(dx, dy) {
  const a = view.yaw,
    f = (view.radius / innerHeight) * 0.8;
  view.target.x += (-dx * Math.cos(a) - dy * Math.sin(a)) * f;
  view.target.z += (dx * Math.sin(a) - dy * Math.cos(a)) * f;
}
$("home").onclick = () => {
  view.reset();
  mode(0);
};
$("north").onclick = () => {
  manual();
  view.yaw = 0;
  if (view.mode === 1) aim();
};
$("plus").onclick = () => {
  manual();
  if (view.mode === 1) cam.position.y += 24;
  else zoom(0.79);
};
$("minus").onclick = () => {
  manual();
  if (view.mode === 1) cam.position.y -= 24;
  else zoom(1.26);
};
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(clamp(e.deltaY, -240, 240) * 0.0011));
};
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  if (innerWidth <= 940) panel.classList.add("folded");
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, e);
};
canvas.onpointermove = (e) => {
  const p = touches.get(e.pointerId);
  if (!p) return;
  manual();
  const x = e.clientX - p.clientX,
    y = e.clientY - p.clientY;
  if (touches.size >= 2) {
    const q = [...touches.values()].find((t) => t !== p);
    const dist = (v) =>
      Math.max(1, Math.hypot(v.clientX - q.clientX, v.clientY - q.clientY));
    zoom(dist(p) / dist(e));
    if (view.mode === 0) pan(x * 0.5, y * 0.5);
  } else if ((e.buttons === 2 || e.shiftKey) && view.mode === 0) pan(x, y);
  else {
    view.yaw -= x * 0.005;
    view.pitch = clamp(
      view.pitch + (view.mode === 1 ? y : -y) * 0.004,
      view.mode === 1 ? -1.45 : 0.045,
      1.54,
    );
    if (view.mode === 1) aim();
  }
  touches.set(e.pointerId, e);
};
canvas.onlostpointercapture = (e) => touches.delete(e.pointerId);
document.onkeydown = (e) => {
  if (e.target.tagName !== "INPUT") keys.add(e.key.toLowerCase());
};
document.onkeyup = (e) => keys.delete(e.key.toLowerCase());
window.onblur = () => keys.clear();
for (let el of $("pad").children) {
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    keys.add(el.dataset.key);
  };
  el.onlostpointercapture = () => keys.delete(el.dataset.key);
}
window.onresize = () => view.resize();
function step(dt) {
  if (view.mode === 2) {
    travel += dt;
    view.yaw = 0.61 + travel * 0.094;
    view.pitch = 0.253 + 0.096 * Math.sin(travel * 0.34);
    view.radius = 1260 + 370 * Math.cos(travel * 0.31);
    view.target.set(
      -135 * Math.cos(travel * 0.22),
      89 + Math.sin(travel * 0.25) * 25,
      20 + Math.sin(travel * 0.17) * 90,
    );
    view.dirty = true;
  }
  if (view.mode === 1) {
    const d = dt * (keys.has("shift") ? 380 : 123),
      v = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
    if (keys.size) {
      view.moving = true;
      cam.translateZ(d * v("s", "w"));
      cam.translateX(d * v("d", "a"));
      cam.position.y += d * v("e", "q");
      view.dirty = true;
    }
    const p = cam.position;
    p.x = clamp(p.x, -5300, 5300);
    p.z = clamp(p.z, -5300, 5300);
    p.y = clamp(p.y, Math.max(3, view.city.elevation(p.x, p.z) + 4), 3400);
  } else if (view.dirty) view.orbit();
  if (view.dirty)
    $("north").querySelector("svg").style.transform =
      "rotate(" + -view.yaw + "rad)";
  view.draw(dt);
}
render();
let last = 0,
  start = 0,
  num = 0;
function frame(now) {
  step(Math.min(0.25, (now - last) / 1000));
  if (!start || now - last > 1000) {
    start = now;
    num = 0;
  } else if (++num && now - start >= 1000) {
    $("fps").textContent = ((1000 * num) / (now - start)).toFixed(0);
    num = 0;
    start = now;
  }
  last = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
