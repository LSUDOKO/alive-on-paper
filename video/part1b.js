/* ------------------------------------------------------------ 7  the case opens */
const todayAt = from("today") - 8, askAt = from("ask") - 9, consentAt = from("consent") - 6;
{
  const a = cutAt.open, end = todayAt, dead = cue("open", "all") - 5, [c1, c2] = TAKES.case.clicks;
  const lens = scene("s7", a, end, "cobalt", "");
  const warp = [[a, c1 - 1.1], [cue("open", "case"), c1], [cue("open", "case") + 16, c1 + 0.7], [cue("open", "separate") + 6, c2], [dead, c2 + 0.6]];
  const opening = browser(lens, "case", a, dead, warp, [[a, 720, 420, 1.16], [cue("open", "case") - 8, 560, 560, 1.62, "power3.inOut"], [cue("open", "case") + 6, 560, 560, 1.7], [cue("open", "five") + 6, 480, 420, 1.98, "expo.inOut"], [dead, 480, 420, 2.04]]);
  const cards = browser(lens, "board", dead, end, [[dead, at("board", "dead") - 0.35]], [[dead, 720, 430, 1.5], [dead + 12, 720, 452, 1.24, "power4.out"], [end, 720, 452, 1.28]], { cursor: false });
  M.hide(opening, dead); M.show(cards, dead);
  whip("s6", "s7", a);
  tag(lens, "a sample case, on the live site", 70, 60, a + 8, dead);
  for (let i = 0; i < 5; i += 1) { sfx(dead + 9 + i * 4, "stamp", -5); }
  sfx(dead - 2, "whoosh", 0);
}
/* ------------------------------------------------------------ 8  where it began, and one thing today */
{
  const a = todayAt, end = askAt, card = cue("today", "one") - 8;
  const lens = scene("s8", a, end, "cobalt", "");
  browser(lens, "case", a, end, [[a, at("case", "trace") + 0.5], [card, at("case", "today") + 0.4, "cut"]], [[a, 560, 430, 1.72], [card - 2, 600, 430, 1.84], [card, 720, 380, 1.9], [card + 12, 660, 352, 1.62, "power4.out"], [end, 640, 352, 1.7]], { cursor: false });
  M.kf(lens, "scale", [[a, 1.18], [a + 9, 1, "power4.out"]]); blurs(lens, [[a, 14], [a + 6, 0, "power2.out"]]); sfx(a, "whoosh", 0); sfx(card, "pop", 3);
}
/* ------------------------------------------------------------ 9, 10  the assistant asks the records office's assistant */
const MODEL_NOTE = "Live site. The model's words are scripted in this recording; the calls, windows and record changes are real.";
{
  const a = askAt, yes = cue("consent", "yes"), office = cue("consent", "office") - 6, fixed = cue("consent", "mistake") - 6, end = noticeAt + 15;
  const m = name => at("assistant", name), typing = m("next.sent") - 1.9, [x, y, w, h] = TAKES.assistant.rects["next.consent"];
  const lens = scene("s9", a, end, "paper", "");
  const warp = [[a, typing], [cue("ask", "cannot"), m("next.sent") + 0.1], [cue("ask", "asks") + 4, m("next.sent") + 1.0], [cue("ask", "asks") + 16, m("next.consent") + 0.45], [yes - 12, m("next.yes") - 0.6], [yes, m("next.yes") - 0.14], [office - 1, m("next.yes") - 0.04], [office, m("next.pressed") - 2.6, "cut"], [fixed, m("next.pressed") + 0.35]];
  const rig = browser(lens, "assistant", a, fixed, warp, [[a, 440, 466, 2.6], [cue("ask", "cannot"), 640, 462, 2.05, "power2.inOut"], [cue("ask", "asks") + 4, 520, 420, 1.72, "power3.inOut"], [yes + 2, x + w / 2 - 60, y + h / 2, 2.05, "power2.inOut"], [office, 720, 404, 1.5], [office + 10, 720, 404, 1.3, "power4.out"], [fixed, 720, 420, 1.36]]);
  const cards = browser(lens, "board", fixed, end, [[fixed, at("board", "fixed") - 0.1]], [[fixed, 420, 330, 2.5], [fixed + 14, 560, 400, 1.6, "power4.out"], [end, 600, 420, 1.62]], { cursor: false });
  M.hide(rig, fixed); M.show(cards, fixed);
  tear(a);
  spot(rig, [x, y, w, h], cue("ask", "asks") + 18, yes - 14);
  note(lens, MODEL_NOTE, 1010, a + 14, fixed);
  sfx(office, "whoosh", 1); sfx(fixed, "stamp", 3); sfx(fixed + 6, "chime", 2); for (let i = 0; i < 9; i += 1) { sfx(a + 3 + i * 3.2, "key", 2); }
}
/* ------------------------------------------------------------ 12  each organisation decides for itself */
const monthAt = from("month") - 8, forgeAt = from("forge") - 8;
{
  const a = windowsAt, review = cue("windows", "under") - 7, alive = cue("windows", "alive") - 5, end = monthAt;
  const lens = scene("s12", a, end, "paper", `<div id="tri" class="fill"></div>`), who = ["bank", "health", "credit"];
  bloom("s12", a, 560, 590, 14);
  who.forEach((id, i) => {
    const open = at("month", `${id}.open`), done = at("month", `${id}.pressed`), f = a + 6 + i * 6;
    const node = pane($("tri"), "month", a, review, [[f, open + 0.2], [cue("windows", "decides") - 8, done - 0.1], [review, done + 1.4]], [66 + i * 606, 150, 576, 749], [420, 14, 600, 780]);
    M.show(node, f); M.kf(node, "y", [[f, 900], [f + 14, 0, "power4.out"]]); M.kf(node, "rotation", [[f, 7 - i * 4], [f + 14, 0, "power4.out"]]); sfx(f, "whoosh", -1);
  });
  note($("tri"), "three organisations, three windows, each on its own site", 940, a + 26, review);
  M.hide("#tri", review);
  const rig = browser(lens, "month", review, end, [[review, at("month", "health.closed") + 3.5], [alive, at("month", "alive") + 0.6, "cut"]], [[review, 600, 640, 2.3], [review + 10, 640, 640, 1.9, "power4.out"], [alive - 1, 680, 640, 1.96], [alive, 720, 400, 1.5], [alive + 12, 720, 430, 1.26, "power4.out"], [end, 720, 430, 1.3]], { cursor: false });
  M.show(rig, review); sfx(review, "stamp", 1); sfx(review + 5, "stamp", 0);
  for (let i = 0; i < 5; i += 1) { sfx(alive + 2 + i * 3, "stamp", -4); } sfx(alive + 12, "chime", 3);
}
/* ------------------------------------------------------------ 13  a month later */
{
  const a = monthAt, press = cue("month", "later"), still = cue("month", "still") - 6, end = forgeAt + 12;
  const lens = scene("s13", a, end, "cobalt", "");
  browser(lens, "month", a, end, [[a, at("month", "advance") - 0.75], [press, at("month", "advance")], [press + 5, 191.4, "cut"], [still - 1, 192.9], [still, at("month", "still") + 0.3, "cut"]], [[a, 760, 400, 1.4], [press, 860, 330, 1.8, "power2.inOut"], [still - 1, 860, 340, 1.86], [still, 720, 420, 1.55], [still + 12, 720, 440, 1.26, "power4.out"], [end, 720, 440, 1.3]]);
  push("s12", "s13", a, "x");
  const month = add(lens, `<div class="tag" style="right:90px;top:70px;height:110px;border-radius:55px;font-size:60px;padding:0 50px">+ 30 days</div>`);
  pop(month, press + 4, { size: 0.5 }); sfx(press + 4, "pop", 3); sfx(still, "whoosh", 0); sfx(still + 10, "chime", 0);
}
/* ------------------------------------------------------------ 14  forged, and refused */
{
  const a = forgeAt, tried = cue("forge", "forged"), no = cue("forge", "refused") - 3, end = measuredAt;
  const [x, y, w, h] = TAKES.cheat.rects.card0, c = TAKES.cheat.clicks[0];
  const lens = scene("s14", a, end + 2, "ink", "");
  browser(lens, "cheat", a, end + 2, [[a, c - 1.4], [tried + 4, c], [no - 4, at("cheat", "refused0") - 0.05], [no, at("cheat", "refused0") + 0.45]], [[a, 720, 430, 1.2], [cue("forge", "this") + 6, 720, 430, 1.26], [tried + 2, x + w / 2, y + h / 2, 2.0, "expo.inOut"], [no - 4, x + w / 2, y + h / 2 + 6, 2.08], [no + 5, x + w / 2, y + h / 2 + 34, 2.36, "power3.out"], [end, x + w / 2, y + h / 2 + 34, 2.44]]);
  push("s13", "s14", a, "y");
  const stampNode = add(lens, `<div class="at" style="left:1130px;top:120px;transform:rotate(8deg);z-index:20"><div id="refused" class="stamp" style="font-size:130px;background:rgba(240,236,226,.96);border-width:12px">Refused</div></div>`);
  M.show(stampNode, no - 5); M.kf("#refused", "scale", [[no - 5, 3], [no, 1, "power2.in"]]); fade(stampNode, [[no - 5, 0.1], [no, 1]]);
  M.kf(lens, "x", [[no, 0], [no + 1, -14], [no + 3, 9], [no + 6, 0]]); sfx(no, "stamp", 5); sfx(no, "impact", 0);
}
