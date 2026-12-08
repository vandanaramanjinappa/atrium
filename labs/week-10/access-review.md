# Week 10 access control review

Your name: Vandana Ramanjinappa
Date: 8 december 2026

Keep the account, method, path, status and identifying response details together.
Do not copy passwords or a whole profile response into this record. If a result
surprises you, record what you actually saw before trying to explain it.

## 1. The rule for one profile

- Principal: Alice (signed in as alice.nolan)
- Action: read (GET)
- Resource: a colleague's profile, identified by id (17 = Alice's own, 18 = Bob's)
- Context that matters: profile 17 belongs to Alice herself; profile 18 belongs to Bob, a different colleague
- My rule, in one testable sentence: A signed-in colleague may read a profile through the API only if the requested profile ID belongs to their own account.


## 2. Profile requests before the change

| Signed-in account | Method and path | Status | Identifying response details |
|---|---|---|---|
| Alice, own record | GET /api/profile/17 | 200 | Her own record: displayName "Alice Nolan", department "Operations" |
| Alice, other record | GET /api/profile/18 | 200 | Bob's full record was returned: displayName "Bob Keane", department "Finance" — not refused |
| Bob, own record | GET /api/profile/18 | 200 | His own record: displayName "Bob Keane", department "Finance" |

What do these three results show about my rule?

## 3. Route and decision point

- Route declaration, file and line: `src/routes/api.js` — `apiRoutes.get("/api/profile/:id", requireAuth, profileJson);`
- Where the server gets the signed-in identity: `requireAuth` (in `src/middleware/auth.js`) reads `req.session.user.id`, looks up that person in the database, and attaches the result to `req.currentUser`.
- Where the requested record ID comes from: `req.params.id` — whatever ID is typed into the URL, taken directly with no validation against who is signed in.
- Where the requested record ID comes from: `src/handlers/api.js`, inside `profileJson`, via `db.prepare(PROFILE_QUERY).get(req.params.id)`.
- Where the record is looked up: `src/handlers/api.js`, inside `profileJson`, via `db.prepare(PROFILE_QUERY).get(req.params.id)`.
- Where the rule is enforced, or where the check is missing: It was missing entirely. `profileJson` checked only whether a record existed for the requested ID (returning 404 if not) — it never compared that record's owner to `req.currentUser`.
- One sentence joining my code reading to my request evidence: Because `profileJson` never compared the looked-up record's `id` to `req.currentUser.id`, Alice's request for `/api/profile/18` returned Bob's full record instead of being refused, exactly as the before-evidence showed.


## 4. The administrator operation

My rule for listing staff accounts:

| Signed-in account | Method and path | Status | Was account data returned? |
|---|---|---|---|
| Alice | GET /admin/users | 403 | No — "Administrators only." |
| Alice | GET /api/admin/users | 200 | Yes — the full account list |
| Morgan | GET /admin/users | 200 | Yes — the full account list |
| Morgan | GET /api/admin/users | 200 | Yes — the full account list |

- Route lines that explain the difference: `src/routes/admin.js` guards the page route with `requireAdmin` (`adminRoutes.get("/admin/users", requireAdmin, showAdminUsers);`), which correctly checks the signed-in user's role. `src/routes/api.js` guarded the API route with only `requireAuth` (`apiRoutes.get("/api/admin/users", requireAuth, staffAccountsJson);`), which checks only that someone is signed in — not their role. That one-guard difference is the entire explanation for why Alice was refused on the page but allowed through the API.
- Why the navigation link does or does not settle this: The navigation menu simply hides the "Administration" link from colleagues who aren't admins — that's a display choice in the page layout, not a security control. Hiding a link doesn't stop anyone from typing the API address directly into a browser or calling it from a script, which is exactly what this investigation did. The real decision has to be enforced on the server for every route that returns the data, not just by which links are shown.


## 5. Profile repair

- File and lines changed: `src/handlers/api.js`, inside the `profileJson` function.
- How the server now makes the decision: After confirming the requested record exists (unchanged from before), the handler compares that record's `id` to `req.currentUser.id` — the signed-in user's own ID, set by `requireAuth`. If they don't match, it refuses with 403 before the data is ever sent.
- Why this check is on the route I tested: 
`/api/profile/:id` is exactly the route that previously trusted whatever ID was requested, with no check against who was signed in — so this is precisely where the missing decision needed to be added.

| Signed-in account | Method and path | Status after change | Relevant response |
| Signed-in account | Method and path | Status after change | Relevant response |
|---|---|---|---|
| Alice, own record | GET /api/profile/17 | 200 | Her own record, unchanged |
| Alice, other record | GET /api/profile/18 | 403 | Refused — "You can only view your own profile." |
| Bob, own record | GET /api/profile/18 | 200 | His own record, unchanged |
| No account | GET /api/profile/17 | 401 | Refused — "You need to sign in to use this part of Atrium." |

- Does Alice's /profile page still show her details? Yes — the page route was never changed, and the existing test "the profile page shows your own details" still passes. 
- Result of npm test: 24 passing, 0 failing.
- Does the existing test suite cover the denied case? How do you know? Yes, now — I added a new test, "the profile endpoint refuses a colleague who is not the owner," which signs in as Alice, requests Bob's profile (id 18), and asserts a 403 response. Before I added it, no test exercised this case at all — which is exactly why this bug went unnoticed until I investigated manually.
- What can I now claim, and how far does that claim reach? I can claim that a signed-in colleague can no longer read another colleague's profile through the API — verified for Alice attempting to read Bob's profile, while Alice and Bob can each still read their own, and an unauthenticated request is still refused. This claim is limited to the `GET /api/profile/:id` route and these three seeded accounts (Alice, Bob, Morgan); it says nothing about any other route.

## Optional: the profile form

- Which value chooses the row that POST /profile changes? Originally, a client-supplied hidden `userId` field in the submitted form (`body.userId`) — meaning whatever value the browser sent decided which account got updated, regardless of who was actually signed in. After the repair, the server uses `req.currentUser.id` instead, so the hidden field's value is ignored entirely.
- A test using Alice and Bob, with a reversible biography change: Signed in as Alice, opened the profile form, used DevTools to change the hidden `userId` field from 17 to 18 (Bob's id), changed the biography text to "Changed by Alice (manual test)", and clicked Save.
- What I observed, if I ran it: After saving, my own (Alice's) profile showed the changed biography — the update landed on my own account despite the tampered field. I then signed out, signed in as Bob, and checked his profile: his biography was unchanged, still reading "Looks after purchase orders and the quarterly budget pack." This confirms the repair works — Alice's submission could not alter Bob's record.
- Whether I reset the local data afterwards: I changed my own (Alice's) biography during this manual test, so it no longer matches the original seeded text. I can restore it by running Atrium's reset process if a clean copy is needed again.
-
