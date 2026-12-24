// This organisation's own confirmation window. Another site's assistant can ask for a
// change, and this window opens on this organisation's origin. The visitor reads what is
// asked, types their details here and confirms. The details go only to this
// organisation's server. The calling site gets a reference and a summary, nothing else.
import { DESK, HOLDERS, SAMPLE_ANSWERS, SITE } from "../site-data.js";

const NOTICE_KEY = `notice_${SITE.id}`;

const DOCUMENTS = [
  ["passport", "Passport"],
  ["driving_licence", "Driving licence"],
  ["birth_certificate", "Birth certificate"],
];

export class WriteWindow {
  static CALLERS = [DESK.origin];

  static KINDS = {
    present_correction_notice: {
      description: `Hand ${SITE.name} the visitor's correction notice so it can remove the deceased marker for review. A window opens on ${SITE.name}'s own site, where the visitor passes its identity check, so never ask the visitor for their details. It returns only once the visitor has confirmed or cancelled there. With ok true the notice was accepted and a review started: the record is under review, not yet living. Returns the reference and a summary, or ok false with the site's reason, such as an expired notice or another organisation that must be corrected first. The notice travels as private context. Call it only when the visitor asks to correct this organisation.`,
      properties: {},
      required: [],
      reads: ["case_reference", NOTICE_KEY],
      writes: [],
      title: "Correct a death recorded by mistake",
      ask: `asks us to accept a correction notice from the office that registered the death and to remove the deceased marker from ${SITE.what}.`,
      effect: `If the notice is genuine and you pass our check, we start our own review. Nothing is restored until that review ends, in about ${SITE.reviewSeconds} seconds in this sample.`,
      confirm: "Present the notice",
      identity: true,
      declaration: SITE.requires.includes("declaration"),
    },
    correct_register_entry: {
      description: `Correct the register entry at ${SITE.name}, the office that registered the death by mistake. This stands in for a visit in person: a window opens on the office's own site, where the visitor shows one original document and passes the identity check, so never ask the visitor for their details. It returns only once the visitor has confirmed or cancelled there. With ok true the entry is corrected and the office can issue correction notices. The office refuses when the death was certified by a physician. Call it only when the visitor asks to correct the register.`,
      properties: {},
      required: [],
      reads: ["case_reference"],
      writes: [],
      title: "Correct the register entry",
      ask: "asks the registrar to compare your original document with the register and correct an entry made by mistake.",
      effect: "In real life this is a visit in person. This sample stands in for the visit. After the correction, we can issue correction notices for the organisations that copied the error.",
      confirm: "Show the document to the registrar",
      identity: true,
      document: true,
    },
    issue_correction_notices: {
      description: `Ask ${SITE.name} to sign one correction notice for each organisation listed in audiences. Each notice names one organisation and one record, lasts 15 minutes and works once. A window opens on the office's own site, where the visitor passes the identity check, so never ask the visitor for their details. It returns only once the visitor has confirmed or cancelled there. The notices come back as private context that no model sees. Returns which organisations got a notice and when the notices expire. The office refuses before the register entry is corrected. Call it only when the visitor asks for notices.`,
      properties: {
        audiences: {
          type: "array",
          minItems: 1,
          maxItems: HOLDERS.length,
          items: { type: "string", enum: HOLDERS.map(holder => holder.id) },
          description: `The organisations to issue a notice for. ${HOLDERS.map(holder => `${holder.id}: ${holder.name}`).join("; ")}.`,
        },
      },
      required: ["audiences"],
      reads: ["case_reference"],
      writes: HOLDERS.map(holder => `notice_${holder.id}`),
      title: "Issue correction notices",
      ask: "asks us to sign a correction notice for each organisation below.",
      effect: "Each notice names one organisation, lasts 15 minutes and works once. A notice removes a deceased marker for review. It never releases money or cover by itself.",
      confirm: "Sign the notices",
      identity: true,
    },
  };

  static definition(name) {
    const kind = WriteWindow.KINDS[name];
    return {
      name,
      description: kind.description,
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: WriteWindow.CALLERS,
      confirmsInWindow: true,
      inputSchema: { type: "object", additionalProperties: false, required: kind.required, properties: kind.properties },
      slyData: { reads: kind.reads, writes: kind.writes },
      execute: WriteWindow.start.bind(null, name),
    };
  }

  static start(name, args, context) {
    const reference = context?.slyData?.case_reference;
    if (!reference) {
      return { ok: false, reason: "No case reference was sent. Open a case on Alive on Paper first." };
    }
    const kind = WriteWindow.KINDS[name];
    const notice = context?.slyData?.[NOTICE_KEY];
    if (name === "present_correction_notice" && !notice) {
      return { ok: false, reason: `The visitor holds no correction notice for ${SITE.name}. Ask the office that registered the death to issue one first.` };
    }
    const audiences = [...new Set(args.audiences || [])];
    const state = { name, kind, reference, notice, audiences, caller: WriteWindow.hostOf(context?.callerOrigin), done: false, messages: {} };
    return new Promise(WriteWindow.show.bind(null, state));
  }

  static show(state, resolve) {
    state.resolve = resolve;
    document.title = `${state.kind.title} | ${SITE.name}`;
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = new URL("./window.css", import.meta.url).href;
    document.head.append(style);
    document.documentElement.style.setProperty("--accent", SITE.accent);
    const main = WriteWindow.element("main", "", "window");
    const sample = WriteWindow.element("p", "Sample organisation. Made up for a demonstration. It holds no real records.", "sample");
    const brand = WriteWindow.element("p", SITE.name, "brand");
    const heading = WriteWindow.element("h1", state.kind.title);
    const ask = WriteWindow.element("p", `${state.caller} ${state.kind.ask}`, "ask");
    const effect = WriteWindow.element("p", state.kind.effect);
    const form = document.createElement("form");
    form.noValidate = true;
    state.form = form;
    const facts = WriteWindow.element("dl", "", "facts");
    WriteWindow.fact(facts, "Case", state.reference);
    if (state.audiences.length) {
      WriteWindow.fact(facts, "Notices for", state.audiences.map(id => HOLDERS.find(holder => holder.id === id)?.name || id).join(", "));
    }
    if (state.notice) {
      WriteWindow.fact(facts, "Notice", `Signed token ending ${state.notice.slice(-8)}`);
    }
    form.append(facts);
    if (state.kind.document) {
      const wrap = WriteWindow.element("div", "", "field");
      const label = WriteWindow.element("label", "Original document you are showing");
      label.htmlFor = "write-document";
      const select = document.createElement("select");
      select.id = "write-document";
      select.name = "document";
      for (const [value, text] of DOCUMENTS) {
        select.append(new Option(text, value));
      }
      state.messages.document = WriteWindow.message("document");
      wrap.append(label, select, state.messages.document);
      form.append(wrap);
    }
    const legend = WriteWindow.element("p", "Our own identity check. These details stay with us. The site that sent you here never sees them.", "legend");
    form.append(legend);
    for (const field of SITE.identity) {
      form.append(WriteWindow.field(state, field));
    }
    if (state.kind.declaration) {
      const wrap = WriteWindow.element("div", "", "field check");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.id = "write-declaration";
      box.name = "declaration";
      const label = WriteWindow.element("label", "I declare that I am the member named on this record and that I am alive.");
      label.htmlFor = box.id;
      state.messages.declaration = WriteWindow.message("declaration");
      wrap.append(box, label, state.messages.declaration);
      form.append(wrap);
    }
    state.messages.request = WriteWindow.message("request");
    state.messages.request.classList.add("request-error");
    const fill = WriteWindow.element("button", "Fill in the sample person's details", "ghost");
    fill.type = "button";
    fill.addEventListener("click", WriteWindow.fill.bind(null, state));
    const confirm = WriteWindow.element("button", state.kind.confirm, "primary");
    confirm.type = "submit";
    state.confirm = confirm;
    const cancel = WriteWindow.element("button", "Cancel, change nothing", "ghost");
    cancel.type = "button";
    cancel.addEventListener("click", WriteWindow.cancel.bind(null, state, main));
    const buttons = WriteWindow.element("div", "", "buttons");
    buttons.append(confirm, cancel);
    form.append(state.messages.request, fill, buttons);
    form.addEventListener("submit", WriteWindow.submit.bind(null, state, main));
    main.append(sample, brand, heading, ask, effect, form);
    document.body.replaceChildren(main);
    heading.tabIndex = -1;
    heading.focus();
    // Closing the window is a cancel: the pagehide handler answers before the page goes.
    window.addEventListener("pagehide", WriteWindow.cancel.bind(null, state, main), { once: true });
  }

  static fact(list, label, value) {
    list.append(WriteWindow.element("dt", label), WriteWindow.element("dd", value));
  }

  static field(state, field) {
    const id = `write-${field.name}`;
    const wrap = WriteWindow.element("div", "", "field");
    const label = WriteWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    input.type = field.type;
    input.autocomplete = "off";
    if (field.maxLength) {
      input.maxLength = field.maxLength;
    }
    input.required = true;
    state.messages[field.name] = WriteWindow.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  static fill(state) {
    for (const [name, value] of Object.entries(SAMPLE_ANSWERS)) {
      if (state.form.elements[name]) {
        state.form.elements[name].value = value;
      }
    }
    if (state.form.elements.declaration) {
      state.form.elements.declaration.checked = true;
    }
  }

  static async api(path, body) {
    const response = await fetch(new URL(path, import.meta.url).href, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.json();
  }

  static async submit(state, main, event) {
    event.preventDefault();
    if (state.done || state.busy) {
      return;
    }
    const identity = {};
    for (const field of SITE.identity) {
      identity[field.name] = state.form.elements[field.name].value;
    }
    state.busy = true;
    state.confirm.disabled = true;
    let result;
    try {
      result = await WriteWindow.send(state, identity);
    } catch {
      result = { ok: false, reason: "We could not reach our server. Nothing was changed. Try again.", field: "request" };
    }
    state.busy = false;
    state.confirm.disabled = false;
    if (!result.ok) {
      WriteWindow.showError(state, result);
      // A refusal the visitor cannot fix here goes back to the calling site at once.
      if (["notice", "order", "case"].includes(result.field)) {
        state.done = true;
        main.replaceChildren(WriteWindow.closing("We could not do this", result.reason, state.caller));
        state.resolve({ ok: false, reason: result.reason, field: result.field });
      }
      return;
    }
    state.done = true;
    main.replaceChildren(WriteWindow.closing("Done", result.summary, state.caller));
    state.resolve(result);
  }

  static async send(state, identity) {
    if (state.name === "correct_register_entry") {
      const record = await WriteWindow.api("/api/desk/visit", { case: state.reference, document: state.form.elements.document.value, identity });
      return record.ok
        ? { ok: true, status: record.status, reference: record.reference, summary: `${SITE.name} corrected the register entry. It can now issue correction notices.` }
        : record;
    }
    if (state.name === "issue_correction_notices") {
      const notices = {};
      const issued = [];
      let expiresAt = null;
      for (const audience of state.audiences) {
        const one = await WriteWindow.api("/api/notice/issue", { case: state.reference, audience, identity });
        if (!one.ok) {
          return one;
        }
        notices[`notice_${audience}`] = one.notice;
        issued.push(one.audienceName);
        expiresAt = one.expiresAt;
      }
      return {
        ok: true,
        issuedFor: issued,
        expiresAt: new Date(expiresAt).toISOString(),
        summary: `${SITE.name} signed a correction notice for ${issued.join(", ")}. Each lasts 15 minutes and works once.`,
        sly_data: notices,
      };
    }
    return WriteWindow.api("/api/notice/present", {
      case: state.reference,
      notice: state.notice,
      identity,
      declaration: state.form.elements.declaration ? state.form.elements.declaration.checked : undefined,
    });
  }

  static showError(state, result) {
    const target = state.messages[result.field] ? result.field : "request";
    for (const [name, line] of Object.entries(state.messages)) {
      line.textContent = name === target ? result.reason : "";
      line.hidden = name !== target;
      const input = state.form.elements[name];
      if (input?.setAttribute) {
        input.setAttribute("aria-invalid", name === target ? "true" : "false");
      }
    }
    state.form.elements[target]?.focus?.();
  }

  static closing(title, text, caller) {
    const box = WriteWindow.element("section", "", "closing");
    box.append(
      WriteWindow.element("h1", title),
      WriteWindow.element("p", text),
      WriteWindow.element("p", `This window closes now. ${caller} shows the result too.`, "muted"),
    );
    return box;
  }

  static cancel(state, main) {
    if (state.done) {
      return;
    }
    state.done = true;
    main.replaceChildren(WriteWindow.closing("Cancelled", "Nothing was changed.", state.caller));
    state.resolve({ ok: false, reason: "The visitor cancelled in this site's window. Nothing was changed." });
  }

  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "Another site";
    }
  }

  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  static message(name) {
    const line = WriteWindow.element("p", "", "field-error");
    line.id = `write-${name}-error`;
    line.hidden = true;
    line.setAttribute("role", "alert");
    return line;
  }
}
