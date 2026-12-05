# NexCRM Password Manager (Chrome Extension)

> **v0.3.7 — logout:** the Settings button now reads "Log Out" and asks for confirmation ("Are you sure you want to log out?") before signing you out, matching the web app.
>
> **v0.3.6 — save prompt:** only offers on a settled field/submit (no more popping mid-type), auto-hides the moment the typed login matches a saved one, flips Save↔Update live by user ID, and dismisses when you autofill a saved credential.
>
> **v0.3.5 — fixes:** don't re-prompt to save a login that's already in the vault (offer Update only when the password actually changed); the sign-in screen and checkboxes now match the web app's standard UI.
>
> **v0.3.4 — sign-in:** two-factor (2FA) challenge in the popup — authenticator, backup, and emailed codes, "trust this device for 30 days", and a "Try another way" chooser, matching the web app's flow.
>
> **v0.3.3 — security hardening:** validate runtime message sender, allowlist API base, registrable-domain autofill match, http(s)-only open, safer clipboard auto-clear.

A Bitwarden-style Manifest V3 Chrome extension that is a thin client of the
**existing NexCRM credential Vault**. It lets you:

- **Connect** your NexCRM account (Sanctum token, stored in `chrome.storage.local`).
- **See & copy** your saved logins from the popup (passwords are revealed on demand, never stored locally).
- **Folders** — each row shows the folder it's filed in, a filter narrows the list to one folder (or Unfiled), and you can pick a folder when saving a login. Only folders you can *manage* are offered, because filing a credential shares it with everyone who can see that folder.
- **Save on sign-in** — when you type a username + password and submit a login form on any site, it offers *"Save this login to NexCRM?"*.
- **Autofill** a saved login into the current page.
- **Generate** strong passwords.

Everything is backed by the same vault as the web app's **Apps** page (`/ourapps`), so items saved here show up there and vice-versa. Visibility/sharing is enforced server-side per the logged-in user.

## Install (Load Unpacked)

1. Download/clone this `extension/` folder to a permanent location.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer Mode** (top-right).
4. Click **Load Unpacked** and select this `extension/` folder.
5. Pin the **NexCRM** icon, then click it and **sign in** with your NexCRM account.

> Distributed as "Load Unpacked" until the Chrome Web Store listing is live. The web app's Apps page → **Download Extension** packages this same folder as a zip.

## Dev vs. Production API

By default the extension talks to **production** `https://api.nexcrm.net/api`.
To point at a local backend, open the popup → **Settings → Connection → Local Dev (127.0.0.1:8000)**.
(The two origins are pre-declared in `host_permissions`; switching is just a setting.)

## Architecture

- **`background.js`** (MV3 service worker) is the **single API broker** — it owns the token + base URL and performs every `fetch()` to the API. The popup and content script only message it. `host_permissions` on the API origins let the worker's requests bypass page CORS.
- **`content.js`** + **`lib/dom-fill.js`** detect login forms, autofill on request, and capture credentials on submit to offer a save.
- **`popup.*`** is the UI: login screen + Vault / Generator / Settings tabs.
- **`lib/`**: `messages.js` (message-type constants), `storage.js` (`chrome.storage.local` helpers), `api.js` (the broker's fetch + endpoint helpers), `generator.js` (password generator), `dom-fill.js` (field detection/fill).
- **`offscreen.*`** clears a copied secret from the clipboard ~20s after a copy.

### Backend endpoints used

`POST /auth/login`, `POST /auth/logout`, `GET /vault/items` (incl. `?folder_id=<id>|none`), `GET /vault/folders`, `GET /vault/items/match?url=`, `POST /vault/items`, `PUT /vault/items/{id}`, `POST /vault/items/{id}/reveal`.

`GET /vault/folders` is optional — a backend without it (older deploy) 404s and the extension simply hides the folder UI.

`/vault/items/match` is a small read-only endpoint added for autofill (returns metadata only — the extension calls `reveal` to get a password). A `chrome-extension://` CORS pattern must be enabled on the backend (`EXTENSION_ORIGINS` / `EXTENSION_CORS_ENABLED`).

## Security model

- **Token at rest** in `chrome.storage.local` (sandboxed per-extension). **Lock / Log Out** revokes it server-side via `/auth/logout` and clears local storage.
- **No plaintext passwords are ever stored locally.** Secrets are fetched via the audited `reveal` endpoint only at the moment of copy / autofill / reveal, held in memory, then discarded.
- **Clipboard auto-clear** ~20s after copying a password (only clears if the clipboard still holds the copied value).
- **Unverified-email gate** — login respects the backend's `requires_verification` and refuses to store a token until the email is verified.
- The all-sites content script stays **inert** until you're logged in *and* a real login form is present, and only ever transmits the credentials you actually submit, to the NexCRM API.

## Manual test checklist

1. **Load unpacked** → icon appears, no manifest errors.
2. **Connection**: Settings → Local Dev (with a backend running) or Production; choice persists.
3. **Login** with a non-super-admin account → Vault; reopen popup → still logged in.
4. **Unverified gate**: unverified account → amber "verify your email" message; no token stored.
5. **Autofill suggestions**: open a site that has a saved login → the popup's *Autofill Suggestions* shows it.
6. **Autofill**: on a real login page → row → ⚡ Autofill → fields populate (works on React-controlled inputs).
7. **Save-on-submit**: type a NEW login and submit → *"Save this login to NexCRM?"* bar → Save → it appears in the vault and on `/ourapps`. Re-submit with a different password → *Update*.
8. **Never for this site** → resubmit → no bar.
9. **Copy + auto-clear**: copy a password → paste within 20s (present) → wait ~20s → paste (cleared) + "Clipboard cleared" notification.
10. **Generator**: adjust length/toggles → Regenerate → Copy.
11. **Logout**: Settings → Lock / Log Out → login screen; reopen → logged out.
