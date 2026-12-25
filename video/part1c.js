/* ------------------------------------------------------------ the notice */
const noticeAt = from("notice") - 9, windowsAt = from("windows") - 9;
{
  const a = noticeAt, end = windowsAt + 14, facts = [["one", "One record"], ["one", "One receiver"], ["fifteen", "15 minutes"], ["one", "One use"]];
  const on = [cue("notice", "one", 0), cue("notice", "one", 1), cue("notice", "fifteen"), cue("notice", "one", 2)];
  const lens = scene("s11", a, end, "cobalt", `
    <div id="mail" class="at" style="left:130px;top:150px;width:860px;height:860px">${object("envelope", 0, 0, 860, "env")}</div>
    <div class="at" style="left:1060px;top:170px;width:800px">${facts.map(([, text], i) => `<div id="fact${i}" class="big" style="font-size:112px;line-height:176px;white-space:pre">${text}</div>`).join("")}</div>
    <div id="code" class="note" style="top:958px"><span style="background:rgba(8,18,80,.6)">signed by the office that made the error, checked by the site that receives it</span></div>`);
  M.kf("#mail", "scale", [[a, 1.5], [a + 16, 1, "power4.out"], [end - 14, 1.04], [end, 1.5, "power3.in"]]);
  M.kf("#mail", "rotation", [[a, -26], [a + 18, -4, "power4.out"], [end, 3]]);
  sfx(cue("notice", "signs"), "pen", 6); sfx(a + 4, "paper", 2);
  on.forEach((f, i) => { const node = $(`fact${i}`); M.show(node, f - 2); M.kf(node, "x", [[f - 2, 260], [f + 7, 0, "power4.out"]]); fade(node, [[f - 2, 0], [f + 2, 1]]); M.kf(node, "color", [[f - 2, "#0a1a80"], [f + 12, "#ffffff"]]); sfx(f, "thud", 0); M.kf("#env", "scale", [[f, 1], [f + 2, 0.97], [f + 8, 1, "back.out(2)"]].filter(([k]) => k >= 0)); });
}
/* ------------------------------------------------------------ the measurement */
const measuredAt = from("measured") - 9, mapAt = from("map") - 9;
{
  const a = measuredAt, end = mapAt + 14, rows = [["Correct the source only", 120], ["Advice and letters", 26], ["Letters, tried twice", 13], ["Alive on Paper", 0]], W = 1080;
  const lens = scene("s15", a, end, "paper", `<div id="m0" class="line big" style="left:140px;width:1640px;text-align:left;top:84px;font-size:92px">Wrong records left after a month</div>
    <div id="m1" class="at mono" style="left:146px;top:196px;font-size:32px;color:#4b4e5c">out of 150, in a simulation with made-up organisations</div>
    ${rows.map(([name, n], i) => `<div id="row${i}" class="at" style="left:140px;top:${300 + i * 172}px;width:1640px;height:140px">
      <div style="position:absolute;left:0;top:0;font:600 44px/1 Outfit;letter-spacing:-.02em${i === 3 ? ";color:#2146f0" : ""}">${name}</div>
      <div style="position:absolute;left:0;top:58px;width:${W * 1.25}px;height:66px;border-radius:14px;background:rgba(17,19,27,.09)"></div>
      <div id="bar${i}" class="o0" style="position:absolute;left:0;top:58px;width:${Math.max(6, n / 150 * W * 1.25)}px;height:66px;border-radius:14px;background:${i === 3 ? "#2b50ff" : "linear-gradient(90deg,#a81b16,#d6322a)"};box-shadow:0 14px 26px rgba(120,20,16,.25)"></div>
      <div id="num${i}" style="position:absolute;left:${W * 1.25 + 40}px;top:28px;font:600 108px/1 Outfit;letter-spacing:-.05em;color:${i === 3 ? "#2146f0" : "#b3221c"}">0</div></div>`).join("")}`);
  tear(a, false);
  const on = [a + 14, a + 26, cue("measured", "letters") - 2, cue("measured", "alive") - 3];
  rows.forEach(([, n], i) => {
    rise($(`row${i}`), on[i]); M.kf(`#bar${i}`, "scaleX", [[on[i] + 2, 0], [on[i] + 20, 1, "power3.out"]]);
    if (n) { roll(`#num${i}`, n, on[i] + 2, 18); }
    sfx(on[i] + 4, i === 3 ? "chime" : "whoosh", i === 3 ? 2 : -4);
  });
  const none = cue("measured", "none") - 2;
  M.kf("#num3", "scale", [[none, 1], [none + 3, 1.7, "power2.out"], [none + 12, 1.35, "power2.inOut"]]); sfx(none, "impact", 3);
  M.kf(lens, "scale", [[a, 1.04], [end - 12, 1]]);
}
/* ------------------------------------------------------------ the map: six sites */
/** The six sites as glass windows: ours on the left, the five organisations on the right, each with its assistant and its database. */
const LANE = [118, 326, 534, 742, 950], RIGHT = ["records", "pension", "bank", "credit", "health"];
const chip = (id, x, y, text) => `<div id="${id}" class="tag" style="left:${x}px;top:${y - 32}px;height:64px;border-radius:32px;font-size:32px;padding:0 26px">${text}</div>`;
const mapHtml = p => `
  <svg class="at" style="left:0;top:0" width="1920" height="1080" fill="none" stroke="#5b7bff" stroke-width="5">${LANE.map((y, i) => `<path id="${p}l${i}" d="M 560 540 C 740 540, 700 ${y}, 880 ${y}"/>`).join("")}${LANE.map((y, i) => `<path id="${p}k${i}" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-dasharray="26 2000" d="M 560 540 C 740 540, 700 ${y}, 880 ${y}"/>`).join("")}</svg>
  <div id="${p}home" class="at" style="left:90px;top:270px;width:470px;height:540px">${object("slab", 0, 0, 470)}<div class="at" style="left:128px;top:170px">${mark(200)}</div><div class="at" style="left:-60px;top:486px;width:590px;text-align:center;font:600 46px/1.2 Outfit">Alive on Paper<br><span class="mono" style="font-size:30px;color:#c9d4ff">alive-on-paper.pages.dev</span></div></div>
  ${RIGHT.map((who, i) => `<div id="${p}s${i}" class="at" style="left:880px;top:${LANE[i] - 100}px;width:1000px;height:200px">${object("slab", 0, 0, 200)}${object(ORG[who][2], 52, 62, 96)}
    <div class="at" style="left:226px;top:${50}px;width:560px;font:600 46px/1.15 Outfit;white-space:pre">${ORG[who][0]}<br><span class="mono" style="font-size:28px;color:#c9d4ff">${ORG[who][1]}</span></div></div>`).join("")}`;
{
  const a = mapAt, half = from("half") - 4, end = from("asks") - 30;
  const lens = scene("s16", a, end + 14, "ink", `<div id="map">${mapHtml("p")}${LANE.map((y, i) => chip(`as${i}`, 1440, y - 36, "own assistant")).join("")}${LANE.map((y, i) => `<div id="db${i}" class="at" style="left:1712px;top:${y - 74}px;width:148px;height:148px">${object("server", 0, 0, 146)}</div>`).join("")}</div>`);
  bloom("s16", a, 1560, 880, 13);
  pop($("phome"), a + 8); sfx(a + 10, "pop", 3);
  LANE.forEach((_, i) => {
    const f = cue("map", "websites") - 8 + i * 3; pop($(`ps${i}`), f, { size: 0.7 }); sfx(f, "pop", -1);
    draw($(`pl${i}`), f - 2, f + 14);
    const g = cue("map", "assistant") - 6 + i * 2; pop($(`as${i}`), g); sfx(g, "tick", 0);
    const d = cue("map", "database") - 8 + i * 2; pop($(`db${i}`), d); sfx(d, "tick", 0);
    // asking: a light runs from our site to each of theirs
    const ask = cue("map", "ask") - 10 + i * 2, path = $(`pk${i}`), long = path.getTotalLength();
    path.style.strokeDasharray = `60 ${long * 2}`; M.show(path, ask, ask + 20); M.kf(path, "strokeDashoffset", [[ask, 60], [ask + 20, -long, "power2.inOut"]]);
    const own = cue("map", "changes") - 2 + i * 3; M.kf(`#db${i}`, "scale", [[own, 1], [own + 3, 1.28, "power2.out"], [own + 12, 1, "power2.inOut"]]); M.kf(`#db${i}`, "filter", [[own, "brightness(1)"], [own + 3, "brightness(1.9)"], [own + 16, "brightness(1.12)"]]); sfx(own, "ping", -2);
  });
  M.kf("#map", "scale", [[a, 1.06], [half, 1]]);
  // the close of part one, over the dimmed map
  M.kf("#map", "opacity", [[half, 1], [half + 12, 0.14]]); M.kf("#map", "scale", [[half, 1], [end + 14, 1.12]]);
  const close = add(lens, `<div class="fill" style="z-index:20"><div id="half" class="line serif" style="top:340px;font-size:164px;line-height:190px;font-style:italic">So being alive can travel too.</div><div class="line" style="top:640px"><span id="url1" class="tag" style="position:relative;height:104px;border-radius:52px;font-size:54px;padding:0 56px">alive-on-paper.pages.dev</span></div></div>`);
  M.show(close, half); say("half", "half", 0, 6, "#7f98ff"); pop($("url1"), upto("half") - 4, { size: 0.6 }); sfx(upto("half") - 4, "chime", 3);
}
