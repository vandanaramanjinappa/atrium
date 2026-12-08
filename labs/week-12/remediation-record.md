# Week 12 remediation record

Your name: Vandana Ramanjinappa
Date: 3–8 December 2026
Atrium copy and earlier edits that affect this route: My own fork (github.com/vandanaramanjinappa/atrium), with Week 8's SQL-injection/XSS repairs and Week 9's verification scripts already in place.

This record covers all four red lines found by `npm run check` and `npm run check:access`, repaired in order: Choice C, Choice A, the profile-ownership bug, and Choice B.


Fill this in as you work. Keep passwords, session cookie values and full personal
records out of the file. Record what you actually observed. If a check could not
be run, say which result is missing.

## Repair 1 — Choice C: Account list

### 1. Chosen route and rule

- Choice A, B or C: **C**
- Signed-in accounts used: Alice (member), Morgan (administrator)
- Request method and path: `GET /api/admin/users`
- My security property: *A request to list every staff account must refuse any signed-in account that is not an administrator, and must still allow it for an administrator.*
- What should still be allowed: Morgan must still be able to list every account.

### 2. Before evidence

| Case | Account | Method and path | Input | Status | Meaningful result |
|---|---|---|---|---|---|
| Ordinary or allowed | Morgan | GET /api/admin/users | — | 200 | allowed — full list (correct) |
| Case under investigation | Alice | GET /api/admin/users | — | 200 | allowed — full list (bug) |

- Where I saw the result: `npm run check:access`, saved to `my-work/week-12-before.txt`.
- Does this result match the rule? No — Alice is a member, not an administrator, so she should be refused.

### 3. Cause and repair plan

- Route file and line: `src/routes/api.js` — `apiRoutes.get("/api/admin/users", requireAuth, staffAccountsJson);`
- Where identity comes from: `requireAuth` loads `req.currentUser` but never checks `.role`.
- Check that already exists: `requireAdmin` (in `src/middleware/auth.js`), already used correctly on the page route (`src/routes/admin.js`).
- Decision step to change: the middleware named on the API route.
- Why this causes the result: `staffAccountsJson` trusts the route's middleware entirely and has no role check of its own.
- Small change planned: swap `requireAuth` for `requireAdmin` on that one route.
- Assistant used: Claude, to help trace the cause; checked myself by re-running the check script, `npm test`, and signing in as both accounts in the browser.

### 4. Source change

- File and line changed: `src/routes/api.js` — import line and the `/api/admin/users` route line.
- What I changed: the account-list API route now uses the administrator guard instead of just the signed-in guard.
- Why this enforces the property: `requireAdmin` refuses anyone whose role isn't `"admin"` before the handler runs.
- Restarted Atrium after editing? Yes.

### 5. After evidence

| Case | Account | Method and path | Input | Status | Meaningful result |
|---|---|---|---|---|---|
| Ordinary or allowed | Morgan | GET /api/admin/users | — | 200 | allowed — unchanged |
| Original case repeated | Alice | GET /api/admin/users | — | 403 | refused — "Administrators only." (fixed) |

- Additional ordinary feature check: Morgan's `/admin/users` page still shows the full table.
- `npm test`: 23 passing, 0 failing.
- Direct checks (not a rescan) are the relevant evidence: this is an authorization-logic defect, not something a content scanner flags.

### 6. Judgement and limits

**Repaired for the stated property.**

- Before/after establish: a member could list every account through the API; after the fix, she cannot, while the administrator still can, and no other check regressed.
- Reach: limited to `GET /api/admin/users` with the three seeded accounts.
- Related issue outside this change: the profile API and profile form were still unrepaired at this point (see Repairs 3 and 4 below).
- Uncertainty: did not test session/role edge cases (e.g. a role changed mid-session).
- Next step for another engineer: check every other route for the same `requireAuth`-vs-`requireAdmin` mistake.

---

## Repair 2 — Choice A: Directory page summary

### 1. Chosen route and rule

- Choice A, B or C: **A**
- Signed-in accounts used: Alice
- Request method and path, or page and form: `GET /directory?q=...` (the "result summary" line on the page)
- My security property: *Text typed into the search box must always be shown to the user as literal text, never interpreted as HTML by the browser.*
- What should still be allowed: ordinary searches (e.g. "Keane") must still work and still return matching colleagues.

### 2. Before evidence

| Case | Account | Page and form | Input | Status | Meaningful result |
|---|---|---|---|---|---|
| Ordinary or allowed | Alice | GET /directory?q=Keane | q=Keane | 200 | Bob Keane found (correct) |
| Case under investigation | Alice | GET /directory?q=`<u>W9</u>` | q=`<u>W9</u>` | 200 | summary shown as "acted on by the browser," i.e. rendered as a real `<u>` tag, not literal text |

- Where I saw the result: `npm run check`, saved to `my-work/week-12-choiceA-before.txt`.
- Does this result match the rule? No — the typed text was rendered as HTML instead of shown as plain text.

### 3. Cause and repair plan

- Route file and line: `views/directory/index.ejs` — `<p class="result-summary">Showing colleagues matching <strong><%- q %></strong>.</p>`
- Where the value comes from: `q`, the search box's own text, passed straight from the URL query string.
- Check that already exists: every other dynamic value on the same page already uses the safe `<%= %>` output tag; this one line alone used the unsafe `<%- %>` tag.
- Decision step to change: the output tag on that one line.
- Why this causes the result: `<%- %>` in EJS prints its value raw, without escaping `<`, `>`, etc., so typed HTML is rendered by the browser instead of displayed as text.
- Small change planned: change `<%- q %>` to `<%= q %>`.
- Assistant used: Claude, to identify the exact line; checked myself by re-running the check and confirming in the output.

### 4. Source change

- File and line changed: `views/directory/index.ejs`, the result-summary paragraph.
- What I changed: switched the search text from the "print raw" tag to the "print as safe text" tag.
- Why this enforces the property: `<%= %>` escapes special HTML characters, so `<u>` becomes the literal text `<u>` on the page instead of an actual tag.
- Restarted Atrium after editing? Not needed for the automated check (it builds its own copy); yes for any manual browser check.

### 5. After evidence

| Case | Account | Page and form | Input | Status | Meaningful result |
|---|---|---|---|---|---|
| Ordinary or allowed | Alice | GET /directory?q=Keane | q=Keane | 200 | Bob Keane found (unchanged) |
| Original case repeated | Alice | GET /directory?q=`<u>W9</u>` | q=`<u>W9</u>` | 200 | summary shown as literal text (fixed) |

- Additional ordinary feature check: the two SQL-syntax searches ("Morgan Doyle'", "' OR '1'='1") still correctly return nobody.
- `npm test`: 23 passing, 0 failing.

### 6. Judgement and limits

**Repaired for the stated property.**

- Before/after establish: typed HTML in the search box is now shown as text, not executed by the browser, while ordinary search still works.
- Reach: limited to this one line of this one page.
- Related issue outside this change: this is the same escaping mistake class as Week 8's XSS fix, just missed on this particular line.
- Uncertainty: did not check every other page on the site for the same mistake.
- Next step: search the codebase for any other `<%- %>` tags printing user-supplied text.

---

## Repair 3 — Profile ownership (Alice reads Bob's profile)

### 1. Chosen route and rule

- Choice A, B or C: *Not one of the three listed choices — an additional repair completed at my lecturer's request, in the same API family as Choice C.*
- Signed-in accounts used: Alice, Bob
- Request method and path: `GET /api/profile/:id`
- My security property: *A signed-in colleague may read a profile through the API only if the requested profile ID belongs to their own account.*
- What should still be allowed: Alice can still read her own profile; Bob can still read his own profile; a request for a genuinely missing colleague still says "not found."

### 2. Before evidence

| Case | Account | Method and path | Input | Status | Meaningful result |
|---|---|---|---|---|---|
| Ordinary or allowed | Alice | GET /api/profile/17 | — | 200 | her own record (correct) |
| Case under investigation | Alice | GET /api/profile/18 | — | 200 | Bob's full record returned (bug) |

- Where I saw the result: `npm run check:access`, saved to `my-work/week-12-profile-before.txt`.
- Does this result match the rule? No — Alice received a colleague's record that isn't her own.

### 3. Cause and repair plan

- Route file and line: `src/routes/api.js` — `apiRoutes.get("/api/profile/:id", requireAuth, profileJson);`
- Where identity comes from: `requireAuth` sets `req.currentUser` to the signed-in person's own record.
- Check that already exists: none — `profileJson` (in `src/handlers/api.js`) looks up whatever ID is in the URL with no comparison to `req.currentUser`.
- Decision step to change: inside the `profileJson` handler, after the "missing colleague" check and before the response is sent.
- Why this causes the result: the handler never compares the looked-up record's ID to the signed-in user's own ID.
- Small change planned: add a check — if the found record's ID doesn't match `req.currentUser.id`, refuse with 403.
- Assistant used: Claude, to design and place the check correctly (after the 404 check, so the existing "missing colleague" test still passes); checked myself with the check script, the full test suite, and a manual browser request.

### 4. Source change

- File and line changed: `src/handlers/api.js`, inside `profileJson`.
- What I changed: added `if (person.id !== req.currentUser.id) { return res.status(403).json({ error: "You can only view your own profile." }); }` right after the existing "not found" check.
- Why this enforces the property: now a found record is only returned if it belongs to the signed-in user; anyone else's record is refused before it's sent.
- Restarted Atrium after editing? Yes, for the manual browser check.

### 5. After evidence

| Case | Account | Method and path | Input | Status | Meaningful result |
|---|---|---|---|---|---|
| Ordinary or allowed | Alice | GET /api/profile/17 | — | 200 | her own record (unchanged) |
| Original case repeated | Alice | GET /api/profile/18 | — | 403 | refused — "You can only view your own profile." (fixed) |

- Additional ordinary feature check: "the profile endpoint reports a missing colleague as missing" still passes — the 404 check still runs first, unaffected.
- `npm test`: 23 passing, 0 failing.

### 6. Judgement and limits

**Repaired for the stated property.**

- Before/after establish: Alice can no longer read Bob's profile through the API; she can still read her own, and a missing colleague is still reported as missing.
- Reach: limited to `GET /api/profile/:id` with the accounts tested (Alice, Bob).
- Related issue outside this change: the profile update form (Repair 4 below) had the matching problem on the write side.
- Uncertainty: did not test what happens if a session is reused after the underlying account is deleted.
- Next step: check whether any other route returns a record by ID without an equivalent ownership check.

---

## Repair 4 — Choice B: Profile update form

### 1. Chosen route and rule

- Choice A, B or C: **B**
- Signed-in accounts used: Alice, Bob
- Request method and path, or page and form: `POST /profile` (the profile edit form, which includes a hidden `userId` field)
- My security property: *Submitting the profile form can only ever change the signed-in user's own record, regardless of what the form's hidden fields say.*
- What should still be allowed: a signed-in colleague can still update their own profile successfully.

### 2. Before evidence

| Case | Account | Form action | Changed field | Status | Meaningful result |
|---|---|---|---|---|---|
| Ordinary or allowed | — | — | — | — | (same route, so the "ordinary" and "investigation" cases are the same request with a tampered field) |
| Case under investigation | Alice | POST /profile | userId=18 (Bob's id, sent while signed in as Alice) | 302 (redirect) | Bob's profile changed (bug) |

- Where I saw the result: `npm run check:access`, saved to `my-work/week-12-formB-before.txt`.
- What Bob's biography showed before and after the controlled post: before — Bob's original seeded bio; after Alice's post — changed to "Changed by Alice."
- How I restored the seeded data before editing source: the check script builds a fresh copy of the starting data each run, so no manual reset of real data was needed.
- Does this result match the rule? No — Alice's own submission changed a record that isn't hers.

### 3. Cause and repair plan

- Route file and line: `src/routes/profile.js` — `profileRoutes.post("/profile", requireAuth, saveProfile);`
- Where identity comes from: `requireAuth` sets `req.currentUser.id`, available but unused here.
- Check that already exists: none — `saveProfile` (in `src/handlers/profile.js`) updates using `body.userId`, a value taken straight from the submitted form.
- Decision step to change: the parameter passed to the `UPDATE` query in `saveProfile`.
- Why this causes the result: `body.userId` comes from a hidden form field the browser sends, which can be edited by anyone before submitting, so the server ends up trusting the client to say who it's updating.
- Small change planned: replace `body.userId` with `req.currentUser.id` in the update statement.
- Assistant used: Claude, to identify the exact parameter to change; checked myself with the check script, the full test suite, and watching Bob's bio stay unchanged after Alice's post.

### 4. Source change

- File and line changed: `src/handlers/profile.js`, inside `saveProfile`.
- What I changed: the database update now always uses the signed-in user's own ID (`req.currentUser.id`) instead of the value the form sent (`body.userId`).
- Why this enforces the property: the row being updated is now decided by the server's own record of who is signed in, not by anything the browser supplies.
- Restarted Atrium after editing? Yes.

### 5. After evidence

| Case | Account | Form action | Changed field | Status | Meaningful result |
|---|---|---|---|---|---|
| Original case repeated | Alice | POST /profile | userId=18 (still sent, now ignored) | 302 (redirect) | Bob unchanged (fixed) |

- Additional ordinary feature check: Alice can still update her own profile normally (the "profile page shows your own details" test still passes).
- `npm test`: 23 passing, 0 failing.
- If B, how I restored the seeded data after checking: not needed — the automated check always runs against a freshly built copy of the data, never the real running app's data.

## 6. Judgement and limits

Choose one: **Repaired for the stated property / Not repaired / Not yet settled**.

- What the before and after results establish: Before the repair, Alice's profile-form submission (with a hidden `userId` field set to Bob's id) changed Bob's actual record — his biography was overwritten even though Alice never touched her own form correctly. After the repair, the identical submission leaves Bob's record completely unchanged, while Alice can still successfully update her own profile, and `npm test` shows 24/24 passing with no regressions.
- How far this claim reaches, including route and accounts: This covers only `POST /profile`, tested with Alice (member) attempting to target Bob's (member) account id. It does not establish behaviour for any other form or route.
- One related issue outside my change: The same root cause — trusting a client-supplied identifier instead of the signed-in session — was also present on `GET /api/profile/:id` (Alice could read Bob's profile) and on `GET /api/admin/users` (any member could list every account). Both were repaired separately as part of this same session's work.
- One check I could not make or uncertainty that remains: I did not test what happens if the `userId` field is removed from the form entirely, sent as a non-numeric value, or sent as another administrator's id.
- What another engineer should check next: Search the rest of the application for any other form or endpoint that accepts an identifying field from the client (rather than deriving identity from the session) — this is the same mass-assignment pattern that caused this bug.

## Optional focused test

- Test file and assertion: `tests/functional/profile-api.test.js` — added `"the profile endpoint refuses a colleague who is not the owner"`, which signs in as Alice and requests `GET /api/profile/18` (Bob's profile), asserting the response status is 403 and the content type is JSON.
- Would it fail on the original route? Why? On the original, unrepaired route, this request returned status 200 with Bob's actual profile data, because the handler never checked whether the requested profile belonged to the signed-in user. The assertion `assert.equal(res.status, 403)` would have failed against that 200 response.
- Result after the repair: Passes. The route now returns 403 for this exact request, confirming the ownership check works as intended. `npm test` now reports 24 passing, 0 failing (up from 23, with the new test added).
- Result after the repair: Passes. The route now returns 403 for this exact request, confirming the ownership check works as intended. `npm test` now reports 24 passing, 0 failing (up from 23, with the new test added).
