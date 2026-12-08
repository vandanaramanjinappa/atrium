# Week 11 configuration review

Your name: Vandana Ramanjinappa
Date: December 8th 2026

Fill this in as you work. Keep the new session value, passwords and the whole
cookie header out of this file. Record the cookie name and attributes only. If a
check could not be run, say what prevented it.

## 1. Baseline session response

- Signed-in account: Alice
- Request method and path: POST /login
- Response status and next page:  302 redirect to /dashboard
- Cookie name, with value hidden: connect.sid (value not recorded, as instructed)
- HttpOnly present? No
- SameSite present? If so, what value? No
- Secure present? No
- Source file and line for the session value: src/config/session.js, line 5 (sessionSecret hardcoded as a plain string literal)
- Source file and lines for cookie settings: src/config/session.js, cookie block (httpOnly: false, sameSite: false, secure: false)
- Source file and line where the settings reach Express: src/config/session.js's sessionOptions object, which is passed into the session middleware used by the app
- Do source and response agree? Explain any difference: Yes. The source sets all three cookie attributes to false/off, and the Set-Cookie header seen in the browser showed none of HttpOnly, SameSite or Secure present — matching exactly.


## 2. Failed request and risks

- Account and exact directory search text: Alice; request made was GET /api/profile/%E0%A4%A (a profile lookup with an invalid, malformed percent-encoded character)
- Request path and status: /api/profile/%E0%A4%A, status 500
- Short description of response body, with no full stack: Before the fix, the response showed the raw error message plus a full Node.js stack trace, including internal file paths (e.g. C:\labs\atrium\src\...) and the exact source lines involved.
- Error-handler file and line: src/middleware/errors.js, the errorHandler function


For each item, state a possible consequence. Say what you actually observed.

| Item | Possible consequence | What I observed locally |
|---|---|---|
| Session value | A hardcoded secret in source is visible to anyone who can read the code, letting them forge valid session cookies for any user | The secret was a plain string literal directly in src/config/session.js |
| Cookie settings | Without HttpOnly, a script injected on the page (e.g. via XSS) could read the session cookie and hijack the session; without SameSite, the cookie could be sent along with requests from other sites | document.cookie printed the connect.sid value directly before the fix |
| Error response | Stack traces expose internal file paths and code structure, helping an attacker map out the application | The response body included full file paths and the exact throwing line |


- Assistant used, if any: Claude, to walk through each step and explain the concepts
- One claim I checked against source or response: That this malformed request fails on every copy of Atrium
- Was the claim right? Yes — the request failed with a 500 and a stack trace, matching the lab's description exactly

## 3. Session value repair

- File and lines changed: src/config/session.js, line 5 (sessionSecret) and the added length-check block just below it
- Environment variable name, without its value:  ATRIUM_SESSION_SECRET
- How the application behaves if it is absent or too short: it throws "ATRIUM_SESSION_SECRET must be at least 32 characters." and refuses to start
- Evidence for that behaviour, with no secret shown: running npm test or npm start in a terminal with no (or too-short) ATRIUM_SESSION_SECRET set produced exactly that error and stopped before any tests ran
- Result of npm test when a local value is supplied: 24 passing, 0 failing
- Result of a fresh Alice sign-in and GET /dashboard: signed in successfully and reached the dashboard
- What a source reader can see after the edit: only the environment variable's name, not any value
- What a real exposure would still require beyond this edit: an attacker would need to read the actual value from the running system itself (e.g. a server compromise, a leaked .env file, or process inspection) — the source code alone no longer reveals it

## 4. Cookie setting repair

- File and lines changed: src/config/session.js, the cookie block
- Which attributes I changed and why: httpOnly from false to true (stops page scripts reading the cookie via document.cookie); sameSite from false to "lax" (stops the browser sending the cookie along with most requests started by other sites)
- Which risk remains after the change: Secure is still off, so the cookie still travels in plain text over HTTP; on a public deployment this would let anyone on the network path read the cookie value

| Fresh POST /login response | Status | HttpOnly | SameSite | Secure | Did /dashboard load? |
|---|---|---|---|---|---|
| Before edit | 302 | No | No | No | Yes |
| After edit | 302 | Yes | Lax | No | Yes |

- Why my local HTTP setting differs from a public HTTPS deployment: Secure only allows the cookie to be sent over HTTPS. Atrium runs on local HTTP, so turning Secure on here would stop the cookie being sent at all and break sign-in. A real public deployment would run over HTTPS, where Secure could safely be turned on too.

## 5. Cryptographic choices

| Situation | Hashing, encryption or signing? | Purpose | Value to protect |
|---|---|---|---|
| Store data to check a login password later | Hashing | Check a password matches without ever storing the password itself | The hash must resist guessing (e.g. via salting); the original password is never stored at all |
| Send a confidential report across a network | Encryption | Hide the report's content from anyone but the intended recipient | The decryption key, held only by the intended recipient |
| Check a token's issuer and whether it changed | Signing | Prove the token came from the real issuer and was not altered, without hiding its content | The signing key (kept secret by the issuer only) |
| Let users check a software package's origin | Signing | Let anyone verify the package came from the real publisher | The publisher's private signing key |

- What part of a session protection design can be public? The shape of the cookie (its name, that it is a signed value, that HttpOnly/SameSite are set) and even the signing algorithm itself can be public knowledge.
- What value must remain secret? the key used to sign the session identifier.
- Why would hiding the algorithm not repair an exposed key? a design should stay safe even when an attacker knows exactly how it works, as long as they don't have the secret key. If the key leaks, knowing or not knowing the algorithm makes no difference — forged sessions are already possible. Hiding the algorithm gives no real protection if the key itself is weak or exposed.

## 6. Verification and limits

| Claim I want to make | Source or runtime evidence | What this evidence does not show |
|---|---|---|
| The signing value is outside source | src/config/session.js reads process.env.ATRIUM_SESSION_SECRET with no literal value in the file | Does not show how securely the value is stored outside the app (e.g. in a real deployment's secret manager) |
| Startup needs a supplied value | npm start and npm test refused to start and showed the length-check error when the variable was missing or too short | Does not show what happens under every possible malformed value, only missing/too-short |
| Ordinary sign-in still works | Signed in as Alice and reached /dashboard successfully with a real environment-supplied key | Does not test every account or every page, only this one sign-in path |
| The browser received the changed cookie attributes | Set-Cookie header showed HttpOnly; SameSite=Lax after the fix, and document.cookie no longer listed connect.sid | Does not show behaviour under a real cross-site attack attempt, only the attribute's presence |

- Result of npm test: 24 passing, 0 failing
- What I would still need to check in a public deployment: that the real secret is stored securely outside source control (e.g. a secrets manager), that HTTPS is enforced so Secure can be safely turned on, and that the secret would be rotated if ever exposed

## Optional: error response

- Change made, if any: src/middleware/errors.js's errorHandler now logs the full error and stack with console.error on the server, and sends visitors a short generic message ("Something went wrong. Please try again.") instead
- Result of malformed GET /directory?q=... after the change: tested with the same malformed request as Task One (GET /api/profile/%E0%A4%A), which now returns only "Something went wrong. Please try again." with no file paths or stack trace
- Result of ordinary GET /directory after the change: loaded normally with the full colleague list, confirming the change did not break normal pages
- Where diagnostic detail is kept and who may read it: logged via console.error in the server's own terminal, visible only to whoever is running the server, not to visitors
