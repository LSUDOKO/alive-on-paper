/* The film. Every moment is taken from timing.js (the narration) or from an earlier moment, so new
   narration or a new capture only needs a new render. Units: frames at 30 a second, pixels at 1920x1080. */
const FPS = 30;
const M = Motion.film({ fps: FPS, duration: TIMING.duration, width: 1920, height: 1080, clock: "smooth" });
const END = TIMING.duration * FPS;
const main = document.getElementById("main");
const LINES = Object.fromEntries(TIMING.lines.map(line => [line.id.slice(3), line]));
const plain = word => word.toLowerCase().replace(/[^a-z0-9]/g, "");
const from = id => LINES[id].start * FPS;
const upto = id => LINES[id].end * FPS;
/** Frame at which a word of a line is spoken. */
const cue = (id, word, nth = 0) => {
  const hits = LINES[id].words.filter(([said]) => plain(said) === word);
  if (!hits[nth]) { throw new Error(`"${word}" is not in line ${id}`); }
  return hits[nth][1] * FPS;
};

/* ------------------------------------------------------------ small tools */
/** A sound at a frame, gain in dB. The renderer writes these to events.json and audio/mix.py plays them. */
const sfx = (frame, name, gain = 0) => M.mark(frame, "sfx", `${name} ${gain}`);
const add = (parent, html) => { parent.insertAdjacentHTML("beforeend", html); return parent.lastElementChild; };
const $ = id => document.getElementById(id);
const px = value => `${value}px`;

const at = (take, name) => { const t = TAKES[take]?.marks[name]; if (t === undefined) { throw new Error(`no mark "${name}" in ${take}`); } return t; };
const fade = (node, keys) => M.kf(node, "opacity", keys);
function blurs(node, keys) { node.style.filter = "blur(var(--b))"; M.kf(node, "--b", keys, { fmt: px }); }

/** Something that must run on every frame gets [frame, fn] here; the runtime drives it by seeking this tween. */
const everyFrame = [], clockwork = {};
Object.defineProperty(clockwork, "t", { get: () => 0, set: t => { for (const run of everyFrame) { run(t * FPS, t); } } });
M.tl.fromTo(clockwork, { t: 0 }, { t: TIMING.duration, duration: TIMING.duration, ease: "none", immediateRender: false, lazy: false }, 0);

/* ------------------------------------------------------------ scenes and the ways between them */
/** A shot on one of the grounds (paper, cobalt, ink, red), shown for [a, b). Later shots lie on top. */
function scene(id, a, b, ground, html) {
  const node = add(main, `<section id="${id}" class="scene ${ground}" style="z-index:${Math.round(a)}">${ground === "paper" ? "" : `<div class="cloud"></div>`}<div id="${id}-lens" class="lens">${html}</div></section>`);
  M.cut(a, { show: [node], label: id });
  if (b < END) { M.hide(node, b); }
  const cloud = node.querySelector(".cloud");
  if (cloud) { M.kf(cloud, "x", [[a, -90], [b, 90]]); M.kf(cloud, "y", [[a, 40], [b, -50]]); }
  return $(`${id}-lens`);
}
/** A torn sheet of paper crosses the screen; the picture changes behind it at frame f. */
function tear(f, up = true) {
  const sheet = add(main, `<div class="sheet"><i class="t"></i><i class="u"></i></div>`);
  M.show(sheet, f - 9, f + 11);
  M.kf(sheet, "y", up ? [[f - 9, 1260], [f, -170, "power2.out"], [f + 11, -1760, "power2.in"]] : [[f - 9, -1760], [f, -170, "power2.out"], [f + 11, 1260, "power2.in"]]);
  M.kf(sheet, "rotation", [[f - 9, up ? 3 : -3], [f + 11, up ? -2.4 : 2.4]]);
  sfx(f - 7, "paper", 5); sfx(f - 6, "whoosh", -2);
}
/** The next shot opens out of a point: a button or a seal becomes the world. */
function bloom(id, f, x, y, frames = 15) {
  const node = $(id);
  M.kf(node, "clipPath", [[f, `circle(0px at ${x}px ${y}px)`], [f + frames, `circle(2300px at ${x}px ${y}px)`, "power2.in"]]);
  const rim = add(main, `<div class="at" style="left:${x - 50}px;top:${y - 50}px;width:100px;height:100px;border-radius:50%;border:5px solid rgba(255,255,255,.95);box-shadow:0 0 40px rgba(255,255,255,.7);z-index:9001"></div>`);
  M.show(rim, f, f + frames);
  M.kf(rim, "scale", [[f, 0.02], [f + frames, 46, "power2.in"]]); fade(rim, [[f, 1], [f + frames * 0.6, 0.8], [f + frames, 0]]);
  sfx(f + 4, "whoosh", 0);
}
/** Whole screens slide: the old one out, the new one in. */
function push(from, to, f, dir = "x", sign = 1, frames = 13) {
  const size = dir === "x" ? 1920 : 1080;
  M.kf($(from), dir, [[f, 0], [f + frames, -size * sign, "expo.inOut"]]);
  M.kf($(to), dir, [[f, size * sign], [f + frames, 0, "expo.inOut"]]);
  sfx(f + 3, "whoosh", 0);
}
/** Out with speed, in with a settle: for cuts inside one ground. */
function whip(from, to, f, sign = 1) {
  const a = $(`${from}-lens`), b = $(`${to}-lens`);
  M.kf(a, "x", [[f - 5, 0], [f, -900 * sign, "power3.in"]]); blurs(a, [[f - 5, 0], [f, 26, "power2.in"]]);
  M.kf(b, "x", [[f, 700 * sign], [f + 9, 0, "power4.out"]]); blurs(b, [[f, 22], [f + 7, 0, "power2.out"]]);
  sfx(f - 3, "whoosh", 1);
}
const rise = (node, f, { dy = 70, frames = 11, off } = {}) => { M.show(node, f, off); M.kf(node, "y", [[f, dy], [f + frames, 0, "power4.out"]]); fade(node, [[f, 0], [f + 5, 1]]); };
const pop = (node, f, { size = 0.4, frames = 12, off } = {}) => { M.show(node, f, off); M.kf(node, "scale", [[f, size], [f + frames, 1, "back.out(1.7)"]]); fade(node, [[f, 0], [f + 4, 1]]); };
const float = (node, a, b, size = 14) => M.kf(node, "rotation", [[a, -size / 7], [(a + b) / 2, size / 7, "sine.inOut"], [b, -size / 7, "sine.inOut"]]);

/* ------------------------------------------------------------ recorded browser footage */
/** Seconds into the recording at a film frame. keys: [frame, seconds]; a third value "cut" jumps, and what comes before a jump plays at real speed. */
function warped(keys, f) {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1][0] <= f) { i += 1; }
  const [fa, ca] = keys[i], next = keys[i + 1];
  return !next || next[2] === "cut" ? ca + Math.max(0, f - fa) / FPS : ca + (next[1] - ca) * Math.max(0, f - fa) / (next[0] - fa);
}
/** Film frames at which a moment of the recording is on screen. */
const shownAt = (keys, b, moment) => keys.flatMap(([fa, ca], i) => {
  const next = keys[i + 1], fb = next ? next[0] : b, cb = !next || next[2] === "cut" ? ca + (fb - fa) / FPS : next[1];
  return moment >= ca && moment < cb ? [fa + (moment - ca) / (cb - ca) * (fb - fa)] : [];
});
/** A recording is loaded only while its shot is on screen: thirty open videos would not fit in memory. */
const loading = new Set();
function footage(holder, take, a, b, warp) {
  let video = null;
  everyFrame.push((f, t) => {
    if (f < a - 0.5 || f >= b) { if (video) { video.removeAttribute("src"); video.load(); video.remove(); video = null; } return; }
    if (!video) {
      video = Object.assign(document.createElement("video"), { muted: true, preload: "auto", src: `out/footage/${take}.mp4` });
      const ready = new Promise(done => { video.addEventListener("loadeddata", done, { once: true }); setTimeout(done, 15000); }).then(() => loading.delete(ready));
      loading.add(ready); holder.append(video);
    }
    video.dataset.start = t - (Math.floor(warped(warp, f) * 30 + 0.001) + 0.5) / 30;                      // the middle of a recorded frame
  });
}
window.__seek = (seek => async t => { seek(t); await Promise.all(loading); })(window.__seek);
const handAt = (log, c) => {
  const hand = log.hand; let i = 0;
  while (i + 1 < hand.length && hand[i + 1][0] <= c) { i += 1; }
  const [t0, x, y] = hand[i], next = hand[i + 1];
  if (!next) { return [x, y]; }
  const k = Math.min(1, Math.max(0, (c - t0) / (next[0] - t0 || 1))), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
  return [x + (next[1] - x) * e, y + (next[2] - y) * e];
};
/**
 * A recorded Chrome window under a camera. cam keys: [frame, x, y, zoom, ease] in recording pixels (1440 x 810).
 * The film's own cursor follows the logged pointer, and every logged click gets its sound and its ring.
 */
function browser(lens, take, a, b, warp, cam, { cursor = true, sounds = true } = {}) {
  const rig = add(lens, `<div class="rig"><div class="win"></div></div>`), log = TAKES[take];
  look(rig, cam);
  footage(rig.querySelector(".win"), take, a, b, warp);
  if (!cursor) { return rig; }
  const clicks = log.clicks.flatMap(c => shownAt(warp, b, c).map(f => [f, ...handAt(log, c)]));
  const ring = add(rig, `<div class="ping"></div>`), arrow = add(rig, ARROW);
  if (sounds) { for (const [f] of clicks) { sfx(f, "click", 2); } }
  everyFrame.push(f => {
    if (f < a - 1 || f > b) { return; }
    const zoom = Number(gsap.getProperty(rig, "scaleX")) || 1;
    let [x, y] = handAt(log, warped(warp, f));
    const jump = warp.findLast(key => key[2] === "cut" && key[0] <= f);
    if (jump && f < jump[0] + 9) { const [ox, oy] = handAt(log, warped(warp, jump[0] - 0.01)), k = 1 - (1 - (f - jump[0]) / 9) ** 3; x = ox + (x - ox) * k; y = oy + (y - oy) * k; }
    const near = clicks.find(([c]) => f > c - 4 && f < c + 12), d = near ? f - near[0] : 99;
    const press = d < 0 ? 1 - 0.2 * (1 + d / 4) : d < 6 ? 0.8 + 0.2 * d / 6 : 1;
    arrow.style.transform = `translate(${x}px,${y}px) scale(${press * 0.92 / zoom})`;
    ring.style.visibility = d >= 0 && d < 12 ? "inherit" : "hidden";
    if (d >= 0 && d < 12) { const k = 1 - (1 - d / 12) ** 2; ring.style.transform = `translate(${near[1]}px,${near[2]}px) scale(${(0.25 + k * 0.95) / zoom})`; ring.style.opacity = 1 - k; }
  });
  return rig;
}
function look(node, keys, [w, h] = [1920, 1080]) {
  node.style.transformOrigin = "0 0";
  M.camera(node, keys.map(([f, x, y, z, ease]) => [f, { scale: z, x: w / 2 - x * z, y: h / 2 - y * z }, ease]), { origin: "0 0" });
}
/** A bright frame round part of the recording while the rest dims. */
function spot(rig, [x, y, w, h], on, off, gap = 8) {
  const node = add(rig, `<div class="spot" style="left:${x - gap}px;top:${y - gap}px;width:${w + gap * 2}px;height:${h + gap * 2}px"></div>`);
  M.show(node, on, off); fade(node, [[on, 0], [on + 5, 1], [off - 4, 1], [off, 0]]); M.kf(node, "scale", [[on, 1.12], [on + 7, 1, "power3.out"]]);
}
/** One popup window of a recording in its own pane. */
function pane(lens, take, a, b, warp, [x, y, w, h], region) {
  const z = w / region[2], node = add(lens, `<div class="pane" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><div class="in" style="transform:translate(${-region[0] * z}px,${-region[1] * z}px) scale(${z})"></div></div>`);
  footage(node.querySelector(".in"), take, a, b, warp);
  return node;
}
/** A glass label. */
function tag(lens, text, x, y, on, off, { light = false, dot = "" } = {}) {
  const node = add(lens, `<div class="tag ${light ? "light" : ""}" style="left:${x}px;top:${y}px">${dot && `<i style="width:20px;height:20px;border-radius:50%;background:${dot}"></i>`}${text}</div>`);
  M.show(node, on, off); M.kf(node, "y", [[on, 46], [on + 9, 0, "back.out(1.6)"]]); fade(node, [[on, 0], [on + 4, 1]]); sfx(on, "pop", -2);
  return node;
}
function note(lens, text, y, on, off) { const node = add(lens, `<div class="note" style="top:${y}px"><span>${text}</span></div>`); M.show(node, on, off); fade(node, [[on, 0], [on + 6, 1]]); return node; }

const ARROW = `<svg class="cursor" viewBox="0 0 74 92"><path d="M4 3 L4 70 L20.5 55.5 L31 80.5 Q32.5 84 36 82.5 L43.5 79.3 Q47 77.8 45.5 74.3 L35 50 L57 49.5 Z" fill="#08090d" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/></svg>`;
const mark = size => `<div class="mk" style="position:relative;width:${size}px;height:${size}px;flex:none;filter:drop-shadow(0 10px 30px rgba(43,80,255,.5))">${MARK.replace(/<svg[^>]*>/, tag => tag.replace(/(width|height)="[^"]*"/g, "").replace("<svg", `<svg style="display:block;width:100%;height:100%"`))}</div>`;
const WORD = "alive on paper";
/** Logo and name exactly as the site's first screen sets them (1440 wide, shown at 4/3). */
const lockup = id => `<div id="${id}" class="at" style="display:flex;align-items:center;gap:${40}px;font:600 192px/182px Outfit;letter-spacing:-.045em;white-space:pre">${mark(144)}<span style="display:block">${[...WORD].map(c => `<span class="ch chrome" style="display:inline-block;padding:0 .045em 0 0;margin-right:-.045em">${c === " " ? "&nbsp;" : c}</span>`).join("")}</span></div>`;
/** The logo comes in as paper, fold, pulse. */
function drawMark(node, at) {
  const [sheet, fold, pulse] = node.querySelectorAll(".mk path");
  const groups = node.querySelectorAll(".mk g");
  node.querySelector(".mk svg").style.overflow = "hidden";
  M.show(groups[0], at); M.show(fold, at + 9); M.show(pulse, at + 16);
  M.kf(sheet, "clipPath", [[at, "inset(100% 0% 0% 0%)"], [at + 13, "inset(0% 0% 0% 0%)", "power3.out"]]);
  M.kf(fold, "clipPath", [[at + 9, "inset(0% 0% 100% 100%)"], [at + 17, "inset(0% 0% 0% 0%)", "power3.out"]]);
  M.kf(pulse, "clipPath", [[at + 16, "inset(-10% 100% -10% 0%)"], [at + 28, "inset(-10% 0% -10% 0%)", "power2.inOut"]]);
}

/** A stamp comes down in five frames; what it lands on gives way. */
function slam(node, hit, { on, big = 2.4, gain = 0, name = "stamp", push = 7 } = {}) {
  M.show(node, hit - 5);
  M.kf(node, "scale", [[hit - 5, big], [hit, 1, "power2.in"]]);
  fade(node, [[hit - 5, 0.15], [hit - 2, 1]]);
  if (on) {
    M.kf(on, "y", [[hit, 0], [hit + 1, push], [hit + 3, -push * 0.4], [hit + 6, 0, "power2.out"]]);
    M.kf(on, "x", [[hit, 0], [hit + 1, -push * 0.6], [hit + 2.5, push * 0.4], [hit + 5, 0]]);
  }
  sfx(hit, name, gain);
}
/** A small number that counts up. */
const roll = (id, to, at, frames) => { for (let k = 0; k <= frames; k += 1) { M.tl.set(id, { textContent: Math.round(to * (1 - (1 - k / frames) ** 3)).toLocaleString("en-US") }, (at + k) / FPS); } M.tl.set(id, { textContent: "0" }, 0); };
/** A line that draws itself. */
const draw = (path, a, b, ease = "power2.inOut") => {
  const length = path.getTotalLength();
  path.style.strokeDasharray = `${length} ${length}`;
  M.kf(path, "strokeDashoffset", [[a, length], [b, 0, ease]]);
  M.show(path, a);
};
/** Move a node along an SVG path. */
function follow(node, path, a, b, ease = "power2.inOut", steps = 14) {
  const length = path.getTotalLength(), go = gsap.parseEase(ease), keysX = [], keysY = [];
  for (let i = 0; i <= steps; i += 1) {
    const p = path.getPointAtLength(length * go(i / steps));
    keysX.push([a + (b - a) * i / steps, p.x, "none"]); keysY.push([a + (b - a) * i / steps, p.y, "none"]);
  }
  M.kf(node, "x", keysX); M.kf(node, "y", keysY);
}


/** Words arrive as they are spoken, in one colour, and settle. */
function say(id, line, first, count, color = "#5b7bff", options = {}) {
  const on = LINES[line].words.slice(first, first + count).map(([, t]) => t * FPS - 2);
  M.words(`#${id}`, { at: on[0], gaps: on.slice(1).map((f, i) => Math.max(1, f - on[i])).concat(4), mech: "rise", dist: 60, frames: 9, ease: "power3.out", accent: { color, frames: 14, word: "all" }, ...options });
}
const ORG = {
  records: ["Records office", "calderbrook-records.pages.dev", "register"],
  pension: ["Pension fund", "windrose-pension.pages.dev", "coins"],
  bank: ["Bank", "harrowgate-bank.pages.dev", "vault"],
  health: ["Health plan", "mellifera-health.pages.dev", "pills"],
  credit: ["Credit bureau", "trianon-credit.pages.dev", "folder"],
};
const object = (name, x, y, w, id = "", extra = "") => `<img ${id && `id="${id}"`} class="obj" src="assets/3d-${name}.webp" style="left:${x}px;top:${y}px;width:${w}px;${extra}">`;

