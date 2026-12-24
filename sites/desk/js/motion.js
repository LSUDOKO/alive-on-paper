// Motion. Everything here is decoration: the page works the same without it, and it
// stays still when the visitor asks for reduced motion.
const EASE = "power3.out";

export function startMotion() {
  const gsap = window.gsap;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  fillLedgers();
  glassLight();
  if (!gsap || still) {
    for (const bar of document.querySelectorAll(".bar-fill")) {
      bar.style.width = bar.dataset.width;
    }
    return {};
  }
  document.documentElement.classList.add("js");
  if (window.ScrollTrigger) {
    gsap.registerPlugin(window.ScrollTrigger);
  }

  // Hero: the sheets slide in, the wordmark rises, the copy follows.
  const hero = gsap.timeline({ defaults: { ease: EASE } });
  hero.from(".sheet-a", { xPercent: 22, yPercent: -18, rotate: 6, opacity: 0, duration: 1.4 }, 0)
    .from(".sheet-b", { xPercent: -22, yPercent: 18, rotate: -6, opacity: 0, duration: 1.4 }, 0.08)
    .from(".band", { scaleX: 0.6, opacity: 0, duration: 1 }, 0.2)
    .from(".wordmark img", { scale: 0, rotate: -40, duration: 0.9, ease: "back.out(1.8)" }, 0.5)
    .from(".wordmark span", { yPercent: 60, opacity: 0, filter: "blur(14px)", duration: 1.1 }, 0.45)
    .from(".dim", { opacity: 0, duration: 0.8, stagger: 0.12 }, 0.9)
    .from(".hero-copy > *", { y: 26, opacity: 0, duration: 0.9, stagger: 0.12 }, 0.85)
    .from(".hero-note", { opacity: 0, duration: 0.8 }, 1.5)
    .from(".ledger .ink-stamp", { scale: 2.6, opacity: 0, duration: 0.35, ease: "power4.in", stagger: 0.25 }, 1.2);

  // The sheets drift with the pointer, as if they lay on a desk.
  const sheetA = gsap.quickTo(".sheet-a", "x", { duration: 0.9, ease: EASE });
  const sheetAy = gsap.quickTo(".sheet-a", "y", { duration: 0.9, ease: EASE });
  const sheetB = gsap.quickTo(".sheet-b", "x", { duration: 0.9, ease: EASE });
  const sheetBy = gsap.quickTo(".sheet-b", "y", { duration: 0.9, ease: EASE });
  document.querySelector(".hero")?.addEventListener("pointermove", event => {
    const x = event.clientX / window.innerWidth - 0.5;
    const y = event.clientY / window.innerHeight - 0.5;
    sheetA(x * -26); sheetAy(y * -18); sheetB(x * 30); sheetBy(y * 22);
  });

  if (window.ScrollTrigger) {
    gsap.to(".sheet-a", { yPercent: -14, scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
    gsap.to(".sheet-b", { yPercent: 12, scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });

    for (const section of document.querySelectorAll("main > section:not(.hero)")) {
      const parts = section.querySelectorAll(".kicker, h2, .section-lede, .stat, .spread-copy, .builders-grid > *, .bar-row");
      gsap.from(parts, { y: 34, opacity: 0, duration: 0.9, ease: EASE, stagger: 0.08, scrollTrigger: { trigger: section, start: "top 78%", once: true } });
    }

    for (const number of document.querySelectorAll("[data-count]")) {
      const target = Number(number.dataset.count);
      const state = { value: 0 };
      gsap.to(state, { value: target, duration: 1.8, ease: "power2.out", scrollTrigger: { trigger: number, start: "top 85%", once: true }, onUpdate: () => { number.textContent = Math.round(state.value).toLocaleString("en-US"); } });
    }

    // The stack: the cards fan out, then the stamp lands on each in the order the error travelled.
    const cards = gsap.utils.toArray(".card3d");
    if (cards.length) {
      const stack = gsap.timeline({ scrollTrigger: { trigger: "#stack", start: "top 72%", once: true } });
      stack.from(cards, { z: 400, opacity: 0, rotateZ: -60, duration: 1, ease: EASE, stagger: 0.09 })
        .from(cards.map(card => card.querySelector(".stamp")), { scale: 3, opacity: 0, duration: 0.28, ease: "power4.in", stagger: 0.32 }, "-=0.2")
        .to(cards, { y: "+=4", duration: 0.08, yoyo: true, repeat: 1, stagger: 0.32 }, "<0.26");
      gsap.to("#stack", { rotateY: 8, rotateX: -3, scrollTrigger: { trigger: "#stack", start: "top bottom", end: "bottom top", scrub: 1 } });
    }

    for (const bar of document.querySelectorAll(".bar-fill")) {
      gsap.to(bar, { width: bar.dataset.width, duration: 1.4, ease: EASE, scrollTrigger: { trigger: bar, start: "top 88%", once: true } });
    }
  }

  return {
    /** A stamp lands. */
    stamp(node) {
      gsap.fromTo(node, { scale: 2.4, opacity: 0, rotate: -18 }, { scale: 1, opacity: 1, rotate: -4, duration: 0.34, ease: "power4.in" });
      gsap.fromTo(node.closest(".org-card"), { y: 0 }, { y: 5, duration: 0.07, yoyo: true, repeat: 1, delay: 0.32 });
    },
    /** A record went back. The card shakes so that nobody misses it. */
    relapse(card, node) {
      gsap.fromTo(card, { x: -9 }, { x: 0, duration: 0.7, ease: "elastic.out(1.2, 0.25)" });
      gsap.fromTo(node, { scale: 2.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: "power4.in" });
    },
    step(card) {
      gsap.fromTo(card, { y: 14, opacity: 0.4 }, { y: 0, opacity: 1, duration: 0.6, ease: EASE });
    },
    celebrate(card) {
      gsap.fromTo(card, { boxShadow: "inset 0 0 0 1px rgba(127,152,255,.28), 0 0 0 0 rgba(127,152,255,.9)" }, { boxShadow: "inset 0 0 0 1px rgba(127,152,255,.28), 0 0 0 60px rgba(127,152,255,0)", duration: 1.6, ease: "power2.out" });
    },
  };
}

/** Fill the torn sheets with a register page: typed rows and a stamp. */
function fillLedgers() {
  const rows = [
    ["0311", "HALVORSEN, Ingrid M.", "b. 1931", "d. 02 NOV"],
    ["0312", "OKAFOR, Chidi", "b. 1948", "d. 04 NOV"],
    ["0313", "ARKWRIGHT, Wendell", "b. 1955", "d. 09 NOV"],
    ["0314", "ARKWRIGHT, Wendall T.", "b. 1935", "d. 09 NOV"],
    ["0315", "PELLETIER, Maud", "b. 1940", "d. 11 NOV"],
    ["0316", "SINGH, Harbhajan", "b. 1929", "d. 12 NOV"],
    ["0317", "YAMADA, Keiko", "b. 1944", "d. 15 NOV"],
    ["0318", "DE LA CRUZ, Ramon", "b. 1937", "d. 16 NOV"],
  ];
  for (const ledger of document.querySelectorAll(".ledger")) {
    const offset = ledger.dataset.ledger === "a" ? 2 : 9;
    for (let line = 0; line < 22; line += 1) {
      const data = rows[(line + offset) % rows.length];
      const row = document.createElement("div");
      row.className = "row";
      row.style.top = `${line * 34}px`;
      const wrong = data[0] === "0313";
      row.innerHTML = "";
      const number = document.createElement("span");
      number.textContent = `${data[0]}   `;
      const name = document.createElement("b");
      name.textContent = data[1].padEnd(26, " ");
      if (wrong) {
        name.className = "gone";
      }
      const rest = document.createElement("span");
      rest.textContent = `   ${data[2]}   ${data[3]}   REGISTERED`;
      row.style.whiteSpace = "pre";
      row.append(number, name, rest);
      ledger.append(row);
    }
    const stamp = document.createElement("span");
    stamp.className = "ink-stamp";
    stamp.textContent = "Deceased";
    stamp.style.left = ledger.dataset.ledger === "a" ? "58%" : "18%";
    stamp.style.top = ledger.dataset.ledger === "a" ? "22%" : "66%";
    ledger.append(stamp);
  }
}

/** The highlight inside a glass button follows the pointer. */
function glassLight() {
  document.addEventListener("pointermove", event => {
    const button = event.target.closest?.(".glass");
    if (!button) {
      return;
    }
    const box = button.getBoundingClientRect();
    button.style.setProperty("--gx", `${((event.clientX - box.left) / box.width) * 100}%`);
    button.style.setProperty("--gy", `${((event.clientY - box.top) / box.height) * 100}%`);
  }, { passive: true });
}
