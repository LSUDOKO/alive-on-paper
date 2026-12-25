/* ============================================================ part two ============================================================ */
const two = {}; for (const id of ["asks", "files", "runtime", "key", "acts", "reads", "partner", "tour", "check", "inside", "private", "own", "order", "left", "real", "attacks", "reuse", "close"]) { two[id] = from(id) - 9; }
two.asks = from("asks") - 34;
const NEEDS = ["A public agent network", "A runtime in the browser", "Your own model and key", "Agents that use the website", "Agents that call other websites"];
const tick = (id, size) => `<svg id="${id}" width="${size}" height="${size}" viewBox="0 0 60 60" fill="none" style="flex:none"><circle cx="30" cy="30" r="29" fill="#2b50ff" stroke="#fff" stroke-width="2"/><path d="M16 31 L27 42 L45 20" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** The strip that names the requirement on screen, and its tick when it has been shown. */
function need(n, a, met, b) {
  const node = add(main, `<div class="tag" style="left:60px;top:44px;height:92px;border-radius:46px;font-size:46px;padding:0 22px 0 40px;z-index:9000"><span class="mono" style="font-size:32px;color:#9fb1ff">the challenge asks for</span>${NEEDS[n]}<span style="position:relative;width:56px;height:56px;border-radius:50%;box-shadow:inset 0 0 0 3px rgba(255,255,255,.4)">${tick(`tick${n}`, 56)}</span></div>`);
  M.show(node, a + 4, b); M.kf(node, "y", [[a + 4, -170], [a + 15, 0, "back.out(1.4)"], [b - 5, 0], [b, -170, "power2.in"]]);
  pop($(`tick${n}`), met, { size: 0.1 }); sfx(met, "chime", 1);
}
/* ------------------------------------------------------------ 18  what the challenge asks for */
{
  const a = two.asks, end = two.files + 14;
  scene("s18", a, end, "cobalt", `<div id="q0" class="line big" style="left:140px;text-align:left;top:92px;font-size:96px">The Open Agentic Web Challenge<br>asks for</div>
    ${NEEDS.map((text, i) => `<div id="q${i + 1}" class="at" style="left:140px;top:${392 + i * 118}px;width:1500px;height:100px;display:flex;align-items:center;gap:36px;font:600 66px/1 Outfit;letter-spacing:-.03em"><span class="mono" style="width:92px;height:84px;border-radius:24px;background:#fff;color:#2b50ff;font-size:46px;display:flex;align-items:center;justify-content:center">${i + 1}</span>${text}</div>`).join("")}`);
  push("s16", "s18", a, "x");
  rise($("q0"), a + 9);
  NEEDS.forEach((_, i) => { const f = cue("asks", "asks") + i * 7, node = $(`q${i + 1}`); M.show(node, f); M.kf(node, "x", [[f, 500], [f + 11, 0, "power4.out"]]); fade(node, [[f, 0], [f + 4, 1]]); sfx(f, "thud", -2); });
}
/* ------------------------------------------------------------ 19, 20  the files and the runtime */
{
  const a = two.files, m = name => at("files", name), end = two.runtime, w1 = cue("files", "every", 0) - 4, w2 = cue("files", "every", 1) - 4, w3 = cue("files", "every", 2) - 4;
  const lens = scene("s19", a, end, "paper", "");
  bloom("s19", a, 186, 440, 14);
  browser(lens, "files", a, end, [[a, m("network") + 0.1], [w1, m("network") + 1.8], [w2 - 1, m("network") + 3.3], [w2, m("network") + 4.8, "cut"], [w3, m("network") + 7.2, "cut"], [end, m("network") + 7.9]],
    [[a, 430, 150, 2.1], [cue("files", "anyone") + 10, 430, 190, 2.0], [w1, 540, 420, 1.5, "power3.inOut"], [w2 - 1, 540, 440, 1.6], [w2, 520, 480, 1.6], [w3 - 1, 520, 490, 1.68], [w3, 430, 530, 1.95], [end, 430, 535, 2.05]]);
  need(0, a, cue("files", "tool") + 4, two.runtime); sfx(w2, "whoosh", 1); sfx(w3, "whoosh", 1);
}
{
  const a = two.runtime, m = name => at("files", name), end = two.key, turn = cue("runtime", "network") - 6;
  const lens = scene("s20", a, end, "cobalt", "");
  browser(lens, "files", a, end, [[a, m("runtime") + 3.3], [turn, m("runtime") + 4.4], [end, m("runtime") + 5.1]], [[a, 430, 170, 2.1], [turn, 520, 330, 1.7, "power2.inOut"], [end, 540, 380, 1.62]], { cursor: false });
  whip("s19", "s20", a);
  const line = add(lens, `<div class="at" style="left:1020px;top:640px;width:820px;z-index:20"><div class="glass" style="position:relative;padding:38px 46px;font:600 52px/1.2 Outfit;letter-spacing:-.02em">The browser loads this file<br>and runs the agents here.</div></div>`);
  rise(line, turn); sfx(turn, "pop", 2);
  need(1, a, cue("runtime", "page") + 2, two.key);
}
/* ------------------------------------------------------------ 21  model and key */
{
  const a = two.key, go = cue("key", "it") - 5, end = two.acts;
  const lens = scene("s21", a, go + 14, "paper", "");
  browser(lens, "settings", a, go + 14, [[a, at("settings", "settings") + 0.2], [go, at("settings", "typed") + 0.1]], [[a, 640, 470, 1.35], [cue("key", "own", 1), 600, 420, 1.5, "power2.inOut"], [go - 8, 520, 560, 1.9, "power2.inOut"], [go + 14, 520, 566, 1.96]]);
  whip("s20", "s21", a, -1);
  const far = scene("s21b", go, end, "ink", `<div class="at" style="left:120px;top:330px">${object("slab", 0, 0, 480)}<div class="at" style="left:150px;top:180px">${mark(180)}</div><div class="at" style="left:-40px;top:500px;width:560px;text-align:center;font:600 52px/1.1 Outfit">Your browser</div></div>
    <div class="glass" style="left:1280px;top:330px;width:500px;height:460px;display:flex;align-items:center;justify-content:center;text-align:center;font:600 62px/1.15 Outfit;letter-spacing:-.03em">The model<br>provider<br>you choose</div>
    <svg class="at" style="left:0;top:0" width="1920" height="1080" fill="none" stroke="#5b7bff" stroke-width="7"><path id="kp" d="M 610 560 C 820 420, 1050 420, 1270 560"/></svg>
    <div class="at" style="left:-150px;top:-150px" id="fly">${object("key", 0, 0, 300)}</div>
    <div id="none21" class="note" style="top:880px"><span style="font-size:36px">no server of ours in between</span></div>`);
  bloom("s21b", go, 960, 560, 13);
  draw($("kp"), go + 6, cue("key", "provider") - 4); follow($("fly"), $("kp"), go + 6, cue("key", "provider") + 4); M.kf("#fly", "rotation", [[go + 6, -30], [cue("key", "provider") + 4, 28]]);
  rise($("none21"), cue("key", "provider")); sfx(go + 10, "whoosh", 2); sfx(cue("key", "provider") + 3, "ping", 4);
  need(2, a, cue("key", "choose"), two.acts);
}
/* ------------------------------------------------------------ 22, 23  agents that use the website */
{
  const a = two.acts, m = name => at("first", name), end = two.reads, tells = cue("acts", "tells") - 4;
  const lens = scene("s22", a, end, "cobalt", "");
  browser(lens, "first", a, end, [[a, m("first.sent") - 1.6], [cue("acts", "this") - 2, m("first.sent") + 0.1], [tells - 1, m("first.sent") + 1.6], [tells, m("first.done") + 0.6, "cut"], [end, m("first.done") + 3]], [[a, 560, 560, 1.55], [cue("acts", "this"), 560, 520, 1.7, "power2.inOut"], [tells, 500, 330, 1.9, "power3.inOut"], [end, 500, 336, 2.0]]);
  whip("s21b", "s22", a);
  note(lens, MODEL_NOTE, 1010, a + 8, end);
}
{
  const a = two.reads, m = name => at("letter", name), end = two.partner, finds = cue("reads", "finds") - 6;
  const lens = scene("s23", a, end, "cobalt", "");
  browser(lens, "letter", a, end, [[a, m("letter.sent") - 0.6], [finds - 1, m("letter.sent") + 1.5], [finds, m("letter.done") + 2.2, "cut"], [end, m("letter.done") + 3.2]], [[a, 640, 560, 1.5], [finds - 12, 620, 330, 1.7, "power3.inOut"], [finds, 540, 330, 1.8, "power2.inOut"], [end, 530, 345, 2.0]]);
  const mail = add(lens, `<div id="paste" class="at" style="left:1290px;top:300px;z-index:20">${object("letter", 0, 0, 520)}</div>`);
  M.show(mail, a, finds + 6); M.kf(mail, "x", [[a, 700], [a + 11, 0, "power4.out"], [finds - 8, 0], [finds + 6, -900, "power3.in"]]); M.kf(mail, "scale", [[finds - 8, 1], [finds + 6, 0.15, "power3.in"]]); M.kf(mail, "rotation", [[a, 26], [a + 14, 6, "power4.out"], [finds + 6, -16]]);
  sfx(a, "paper", 4); sfx(finds, "whoosh", 1); note(lens, MODEL_NOTE, 1010, a, end);
  need(3, two.acts, cue("reads", "matters") - 2, two.partner);
}
/* ------------------------------------------------------------ 24  agents that call other websites */
{
  const a = two.partner, m = name => at("partner", name), asks = cue("partner", "asks") - 6, own = cue("partner", "here") - 5, why = cue("partner", "refused") - 5, end = two.tour;
  const ask1 = [172, 262, 352, 116];                                                  // the "Contact Windrose Pension Fund?" card
  const lens = scene("s24", a, end, "paper", "");
  const rig = browser(lens, "partner", a, end, [[a, m("pension.sent") - 0.8], [asks, m("pension.sent") + 13, "cut"], [own, m("pension.pressed") - 2.6, "cut"], [why, m("pension.done") + 0.5, "cut"], [end, m("pension.done") + 2.6]],
    [[a, 640, 560, 1.5], [asks - 1, 640, 560, 1.54], [asks + 12, 420, 330, 2.0, "power3.inOut"], [own - 1, 420, 330, 2.08], [own, 720, 404, 1.5], [own + 12, 720, 404, 1.3, "power4.out"], [why - 1, 720, 404, 1.36], [why, 500, 480, 1.7], [why + 12, 470, 500, 2.0, "power4.out"], [end, 470, 505, 2.08]]);
  tear(a); spot(rig, ask1, asks + 14, own - 3); sfx(own, "whoosh", 1);
  note(lens, MODEL_NOTE, 1010, a + 10, end); sfx(why, "whoosh", 1); sfx(why + 2, "impact", 1);
  need(4, a, cue("partner", "first", 1), two.tour);
}
/* ------------------------------------------------------------ 25  the five partner sites */
{
  const a = two.tour, end = two.check, order = [["records", "office"], ["bank", "bank"], ["health", "plan"], ["credit", "bureau"], ["pension", "fund"]], m = name => at("tour", name);
  const lens = scene("s25", a, end, "cobalt", "");
  const stops = [[a, m("records.page") - 0.6], ...order.map(([id, word]) => [cue("tour", word) - 14, m(`${id}.page`) + 0.35, "cut"]), [cue("tour", "page") - 5, m("pension.page") + 0.9, "cut"], [cue("tour", "assistant") - 5, m("bank.assistant") + 0.5, "cut"], [cue("tour", "public") - 5, m("health.manifest") + 0.3, "cut"], [cue("tour", "files") - 2, m("credit.network") + 0.3, "cut"]];
  const cam = [[a, 720, 420, 1.14]];
  stops.slice(1).forEach(([f], i) => {
    const site = i < 5, z = site ? 1.2 : i === 5 ? 1.35 : i === 6 ? 1.4 : 1.95, x = site || i === 5 ? 720 : i === 6 ? 720 : 440, y = site ? 412 : i === 5 ? 420 : i === 6 ? 430 : 190, side = i % 2 ? 1 : -1;
    cam.push([f - 0.5, ...cam.at(-1).slice(1, 4)], [f, x + side * 420, y, z], [f + 10, x, y, z * 1.02, "power4.out"]); sfx(f, "whoosh", 0); sfx(f + 3, "pop", -3);
  });
  cam.push([end, cam.at(-1)[1], cam.at(-1)[2], cam.at(-1)[3] * 1.04]);
  browser(lens, "tour", a, end, stops, cam, { cursor: false });
  push("s24", "s25", a, "y");
  order.forEach(([id, word], i) => { const f = cue("tour", word) - 10, next = i < 4 ? cue("tour", order[i + 1][1]) - 14 : cue("tour", "page") - 5; tag(lens, `<img src="assets/3d-${ORG[id][2]}.webp" style="height:96px;margin:-20px 0 -20px -14px">${ORG[id][1]}`, 90, 940, f, next, { light: true }); });
  [["page", "its own page"], ["assistant", "its own assistant"], ["public", "its own public files"]].forEach(([word, text], i, all) => tag(lens, text, 90, 940, cue("tour", word) - 3, i < 2 ? cue("tour", all[i + 1][0]) - 5 : end, { light: true }));
}
/* ------------------------------------------------------------ 26  the organisers' check */
{
  const a = two.check, end = two.inside + 14, sites = ["alive-on-paper", ...["records", "bank", "health", "credit", "pension"].map(id => ORG[id][1].replace(".pages.dev", ""))];
  const lens = scene("s26", a, end, "ink", `<div id="c0" class="line big" style="left:150px;text-align:left;top:70px;font-size:92px">The organisers' Stage 1 check</div>
    ${sites.map((site, i) => `<div id="site${i}" class="glass" style="left:150px;top:${226 + i * 118}px;width:1620px;height:100px;border-radius:30px;display:flex;align-items:center;padding:0 40px;font:500 40px 'JetBrains Mono';letter-spacing:-.03em">${site}.pages.dev<span style="margin-left:auto;display:flex;align-items:center;gap:36px"><span style="color:#aab6e8">0 warnings</span><span id="ok${i}" style="padding:12px 30px;border-radius:30px;background:#2b50ff;font:700 40px/1 Outfit;letter-spacing:.06em">PASS</span></span></div>`).join("")}
    <div class="note" style="top:966px"><span>results in docs/conformance; run without a model key, so no real model was called</span></div>`);
  whip("s25", "s26", a);
  rise($("c0"), a + 3);
  sites.forEach((_, i) => { const f = a + 8 + i * 4, p = cue("check", "passes") - 6 + i * 4; M.show($(`site${i}`), f); M.kf(`#site${i}`, "x", [[f, 420], [f + 11, 0, "power4.out"]]); fade($(`site${i}`), [[f, 0], [f + 4, 1]]); pop($(`ok${i}`), p, { size: 2 }); sfx(p + 2, "stamp", -3); });
  sfx(cue("check", "warnings"), "chime", 2);
}
/* ------------------------------------------------------------ 27, 28  inside: three agents, and what the model never sees */
{
  const a = two.inside, lanes = two.private, end = two.own + 14, on = [cue("inside", "desk"), cue("inside", "reader"), cue("inside", "guide")];
  const agent = (i, x, y, art, name, job) => `<div id="ag${i}" class="glass" style="left:${x}px;top:${y}px;width:520px;height:400px"><div class="at" style="left:160px;top:36px;width:200px;height:200px">${art}</div><div class="at" style="left:0;top:254px;width:520px;text-align:center;font:600 54px/1.1 Outfit;letter-spacing:-.03em">${name}<br><span style="font:400 34px/1.5 Outfit;letter-spacing:0;color:#c9d4ff">${job}</span></div></div>`;
  const lens = scene("s27", a, end, "ink", `<div id="in1" class="fill">
      <div id="in0" class="line" style="top:70px"><span class="mono" style="font-size:44px;color:#9fb1ff">alive_on_paper.network.json</span></div>
      <svg class="at" style="left:0;top:0" width="1920" height="1080" fill="none" stroke="#5b7bff" stroke-width="6"><path id="i1" d="M 960 560 C 960 610, 420 560, 420 620"/><path id="i2" d="M 960 560 C 960 610, 1500 560, 1500 620"/></svg>
      ${agent(0, 700, 160, mark(190), "Case desk", "talks to you, asks the others")}${agent(1, 160, 620, object("envelope", 0, 0, 200), "Letter reader", "reads one letter you paste")}${agent(2, 1240, 620, object("folder", 10, -4, 190), "Rules guide", "knows the seven real offices")}</div>
    <div id="in2" class="fill">
      <div class="at" style="left:70px;top:330px">${object("slab", 0, 0, 380)}<div class="at" style="left:112px;top:142px">${mark(150)}</div><div class="at" style="left:-40px;top:396px;width:460px;text-align:center;font:600 44px/1.1 Outfit">Alive on Paper</div></div>
      <div class="at" style="left:1470px;top:330px">${object("slab", 0, 0, 380)}${object("register", 108, 128, 170)}<div class="at" style="left:-40px;top:396px;width:460px;text-align:center;font:600 44px/1.1 Outfit">Records office</div></div>
      <svg class="at" style="left:0;top:0" width="1920" height="1080" fill="none" stroke-width="7" stroke-linecap="round"><path id="up" stroke="#8b93b5" d="M 450 470 C 600 300, 640 270, 960 270 S 1320 300, 1470 470"/><path id="low" stroke="#2b50ff" stroke-width="12" d="M 450 620 C 600 790, 660 810, 960 810 S 1320 790, 1470 620"/></svg>
      <div id="llm" class="glass" style="left:730px;top:170px;width:460px;height:200px;display:flex;align-items:center;justify-content:center;font:600 56px/1 Outfit;letter-spacing:-.03em">the model</div>
      <div id="t1" class="note" style="top:400px"><span style="font-size:32px;line-height:44px">it reads the chat:<br>"Correct the visitor's register entry."</span></div>
      <div id="t2" class="note" style="top:930px"><span style="font-size:34px;background:#2b50ff;color:#fff">private context: only the two sites see it</span></div>
      <div id="bub" class="at" style="left:-60px;top:-30px;width:120px;height:60px;border-radius:30px;background:#e9ecfa"><i style="position:absolute;left:26px;top:17px;width:68px;height:8px;border-radius:4px;background:#8b93b5"></i><i style="position:absolute;left:26px;top:34px;width:44px;height:8px;border-radius:4px;background:#8b93b5"></i></div>
      <div id="ref" class="at mono" style="left:-150px;top:-40px;width:300px;height:80px;border-radius:40px;background:#fff;color:#2146f0;font-size:34px;line-height:80px;text-align:center">case number</div>
      <div id="env2" class="at" style="left:-100px;top:-100px">${object("envelope", 0, 0, 200)}</div></div>`);
  bloom("s27", a, 1640, 430, 13);
  on.forEach((f, i) => { pop($(`ag${i}`), f - 6, { size: 0.7 }); sfx(f - 5, "pop", 3); }); draw($("i1"), on[1] - 12, on[1] - 2); draw($("i2"), on[2] - 12, on[2] - 2); rise($("in0"), a + 8);
  M.hide("#in1", lanes); M.show("#in2", lanes); M.kf("#in1", "scale", [[a, 1], [lanes - 6, 1.02], [lanes, 1.5, "power3.in"]]); M.kf("#in2", "scale", [[lanes, 0.8], [lanes + 11, 1, "power4.out"]]); sfx(lanes, "whoosh", 1);
  draw($("up"), lanes + 4, lanes + 18); draw($("low"), lanes + 8, lanes + 24); M.show("#t1", lanes + 16); pop($("llm"), lanes + 8);
  const one = cue("private", "case") - 6, two2 = cue("private", "notices") - 8, dark = cue("private", "no") - 5;
  follow($("bub"), $("up"), lanes + 16, dark); M.show("#bub", lanes + 16, dark);
  M.show("#ref", one); follow($("ref"), $("low"), one, one + 50); M.show("#env2", two2); follow($("env2"), $("low"), two2, two2 + 56); fade($("ref"), [[one, 1], [one + 44, 1], [one + 54, 0]]); fade($("env2"), [[two2, 1], [two2 + 52, 1], [two2 + 62, 0]]); sfx(one, "whoosh", 0); sfx(two2, "paper", 3);
  rise($("t2"), cue("private", "private") - 4);
  M.kf("#llm", "opacity", [[dark, 1], [dark + 8, 0.35]]); M.kf("#llm", "scale", [[dark, 1], [dark + 3, 0.94], [dark + 12, 0.96]]); sfx(dark, "impact", 0);
}
/* ------------------------------------------------------------ 29  their window, their database */
{
  const a = two.own, end = two.order, writes = cue("own", "writes") - 5;
  const lens = scene("s29", a, end, "paper", `<div id="srv" class="at" style="left:1180px;top:240px;width:560px;height:620px">${object("server", 20, 0, 520)}<div class="at mono" style="left:-60px;top:560px;width:680px;text-align:center;font-size:36px;line-height:50px">Cloudflare Pages<br>one D1 database per organisation</div></div>
    <svg class="at" style="left:0;top:0" width="1920" height="1080" fill="none" stroke="#2b50ff" stroke-width="12" stroke-linecap="round" stroke-dasharray="2 30"><path id="wr" d="M 800 500 H 1180"/></svg>`);
  tear(a, false);
  const node = pane(lens, "assistant", a, end, [[a, at("assistant", "next.open") + 0.4], [writes, at("assistant", "next.pressed") - 0.7], [end, at("assistant", "next.pressed") - 0.1]], [140, 90, 660, 858], [420, 14, 600, 780]);
  M.kf(node, "x", [[a, -200], [a + 14, 0, "power4.out"]]);
  pop($("srv"), cue("own", "window") + 6); sfx(cue("own", "window") + 6, "pop", 2);
  M.show("#wr", writes); M.kf("#wr", "strokeDashoffset", [[writes, 0], [end, -260]]);
  M.kf("#srv", "filter", [[writes + 8, "brightness(1)"], [writes + 12, "brightness(1.5)"], [writes + 24, "brightness(1.05)"]]); M.kf("#srv", "scale", [[writes + 8, 1], [writes + 11, 1.08, "power2.out"], [writes + 22, 1, "power2.inOut"]]); sfx(writes + 8, "thud", 2);
}
