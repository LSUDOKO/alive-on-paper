/* ============================================================ part one ============================================================ */
const cutAt = { letter: from("letter") - 8, chain: from("chain") - 7, line: from("line") - 9, stat: from("stat") - 7, logo: from("product") - 40, open: from("open") - 12 };

/* ------------------------------------------------------------ 1  Wendell */
{
  const end = cutAt.letter;
  const lens = scene("s1", 0, end, "ink", `
    <img id="man" class="at" src="../assets/generated/wendell.png" style="left:620px;top:-230px;width:1460px">
    <div class="fill" style="background:linear-gradient(90deg,#05060a 27%,transparent 56%)"></div>
    <div id="w1" class="line big" style="left:120px;width:1100px;text-align:left;top:300px;font-size:190px">Wendell.</div>
    <div id="w2" class="line big" style="left:128px;width:900px;text-align:left;top:510px;font-size:104px;color:#c9d4ff">Seventy-one.</div>
    <div id="w3" class="line serif" style="left:128px;width:900px;text-align:left;top:640px;font-size:190px;line-height:200px;font-style:italic;color:#7f98ff">Alive.</div>
    <svg class="at" style="left:128px;top:900px" width="1000" height="90" fill="none" stroke="#5b7bff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path id="beat" d="M0 50 H170 l22 -14 20 14 h26 l26 -48 34 86 24 -54 14 16 H470 l22 -14 20 14 h26 l26 -48 34 86 24 -54 14 16 H1000"/></svg>`);
  M.kf("#man", "scale", [[0, 1.12], [end, 1.0, "power1.out"]]);
  fade(lens, [[0, 0], [10, 1, "power1.out"]]);
  say("w1", "hook", 2, 1); say("w2", "hook", 5, 1); say("w3", "hook", 9, 1, "#fff");
  draw($("beat"), cue("hook", "alive") - 4, cue("hook", "alive") + 26);
  sfx(cue("hook", "alive"), "chime", -3);
}
/* ------------------------------------------------------------ 2  the letter */
{
  const a = cutAt.letter, end = cutAt.chain, hit = cue("letter", "estate") + 5;
  const lens = scene("s2", a, end, "ink", `<div id="desk" class="pic" style="width:1536px;height:1024px;background-image:url(assets/letter.jpg)"><div class="at" style="left:1380px;top:0;width:160px;height:1024px;background:linear-gradient(90deg,transparent,#05060a 92%)"></div><img id="dead1" class="at" src="assets/letter-stamp.png" style="left:1040px;top:560px"></div>
    <img id="hammer" class="at" src="assets/3d-stamp.webp" style="left:980px;top:-60px;width:820px;z-index:5;filter:drop-shadow(0 60px 50px rgba(0,0,0,.6))">`);
  look($("desk"), [[a, 760, 640, 1.34], [hit, 960, 660, 1.62, "power1.inOut"], [end, 1010, 664, 1.74, "none"]]);
  M.show("#hammer", hit - 9, hit + 13);
  M.kf("#hammer", "y", [[hit - 9, -900], [hit, 0, "power3.in"], [hit + 3, 0], [hit + 13, -1100, "power2.in"]]);
  M.kf("#hammer", "rotation", [[hit - 9, 16], [hit, 0, "power2.in"], [hit + 13, -10]]);
  M.show("#dead1", hit);
  M.kf(lens, "y", [[hit, 0], [hit + 1, 16], [hit + 3, -7], [hit + 6, 0, "power2.out"]]);
  sfx(hit, "stamp", 4); sfx(a, "whoosh", 0);
  M.kf(lens, "scale", [[a, 1.16], [a + 9, 1, "power4.out"]]); blurs(lens, [[a, 18], [a + 7, 0, "power2.out"]]);
}
/* ------------------------------------------------------------ 3  the chain */
{
  const a = cutAt.chain, end = cutAt.line, beats = { records: cue("chain", "wrong"), pension: cue("chain", "fund"), bank: cue("chain", "bank"), credit: cue("chain", "bureau") };
  const X = { records: 0, pension: 1300, bank: 2600, credit: 3900 }, name = who => `<div class="at" style="left:-420px;top:330px;width:840px;text-align:center;font:600 64px/1 Outfit;letter-spacing:-.03em">${ORG[who][0]}</div>`;
  const thing = who => `<div class="at" style="left:${X[who]}px;top:-60px">${object(ORG[who][2], -270, -270, 540, `o-${who}`)}${name(who)}<div class="at" style="left:-260px;top:-60px;width:520px;text-align:center;transform:rotate(-9deg)"><div id="d-${who}" class="stamp" style="font-size:88px;background:rgba(232,228,217,.93)">Deceased</div></div></div>`;
  const lens = scene("s3", a, end + 12, "paper", `<div id="table" class="at o0" style="left:0;top:0">
      <svg class="at" style="left:0;top:-60px" width="1" height="1" fill="none" stroke="#c9261f" stroke-width="12" stroke-linecap="round" stroke-dasharray="1 26">${[["records", "pension"], ["pension", "bank"], ["bank", "credit"]].map(([p, q], i) => `<path id="r${i}" d="M ${X[p] + 330} 0 H ${X[q] - 330}"/>`).join("")}</svg>
      ${Object.keys(X).map(thing).join("")}
      <div id="entry" class="at mono" style="left:-420px;top:430px;width:840px;text-align:center;font-size:52px;white-space:pre">entry CR-1955-03<span style="display:inline-block;position:relative;color:#c9261f;border-bottom:7px solid #c9261f;line-height:1"><span id="was">7</span><span id="is" style="position:absolute;left:0;top:0">1</span></span>4</div></div>
    <div class="note" style="top:60px"><span>Wendell and these organisations are made up for the demonstration</span></div>`);
  look($("table"), [[a, 0, 60, 1.5], [beats.records + 9, 0, 60, 1.2, "power2.out"], [beats.pension + 2, X.pension, 0, 1.24, "expo.inOut"], [beats.bank - 14, X.pension + 40, 0, 1.24], [beats.bank + 2, X.bank, 0, 1.24, "expo.inOut"], [beats.credit - 14, X.bank + 40, 0, 1.24], [beats.credit + 1, X.credit, 0, 1.24, "expo.inOut"], [beats.credit + 9, X.credit, 0, 1.24], [end - 12, 1950, 40, 0.4, "expo.inOut"], [end, 1950, 40, 0.42]]);
  M.show("#is", beats.records); M.hide("#was", beats.records); sfx(beats.records, "key", 8);
  for (const [who, f] of Object.entries(beats)) {
    const hit = f + (who === "records" ? 8 : 4), node = $(`d-${who}`);
    M.show(node, hit - 5); M.kf(node, "scale", [[hit - 5, 2.6], [hit, 1, "power2.in"]]); fade(node, [[hit - 5, 0.1], [hit - 1, 1]]);
    M.kf(`#o-${who}`, "scale", [[hit, 1], [hit + 2, 0.94], [hit + 7, 1, "back.out(2)"]]);
    sfx(hit, "stamp", 2);
  }
  [[0, "records", "pension"], [1, "pension", "bank"], [2, "bank", "credit"]].forEach(([i, p, q]) => {
    M.show(`#r${i}`, beats[q] - 12); M.kf(`#r${i}`, "clipPath", [[beats[q] - 12, "inset(-40px 100% -40px 0%)"], [beats[q] + 2, "inset(-40px 0% -40px 0%)", "power2.inOut"]]); sfx(beats[q] - 10, "whoosh", -3);
  });
  tear(a);
}
/* ------------------------------------------------------------ 4  the sentence */
{
  const a = cutAt.line, turn = cue("line", "being") - 5, end = cutAt.stat;
  scene("s4", a, turn, "red", `<div id="l1" class="line serif" style="top:400px;font-size:220px;line-height:240px">Death travels by itself.</div>`);
  bloom("s4", a, 1480, 560, 12);
  say("l1", "line", 0, 4, "#ffb9ae");
  const lens = scene("s4b", turn, end + 13, "ink", `<div id="l2" class="line serif" style="top:400px;font-size:220px;line-height:240px;font-style:italic">Being alive does not.</div>`);
  say("l2", "line", 4, 4, "#7f98ff"); sfx(turn, "impact", 0);
  M.kf(lens, "scale", [[turn, 1], [end, 1.05]]);
}
/* ------------------------------------------------------------ 5  the count */
{
  const a = cutAt.stat, end = cutAt.logo + 15, go = a + 6, land = cue("stat", "thousand") + 8;
  const lens = scene("s5", a, end, "cobalt", `<div class="line big" style="top:250px;font-size:470px;line-height:470px;letter-spacing:-.06em"><span id="count">0</span></div>
    <div id="s5b" class="line big" style="top:740px;font-size:76px">wrong death entries in one year</div>
    <div class="note" style="top:880px"><span style="background:rgba(8,18,80,.55)">US Social Security, 2025 figure, from its Inspector General's report</span></div>`);
  push("s4b", "s5", a, "y");
  // the old shot has to stay under the push
  roll("#count", 12504, go, Math.round(land - go)); for (let f = go; f < land; f += 3) { sfx(f, "tick", -4); } sfx(land, "impact", 2);
  M.kf("#count", "scale", [[land, 1], [land + 2, 1.05], [land + 9, 1, "power2.out"]]);
  rise($("s5b"), cue("stat", "wrong") - 3);
  M.kf(lens, "scale", [[a, 1], [cutAt.logo - 6, 1.04], [cutAt.logo + 9, 2.4, "power3.in"]]);
}
/* ------------------------------------------------------------ 6  the name, then the site it belongs to */
{
  const a = cutAt.logo, live = from("product") + 70 > cue("product", "challenge") + 26 ? from("product") + 70 : cue("product", "challenge") + 26, end = cutAt.open;
  const lens = scene("s6", a, end + 6, "ink", `<div id="ring6" class="fill"></div>`);
  bloom("s6", a, 960, 500, 13);
  const page = add(lens, `<div class="fill" id="live6"></div>`);
  const [x, y, w, h] = TAKES.hero.rects.wordmark, cx = x + w / 2, cy = y + h / 2;
  browser(page, "hero", live - 4, end + 6, [[live - 4, 0.6], [end + 6, 0.6 + (end + 10 - live) / FPS]], [[live - 4, cx, cy, 4 / 3], [live + 6, cx, cy, 4 / 3], [end - 4, 720, 400, 1.13, "expo.inOut"], [end + 6, 720, 400, 1.13]], { cursor: false });
  M.show(page, live - 4); fade(page, [[live - 4, 0], [live + 5, 1]]);
  const name = add(lens, `<div class="fill" style="display:flex;align-items:center;justify-content:center">${lockup("lock6")}</div>`), node = $("lock6");
  node.style.position = "relative";
  drawMark(node, a + 9);
  const letters = node.querySelectorAll(".ch");
  letters.forEach((c, i) => { M.show(c, a + 17 + i * 1.3); M.kf(c, "y", [[a + 17 + i * 1.3, 130], [a + 28 + i * 1.3, 0, "power4.out"]]); fade(c, [[a + 17 + i * 1.3, 0], [a + 21 + i * 1.3, 1]]); });
  fade(name, [[live - 2, 1], [live + 6, 0]]); M.hide(name, live + 7);
  const built = add(lens, `<div class="line" style="top:745px;z-index:20"><span id="built" class="tag" style="position:relative;height:96px;border-radius:48px;font-size:50px;padding:0 52px">Built for the Open Agentic Web Challenge</span></div>`);
  pop($("built"), cue("product", "built") - 2, { size: 0.6 }); M.hide(built, end + 6); sfx(cue("product", "built") - 2, "pop", 2);
  M.kf(built, "y", [[live + 6, 0], [end - 4, 190, "expo.inOut"]]);
  sfx(a + 12, "impact", 4); sfx(a + 25, "chime", 0);
}
