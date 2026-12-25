# correction-notice

A small, signed way for a site to say: **"something I told you before was wrong."**

Sites pass facts to each other all the time: a death, a default, a recall, a ban. When
the fact is wrong, the source fixes its own record and every copy stays wrong. A
correction notice lets the source tell one named receiver, about one named record, that
the entry was made in error, in a form the receiver can check without phoning anybody.

One file, no dependencies, Web Crypto only. It runs in a browser, in Node 22 and in a
Cloudflare Worker.

```js
import { issueNotice, verifyNotice, fetchIssuerKeys } from "./correction-notice.js";

// The office that made the error signs a notice for one receiver and one record.
const { token } = await issueNotice({
  privateJwk,                               // P-256 private key with a kid
  issuer: "https://records.example",
  audience: "https://bank.example",
  reference: "AOP-7K2M9QXW4T",
});

// The receiver checks it against the issuer's published keys.
const verdict = await verifyNotice(token, {
  audience: "https://bank.example",          // the receiver's own origin
  trustedIssuers: ["https://records.example"], // only the site that reported this record
  reference: "AOP-7K2M9QXW4T",
  keysOf: fetchIssuerKeys,
  isUsed: async jti => seen.has(jti),
  isRevoked: async (issuer, jti) => askIssuer(issuer, jti),
});
// { ok: true, claims } or { ok: false, code: "wrong_audience", reason: "…" }
```

## What a notice is

A compact JWS (three base64url parts) signed with ES256 on P-256.

Header:

| Field | Value |
| --- | --- |
| `alg` | `ES256` |
| `typ` | `correction-notice+jwt` |
| `kid` | The id of the issuer's key |

Claims:

| Claim | Meaning |
| --- | --- |
| `iss` | The issuer's origin: the site that made the entry |
| `aud` | The one origin that may accept this notice |
| `rec` | SHA-256 of the issuer's origin and the record's reference, so the notice names a record without carrying its reference |
| `corrects` | What kind of record is corrected, by default `death_record` |
| `finding` | What the issuer found, by default `entered_in_error` |
| `effect` | Always `remove_flag_for_review`: a notice starts a review, it never restores anything by itself |
| `iat`, `exp` | Issued and expiry times in seconds. A notice lasts at most 900 seconds |
| `jti` | A random id, used once |

The issuer publishes its public keys as `{ "keys": [ …JWK ] }` at
`/.well-known/correction-notice-keys.json`.

## What a receiver must check

`verifyNotice` does all of these, in this order, and stops at the first that fails:

1. The token has the three parts, the right `typ` and `alg`, and every claim.
2. The issuer is one of `trustedIssuers`: the receiver decides who may correct a record,
   and it should only ever be the site that reported it.
3. The signature matches a key the issuer publishes under that `kid`.
4. `aud` is the receiver's own origin.
5. `rec` matches the record the receiver is being asked to change.
6. `finding` is `entered_in_error`, `corrects` is the kind of record the receiver expects
   (`death_record` unless it says otherwise), and `effect` is `remove_flag_for_review`.
7. The notice is not dated in the future, has not expired, and was not issued to last
   longer than 900 seconds.
8. The receiver has not used this `jti` before (`isUsed`).
9. The issuer has not withdrawn it (`isRevoked`).

Each refusal has a code and a sentence a person can read. They are listed in `REFUSALS`.

## What the package does not do

- It does not store used ids. `isUsed` only reads. The receiver must record the id in one
  atomic write when it accepts the notice, so that two requests arriving together cannot
  both win. The sample receivers in this repository do this in
  `institution/server/core.js` (`claim`).
- It does not decide what a notice unlocks. In Alive on Paper a notice only starts a
  review, and the receiver still runs its own identity check.
- It does not replace the receiver's own rules. A receiver may still refuse a genuine
  notice, for example until another record is corrected first.

## Functions

| Function | Use |
| --- | --- |
| `generateKeyPair(keyId)` | Make a P-256 key pair as JWKs |
| `publicJwkOf(privateJwk)` | The public half, safe to publish |
| `issueNotice(options)` | Sign a notice |
| `readNotice(token)` | Read a notice without checking it. For display only |
| `verifyNotice(token, options)` | Check a notice. Returns a verdict, never throws for a bad notice |
| `fetchIssuerKeys(issuer, fetcher)` | Read the issuer's published keys |
| `recordHash(issuer, reference)` | The `rec` value for a record |

## Tests

```
node --test packages/correction-notice
```

The 18 tests forge, re-address, extend, replay, withdraw and re-sign notices and check
that each one is refused with the right code.

## Licence

Apache 2.0.
