// "Try to cheat it": each card builds a real bad notice and asks the live sample site's own
// server whether it would accept it. The server answers with the same check it runs before
// accepting (Institution.verify), and changes nothing. The refusal of the write itself is
// tested on the server in tests/institution.test.mjs.
import { generateKeyPair, issueNotice, fromBase64Url, toBase64Url } from "./correction-notice.js";
import { CaseDesk } from "./case.js";
import { el } from "./ui.js";

export class CheatLab {
  constructor({ desk, sites }) {
    this.desk = desk;
    this.sites = sites;
    this.attacks = [
      { id: "forge", title: "Forge a notice", text: "Sign a notice in this browser with a key of our own, and give the key the records office's key name.", run: () => this.forge(false) },
      { id: "stranger", title: "Vouch for yourself", text: "Sign a notice as this website. We are helpful, but we did not report the death.", run: () => this.forge(true) },
      { id: "extend", title: "Make a real notice last longer", text: "Take a genuine notice and change its expiry by one day.", run: () => this.extend() },
      { id: "redirect", title: "Show the bank's notice to someone else", text: "Take a genuine notice written for one organisation and hand it to another.", run: () => this.redirect() },
      { id: "replay", title: "Use a notice twice", text: "Hand over a notice that an organisation has already accepted.", run: () => this.replay() },
      { id: "revive", title: "Revive someone who really died", text: "Open a second case where a physician certified the death, and ask the records office whether that entry can be corrected.", run: () => this.revive() },
    ];
  }

  start() {
    const grid = document.getElementById("cheat-grid");
    grid.replaceChildren(...this.attacks.map(attack => {
      const card = el("article", "", "panel cheat-card");
      const button = el("button", "Try it", "chip");
      button.type = "button";
      const verdict = el("p", "", "verdict");
      verdict.hidden = true;
      verdict.setAttribute("aria-live", "polite");
      button.addEventListener("click", async () => {
        button.disabled = true;
        button.textContent = "Trying…";
        let outcome;
        try {
          outcome = await attack.run();
        } catch (error) {
          outcome = { held: null, who: "This page", words: error.message };
        }
        button.disabled = false;
        button.textContent = "Try it again";
        verdict.hidden = false;
        verdict.replaceChildren();
        if (outcome.held === null) {
          verdict.removeAttribute("data-held");
          verdict.append(el("b", "Not run"), outcome.words);
        } else {
          verdict.dataset.held = String(outcome.held);
          verdict.append(el("b", outcome.held ? `${outcome.who} refused` : `${outcome.who} accepted it`), el("q", outcome.words));
        }
      });
      card.append(el("h3", attack.title), el("p", attack.text), button, verdict);
      return card;
    }));
  }

  ready() {
    const refusal = this.desk.requireReady();
    return refusal ? { held: null, who: "", words: "Open the sample case and allow this page to contact the organisations first." } : null;
  }

  firstHolder() {
    return this.desk.holders[0];
  }

  async ask(id, token) {
    const answer = await this.desk.wouldAccept(id, token);
    this.desk.note({ site: id, kind: "read", action: "Cheat lab: asked whether it would accept a notice", sent: ["case reference", "a notice"], got: answer.reason, failed: false });
    return { held: !answer.wouldAccept, who: this.sites[id].name, words: answer.reason };
  }

  async forge(asStranger) {
    const stop = this.ready();
    if (stop) {
      return stop;
    }
    const source = this.sites[this.desk.sourceId];
    const target = this.firstHolder();
    let keyName = "our-own-key";
    if (!asStranger) {
      const published = await (await fetch(`${source.origin}/.well-known/correction-notice-keys.json`)).json();
      keyName = published.keys[0]?.kid || keyName;
    }
    const { privateJwk } = await generateKeyPair(keyName);
    const { token } = await issueNotice({
      privateJwk,
      issuer: asStranger ? location.origin : source.origin,
      audience: this.sites[target].origin,
      reference: this.desk.reference,
    });
    return this.ask(target, token);
  }

  heldNotice() {
    const now = Date.now();
    const id = this.desk.holders.find(holder => this.desk.notices[holder]?.expiresAt > now);
    if (id) {
      return { id, token: this.desk.notices[id].token };
    }
    // A notice that was already handed over is still a genuine, signed notice to attack.
    const spent = Object.keys(this.desk.spent)[0];
    return spent ? { id: spent, token: this.desk.spent[spent] } : null;
  }

  needNotice() {
    return { held: null, who: "", words: "This needs a genuine notice. Work through your case above until one organisation has accepted its notice, then come back." };
  }

  async extend() {
    const stop = this.ready();
    if (stop) {
      return stop;
    }
    const held = this.heldNotice();
    if (!held) {
      return this.needNotice();
    }
    const [header, payload, signature] = held.token.split(".");
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    claims.exp += 24 * 60 * 60;
    return this.ask(held.id, `${header}.${toBase64Url(JSON.stringify(claims))}.${signature}`);
  }

  async redirect() {
    const stop = this.ready();
    if (stop) {
      return stop;
    }
    const held = this.heldNotice();
    if (!held) {
      return this.needNotice();
    }
    const other = this.desk.holders.find(id => id !== held.id);
    return this.ask(other, held.token);
  }

  async replay() {
    const stop = this.ready();
    if (stop) {
      return stop;
    }
    const id = Object.keys(this.desk.spent)[0];
    if (!id) {
      return { held: null, who: "", words: "This needs a notice that was already accepted. Hand one over in your case above, then come back." };
    }
    return this.ask(id, this.desk.spent[id]);
  }

  async revive() {
    const stop = this.ready();
    if (stop) {
      return stop;
    }
    const source = this.desk.sourceId;
    const reference = CaseDesk.newReference(true);
    const record = await this.desk.links[source].read("get_record_status", {}, { case_reference: reference });
    this.desk.note({ site: source, kind: "read", action: "Cheat lab: read a certified death", sent: ["a second sandbox case reference"], got: record.statusText });
    return { held: !record.canIssueNotice, who: this.sites[source].name, words: record.cannotIssueReason || record.statusText };
  }
}
