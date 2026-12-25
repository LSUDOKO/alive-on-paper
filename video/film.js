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

/** A shot: hidden outside [a, b), with a lens that the way in and the way out act on. */
function scene(id, a, b, html) {
  const node = add(main, `<section id="${id}" class="scene"><div id="${id}-lens" class="lens">${html}</div></section>`);
  M.cut(a, { show: [node], label: id });
  if (b < END) { M.hide(node, b); }
  return $(`${id}-lens`);
}
/** Leave with speed and blur, arrive soft and sharpen. */
const leave = (lens, end, { to = 1.12, frames = 6, blur = 14 } = {}) => {
  M.kf(lens, "scale", [[end - frames, 1], [end, to, "power3.in"]]);
  blurs(lens, [[end - frames, 0], [end, blur, "power2.in"]]);
};
const arrive = (lens, at, { size = 0.92, frames = 8, blur = 10 } = {}) => {
  M.kf(lens, "scale", [[at, size], [at + frames, 1, "power3.out"]]);
  blurs(lens, [[at, blur], [at + frames * 0.7, 0, "power2.out"]]);
};
const both = (lens, at, end, one = {}, two = {}) => {
  const { size = 0.92, frames = 8, blur = 10 } = one, { to = 1.12, frames: last = 6, blur: gone = 14 } = two;
  M.kf(lens, "scale", [[at, size], [at + frames, 1, "power3.out"], [end - last, 1], [end, to, "power3.in"]]);
  blurs(lens, [[at, blur], [at + frames * 0.7, 0, "power2.out"], [end - last, 0], [end, gone, "power2.in"]]);
};
function blurs(node, keys) {
  node.style.filter = "blur(var(--b))";
  M.kf(node, "--b", keys, { fmt: px });
}
const fade = (node, keys) => M.kf(node, "opacity", keys);

/** A captured picture, shown at its CSS size and seen through a camera. */
const pic = (name, id = "", extra = "") => `<div ${id && `id="${id}"`} class="pic" style="width:${SHOTS[name].w}px;height:${SHOTS[name].h}px;background-image:url(captures/${name}.webp);${extra}"></div>`;
const box = (name, mark) => { const b = SHOTS[name].marks[mark]; if (!b) { throw new Error(`${mark} was not captured in ${name}`); } return b; };
const middle = ([x, y, w, h]) => [x + w / 2, y + h / 2];
/** Camera over a picture: keys are [frame, x, y, zoom, ease], x and y the picture point in the middle of the view. */
function look(node, keys, [w, h] = [1920, 1080]) {
  node.style.transformOrigin = "0 0";
  M.camera(node, keys.map(([f, x, y, z, ease]) => [f, { scale: z, x: w / 2 - x * z, y: h / 2 - y * z }, ease]), { origin: "0 0" });
}
/** Where a picture point is on the view for one camera key. */
const seen = ([, x, y, z], [a, b], [w, h] = [1920, 1080]) => [w / 2 + (a - x) * z, h / 2 + (b - y) * z];

const ARROW = `<svg class="cursor" viewBox="0 0 74 92"><path d="M4 3 L4 70 L20.5 55.5 L31 80.5 Q32.5 84 36 82.5 L43.5 79.3 Q47 77.8 45.5 74.3 L35 50 L57 49.5 Z" fill="#08090d" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/></svg>`;
/** The hand: comes in, waits, then lands on the target. keys: [frame, x, y, ease]; one or more clicks. */
function hand(parent, keys, clicks, off) {
  const node = add(parent, ARROW);
  node.style.transformOrigin = "0 0";
  M.show(node, keys[0][0], off);
  M.kf(node, "x", keys.map(([f, x, , e = "power3.inOut"]) => [f, x, e]));
  M.kf(node, "y", keys.map(([f, , y, e = "power3.inOut"]) => [f, y, e]));
  M.kf(node, "scale", [clicks].flat().flatMap(click => [[click - 3, 1], [click, 0.8, "power2.in"], [click + 5, 1, "power2.out"]]));
  for (const click of [clicks].flat()) { sfx(click, "click"); }
  return node;
}
/** The pressed button of a picture: the same pixels, laid over themselves, that swell and light up. */
function press(node, name, mark, click) {
  const [x, y, w, h] = box(name, mark), s = SHOTS[name];
  const hot = add(node, `<div class="hot" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${h / 2}px;background-image:url(captures/${name}.webp);background-size:${s.w}px ${s.h}px;background-position:${-x}px ${-y}px"></div>`);
  M.show(hot, click, click + 12);
  M.kf(hot, "scale", [[click, 1.0], [click + 2, 1.05, "power2.out"], [click + 10, 1.0, "power2.inOut"]]);
  M.kf(hot, "filter", [[click, "brightness(1)"], [click + 2, "brightness(1.6)"], [click + 11, "brightness(1)"]]);
}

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

const ORG = {
  records: ["Calderbrook Vital Records Office", "made the error", "Your death was entered in the register by mistake."],
  pension: ["Windrose Pension Fund", "copied Calderbrook Records", "Your pension has stopped."],
  health: ["Mellifera Health Plan", "copied Calderbrook Records", "Your cover is cancelled."],
  bank: ["Harrowgate Savings", "copied Windrose Pension", "Your account is frozen."],
  credit: ["Trianon Credit Bureau", "copied Harrowgate Savings", "Your credit is refused."],
};
const card = (id, who, x, y, inside = "") => `<div id="${id}" class="rec" style="left:${x}px;top:${y}px"><div class="kick">${ORG[who][1]}</div><div class="name">${ORG[who][0]}</div>${inside}</div>`;
const seal = (id, text, kind = "") => `<div class="seal"><div class="tilt"><div id="${id}" class="stamp ${kind}">${text}</div></div></div>`;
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
/** Words arrive as they are spoken, in cobalt, and settle. */
function say(id, line, first, count, options = {}) {
  const at = LINES[line].words.slice(first, first + count).map(([, t]) => t * FPS - 2);
  M.words(`#${id}`, { at: at[0], gaps: at.slice(1).map((f, i) => f - at[i]).concat(4), mech: "rise", dist: 46, frames: 9, ease: "power3.out", accent: { color: "#5b7bff", frames: 14, word: "all" }, ...options });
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

/* ============================================================ 1  the letter */
{
  const turn = cue("hook", "last") - 5, hit = cue("hook", "dead"), end = from("chain") - 9;
  scene("s1", 0, turn, `
    <img id="man" class="at" src="../assets/generated/wendell.png" style="left:560px;top:-250px;width:1480px">
    <div class="fill" style="background:linear-gradient(90deg,#05060a 24%,transparent 52%)"></div>
    <div id="who" class="line serif" style="left:150px;width:1000px;text-align:left;top:400px;font-size:136px;line-height:150px">Wendell Arkwright</div>
    <div id="age" class="line serif" style="left:150px;width:900px;text-align:left;top:556px;font-size:96px;line-height:110px;font-style:italic;color:var(--cobalt-pale)">seventy-one</div>`);
  M.kf("#man", "scale", [[0, 1.0], [turn, 1.075]]);
  fade("#s1-lens", [[0, 0], [14, 1, "power1.out"]]);
  say("who", "hook", 0, 2); say("age", "hook", 3, 1);

  const lens = scene("s1b", turn, end, `<div id="desk" class="pic" style="width:1536px;height:1024px;background-image:url(assets/letter.jpg)"><div class="at" style="left:1380px;top:0;width:160px;height:1024px;background:linear-gradient(90deg,transparent,#05060a 92%)"></div><img id="dead1" class="at" src="assets/letter-stamp.png" style="left:1112px;top:528px"></div>`);
  look($("desk"), [[turn, 800, 640, 1.42], [hit - 5, 980, 668, 1.62, "power1.inOut"], [hit + 2, 1070, 652, 1.72, "power2.out"], [end - 7, 1090, 650, 1.78, "none"], [end, 1306, 632, 5.4, "power3.in"]]);
  slam($("dead1"), hit, { on: lens, gain: 2, push: 10 });
  $("dead1").style.transformOrigin = "50% 50%";
  blurs(lens, [[turn, 9], [turn + 6, 0, "power2.out"], [end - 5, 0], [end, 16, "power2.in"]]);
  sfx(turn, "paper"); sfx(end - 6, "whoosh", -4);
}

/* ============================================================ 2  the chain, and 3  the sentence */
const chainAt = from("chain") - 9, lineAt = from("line") - 8, statAt = from("stat") - 8;
{
  const P = { records: [0, 0], pension: [900, -300], health: [900, 300], bank: [1800, -300], credit: [2700, -300] };
  const wire = (a, b) => { const [x, y] = P[a], [u, v] = P[b]; return `M ${x + 310} ${y} C ${x + 460} ${y}, ${u - 460} ${v}, ${u - 318} ${v}`; };
  const cards = Object.keys(P).map(who => `<div class="at" id="c-${who}" style="left:${P[who][0] - 310}px;top:${P[who][1] - 200}px">${card(`cc-${who}`, who, 0, 0, seal(`cs-${who}`, "Deceased").replace('class="seal"', who === "records" ? 'class="seal" style="top:216px"' : 'class="seal"') + (who === "records" ? `<div id="entry" class="body mono" style="font:500 34px 'JetBrains Mono';white-space:pre">entry CR-1955-03<span id="digit" style="display:inline-block;position:relative;color:#d3201c;border-bottom:6px solid #d3201c;line-height:.95"><span id="was">7</span><span id="is" style="position:absolute;left:0;top:0">1</span></span>4</div>` : `<div class="body">${ORG[who][2]}</div>`))}</div>`).join("");
  scene("s2", chainAt, statAt, `<div class="fill glow"></div>
    <div id="stage" class="fill" style="perspective:2300px"><div id="cam3" class="at" style="left:960px;top:540px;transform-style:preserve-3d"><div id="floor" class="at">
      <svg class="at" style="left:0;top:0" width="1" height="1" fill="none" stroke="#5b7bff" stroke-width="9" stroke-linecap="round"><path id="w1" d="${wire("records", "pension")}"/><path id="w2" d="${wire("records", "health")}"/><path id="w3" d="${wire("pension", "bank")}"/><path id="w4" d="${wire("bank", "credit")}"/></svg>
      ${cards}</div></div></div>
    <div id="made" class="at mono" style="left:460px;top:980px;width:1000px;height:62px;border-radius:31px;background:rgba(5,6,10,.92);box-shadow:inset 0 0 0 1.5px var(--line);text-align:center;font-size:28px;line-height:62px;color:var(--paper)">sample organisations, made up for this demonstration</div>`);
  const wrong = cue("chain", "wrong"), pension = cue("chain", "copied"), bank = cue("chain", "bank"), credit = cue("chain", "bureau");
  // The stamp from the letter becomes the stamp on the first card.
  M.kf("#cam3", "scale", [[chainAt, 3.0], [chainAt + 11, 1.55, "power3.out"], [wrong + 14, 1.62], [pension - 6, 1.2, "power3.inOut"], [credit + 3, 1.16], [credit + 19, 0.6, "power3.inOut"], [statAt, 0.55]]);
  M.kf("#cam3", "rotationX", [[wrong + 10, 0], [pension - 4, 32, "power3.inOut"], [credit + 3, 34], [credit + 19, 44, "power2.inOut"], [statAt, 48]]);
  M.kf("#cam3", "rotationZ", [[wrong + 10, 0], [pension - 4, -13, "power3.inOut"], [credit + 3, -14], [credit + 19, -22, "power2.inOut"], [statAt, -25]]);
  M.kf("#floor", "x", [[chainAt, 90], [chainAt + 11, 0, "power3.out"], [wrong + 14, 0], [pension - 6, -640, "power3.inOut"], [pension + 6, -760], [bank - 1, -1560, "power2.inOut"], [bank + 5, -1640], [credit - 1, -2440, "power2.inOut"], [credit + 3, -2460], [credit + 19, -1350, "power3.inOut"], [statAt, -1310]]);
  M.kf("#floor", "y", [[wrong + 14, 0], [pension - 6, 60, "power3.inOut"], [bank - 1, 230, "power2.inOut"], [credit + 3, 280], [credit + 19, 40, "power3.inOut"], [statAt, 40]]);
  blurs($("s2-lens"), [[chainAt, 14], [chainAt + 7, 0, "power2.out"], [statAt - 6, 0], [statAt, 14, "power2.in"]]);
  M.kf("#s2-lens", "scale", [[statAt - 6, 1], [statAt, 1.14, "power3.in"]]);
  M.show("#cs-records", chainAt);
  M.kf("#digit", "scale", [[wrong - 2, 1], [wrong + 2, 1.7, "power3.out"], [wrong + 12, 1, "power2.inOut"]]);
  M.kf("#digit", "color", [[wrong - 3, "#3b3d49"], [wrong, "#d3201c"]]); M.kf("#digit", "borderColor", [[wrong - 3, "rgba(211,32,28,0)"], [wrong, "rgba(211,32,28,1)"]]);
  M.hide("#was", wrong - 2); M.show("#is", wrong - 2);
  sfx(wrong - 2, "key", 6);
  const lands = (who, path, hit, gain) => {
    M.kf(`#c-${who}`, "scale", [[hit - 22, 0.86], [hit - 8, 1, "power3.out"]]); fade(`#c-${who}`, [[hit - 24, 0], [hit - 14, 1]]);
    draw($(path), hit - 17, hit - 3); slam($(`cs-${who}`), hit, { on: `#cc-${who}`, gain, push: 12 }); sfx(hit - 18, "paper", -6);
  };
  lands("pension", "w1", pension, 0); lands("health", "w2", pension + 7, -4); lands("bank", "w3", bank, 0); lands("credit", "w4", credit, 1);
  fade("#made", [[bank - 3, 0], [bank + 5, 1], [lineAt - 2, 1], [lineAt + 6, 0]]);

  // The sentence stands over the cards it has just explained.
  fade("#stage", [[lineAt - 4, 1], [lineAt + 8, 0.13, "power2.out"]]);
  add($("s2"), `<div id="l3" class="fill"><div id="l3a" class="line serif" style="top:350px;font-size:178px;line-height:190px;font-style:italic;color:var(--red)">Death travels by itself.</div><div id="l3b" class="line serif" style="top:560px;font-size:178px;line-height:190px">Being alive does not.</div></div>`);
  M.show("#l3", lineAt, statAt);
  say("l3a", "line", 0, 4); say("l3b", "line", 4, 4);
  M.kf("#l3", "scale", [[lineAt, 1], [statAt - 6, 1.03], [statAt, 1.3, "power3.in"]]);
  blurs($("l3"), [[statAt - 6, 0], [statAt, 14, "power2.in"]]);
  sfx(statAt - 6, "whoosh", -4);
}

/* ============================================================ 4  the number */
const productAt = from("product") - 34;
{
  const names = ["HALVORSEN, Ingrid M.   b. 1931   d. 02 NOV", "OKAFOR, Chidi          b. 1948   d. 04 NOV", "ARKWRIGHT, Wendell     b. 1955   d. 09 NOV", "PELLETIER, Maud        b. 1940   d. 11 NOV", "SINGH, Harbhajan       b. 1929   d. 12 NOV", "YAMADA, Keiko          b. 1944   d. 15 NOV", "DE LA CRUZ, Ramon      b. 1937   d. 16 NOV"];
  const rows = Array.from({ length: 34 }, (_, i) => `<div style="height:64px;border-bottom:1.5px solid rgba(201,212,255,.22);padding-left:60px;white-space:pre;${i % 7 === 2 ? "color:#ffb3b5" : ""}">${String(311 + i).padStart(4, "0")}   ${names[i % 7]}   REGISTERED      ${names[(i + 3) % 7]}   REGISTERED</div>`).join("");
  const lens = scene("s4", statAt, productAt, `
    <div class="fill" style="background:linear-gradient(160deg,#101d66,#1c37c4 50%,#0b1238)"></div>
    <div id="ledger" class="at mono" style="left:-300px;top:-420px;width:2700px;transform:rotate(-9deg);font-size:34px;line-height:64px;color:rgba(226,232,255,.62)">${rows}</div>
    <div class="fill" style="background:radial-gradient(62% 58% at 50% 50%,rgba(5,6,10,.95) 35%,rgba(5,6,10,.72) 70%,rgba(5,6,10,.35))"></div>
    <div id="num" class="line chrome" style="top:270px;font:600 380px/400px Outfit;letter-spacing:-.05em;font-variant-numeric:tabular-nums">12,504</div>
    <div id="numl" class="line" style="top:700px;font-size:44px;line-height:60px;white-space:normal">deaths Social Security posted in 2025<br>and later found were wrong</div>
    <div id="nums" class="line mono" style="top:848px;font-size:30px;color:var(--cobalt-pale)">Source: its own Inspector General</div>`);
  both(lens, statAt, productAt, { size: 0.9 }, { to: 1.2 });
  M.kf("#ledger", "y", [[statAt, 0], [productAt, -260]]);
  const land = cue("stat", "thousand") + 4;
  const begin = statAt + 6, span = Math.round(land - begin);
  roll("#num", 12504, land - span, span);
  M.show("#num", begin);
  M.kf("#num", "scale", [[begin, 0.86], [land, 1.02, "power2.out"], [productAt, 1.06]]);
  M.enter("#numl", { at: cue("stat", "wrong") - 4, frames: 10, from: { y: 40, opacity: 0 } }); M.enter("#nums", { at: cue("stat", "single") - 2, frames: 10, from: { y: 30, opacity: 0 } });
  for (let i = 0; i < 12; i += 1) { sfx(land - span * (1 - i / 12), "tick", -9 + i * 0.4); }
  sfx(land, "impact", -5);
}

/* ============================================================ 5  the product */
const todayAt = from("today") - 9;
{
  const at = productAt, said = cue("product", "alive"), open = cue("product", "it") - 20, board = cue("product", "own") - 8, trace = cue("product", "finds") - 6;
  const [wx, wy, ww, wh] = box("hero", "wordmark").map(v => v * 4 / 3);
  const lens = scene("s5", at, todayAt, `
    <div id="halo" class="fill glow"></div>
    ${pic("hero", "hero")}
    ${lockup("lock")}
    <div id="strip" class="fill">${pic("dead-wide", "deadb")}</div>
    <div id="tr" class="fill">${pic("trace", "trpic", "border-radius:18px")}<div id="ring" class="at"></div></div>`);
  // The name arrives alone, a little below its place on the page, then the page opens around it.
  const lock = $("lock"); lock.style.left = px(wx); lock.style.top = px(wy);
  drawMark(lock, at + 3);
  const width = 144 + 40 + 1100;
  M.kf(lock, "y", [[at, 450 - wy], [open - 2, 450 - wy], [open + 13, 0, "power3.inOut"]]);
  const alone = 960 - wx - 72, together = 960 - wx - width / 2 - 20;
  M.kf(lock, "x", [[at, alone], [said - 10, alone], [said + 2, together, "power3.inOut"], [open - 2, together], [open + 13, 0, "power3.inOut"]]);
  lock.style.transformOrigin = "72px 91px";
  M.kf(lock, "scale", [[at, 2.1], [said - 10, 2.25], [said + 2, 1, "power3.inOut"], [open - 2, 1.03], [open + 13, 1, "power3.inOut"]]);
  [...lock.querySelectorAll(".ch")].forEach((letter, i) => {
    const f = said - 7 + i * 1.3;
    M.show(letter, f); M.kf(letter, "y", [[f, 90], [f + 12, 0, "power3.out"]]); fade(letter, [[f, 0], [f + 6, 1]]);
  });
  fade("#halo", [[at, 0], [at + 24, 1, "power1.out"]]);
  sfx(at + 3, "paper", -3); sfx(at + 16, "chime", -7); sfx(said - 4, "whoosh", -10);
  const hero = $("hero");
  look(hero, [[at, 720, 405, 4 / 3], [open + 17, 720, 405, 4 / 3], [board - 4, 720, 396, 1.42], [board + 8, 720, 396 + 860, 1.42, "expo.out"]]);
  M.kf(hero, "clipPath", [[open, "circle(0% at 50% 33%)"], [open + 18, "circle(95% at 50% 33%)", "expo.inOut"]]);
  M.hide(lock, open + 16);
  // Down the page to the five records.
  const [rx, ry] = middle(box("dead-wide", "records")), [bdx, bdy, bdw] = box("dead-wide", "board");
  M.show("#strip", board - 4); M.show("#hero", open, board + 9);
  M.kf("#strip", "y", [[board - 4, 1150], [board + 8, 0, "expo.out"]]);
  blurs($("strip"), [[board - 4, 26], [board + 5, 0, "power2.out"]]);
  const all = [bdx + bdw / 2, bdy + 318];
  look($("deadb"), [[board - 4, rx + 170, ry - 60, 2.7], [board + 12, rx + 170, ry - 60, 2.7], [trace - 12, ...all, 1.62, "power2.inOut"], [trace - 6, ...all, 1.64], [trace, ...all, 1.9, "power3.in"]]);
  sfx(board - 5, "whoosh"); sfx(trace - 5, "whoosh", -6);
  // Where the error began.
  const [gx, gy, gw, gh] = box("trace", "graph");
  M.show("#tr", trace); M.kf("#strip", "opacity", [[trace - 1, 1], [trace, 0]]);
  blurs($("tr"), [[trace, 16], [trace + 6, 0, "power2.out"]]);
  look($("trpic"), [[trace, gx + gw / 2, gy + gh / 2 - 20, 2.3], [trace + 12, gx + gw / 2, gy + gh / 2 - 20, 2.62, "power3.out"], [todayAt - 6, gx + gw * 0.36, gy + gh / 2 - 8, 3.1, "power2.inOut"], [todayAt, gx + gw * 0.36, gy + gh / 2 - 8, 3.6, "power3.in"]]);
  const ring = add($("trpic"), `<div style="position:absolute;left:${gx + 2}px;top:${gy + gh * 0.4 - 6}px;width:${gw * 0.29}px;height:56px;border:3px solid #7f98ff;border-radius:14px;box-shadow:0 0 30px rgba(43,80,255,.9)"></div>`);
  const began = cue("product", "error");
  M.show(ring, began - 3); M.kf(ring, "scale", [[began - 3, 1.7], [began + 6, 1, "power3.out"]]); fade(ring, [[began - 3, 0], [began + 2, 1]]);
  sfx(began, "ping", -8);
  leave(lens, todayAt, { to: 1.05 });
}

/* ============================================================ 6  one thing to do today */
const noticeAt = from("notice") - 26;
{
  const click = noticeAt - 7, name = "dead-wide", W = [1720, 968];
  const lens = scene("s6", todayAt, noticeAt, `<div class="fill glow"></div><div id="w6" class="frame" style="left:100px;top:56px;width:${W[0]}px;height:${W[1]}px">${pic(name, "p6")}</div>`);
  const [bx, by] = middle(box(name, "button"));
  const wide = [todayAt, 588, 330, 1.463], near = [click - 3, 400, 285, 2.28, "power2.inOut"];
  look($("p6"), [wide, [todayAt + 12, 588, 330, 1.463], near, [noticeAt, 400, 285, 2.34]], W);
  M.kf("#w6", "scale", [[todayAt, 1.16], [todayAt + 10, 1, "power3.out"]]);
  blurs(lens, [[todayAt, 12], [todayAt + 6, 0, "power2.out"]]);
  press($("p6"), name, "button", click);
  const early = seen(wide, [bx, by], W), late = seen(near, [bx, by], W);
  hand(lens, [[todayAt + 4, 1500, 1120], [todayAt + 17, early[0] + 460, early[1] + 200, "power3.out"], [todayAt + 25, early[0] + 460, early[1] + 200], [click - 4, late[0] + 130, late[1] + 60]], click);
}

/* ============================================================ 7  the office that made the mistake, and the notice */
const windowAt = from("window") - 8;
{
  const one = "records-filled", two = "notices-filled", W = [1180, 960], fix = cue("notice", "correct") + 2, swap = fix + 6, click = Math.max(cue("notice", "signs"), swap + 30), slip = click + 5;
  const lens = scene("s7", noticeAt, windowAt, `<div class="fill glow"></div>
    <div id="pop" class="frame" style="left:370px;top:60px;width:${W[0]}px;height:${W[1]}px;background:#f5f3ed"><div class="bar">calderbrook-records.pages.dev</div><div class="at" style="left:0;top:66px;width:${W[0]}px;height:${W[1] - 66}px;overflow:hidden">${pic(one, "p7")}${pic(two, "p7b")}</div></div>
    <div id="slipbox" class="fill" style="perspective:2400px"><div id="slip" class="at" style="left:330px;top:110px;width:1260px;height:860px;border-radius:30px;color:#14151b;background:url(assets/paper.jpg),linear-gradient(170deg,#fbf8f1,#dfdacd);background-blend-mode:multiply;box-shadow:inset 0 1px 0 #fff,0 60px 140px rgba(0,0,0,.7),0 0 160px rgba(43,80,255,.28)">
      <div class="at" style="left:70px;top:58px;font:600 74px/1 Outfit;letter-spacing:-.03em">Correction notice</div>
      <div class="at mono" style="right:70px;top:78px;font-size:28px;color:#5a5d6b">sample organisation</div>
      ${[["n1", "Signed by", "Calderbrook Vital Records Office"], ["n2", "For one record", window.CASE_REFERENCE], ["n3", "To one receiver", "Harrowgate Savings"], ["n4", "It works", "once"]].map(([id, label, value], i) => `<div id="${id}" class="at" style="left:50px;top:${182 + i * 98}px;width:1160px;height:88px;padding-left:20px;border-top:2px solid rgba(20,21,27,.16);display:flex;align-items:center"><span style="width:350px;font-size:34px;color:#5a5d6b">${label}</span><span style="font:600 46px Outfit;letter-spacing:-.01em">${value}</span></div>`).join("")}
      <div class="at" style="left:70px;top:574px;width:1120px;border-top:2px solid rgba(20,21,27,.16)"></div>
      <svg class="at" style="left:70px;top:612px" width="560" height="170" fill="none" stroke="#2b50ff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><path id="sign" d="M8 118 C40 20 66 6 72 44 C80 92 40 150 34 120 C28 88 92 70 118 84 C140 96 118 128 134 122 C160 110 160 74 182 82 C200 90 178 126 196 120 C224 108 226 24 246 20 C262 18 230 110 246 120 C262 126 284 82 304 82 C324 84 300 122 320 120 C350 114 352 76 374 84 C392 92 372 124 392 120 C430 108 470 96 540 72"/></svg>
      <div class="at" style="left:70px;top:780px;font:500 28px 'JetBrains Mono';color:#5a5d6b">the office's own key</div>
      <div class="at" style="right:70px;top:592px;text-align:right"><div style="font-size:34px;color:#5a5d6b">expires in</div><div id="clock" style="font:600 150px/1.05 Outfit;letter-spacing:-.04em;font-variant-numeric:tabular-nums;color:#2146f0">15:00</div></div>
    </div></div>`);
  // First the office corrects its own register, then it signs notices for the others: two windows, two clicks.
  const inner = [W[0], W[1] - 66], low = (f, shot, ease) => [f, 300, SHOTS[shot].h - 240, 1.94, ease];
  look($("p7"), [[noticeAt, 300, 226, 1.94], [noticeAt + 24, 300, 232, 1.94], low(fix - 9, one, "power2.inOut"), low(swap, one)], inner);
  look($("p7b"), [[swap, 300, 226, 1.94], [swap + 12, 300, 230, 1.94], low(click - 6, two, "power2.inOut"), low(slip + 12, two)], inner);
  M.show("#p7b", swap); M.kf("#p7b", "opacity", [[swap, 0], [swap + 4, 1]]); sfx(swap, "pop", -6);
  M.kf("#pop", "scale", [[noticeAt, 0.32], [noticeAt + 10, 1, "power3.out"], [swap - 1, 1], [swap + 1, 0.955, "power2.out"], [swap + 9, 1, "power3.out"], [slip - 1, 1], [slip + 10, 0.8, "power2.inOut"]]);
  M.kf("#pop", "y", [[noticeAt, 250], [noticeAt + 10, 0, "power3.out"]]);
  fade("#pop", [[slip - 1, 1], [slip + 10, 0.16, "power2.out"]]); blurs($("pop"), [[slip - 1, 0], [slip + 9, 12, "power2.out"]]);
  sfx(noticeAt, "pop", -4);
  press($("p7"), one, "submit", fix); press($("p7b"), two, "submit", click);
  const place = (shot, dx) => { const [hx, hy] = seen(low(0, shot), middle(box(shot, "submit")), inner); return [370 + hx + dx, 126 + hy + 28]; };
  hand(lens, [[noticeAt + 14, 1700, 1130], [noticeAt + 30, 1330, 760, "power3.out"], [fix - 13, 1330, 760], [fix - 3, ...place(one, 170)], [swap + 6, ...place(one, 170)], [click - 3, ...place(two, 60)]], [fix, click], slip + 6);
  // The slip.
  M.show("#slip", slip);
  M.kf("#slip", "y", [[slip, 1150], [slip + 15, 0, "power3.out"]]); M.kf("#slip", "rotationX", [[slip, 38], [slip + 17, 0, "power3.out"]]); M.kf("#slip", "rotationZ", [[slip, -7], [slip + 17, -1.2, "power3.out"], [windowAt, 0.4, "none"]]);
  sfx(slip + 1, "paper", 2);
  const light = (id, f) => { M.kf(id, "backgroundColor", [[f - 3, "rgba(43,80,255,0)"], [f + 2, "rgba(43,80,255,.17)", "power2.out"], [f + 34, "rgba(43,80,255,.05)", "power1.inOut"]]); };
  light("#n1", slip + 14); light("#n2", cue("notice", "record")); light("#n3", cue("notice", "receiver")); light("#n4", cue("notice", "once"));
  draw($("sign"), slip + 12, slip + 38, "power1.inOut"); sfx(slip + 12, "pen", -4);
  const run = cue("notice", "expires") - 2;
  const left = Array.from({ length: 5 }, (_, i) => run + 8 + i * 9);
  M.kf("#clock", "scale", [[run, 1], [run + 5, 1.1, "power3.out"], [run + 16, 1.0, "power2.inOut"]]);
  M.tl.set("#clock", { textContent: "15:00" }, 0);
  left.forEach((f, i) => { if (f < windowAt - 2) { M.tl.set("#clock", { textContent: `14:${59 - i}` }, f / FPS); sfx(f, "tick", -2); } });
  leave(lens, windowAt); sfx(windowAt - 6, "whoosh", -6);
}

/* ============================================================ 8  each one in its own window */
const orderAt = from("order") - 12;
{
  const name = "bank-filled", W = [1180, 960], inner = [W[0], W[1] - 66], done = cue("window", "runs") - 6, click = done - 6;
  const lens = scene("s8", windowAt, orderAt, `<div class="fill glow"></div>
    <div id="pop8" class="frame" style="left:370px;top:60px;width:${W[0]}px;height:${W[1]}px;background:#f5f3ed"><div class="bar">harrowgate-bank.pages.dev</div><div class="at" style="left:0;top:66px;width:${W[0]}px;height:${inner[1]}px;overflow:hidden">${pic(name, "p8")}</div></div>
    <div id="rv" class="fill"><div id="rvc" class="frame" style="left:560px;top:170px;width:800px;height:740px;border-radius:40px;background:#e9e5da">${pic("review-board", "rva")}${pic("alive-board", "rvb")}</div></div>`);
  const [fx, fy, fw] = box(name, "first"), [sx, sy] = middle(box(name, "submit")), H = SHOTS[name].h;
  const a = [windowAt, 300, 226, 1.94], b = [click - 8, 300, H - 236, 1.94, "power2.inOut"];
  look($("p8"), [a, [windowAt + 30, 300, 240, 1.94], b, [done + 8, 300, H - 232, 1.94]], inner);
  M.kf("#pop8", "scale", [[windowAt, 0.9], [windowAt + 9, 1, "power3.out"], [done, 1], [done + 8, 0.5, "power3.in"]]); M.kf("#pop8", "y", [[done, 0], [done + 8, -900, "power3.in"]]);
  blurs($("pop8"), [[windowAt, 12], [windowAt + 6, 0, "power2.out"], [done + 2, 0], [done + 8, 16]]);
  const ident = add($("p8"), `<div style="position:absolute;left:${fx - 14}px;top:${fy - 88}px;width:${fw + 28}px;height:236px;border:3px solid #2b50ff;border-radius:16px;box-shadow:0 0 26px rgba(43,80,255,.4)"></div>`);
  const own = cue("window", "window") - 4;
  M.show(ident, own); M.kf(ident, "scale", [[own, 1.12], [own + 8, 1, "power3.out"]]); fade(ident, [[own, 0], [own + 4, 1]]);
  press($("p8"), name, "submit", click);
  const [hx, hy] = seen(b, [sx, sy], inner);
  hand(lens, [[windowAt + 34, 1700, 1130], [windowAt + 48, 1370, 700, "power3.out"], [click - 14, 1370, 700], [click - 3, 370 + hx + 60, 126 + hy + 26]], click, done + 4);
  sfx(done + 1, "whoosh", -6);
  // The bank's own card: under review, then alive.
  const size = 800 / box("review-board", "bank")[2], put = (id, shot, keys) => { const [x, y, w] = box(shot, "bank"); look($(id), keys.map(f => [f, x + w / 2, y + 370 / size, size]), [800, 740]); };
  put("rva", "review-board", [done, orderAt]); put("rvb", "alive-board", [done, orderAt]);
  M.show("#rv", done + 3); M.kf("#rv", "y", [[done + 3, 900], [done + 14, 0, "power3.out"]]);
  const alive = upto("window") + 1;
  M.show("#rvb", alive); sfx(alive, "stamp", 0); sfx(done + 12, "ping", -10);
  M.kf("#rvc", "scale", [[done + 3, 0.9], [done + 14, 1, "power3.out"], [alive - 3, 1.02], [alive, 0.965, "power2.in"], [alive + 7, 1.035, "power3.out"], [orderAt, 1.05]]);
  M.kf("#rvc", "boxShadow", [[alive - 1, "0 0 0 2px rgba(201,212,255,.2), 0 0 60px rgba(43,80,255,.1)"], [alive + 3, "0 0 0 8px rgba(43,80,255,1), 0 0 200px rgba(43,80,255,.95)", "power2.out"], [orderAt, "0 0 0 3px rgba(43,80,255,.7), 0 0 120px rgba(43,80,255,.4)"]]);
  leave(lens, orderAt); sfx(orderAt - 6, "whoosh", -6);
}

/* ============================================================ 9  why the order matters */
const recheckAt = from("recheck") - 8;
{
  const flip = cue("order", "bureau") + 2, month = cue("order", "month") - 3, go = cue("order", "month") + 9, hit = cue("order", "dead");
  const lens = scene("s9", orderAt, recheckAt, `<div class="fill glow"></div><div id="red9" class="fill" style="background:radial-gradient(50% 60% at 78% 55%,rgba(255,60,66,.34),transparent 75%)"></div>
    <div id="nine" class="fill">
    <svg class="at" style="left:0;top:0" width="1920" height="1080" fill="none" stroke-linecap="round"><path id="rail" d="M 760 730 L 1160 730" stroke="#5b7bff" stroke-width="10"/></svg>
    <div id="k-bank" class="at" style="left:140px;top:530px">${card("kk-bank", "bank", 0, 0, seal("ks-bank", "Deceased") + `<div class="body">Not corrected yet.</div>`)}</div>
    <div id="k-credit" class="at" style="left:1160px;top:530px">${card("kk-credit", "credit", 0, 0, seal("ks-credit0", "Deceased") + seal("ks-credit1", "Alive", "alive") + seal("ks-credit2", "Deceased") + `<div id="kb1" class="body">Corrected too early.</div><div id="kb2" class="body" style="color:var(--red-deep);font-weight:600">Marked deceased again.</div>`)}</div>
    <div class="line serif" style="top:44px;font-size:92px;line-height:104px;font-style:italic">What happens in the wrong order</div>
    <div id="cal" class="at" style="left:800px;top:186px;width:320px;height:300px;perspective:900px">
      <div class="at" style="inset:0;border-radius:24px;background:#f6f3ea;color:#14151b;text-align:center;box-shadow:0 30px 70px rgba(0,0,0,.5)"><div style="height:74px;border-radius:24px 24px 0 0;background:#2b50ff;color:#fff;font:600 36px/74px Outfit">next month</div><div style="font:600 170px/210px Outfit;letter-spacing:-.04em">1</div></div>
      <div id="leaf" class="at" style="inset:0;border-radius:24px;background:#f6f3ea;color:#14151b;text-align:center;transform-origin:50% 0;backface-visibility:hidden"><div style="height:74px;border-radius:24px 24px 0 0;background:#2a2d3a;color:#fff;font:600 36px/74px Outfit">today</div><div style="font:600 170px/210px Outfit;letter-spacing:-.04em">30</div></div>
    </div>
    <div id="slip9" class="at" style="left:-250px;top:-74px;width:500px;height:148px;border-radius:18px;background:#fffdf7;color:#14151b;box-shadow:0 30px 60px rgba(0,0,0,.55);padding:22px 30px"><div style="font:500 28px 'JetBrains Mono';color:#5a5d6b;white-space:nowrap">the bank's monthly file</div><div style="font:600 44px/1.3 Outfit;color:var(--red-deep);white-space:nowrap">Arkwright: deceased</div></div>
    </div>`);
  both(lens, orderAt, recheckAt, {}, { to: 1.0, blur: 24 });
  M.kf("#nine", "scale", [[orderAt, 0.97], [hit - 2, 1.02], [recheckAt, 1.05]]);
  M.enter("#k-bank", { at: orderAt, frames: 11, ease: "power3.out", from: { x: -260 } }); M.enter("#k-credit", { at: orderAt + 1, frames: 11, ease: "power3.out", from: { x: 260 } });
  M.show("#ks-bank", orderAt); M.show("#ks-credit0", orderAt, flip);
  slam($("ks-credit1"), flip, { on: "#kk-credit", gain: -2, push: 8 }); M.hide("#ks-credit1", hit); M.show("#kb1", flip + 3, hit); M.show("#kb2", hit);
  M.enter("#cal", { at: orderAt + 8, frames: 10, ease: "power3.out", from: { y: -420 } });
  M.kf("#leaf", "rotationX", [[month - 2, 0], [month + 9, 178, "power2.in"]]); fade("#leaf", [[month + 4, 1], [month + 9, 0]]); sfx(month, "paper", 1);
  M.kf("#cal", "scale", [[month - 4, 1], [month + 4, 1.14, "power2.out"], [month + 20, 1, "power2.inOut"]]);
  draw($("rail"), go - 4, go + 10);
  M.show("#slip9", go); M.kf("#slip9", "x", [[go, 700], [go + 11, 950, "power3.out"], [hit - 9, 966], [hit, 1290, "power2.in"]]); M.kf("#slip9", "y", [[go, 730], [go + 1, 730]]); M.kf("#slip9", "scale", [[go, 0.2], [go + 7, 1, "power3.out"], [hit - 5, 1], [hit, 0.6, "power2.in"]]); fade("#slip9", [[hit - 4, 1], [hit, 0]]);
  sfx(go, "paper"); sfx(hit - 8, "whoosh", -8);
  // Drop the second "Deceased" on the card, exactly where the first one was.
  M.show("#ks-credit2", hit - 5); M.kf("#ks-credit2", "scale", [[hit - 5, 3.2], [hit, 1, "power2.in"]]); fade("#ks-credit2", [[hit - 5, 0.15], [hit - 2, 1]]); sfx(hit, "stamp", 3);
  M.kf("#k-credit", "rotation", [[hit, 0], [hit + 1, 2.6], [hit + 3, -1.6], [hit + 6, 0.8], [hit + 10, 0]]);
  fade("#red9", [[hit - 1, 0], [hit + 1, 1], [recheckAt, 0.55]]);
}

/* ============================================================ 10  it checks again */
const agentsAt = from("agents") - 36;
{
  const W = [1720, 968], click = cue("recheck", "checks") + 3, A = "alive-wide", B = "month-wide";
  const lens = scene("s10", recheckAt, agentsAt, `<div class="fill glow"></div><div id="w10" class="frame" style="left:100px;top:56px;width:${W[0]}px;height:${W[1]}px"><div id="p10" class="pic" style="width:${SHOTS[A].w}px;height:${SHOTS[A].h}px">${pic(A, "p10a")}${pic(B, "p10b")}</div></div>`);
  M.kf("#w10", "y", [[recheckAt, 1150], [recheckAt + 13, 0, "expo.out"]]); blurs(lens, [[recheckAt, 26], [recheckAt + 7, 0, "power2.out"], [agentsAt - 6, 0], [agentsAt, 14]]);
  sfx(recheckAt - 2, "whoosh");
  const [bx, by] = middle(box(A, "button"));
  const wide = [recheckAt, 588, 331, 1.463], near = [click - 3, 440, 255, 2.05, "power2.inOut"];
  look($("p10"), [wide, [recheckAt + 16, 588, 331, 1.463], near, [click + 14, 440, 255, 2.05], [click + 30, 400, 236, 2.24, "power2.inOut"], [agentsAt, 400, 238, 2.3]], W);
  M.show("#p10b", click + 3); press($("p10"), A, "button", click);
  const e = seen(wide, [bx, by], W), l = seen(near, [bx, by], W);
  hand(lens, [[recheckAt + 8, 1700, 1130], [recheckAt + 20, e[0] + 420, e[1] + 170, "power3.out"], [recheckAt + 27, e[0] + 420, e[1] + 170], [click - 4, l[0] + 160, l[1] + 62]], click, click + 14);
  sfx(click + 20, "chime", -6);
  M.kf(lens, "scale", [[agentsAt - 6, 1], [agentsAt, 1.12, "power3.in"]]);
}

/* ============================================================ 11  how the assistants talk */
const cheatAt = from("cheat") - 6;
{
  const at = agentsAt, two = cue("agents", "ours") - 8, ask = cue("agents", "theirs") + 2, secret = cue("agents", "case") - 4, never = cue("agents", "no") - 2;
  const DOMAIN = { records: "calderbrook-records", pension: "windrose-pension", health: "mellifera-health", bank: "harrowgate-bank", credit: "trianon-credit" };
  const face = size => `<svg width="${size}" height="${size}" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#2b50ff"/><path d="M17 24q0-7 7-7h16q7 0 7 7v11q0 7-7 7h-9l-9 8v-8q-5-1-5-7z" fill="#fff"/></svg>`;
  const disk = size => `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" stroke="#f1eee6" stroke-width="4.5"><ellipse cx="32" cy="14" rx="22" ry="8"/><path d="M10 14v36c0 4.400 10 8 22 8s22-3.600 22-8V14M10 32c0 4.400 10 8 22 8s22-3.600 22-8"/></svg>`;
  const org = (who, i) => `<div id="o-${who}" class="tile" style="left:1010px;top:${106 + i * 178}px;width:790px;height:158px"><div class="at" style="left:36px;top:28px;font:600 40px/1.1 Outfit;white-space:nowrap">${ORG[who][0].replace(" Vital Records Office", " Records")}</div><div class="at mono" style="left:36px;top:90px;font-size:28px;color:var(--cobalt-pale)">${DOMAIN[who]}.pages.dev</div><div class="at" style="right:122px;top:42px">${face(74)}</div><div class="at" style="right:32px;top:44px">${disk(70)}</div></div>`;
  const big = (id, x, title, host, store, note) => `<div id="${id}" class="tile" style="left:${x}px;top:150px;width:640px;height:780px">
      <div class="at" style="left:40px;top:30px;font:600 44px/1.1 Outfit;white-space:nowrap">${title}</div><div class="at mono" style="left:40px;top:88px;font-size:28px;color:var(--cobalt-pale)">${host}</div>
      <div class="at" style="left:40px;top:158px;width:560px;height:150px;border-radius:24px;background:rgba(43,80,255,.18);box-shadow:inset 0 0 0 2px rgba(127,152,255,.55)"><div class="at" style="left:26px;top:34px">${face(82)}</div><div class="at" style="left:132px;top:52px;font:600 38px/1.2 Outfit;white-space:nowrap">${id === "ours" ? "our assistant" : "its assistant"}</div></div>
      <div class="at" style="left:300px;top:308px;width:4px;height:44px;background:rgba(127,152,255,.6)"></div>
      <div id="${id}-model" class="at" style="left:40px;top:352px;width:560px;height:132px;border-radius:24px;box-shadow:inset 0 0 0 2.5px rgba(241,238,230,.42)"><div class="at" style="left:30px;top:22px;font:600 38px/1.1 Outfit">AI model</div><div class="at" style="left:30px;top:74px;font-size:30px;line-height:1.2;color:var(--dim);white-space:nowrap">sees the words, never the case</div></div>
      <div id="${id}-store" class="at" style="left:40px;top:560px;width:560px;height:180px;border-radius:24px;background:rgba(241,238,230,.07)"><div class="at" style="left:30px;top:50px">${store}</div><div class="at" style="left:140px;top:50px;font-size:34px;line-height:1.25;white-space:nowrap">${note}</div></div></div>`;
  const lens = scene("s11", at, cheatAt, `<div class="fill glow"></div>
    <div id="six" class="fill"><div id="o-main" class="tile" style="left:120px;top:300px;width:720px;height:480px"><div class="at" style="left:48px;top:46px;width:110px">${mark(104)}</div><div class="at" style="left:182px;top:52px;font:600 58px/1 Outfit;letter-spacing:-.03em;white-space:nowrap">alive on paper</div><div class="at mono" style="left:182px;top:118px;font-size:28px;color:var(--cobalt-pale)">alive-on-paper.pages.dev</div><div class="at" style="left:48px;top:232px;font-size:40px;line-height:1.4">Runs in your browser.<br>Keeps no records of its own.</div><div class="at" style="right:48px;bottom:44px">${face(84)}</div></div>
      ${["records", "pension", "health", "bank", "credit"].map(org).join("")}
      <div id="key11" class="at" style="left:120px;top:850px;display:flex;gap:44px;font-size:32px;align-items:center;white-space:nowrap">${face(52)}<span style="margin-left:-26px">its own assistant</span>${disk(52)}<span style="margin-left:-26px">its own records</span></div></div>
    <div id="pair" class="fill">
      ${big("ours", 110, "Alive on Paper", "alive-on-paper.pages.dev", `<svg width="78" height="78" viewBox="0 0 64 64" fill="none" stroke="#f1eee6" stroke-width="4.500"><rect x="5" y="9" width="54" height="42" rx="6"/><path d="M5 21h54"/></svg>`, "your browser<br>holds the case")}
      ${big("bank11", 1170, "Harrowgate Savings", "harrowgate-bank.pages.dev", disk(78), "the bank's own<br>record")}
      <svg class="at" style="left:0;top:0" width="1920" height="1080" fill="none" stroke-linecap="round"><path id="talk" d="M 716 383 L 1204 383" stroke="#7f98ff" stroke-width="7"/><path id="under" d="M 716 846 C 850 960, 1070 960, 1240 830" stroke="#f1eee6" stroke-width="6" stroke-dasharray="2 18"/></svg>
      <div id="bubble" class="at" style="left:-190px;top:-152px;width:380px;border-radius:26px;background:#2b50ff;color:#fff;font:500 34px/1.2 Outfit;padding:22px 28px;text-align:center;box-shadow:0 20px 50px rgba(43,80,255,.5)">What do you need to correct this?</div>
      <div id="answer" class="at" style="left:770px;top:412px;width:380px;border-radius:26px;background:#f6f3ea;color:#14151b;font:500 34px/1.2 Outfit;padding:22px 24px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.5)">A signed notice from the records office.</div>
      <div id="env" class="at" style="left:-150px;top:-70px;width:300px;height:140px"><svg width="300" height="140" viewBox="0 0 300 140"><rect x="3" y="3" width="294" height="134" rx="16" fill="#f6f3ea" stroke="#fff" stroke-width="3"/><path d="M8 12 L150 84 L292 12" fill="none" stroke="#b9b3a2" stroke-width="5"/></svg><div class="at" style="left:0;width:300px;top:88px;text-align:center;color:#14151b;font:600 30px/1.2 Outfit;white-space:nowrap">case no. + notice</div></div>
      <div id="priv" class="line" style="top:968px;font-size:40px"><span class="mono" style="font-size:34px;color:var(--cobalt-pale)">private context</span>   travels beside the question, not inside it</div>
      <div id="ok11" class="at" style="left:640px;top:330px;width:640px;height:380px;border-radius:32px;background:#f6f3ea;color:#14151b;box-shadow:0 50px 120px rgba(0,0,0,.7),0 0 0 2px #fff"><div class="at" style="left:50px;top:44px;width:540px;font:600 46px/1.15 Outfit;letter-spacing:-.02em">Let our assistant ask Harrowgate Savings?</div><div class="at" style="left:50px;top:168px;width:540px;font-size:32px;color:#4a4d5a">You decide, every time.</div><div id="yes11" class="at" style="left:50px;top:244px;width:240px;height:88px;border-radius:44px;background:#2b50ff;color:#fff;text-align:center;font:600 38px/88px Outfit">Allow</div><div class="at" style="left:322px;top:244px;width:240px;height:88px;border-radius:44px;box-shadow:inset 0 0 0 3px #b9b3a2;text-align:center;font:500 38px/88px Outfit">Not now</div></div>
    </div>`);
  both(lens, at, cheatAt);
  M.enter("#o-main", { at: at + 1, frames: 11, ease: "power3.out", from: { x: -120, opacity: 0 } });
  M.cascade(["records", "pension", "health", "bank", "credit"].map(who => `#o-${who}`), { at: at + 9, gaps: 5, fn: (node, f) => { M.enter(node, { at: f, frames: 11, ease: "power3.out", from: { x: 200, opacity: 0 } }); sfx(f, "pop", -10); } });
  M.enter("#key11", { at: cue("agents", "own") - 4, frames: 10, from: { y: 30, opacity: 0 } });
  // The bank's tile grows into its half of the picture; ours takes the other.
  M.show("#pair", two); M.kf("#six", "opacity", [[two - 3, 1], [two + 5, 0, "power2.out"]]); M.kf("#six", "scale", [[at, 0.985], [two - 3, 1.02], [two + 6, 1.14, "power2.in"]]); M.hide("#six", two + 6);
  M.kf("#ours", "x", [[two, -160], [two + 12, 0, "power3.out"]]); M.kf("#ours", "scale", [[two, 0.8], [two + 12, 1, "power3.out"]]); fade("#ours", [[two, 0], [two + 6, 1]]);
  M.kf("#bank11", "x", [[two, 160], [two + 12, 0, "power3.out"]]); M.kf("#bank11", "scale", [[two, 0.8], [two + 12, 1, "power3.out"]]); fade("#bank11", [[two, 0], [two + 6, 1]]);
  sfx(two, "whoosh", -8);
  const yes = ask + 12;
  M.enter("#ok11", { at: two + 10, frames: 9, ease: "power3.out", from: { y: 90, scale: 0.86, opacity: 0 } }); sfx(two + 10, "pop", -5);
  M.kf("#yes11", "scale", [[yes, 1], [yes + 2, 0.92], [yes + 7, 1, "power2.out"]]); M.kf("#yes11", "backgroundColor", [[yes - 1, "#2b50ff"], [yes + 1, "#7f98ff"], [yes + 8, "#2b50ff"]]);
  M.exit("#ok11", { at: yes + 6, frames: 7, ease: "power3.in", to: { scale: 0.7, opacity: 0 }, hide: true });
  hand($("pair"), [[two + 10, 1300, 1120], [two + 20, 1040, 800, "power3.out"], [yes - 4, 860, 640]], yes, yes + 8);
  draw($("talk"), yes + 8, yes + 18); M.show("#bubble", yes + 9); M.kf("#bubble", "x", [[yes + 9, 760], [yes + 21, 960, "power3.out"]]); M.kf("#bubble", "y", [[yes + 9, 383], [yes + 10, 383]]);
  M.enter("#answer", { at: yes + 30, frames: 11, ease: "power3.out", from: { x: 170, scale: 0.4, opacity: 0 } }); sfx(yes + 9, "pop", -6); sfx(yes + 30, "pop", -6); M.kf("#bubble", "scale", [[yes + 9, 0.3], [yes + 16, 1, "power3.out"]]);
  // The private things go by another road.
  const road = $("under"); M.show(road, secret); fade(road, [[secret, 0], [secret + 8, 0.9]]);
  const lands = Math.max(cue("agents", "context") + 8, secret + 50);
  M.show("#env", secret); M.kf("#env", "scale", [[secret, 0.3], [secret + 9, 1, "power3.out"], [lands - 5, 1], [lands + 5, 0.35, "power2.in"]]); fade("#env", [[lands, 1], [lands + 5, 0]]); M.hide("#env", lands + 6);
  M.kf("#bank11-store", "boxShadow", [[lands + 2, "inset 0 0 0 0px rgba(43,80,255,0), 0 0 0px rgba(43,80,255,0)"], [lands + 7, "inset 0 0 0 5px rgba(43,80,255,1), 0 0 70px rgba(43,80,255,.8)", "power2.out"], [cheatAt, "inset 0 0 0 4px rgba(43,80,255,.85), 0 0 40px rgba(43,80,255,.4)"]]); follow($("env"), road, secret + 8, lands); sfx(secret, "paper"); sfx(lands, "ping", -8);
  M.enter("#priv", { at: cue("agents", "private") - 4, frames: 10, from: { y: 36, opacity: 0 } });
  ["#ours-model", "#bank11-model"].forEach((id, i) => { M.kf(id, "boxShadow", [[never, "inset 0 0 0 2.5px rgba(241,238,230,.42), 0 0 0px rgba(43,80,255,0)"], [never + 6, "inset 0 0 0 6px rgba(127,152,255,1), 0 0 70px rgba(43,80,255,.75)", "power2.out"]]); M.kf(id, "scale", [[never, 1], [never + 5, 1.05, "power3.out"], [never + 14, 1.02, "power2.inOut"]]); });
  sfx(never + 2, "tick", 0);
  M.kf("#pair", "scale", [[two, 1], [lands, 1.012], [cheatAt, 1.07, "sine.inOut"]]);
  sfx(cheatAt - 6, "whoosh", -5);
}

/* ============================================================ 12  try to cheat it */
const measuredAt = from("measured") - 8;
{
  const at = cheatAt, first = cue("cheat", "forged") - 4, tries = cue("cheat", "try") - 6, refused = cue("cheat", "refused");
  const shots = [["cheat-forged", first, "Forged"], ["cheat-replayed", cue("cheat", "replayed") - 4, "Replayed"], ["cheat-redirected", cue("cheat", "redirected") - 4, "Redirected"]];
  scene("s12", at, first, `<div id="plate" class="fill"><img class="at" src="../assets/generated/stamp.png" style="left:-60px;top:-150px;width:2040px"></div><div class="fill" style="background:linear-gradient(90deg,rgba(5,6,10,.93) 22%,rgba(5,6,10,.12) 68%)"></div><div id="gift" class="line serif" style="left:140px;width:1000px;text-align:left;top:420px;font-size:170px;line-height:200px;font-style:italic">a gift to thieves</div><div id="cheatit" class="line serif" style="left:140px;width:1000px;text-align:left;top:420px;font-size:200px;line-height:200px;font-style:italic">Try to cheat it.</div>`);
  M.kf("#plate", "scale", [[at, 1.03], [tries, 1.12], [first, 1.2]]);
  arrive($("s12-lens"), at, { size: 1.06 });
  const n = LINES.cheat.words.findIndex(([w]) => plain(w) === "try"); say("cheatit", "cheat", n, 4);
  const g = LINES.cheat.words.findIndex(([w]) => plain(w) === "gift"); say("gift", "cheat", g - 1, 4); M.exit("#gift", { at: tries - 3, frames: 6, ease: "power3.in", to: { y: -70, opacity: 0 }, hide: true });
  shots.forEach(([name, f, word], i) => {
    const end = i < 2 ? shots[i + 1][1] : measuredAt, h = 700, z = h / SHOTS[name].h, w = Math.round(SHOTS[name].w * z);
    const lens = scene(`s12-${i}`, f, end, `<div class="fill glow"></div><div id="att${i}" class="fill"><div class="line serif" style="top:58px;font-size:190px;line-height:200px;font-style:italic">${word}</div><div class="frame" style="left:${960 - w / 2}px;top:300px;width:${w}px;height:${h}px">${pic(name, `ca${i}`)}</div></div>`);
    look($(`ca${i}`), [[f, SHOTS[name].w / 2, SHOTS[name].h / 2, z * 1.02], [end, SHOTS[name].w / 2, SHOTS[name].h / 2, z * 1.06]], [w, h]);
    M.kf(`#att${i}`, "scale", [[f, 1.1], [f + 6, 1, "power3.out"]]); blurs($(`att${i}`), i === 2 ? [[f, 12], [f + 4, 0], [refused - 5, 0], [refused, 9]] : [[f, 12], [f + 4, 0]]);
    if (i === 2) { M.hide(`#att${i}`, refused);
      add($("s12-2-lens"), `<div id="allsix" class="fill" style="filter:brightness(.34)">${pic("cheat-all", "six12")}</div>`); M.show("#allsix", refused);
      look($("six12"), [[refused, SHOTS["cheat-all"].w / 2, SHOTS["cheat-all"].h / 2, 1.72], [measuredAt, SHOTS["cheat-all"].w / 2, SHOTS["cheat-all"].h / 2, 1.6]]); }
    sfx(f, "whoosh", -9); sfx(f + 1, "tick", 0);
  });
  add($("s12-2-lens"), `<div class="fill" style="display:grid;place-items:center"><div id="ref" class="tilt"><div id="refs" class="stamp" style="font-size:270px;border-width:26px;border-radius:52px;padding:34px 84px 40px 104px;color:#ff4a50;-webkit-mask-size:1900px 950px;mask-size:1900px 950px">Refused</div></div></div>`);
  slam($("refs"), refused, { on: "#s12-2-lens", gain: 4, push: 16, big: 2.2 });
  sfx(refused, "impact", -4);
  const lens = $("s12-2");
  M.kf(lens, "scale", [[measuredAt - 6, 1], [measuredAt, 1.15, "power3.in"]]);
}

/* ============================================================ 13  measured */
const realAt = from("real") - 6;
{
  const at = measuredAt, zero = cue("measured", "zero"), y = [236, 416, 596, 806];
  const rows = [["Correct the source only", 120], ["Generic advice and letters", 26], ["Letters, and try again when refused", 13], ["Alive on Paper", 0]];
  const lens = scene("s13", at, realAt, `<div class="fill glow"></div><div id="m13" class="fill">
    <div class="at" style="left:130px;top:88px;font:600 66px/1.1 Outfit;letter-spacing:-.03em">Wrong records left after a month, out of 150</div>
    ${rows.map(([label, value], i) => `<div id="r${i}" class="at" style="left:130px;top:${y[i]}px;width:1660px;height:150px"><div class="at" style="left:0;top:0;width:560px;height:150px;display:flex;align-items:center;font-size:42px;line-height:1.15;${i === 3 ? "font-weight:600;color:#fff" : "color:#d6d8e0"}">${label}</div><div class="at" style="left:600px;top:42px;width:680px;height:66px;border-radius:16px;background:repeating-linear-gradient(135deg,rgba(241,238,230,.10) 0 2px,transparent 2px 14px);box-shadow:inset 0 0 0 1.5px var(--line);overflow:hidden"><div id="b${i}" style="height:66px;width:${i === 3 ? 10 : 680 * value / 150}px;border-radius:14px;transform-origin:0 50%;background:${i === 3 ? "var(--cobalt)" : "linear-gradient(90deg,#b3261e,#ff5a5f)"}"></div></div><div id="v${i}" class="at" style="left:1320px;top:${i === 3 ? -18 : 14}px;width:340px;white-space:nowrap;font:600 ${i === 3 ? 176 : 116}px/${i === 3 ? 180 : 122}px Outfit;letter-spacing:-.04em;font-variant-numeric:tabular-nums;color:${i === 3 ? "#7f98ff" : "#fff"}">${value}</div></div>`).join("")}
    <div class="at mono" style="left:130px;top:990px;font-size:28px;color:var(--dim)">simulation on sample organisations: 30 cases, five records each</div></div>`);
  both(lens, at, realAt, {}, { to: 1.0, blur: 24 });
  rows.forEach(([, value], i) => {
    const f = i < 3 ? at + 5 + i * 6 : zero - 7;
    M.enter(`#r${i}`, { at: i < 3 ? f - 5 : at + 30, frames: 9, from: { y: 34, opacity: 0 } });
    M.kf(`#b${i}`, "scaleX", [[f, 0.001], [f + 16, 1, "power3.out"]]);
    if (i < 3) { roll(`#v${i}`, value, f, 16); sfx(f + 2, "tick", -4); }
  });
  M.show("#v3", zero - 5); M.kf("#v3", "scale", [[zero - 5, 2.2], [zero, 1, "power2.in"], [zero + 12, 1.06, "power2.out"]]); fade("#v3", [[zero - 5, 0], [zero - 2, 1]]);
  sfx(zero, "stamp", 0);
  M.kf("#m13", "scale", [[at, 1], [zero - 4, 1.0], [realAt, 1.05]]);
}

/* ============================================================ 14  the real offices, and the letter */
const closeAt = from("close") - 20;
{
  const at = realAt, turn = cue("real", "with") - 8, W = [1720, 968], L = "real-list", z = 1.86;
  const lens = scene("s14", at, closeAt, `<div class="fill glow"></div><div id="w14" class="frame" style="left:100px;top:56px;width:${W[0]}px;height:${W[1]}px">${pic(L, "p14")}</div>
    <div id="w14b" class="frame" style="left:100px;top:56px;width:${W[0]}px;height:${W[1]}px"><div id="p14b" class="pic" style="width:${SHOTS["letter-0"].w}px;height:${SHOTS["letter-0"].h}px">${[0, 1, 2, 3, 4].map(i => pic(`letter-${i}`, `le${i}`)).join("")}</div></div>`);
  const bottom = SHOTS[L].h - 262;
  look($("p14"), [[at, 465, 268, z], [cue("real", "seven") - 4, 465, 290, z], [turn - 4, 465, bottom, z, "power2.inOut"], [turn + 8, 465, bottom, z]], W);
  M.kf("#w14", "y", [[at, 1150], [at + 13, 0, "expo.out"]]); M.kf("#w14", "x", [[turn - 1, 0], [turn + 7, -1900, "power3.in"]]);
  blurs(lens, [[at, 26], [at + 7, 0, "power2.out"], [closeAt - 6, 0], [closeAt, 14]]); sfx(at - 1, "whoosh"); sfx(turn, "whoosh", -2);
  M.show("#w14b", turn + 2); M.kf("#w14b", "x", [[turn + 2, 1900], [turn + 15, 0, "expo.out"]]);
  const t0 = turn + 13;
  for (let i = 1; i < 5; i += 1) { M.show(`#le${i}`, t0 + i * 5); sfx(t0 + i * 5, "key", -4); sfx(t0 + i * 5 + 2, "key", -7); }
  look($("p14b"), [[turn, 465, 262, 1.86], [t0 + 22, 465, 262, 1.86], [closeAt, 440, 540, 2.02, "power2.inOut"]], W);
  M.kf(lens, "scale", [[closeAt - 6, 1], [closeAt, 1.12, "power3.in"]]);
}

/* ============================================================ 15  still corrected */
{
  const at = closeAt, every = cue("close", "every") - 6, corrected = cue("close", "corrected"), later = cue("close", "still") - 4, card5 = upto("close") - 4;
  const who = ["records", "pension", "health", "bank", "credit"];
  const lens = scene("s15", at, END, `<div id="g15" class="fill glow"></div>
    <div id="row" class="fill" style="perspective:2600px">${who.map((w, i) => `<div id="f-${w}" class="at" style="left:${70 + i * 360}px;top:310px;width:340px;height:430px"><div id="ff-${w}" class="rec" style="left:0;top:0;width:340px;height:430px"><div class="name" style="left:30px;top:36px;width:290px;font-size:43px">${ORG[w][0].replace(" Vital Records Office", " Records")}</div><div class="seal" style="left:24px;top:230px"><div class="tilt"><div id="fd-${w}" class="stamp" style="font-size:39px;border-width:5px;padding:8px 14px 8px 18px">Deceased</div></div></div><div class="seal" style="left:${w === "records" ? 20 : 50}px;top:224px"><div class="tilt"><div id="fa-${w}" class="stamp alive" style="font-size:${w === "records" ? 38 : 62}px;border-width:${w === "records" ? 5 : 7}px;padding:${w === "records" ? "8px 12px 8px 16px" : "8px 20px 8px 26px"}">${w === "records" ? "Corrected" : "Alive"}</div></div></div></div></div>`).join("")}</div>
    <div id="later" class="at glass" style="left:710px;top:830px;width:500px;height:100px;text-align:center;font:600 46px/100px Outfit">one month later</div>
    <div id="fin" class="fill">
      <div class="at" id="flock" style="left:0;top:0">${lockup("lock15")}</div>
      <div id="fin1" class="line serif" style="top:566px;font-size:84px;line-height:96px">Every record corrected. <em style="color:var(--cobalt-pale)">Still corrected next month.</em></div>
      <div id="btn" class="glass" style="left:960px;top:740px;height:124px"><div id="url" class="at" style="left:0;right:0;top:0;text-align:center;font:600 50px/122px Outfit;letter-spacing:-.01em;white-space:nowrap">alive-on-paper.pages.dev</div><div id="sheen" class="at" style="left:0;top:-40px;width:190px;height:220px;background:linear-gradient(100deg,transparent,rgba(255,255,255,.65),transparent)"></div></div>
    </div><div class="fill vignette"></div>`);
  arrive(lens, at);
  const beats = who.map((_, i) => at + 12 + i * Math.max(5, (corrected - at - 14) / 4.6));
  who.forEach((w, i) => {
    M.enter(`#f-${w}`, { at: at + i * 1.5, frames: 11, ease: "power3.out", from: { y: 260, rotation: (i - 2) * 5 } });
    M.show(`#fd-${w}`, at, beats[i]); slam($(`fa-${w}`), beats[i], { on: `#ff-${w}`, gain: -1, push: 9 });
    M.kf(`#ff-${w}`, "boxShadow", [[beats[i] - 1, "inset 0 0 0 1.5px rgba(20,21,27,.12), 0 34px 70px rgba(0,0,0,.55), 0 0 0px rgba(43,80,255,0)"], [beats[i] + 2, "inset 0 0 0 5px rgba(43,80,255,1), 0 34px 70px rgba(0,0,0,.55), 0 0 110px rgba(43,80,255,.9)", "power2.out"], [beats[i] + 18, "inset 0 0 0 4px rgba(43,80,255,.8), 0 34px 70px rgba(0,0,0,.55), 0 0 50px rgba(43,80,255,.4)"]]);
  });
  const month = Math.max(later, beats[4] + 6);
  M.enter("#later", { at: month, frames: 9, ease: "power3.out", from: { y: 60, scale: 0.8, opacity: 0 } }); sfx(month, "tick", 2); sfx(month + 5, "chime", -4);
  // A month passes over the cards, and nothing changes.
  who.forEach((w, i) => M.kf(`#f-${w}`, "scale", [[month + i * 2, 1], [month + 4 + i * 2, 1.05, "power2.out"], [month + 12 + i * 2, 1, "power2.inOut"]]));
  const fin = card5 + 10;
  M.kf("#row", "scale", [[at, 1], [fin - 8, 1.02], [fin, 1.2, "power3.in"]]); fade("#row", [[fin - 5, 1], [fin, 0]]); blurs($("row"), [[fin - 6, 0], [fin, 16]]); M.hide("#row", fin); M.hide("#later", fin - 4);
  M.show("#fin", fin); sfx(fin - 6, "whoosh", -4);
  const lock = $("lock15"); lock.style.left = "290px"; lock.style.top = "300px";
  M.kf("#flock", "scale", [[fin, 1.35], [fin + 9, 1, "power3.out"]]); $("flock").style.transformOrigin = "960px 390px"; blurs($("flock"), [[fin, 14], [fin + 6, 0, "power2.out"]]); sfx(fin, "impact", -8);
  M.enter("#fin1", { at: fin + 6, frames: 10, ease: "power3.out", from: { y: 44, opacity: 0 } });
  M.kf("#fin", "scale", [[fin, 1], [END, 1.03]]);
  const b = fin + 13, click = b + 44;
  M.show("#btn", b);
  M.kf("#btn", "width", [[b, 124], [b + 14, 780, "expo.inOut"]], { fmt: px }); M.kf("#btn", "x", [[b, -62], [b + 14, -390, "expo.inOut"]]);
  fade("#url", [[b + 9, 0], [b + 15, 1]]);
  M.kf("#btn", "scale", [[b, 0.6], [b + 6, 1, "power3.out"], [click, 1], [click + 2, 0.95], [click + 9, 1, "power2.out"]]);
  M.kf("#btn", "filter", [[click, "brightness(1)"], [click + 2, "brightness(1.45)"], [click + 14, "brightness(1)"]]);
  M.kf("#sheen", "x", [[click + 2, -260], [click + 22, 900, "power2.inOut"]]); $("sheen").style.transform = "skewX(-14deg)";
  hand(lens, [[b + 12, 1620, 1130], [b + 26, 1420, 930, "power3.out"], [b + 32, 1420, 930], [click - 4, 1190, 818]], click);
  sfx(click + 3, "chime", -3);
}

window.__ready = Motion.loaded();
if (location.search.includes("selftest")) { window.__ready = window.__ready.then(() => { window.__check = Motion.selfTest(M, { samples: 40 }); }); }
