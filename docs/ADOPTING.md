# How a real office could adopt the correction notice

No real office accepts a signed notice from a website today. This page says what one
would have to do, in the smallest steps, and what it would not have to change.

## The idea in one paragraph

An office that makes an entry by mistake corrects its own record, as it does now. Then it
signs a short notice that says "our entry about this record was made in error", written
for one named receiver. The receiver checks the signature against a key the office
publishes, checks the notice is for it and for that record, and starts its own review.
Nobody phones anybody, and the person stops carrying paper letters between counters.

## What the office that made the error does

1. **Make a key pair** with `generateKeyPair("office-2027-01")` and keep the private half
   in the office's secret store.
2. **Publish the public half** at `/.well-known/correction-notice-keys.json` as
   `{ "keys": [ … ] }`. Old keys stay listed until every notice signed with them has
   expired, which is at most fifteen minutes.
3. **Issue a notice only after its own correction is done**, with its own identity check,
   by its own staff or its own system. The notice is a statement about the office's own
   record. It is never a statement about the person.
4. **Answer one question** at `/api/notice/status?jti=…`: has this notice been withdrawn?

The sample office in this repository does these four things in
`institution/server/core.js` (`issue`, `revoke`, and the `/api/notice/status` route).

## What a receiver does

1. **Decide whose notices it will read.** For each record, that is the one office where
   the wrong entry started. In the sample, every organisation reads only the records
   office's notices, however many hands the death report passed through on the way.
2. **Check the notice** with `verifyNotice`. The checks are listed in
   `packages/correction-notice/README.md`.
3. **Record the notice's id in one atomic write** before acting, so the same notice
   cannot be used twice by two requests that arrive together.
4. **Run its own review.** The notice removes a flag for review. It does not pay a
   pension, open an account or restore a credit file. The receiver's own identity check
   and its own rules still apply.

## What does not change

- The office keeps its own identity check. The notice is issued after it, never in place
  of it.
- The receiver keeps its own rules and its own review period.
- No shared database, no central registry, no account for the person. Each site publishes
  a key and checks a signature.
- A stolen notice is of little use: it names one receiver and one record, lasts minutes,
  works once, and starts a review that still asks who you are.

## What the sample does not prove

The six sites here are made-up organisations run by one team. They show that the format
holds against the attacks in the cheat lab and that the order of work matters. They do
not show that any real office would agree to publish a key. That takes a pilot between
one source of records and one receiver, and a legal basis for the receiver to act on a
signed statement in place of a paper letter.

## Try it as an organisation

The `institution/` template builds a complete agentic site for one organisation from one
entry in `sites.config.json`:

```
npm run build      # builds every organisation in the config
npm run serve      # serves them on their own local origins
```

Add an entry, give it a `kind` (`source` issues notices, `holder` receives them), say
which site it learned the record from (`learnedFrom`) and what it requires before it
accepts a notice (`requires`), and build again.
