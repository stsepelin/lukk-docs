# Change Password

The signed-in counterpart to [password reset](/password-reset): a user who is already authenticated and knows their current password can rotate it without an email round-trip.

`POST /auth/password` re-verifies the current password, applies your password rules to the new one, revokes every **other** session, and fires `PasswordChanged`. The new hash is written to the column your model names (`getAuthPasswordName()`), the one sign-in reads (lukk 0.7.0; earlier releases always wrote `password`). It's on by default and needs no configuration.

## Server (Laravel)

### Why it asks for the current password

This is the security story of the whole endpoint, so it's worth stating plainly: **a stolen access token must not be enough to take an account over permanently.**

An attacker holding a token already has the account until that token expires. If they could change the password with it, they'd have the account *forever* — and lock the real owner out. Requiring the existing password means the token alone isn't enough, and the real owner's reset flow still works.

That's also why the endpoint is metered the same way [step-up confirmation](/confirmation) is — the same `lukk-confirm` budget and the same `confirm` lockout counter, not the login route's. See [Throttling](#throttling).

### It holds the account's step-up level

The new password **replaces an authenticator**, which NIST SP 800-63B-4 §4.1.2.1 prices at the maximum AAL the account has — and the current password is one factor. So from lukk 0.7.0 `POST /auth/password` runs the same check as a [password step-up](/confirmation#with-a-password): on an account with a confirmed TOTP (on a guard that enforces two-factor) or a user-verifying passkey, a session that is not a recent multi-factor one — `amr` without `mfa`, no `amr` at all, or an `mfa` sign-in older than `confirm.mfa_max_age` — is refused with **`422` on `current_password`**, even when the password is right. The refusal comes before the current password is checked, so it spends no lockout attempt and says nothing about the password. The message says so — *"This account has a second factor. Sign in again with your second factor, or with a passkey that verifies you, then change the password."* — because a step-up confirmation does not satisfy this route: only a fresh multi-factor sign-in does. An account with nothing stronger than the password is unaffected.

### Endpoint

| Method | Path | Middleware |
|---|---|---|
| `POST` | `/auth/password` | `auth` + [`RequirePinnedAbility:lukk.account`](/abilities#lukk-s-own-routes) + `throttle:lukk-confirm` |

```http
POST /auth/password
Authorization: Bearer <access token>
Content-Type: application/json

{
  "current_password": "old-secret",
  "password": "new-secret",
  "password_confirmation": "new-secret"
}
```

```json
{ "status": "password-changed" }
```

| Status | Meaning |
|---|---|
| `200` | Changed. `{"status": "password-changed"}`, `no-store`. |
| `403` | A [pinned](/abilities#derived-vs-pinned-grants) token without `lukk.account` (`WWW-Authenticate: Bearer error="insufficient_scope"`). A derived (human) token is never refused here. |
| `422` | Wrong `current_password`; a `current_password` or `password` that is not a string of at most 255 characters; a session [below the account's level](#it-holds-the-account-s-step-up-level) (on `current_password`, lukk 0.7.0); mismatched confirmation, a new password equal to the current one, one that failed `Password::defaults()`, is not a string or contains a NUL byte, or — under bcrypt — one over 72 bytes (lukk 0.7.0; see [Password policy](/security#password-policy)). A `current_password` over 72 bytes against a bcrypt hash gets its own message telling the user to reset: earlier releases stored it truncated, so it can't be checked in full. A stored hash the hasher refuses (another algorithm, a `$2b$` import with `hashing.bcrypt.verify` on) is a wrong `current_password` too, not a `500` (lukk 0.7.0). |
| `423` | The [account lockout](/account-lockout) is holding this account. |
| `429` | The step-up throttle is spent. |

The new password must **differ** from the current one — silently accepting a no-op would report success for a change that didn't happen, and this endpoint revokes every other session, which is a lot of collateral for nothing.

### What happens to other sessions

Every other session is revoked; **the one the change was made from survives.**

Changing a password is what someone does when they suspect another party is in the account, so leaving those sessions alive would defeat the point. But logging the user out of the tab they just did it in is a bad answer to a good instinct.

The session to keep is read from the caller's **own verified token**, not from the request body — so it can't be pointed at someone else's session to spare it from the sweep. Revocation goes through the denylist first, so the other sessions' access tokens stop working immediately rather than at the end of their TTL.

One edge worth knowing: a token carrying no `fid` — one minted by a co-issuer sharing your secret, in the [verify-only topology](/deployment#splitting-auth-and-api) — identifies no session here to preserve, so **every** session is revoked rather than none. Returning success while silently skipping the sweep would be the worse answer.

### Throttling

It runs on the **same budget as [step-up confirmation](/confirmation)** — the `lukk-confirm` limiter (`rate_limits.confirm`, default 5/60s), which buckets both the caller's address and the authenticated user, so rotating addresses buys a stolen token nothing — and, when [`features.lockout`](/account-lockout) is on, the same `confirm` counter (a locked one answers `423` on `current_password`).

That's deliberate. Both endpoints verify the same secret, so giving each its own allowance would simply mean twice as many guesses at one password.

After changing the password, PHP asks the configured broker to invalidate any earlier [reset link](/password-reset). Cleanup is best effort. A storage failure can leave the record until expiry even when the change succeeds. Monitor cleanup failures and reconcile pending records. Lukk 0.8.0 also handles [cache brokers](/password-reset#cache-brokers) without a SQL table.

The new hash is written with one conditional `UPDATE` — only over the password that was checked — so a [reset](/password-reset) that lands mid-request is never overwritten. Your user model's `updated` and `saved` events still fire, after the write; `saving` and `updating` don't, so use the [event](#the-event) below rather than those to react to a change.

A success clears **both** the `confirm` and the `login` counters. The failures they hold were against a password that no longer exists — and without releasing `login`, a user who was being brute-forced, noticed, and changed their password would still be locked out of login on every other device, with a password reset as the only way back.

### The event

```php
use Illuminate\Support\Facades\Event;
use Lukk\Events\PasswordChanged;

Event::listen(function (PasswordChanged $event) {
    $event->user->notify(new YourPasswordWasChanged);
});
```

Distinct from Laravel's `PasswordReset`, which fires for the forgot-password flow. Both are worth reacting to, but they say different things: one proves control of the email address, the other proves knowledge of the existing password. Users read *"your password was reset"* and *"your password was changed"* very differently — and an unexpected one of either is how account takeover gets noticed.

### Turning it off

```php
// config/lukk.php
'features' => [
    'change_password' => false,
],
```

On by default, like `logout_all`: it needs no configuration, and refusing a signed-in user the ability to change their own password isn't a sensible default. Turn it off where passwords live somewhere else — an identity provider, SSO, or your own endpoint that owns the column.

<!-- #region client -->

## Client (Nuxt)

### `useLukkChangePassword`

```ts
const { changing, changePassword } = useLukkChangePassword()

async function submit() {
  await changePassword({
    current_password: current.value,
    password: next.value,
    password_confirmation: confirm.value,
  })
}
```

| | |
|---|---|
| `changePassword(input)` | Sends the change. Rejects with a `LukkError` on failure. |
| `changing` | `true` while in flight — bind a submit button's `disabled` to it. |

A change made while one is already in flight is **refused without a request** (rejects with `status: 409`). That isn't just bookkeeping for `changing`: the second request would carry a `current_password` the first has already replaced, so lukk reads it as a wrong password and spends one of the account's [consecutive-failure attempts](./account-lockout) — a double-submit would quietly eat the user's lockout budget and report a `422` for a change that had just succeeded.

**Nothing else changes.** lukk keeps this session and revokes the others, so there's no token to swap and no re-login: the user stays where they are, and the other composables' state is already correct. That's why this composable is so small — a client that cleared session state here would log the user out of the tab they just secured.

### Showing validation errors

A `422` rejects with a `LukkError` carrying validation errors keyed by field:

```ts
import type { LukkError } from 'lukk-core'

const errors = ref<Record<string, string>>({})

async function submit() {
  errors.value = {}
  try {
    await changePassword({ /* … */ })
  }
  catch (e) {
    const bag = (e as LukkError).errors
    // `current_password` for a wrong password (or a session below the account's level);
    // `password` for a rule failure.
    if (bag) errors.value = Object.fromEntries(Object.entries(bag).map(([k, v]) => [k, v[0]!]))
  }
}
```

> [!NOTE]
> **[`useLukkForm`](./use-lukk-form) can't post here.** Its URLs resolve against your **app's** API base (`api.target`, or the proxy mount in BFF mode) — not lukk's auth base — so `form.post('/password')` would reach *your* `/password` route, not lukk's. That's by design: `useLukkForm` is for your own endpoints. lukk's auth endpoints are reached through the composables, which hold the right base.

In BFF mode the request goes through the proxy, so the browser still never holds a token.

Next: **[Step-Up Confirmation](./confirmation)**

<!-- #endregion client -->
