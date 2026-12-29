// WebMCP: offers this page's own actions to an AI agent in the visitor's browser. They are
// the same actions, from the same list, that the assistant on this page uses, so an outside
// agent can do no more than the assistant can.
// The API is a proposal and few browsers have it. Where it is missing, nothing happens.

/** What a person's browser agent must never receive: the case reference and the notices. */
export function withoutPrivate(result) {
  if (!result || typeof result !== "object") {
    return result;
  }
  const { sly_data: _private, ...open } = result;
  return open;
}

/** Read the site's action list the way the runtime does. */
export function collectActions(registerActions) {
  const found = [];
  registerActions({ register: action => found.push(action) });
  return found;
}

/**
 * Offer the actions to the browser's agent.
 *
 * :param registerActions: The page's site-actions.js export.
 * :param confirm: Asks the visitor in this page's own dialog before an irreversible action.
 *   Resolves true for yes. Throws with the site's reason when the action makes no sense now.
 * :param context: The browser's model context, or undefined where it does not exist.
 * :param signal: Takes the tools back when it aborts.
 * :return: The names offered.
 */
export async function offerTools({ registerActions, confirm, context = globalThis.document?.modelContext, signal }) {
  if (typeof context?.registerTool !== "function") {
    return [];
  }
  const offered = [];
  for (const action of collectActions(registerActions)) {
    try {
      await context.registerTool({
        name: action.name,
        title: action.name.replaceAll("_", " ").replace(/^./, letter => letter.toUpperCase()),
        description: action.description,
        inputSchema: action.inputSchema,
        annotations: { readOnlyHint: action.effect === "read", consequentialHint: action.effect === "irreversible", untrustedContentHint: false },
        execute: async (input, options = {}) => {
          options.signal?.throwIfAborted?.();
          if (action.effect === "irreversible" && !(await confirm(action.name, input || {}))) {
            return { ok: false, reason: "The visitor said no, so nothing changed." };
          }
          return withoutPrivate(await action.execute(input || {}));
        },
      }, signal ? { signal } : {});
      offered.push(action.name);
    } catch (error) {
      // One refused tool must not take the others, or the page, with it.
      console.warn(`WebMCP did not take ${action.name}`, error);
    }
  }
  return offered;
}
