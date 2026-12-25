// Signed correction notices.
//
// A correction notice is how one site tells another that a record it reported earlier
// was wrong. It is a compact JWS (ES256) with a small, fixed set of claims. It runs
// unchanged in browsers, Node 22 and Cloudflare Workers: it needs only Web Crypto.
//
// Three rules make it safe to accept:
// - Only the site that reported the record may correct it. The receiver names the
//   issuers it trusts for each record, and nothing else is accepted.
// - A notice names one record and one receiver, and expires within minutes.
// - A notice works once. The receiver remembers its id and refuses it a second time.
//
// A notice proves who said the record was wrong. It does not prove who is holding it.
// The receiver still runs its own identity check before it changes anything.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** The media type in the notice's header. */
export const NOTICE_TYPE = "correction-notice+jwt";

/** Where an issuer publishes its public keys, next to its home page. */
export const KEYS_PATH = "/.well-known/correction-notice-keys.json";

/** The longest life a notice may have, in seconds. */
export const MAX_LIFETIME_SECONDS = 900;

/** Every reason a notice can be refused, with the words shown to a person. */
export const REFUSALS = {
  malformed: "This is not a correction notice.",
  wrong_type: "This token is not a correction notice.",
  wrong_algorithm: "This notice is signed in a way we do not accept.",
  untrusted_issuer: "This notice comes from a site that did not report this record, so it cannot correct it.",
  unknown_key: "The issuer has not published the key this notice was signed with.",
  bad_signature: "The signature does not match. The notice was changed or forged.",
  wrong_audience: "This notice was written for a different organisation.",
  wrong_record: "This notice is about a different record.",
  not_yet_valid: "This notice is dated in the future.",
  expired: "This notice has expired. Ask the issuer for a new one.",
  too_long_lived: "This notice is valid for too long to be trusted.",
  already_used: "This notice was already used once.",
  revoked: "The issuer has withdrawn this notice.",
  wrong_finding: "This notice does not say the record was entered in error.",
  wrong_kind: "This notice corrects a different kind of record.",
  wrong_effect: "This notice asks for something other than a review.",
};

/**
 * Encode bytes or text as base64url without padding.
 *
 * @param {Uint8Array|string} input The bytes, or text to encode as UTF-8.
 * @returns {string} The base64url text.
 */
export function toBase64Url(input) {
  const bytes = typeof input === "string" ? encoder.encode(input) : input;
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/**
 * Decode base64url text to bytes.
 *
 * @param {string} text The base64url text.
 * @returns {Uint8Array} The bytes.
 */
export function fromBase64Url(text) {
  if (typeof text !== "string" || !/^[A-Za-z0-9_-]*$/.test(text)) {
    throw new Error("Not base64url.");
  }
  const padded = text.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/**
 * Hash a record reference, so a notice can name a record without showing its reference.
 *
 * @param {string} issuer The issuer's origin, which scopes the hash to that issuer.
 * @param {string} reference The record's reference at the issuer.
 * @returns {Promise<string>} The SHA-256 hash as base64url.
 */
export async function recordHash(issuer, reference) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`${issuer}\n${reference}`));
  return toBase64Url(new Uint8Array(digest));
}

/**
 * Make a signing key pair for an issuer.
 *
 * @param {string} keyId A short name for the key, shown in each notice's header.
 * @returns {Promise<{privateJwk: object, publicJwk: object}>} Both halves as JWK.
 */
export async function generateKeyPair(keyId) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  privateJwk.kid = keyId;
  publicJwk.kid = keyId;
  publicJwk.use = "sig";
  publicJwk.alg = "ES256";
  return { privateJwk, publicJwk };
}

/**
 * Take the public half out of a private JWK, for the issuer's published key list.
 *
 * @param {object} privateJwk The private key.
 * @returns {object} The public key as JWK.
 */
export function publicJwkOf(privateJwk) {
  return { kty: privateJwk.kty, crv: privateJwk.crv, x: privateJwk.x, y: privateJwk.y, kid: privateJwk.kid, use: "sig", alg: "ES256" };
}

/**
 * Issue a correction notice.
 *
 * @param {object} options What the notice says.
 * @param {object} options.privateJwk The issuer's private key.
 * @param {string} options.issuer The issuer's origin, such as https://records.example.
 * @param {string} options.audience The one origin that may accept this notice.
 * @param {string} options.reference The record's reference at the issuer.
 * @param {string} [options.corrects] What kind of record is corrected.
 * @param {string} [options.finding] What the issuer found.
 * @param {number} [options.lifetimeSeconds] How long the notice lasts.
 * @param {number} [options.now] The time now, in milliseconds.
 * @returns {Promise<{token: string, claims: object}>} The signed notice and its claims.
 */
export async function issueNotice(options) {
  const { privateJwk, issuer, audience, reference } = options;
  const lifetime = options.lifetimeSeconds ?? 600;
  if (!privateJwk?.kid) {
    throw new Error("The signing key needs a kid.");
  }
  if (lifetime <= 0 || lifetime > MAX_LIFETIME_SECONDS) {
    throw new Error(`A notice may last at most ${MAX_LIFETIME_SECONDS} seconds.`);
  }
  const issuedAt = Math.floor((options.now ?? Date.now()) / 1000);
  const claims = {
    iss: originOf(issuer),
    aud: originOf(audience),
    rec: await recordHash(originOf(issuer), reference),
    corrects: options.corrects ?? "death_record",
    finding: options.finding ?? "entered_in_error",
    effect: "remove_flag_for_review",
    iat: issuedAt,
    exp: issuedAt + lifetime,
    jti: toBase64Url(crypto.getRandomValues(new Uint8Array(16))),
  };
  const header = { alg: "ES256", typ: NOTICE_TYPE, kid: privateJwk.kid };
  const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(claims))}`;
  const key = await crypto.subtle.importKey("jwk", stripJwk(privateJwk, true), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(signingInput));
  return { token: `${signingInput}.${toBase64Url(new Uint8Array(signature))}`, claims };
}

/**
 * Read a notice without checking it. Use it to show a notice, never to trust one.
 *
 * @param {string} token The notice.
 * @returns {{header: object, claims: object}|null} Its parts, or null when it is not a notice.
 */
export function readNotice(token) {
  try {
    const parts = String(token).split(".");
    if (parts.length !== 3) {
      return null;
    }
    const header = JSON.parse(decoder.decode(fromBase64Url(parts[0])));
    const claims = JSON.parse(decoder.decode(fromBase64Url(parts[1])));
    if (!isPlain(header) || !isPlain(claims)) {
      return null;
    }
    return { header, claims };
  } catch {
    return null;
  }
}

/**
 * Check a notice. Nothing is changed and nothing is remembered here: the caller marks
 * the notice as used only after its own identity check passes.
 *
 * @param {string} token The notice.
 * @param {object} options What the receiver expects.
 * @param {string} options.audience The receiver's own origin.
 * @param {string[]} options.trustedIssuers The origins that reported this record.
 * @param {string} options.reference The record's reference at the issuer.
 * @param {(issuer: string) => Promise<object[]>} options.keysOf Returns the issuer's published keys.
 * @param {string} [options.corrects] The kind of record the receiver expects, by default "death_record".
 * @param {(jti: string) => Promise<boolean>} [options.isUsed] Tells whether this receiver used the notice before.
 * @param {(issuer: string, jti: string) => Promise<boolean>} [options.isRevoked] Asks the issuer whether it withdrew the notice.
 * @param {number} [options.now] The time now, in milliseconds.
 * @param {number} [options.clockSkewSeconds] How far apart two clocks may be.
 * @returns {Promise<{ok: true, claims: object}|{ok: false, code: string, reason: string}>} The verdict.
 */
export async function verifyNotice(token, options) {
  const parsed = readNotice(token);
  if (!parsed) {
    return refuse("malformed");
  }
  const { header, claims } = parsed;
  if (header.typ !== NOTICE_TYPE) {
    return refuse("wrong_type");
  }
  if (header.alg !== "ES256") {
    return refuse("wrong_algorithm");
  }
  for (const name of ["iss", "aud", "rec", "jti", "corrects", "finding"]) {
    if (typeof claims[name] !== "string" || !claims[name]) {
      return refuse("malformed");
    }
  }
  if (!Number.isInteger(claims.iat) || !Number.isInteger(claims.exp)) {
    return refuse("malformed");
  }
  // The issuer check comes before any network call, so a forged notice cannot make
  // this site fetch keys from an address the forger chose.
  const trusted = options.trustedIssuers.map(originOf);
  if (!trusted.includes(claims.iss)) {
    return refuse("untrusted_issuer");
  }
  let keys;
  try {
    keys = await options.keysOf(claims.iss);
  } catch {
    return refuse("unknown_key");
  }
  const named = typeof header.kid === "string" && header.kid !== "";
  const jwk = named && Array.isArray(keys) ? keys.find(candidate => candidate?.kid === header.kid) : null;
  if (!jwk || jwk.kty !== "EC" || jwk.crv !== "P-256") {
    return refuse("unknown_key");
  }
  const parts = token.split(".");
  let valid = false;
  try {
    const key = await crypto.subtle.importKey("jwk", stripJwk(jwk, false), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, fromBase64Url(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`));
  } catch {
    valid = false;
  }
  if (!valid) {
    return refuse("bad_signature");
  }
  if (claims.aud !== originOf(options.audience)) {
    return refuse("wrong_audience");
  }
  if (claims.rec !== await recordHash(claims.iss, options.reference)) {
    return refuse("wrong_record");
  }
  if (claims.finding !== "entered_in_error") {
    return refuse("wrong_finding");
  }
  if (claims.corrects !== (options.corrects ?? "death_record")) {
    return refuse("wrong_kind");
  }
  // A notice can only ever ask for a review. Anything else is not a correction notice.
  if (claims.effect !== "remove_flag_for_review") {
    return refuse("wrong_effect");
  }
  const now = Math.floor((options.now ?? Date.now()) / 1000);
  const skew = options.clockSkewSeconds ?? 60;
  if (claims.iat > now + skew) {
    return refuse("not_yet_valid");
  }
  if (claims.exp - claims.iat > MAX_LIFETIME_SECONDS) {
    return refuse("too_long_lived");
  }
  if (claims.exp <= now - skew) {
    return refuse("expired");
  }
  if (options.isUsed && await options.isUsed(claims.jti)) {
    return refuse("already_used");
  }
  if (options.isRevoked && await options.isRevoked(claims.iss, claims.jti)) {
    return refuse("revoked");
  }
  return { ok: true, claims };
}

/**
 * Fetch an issuer's published keys from its well-known address.
 *
 * @param {string} issuer The issuer's origin.
 * @param {typeof fetch} [fetcher] The fetch function to use.
 * @returns {Promise<object[]>} The issuer's public keys.
 */
export async function fetchIssuerKeys(issuer, fetcher = fetch) {
  const response = await fetcher(`${originOf(issuer)}${KEYS_PATH}`, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`The issuer's key list answered ${response.status}.`);
  }
  const body = await response.json();
  if (!Array.isArray(body?.keys)) {
    throw new Error("The issuer's key list has no keys.");
  }
  return body.keys;
}

function refuse(code) {
  return { ok: false, code, reason: REFUSALS[code] };
}

function originOf(address) {
  return new URL(address).origin;
}

function isPlain(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stripJwk(jwk, withPrivate) {
  const clean = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y };
  if (withPrivate) {
    clean.d = jwk.d;
  }
  return clean;
}
