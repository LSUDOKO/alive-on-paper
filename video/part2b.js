const volley = Math.round(upto("reuse") + 16);
/* ------------------------------------------------------------ 30  the order matters */
{
  const a = two.order, m = name => at("relapse", name), end = two.left, early = cue("order", "early") - 4, month = cue("order", "next") - 4, dead = cue("order", "dead") - 4;
  const [x, y, w, h] = TAKES.relapse.rects.credit, cx = x + w / 2, cy = Math.min(y + h / 2, 560);
  const lens = scene("s30", a, end, "cobalt", "");
  browser(lens, "relapse", a, end, [[a, m("warning") + 0.2], [early - 12, m("warning") + 1.2], [early, 108.7, "cut"], [month, 111.3], [dead - 1, 112.6], [dead, 126.3, "cut"], [end, 130.5]],
    [[a, 720, 430, 1.25], [cue("order", "credit"), cx, cy, 2.0, "power3.inOut"], [dead - 1, cx, cy, 2.12], [dead, cx, cy, 2.6], [dead + 10, cx, cy, 2.1, "power4.out"], [end, cx, cy, 2.16]]);
  // Times read off the picture: cleared at 108.7, then the bank's own monthly file arrives and the card flips at 111.5.
  add(lens, `<div id="file30" class="tag" style="right:80px;top:120px;z-index:20">the bank's next monthly file</div>`); pop($("file30"), month);
  whip("s29", "s30", a);
  sfx(early, "chime", 0); sfx(month, "whoosh", 0); sfx(dead, "stamp", 4); sfx(dead + 1, "impact", -1);
}
/* ------------------------------------------------------------ 31  the receipt */
{
  const a = two.left, end = two.real;
  const lens = scene("s31", a, end, "paper", "");
  browser(lens, "month", a, end, [[a, at("month", "receipt") + 0.4]], [[a, 720, 380, 1.3], [cue("left", "everything") + 8, 560, 330, 1.72, "power2.inOut"], [end, 560, 345, 1.78]], { cursor: false });
  push("s30", "s31", a, "y");
}
/* ------------------------------------------------------------ 32  the real offices */
{
  const a = two.real, m = name => at("real", name), seven = cue("real", "seven") - 5, letters = cue("real", "letters") - 5, dates = cue("real", "dates") - 6, end = two.attacks;
  const lens = scene("s32", a, end, "cobalt", "");
  browser(lens, "real", a, end, [[a, m("list") + 1.9], [letters, 7.5, "cut"], [dates, 29.2, "cut"]], [[a, 720, 420, 1.2], [seven, 660, 430, 1.32, "power2.inOut"], [seven + 12, 480, 470, 1.75, "power3.inOut"], [letters - 1, 480, 500, 1.8], [letters, 1060, 420, 1.9], [dates - 1, 1060, 460, 2.0], [dates, 480, 470, 1.7], [dates + 10, 500, 510, 2.0, "power4.out"], [end, 500, 515, 2.08]], { cursor: false });
  bloom("s32", a, 960, 540, 13); sfx(seven, "whoosh", -1); sfx(letters, "paper", 2); sfx(dates, "tick", 3);
}
/* ------------------------------------------------------------ 33  six attacks */
{
  const a = two.attacks, end = two.reuse, tries = ["forge", "vouch", "stretch", "send", "use", "revive"].map(word => cue("attacks", word) - 4), all = cue("attacks", "refused") - 4;
  const lens = scene("s33", a, end, "ink", ""), warp = [[a, 0.6]], cam = [[a, 720, 430, 1.16]];
  tries.forEach((f, i) => {
    const [x, y, w, h] = TAKES.cheat.rects[`card${i}`], to = [x + w / 2, y + h / 2 + (i < 3 ? 26 : 0), 1.9];
    warp.push([f, at("cheat", `refused${i}`) + 0.45, "cut"]); cam.push([f - 1, ...cam.at(-1).slice(1, 4)], [f + 7, ...to, "expo.out"]); sfx(f, "whoosh", -2); sfx(f + 6, "stamp", 0);
  });
  cam.push([all - 1, ...cam.at(-1).slice(1, 4)], [all + 9, 720, 430, 1.16, "power4.out"], [end, 720, 430, 1.2]);
  browser(lens, "cheat", a, end, warp, cam, { cursor: false });
  push("s32", "s33", a, "x");
  const node = add(lens, `<div class="at" style="left:0;top:410px;width:1920px;text-align:center;z-index:20"><div id="all6" class="stamp" style="font-size:136px;white-space:pre;background:rgba(240,236,226,.97);border-width:16px;transform:rotate(-6deg)">Refused, all six</div></div>`);
  M.show(node, all - 4); M.kf(node, "scale", [[all - 4, 2.6], [all + 2, 1, "power2.in"]]); fade(node, [[all - 4, 0.1], [all + 1, 1]]); sfx(all + 2, "stamp", 6); sfx(all + 2, "impact", 2);
}
/* ------------------------------------------------------------ 34  open source: the notice, the template, a seventh site */
{
  const a = two.reuse, end = volley, one = cue("reuse", "notice") - 5, copy = cue("reuse", "template") - 6, join = cue("reuse", "join") - 7;
  const places = [0, 1, 2, 3, 4, 5].map(i => [960 + 620 * Math.cos((i - 1) * Math.PI / 3 + 0.52), 560 + 330 * Math.sin((i - 1) * Math.PI / 3 + 0.52)]);
  const lens = scene("s34", a, end, "ink", `<div id="re" class="fill">
    <div id="lic" class="line big" style="top:430px;font-size:130px">Open source<br><span class="mono" style="font-size:44px;letter-spacing:-.02em;color:#c9d4ff">Apache 2.0</span></div>
    <div id="one" class="at" style="left:660px;top:250px;width:600px;height:640px">${object("envelope", 50, 0, 500)}<div class="at" style="left:-160px;top:510px;width:920px;text-align:center;font:600 54px/1.2 Outfit">Correction notice<br><span class="mono" style="font-size:34px;color:#c9d4ff">one file, no dependencies</span></div></div>
    <div id="ring" class="fill">${places.map(([x, y], i) => `<div id="rn${i}" class="at" style="left:${x - 130}px;top:${y - 130}px;width:260px;height:260px">${object("slab", 0, 0, 260)}${i ? object(ORG[["", "records", "bank", "health", "credit", "pension"][i]][2], 70, 76, 120) : `<div class="at" style="left:72px;top:92px">${mark(110)}</div>`}</div>`).join("")}
      <div id="rn6" class="at" style="left:790px;top:360px;width:340px;height:400px">${object("slab", 0, 0, 340)}<div class="at" style="left:0;top:120px;width:340px;text-align:center;font:600 110px/1 Outfit">+</div><div class="at" style="left:-100px;top:330px;width:540px;text-align:center;font:600 48px/1.1 Outfit">the next website</div></div></div></div>`);
  whip("s33", "s34", a, -1);
  slam($("lic"), a + 8, { on: $("re"), big: 1.6, name: "thud" }); M.hide("#lic", one);
  M.show("#one", one, copy); pop($("one"), one, { size: 0.6 }); sfx(one, "paper", 3);
  M.show("#ring", copy); places.forEach((_, i) => { pop($(`rn${i}`), copy + i * 2, { size: 0.4 }); sfx(copy + i * 2, "tick", 0); });
  pop($("rn6"), join, { size: 0.2 }); sfx(join, "chime", 3); sfx(join, "pop", 3);
  M.kf("#ring", "rotation", [[copy, -5], [end, 3]]); M.kf("#ring", "scale", [[copy, 0.94], [end, 1.03]]);
}
/* ------------------------------------------------------------ 35  volley, then the end card */
{
  const a = volley, cut = from("close") - 6, end = Math.round(TIMING.duration * FPS), shots = [["case", "board", 0.5], ["assistant", "next.consent", 0.8], ["month", "bank.pressed", -1.5], ["files", "network", 1.2], ["cheat", "refused5", 0.4], ["month", "alive", 0.8]];
  const lens = scene("s35a", a, cut, "ink", ""), step = (cut - a) / shots.length;
  shots.forEach(([take, name, plus], i) => {
    const f = Math.round(a + i * step), next = i < 5 ? Math.round(a + (i + 1) * step) : cut;
    const node = browser(lens, take, f, next, [[f, at(take, name) + plus]], [[f, 720, 420, 1.7 - i * 0.08], [next, 720, 420, 1.5 - i * 0.08]], { cursor: false }); M.show(node, f, next); sfx(f, "tick", 4);
  });
  sfx(a, "riser", 0);
  const last = scene("s35", cut, end, "cobalt", `<img id="alive" class="at" src="assets/wendell-alive.webp" style="left:1030px;top:120px;width:960px">
    <div class="at" style="left:120px;top:236px">${lockup("endlock").replace("192px/182px", "128px/122px")}</div>
    <div id="p1" class="at serif" style="left:126px;top:470px;font-size:116px;line-height:120px;font-style:italic;white-space:pre">Every record corrected.</div>
    <div id="p2" class="at serif" style="left:126px;top:596px;font-size:88px;line-height:100px;white-space:pre">And still corrected next month.</div>
    <div class="at" style="left:126px;top:752px"><span id="url2" class="tag" style="position:relative;height:96px;border-radius:48px;font-size:50px;padding:0 48px">alive-on-paper.pages.dev</span></div>
    <div id="cred" class="at" style="left:128px;top:892px;font:400 30px/44px Outfit;color:#d5dcff">Built for the Open Agentic Web Challenge<br>Music: "Inspired" by Kevin MacLeod (incompetech.com), CC BY 4.0</div>`);
  sfx(cut, "impact", 4);
  M.kf("#alive", "x", [[cut, 260], [cut + 20, 0, "power4.out"], [end, -24]]); fade($("alive"), [[cut, 0], [cut + 6, 1]]);
  drawMark($("endlock"), cut + 2);
  say("p1", "close", 3, 3, "#ffffff"); say("p2", "close", 6, 5, "#ffffff");
  pop($("url2"), upto("close") + 4, { size: 0.6 }); sfx(upto("close") + 4, "chime", 3); rise($("cred"), upto("close") + 12);
}
