# Account Deletion & Export

These routes let the signed-in user export authentication metadata or request account erasure. The selected guard determines which records the package can access. See [Privacy and retention](/privacy) for the application’s responsibilities under GDPR Articles 15, 17 and 20.

```
DELETE /auth/account          erase                  → 204, no-store
GET    /auth/account/export   guard auth metadata    → 200 JSON, no-store
```

Both need [step-up confirmation](/confirmation), and a [pinned](/abilities#derived-vs-pinned-grants)
token also needs the `lukk.account.delete` [ability](/abilities) — a derived grant (a human login) is
never refused by that gate. Erasure is irreversible and the export discloses private authentication metadata for the selected guard.

| Route | Middleware |
|---|---|
| `DELETE /auth/account` | `auth` + `lukk.confirm` + `RequirePinnedAbility:lukk.account.delete` (no route throttle of its own) |
| `GET /auth/account/export` | the same, plus `throttle:lukk-confirm` — the step-up budget, shared on purpose, so one confirmation can't be spent on bulk reads |

Both mount on the **default guard only**; an [extra guard](/multiple-guards) gets the core session
routes, not these.

> [!WARNING]
> **Step-up on its own does not keep a machine token out.** A confirmation is
> [bound to the session that earned it](/confirmation#bound-to-the-session-that-earned-it), so a
> [pinned token](/abilities#derived-vs-pinned-grants) can no longer present one the user's browser
> earned — but a pin carrying `lukk.account` can earn its *own*. That is why these routes carry a
> separate ability, and why `lukk.account.delete` is deliberately **not** covered by `lukk.account`:
> that ability already meant "manage my credentials", and widening it would have handed every
> existing token carrying it the power to destroy the account.
>
> [`features.gate_auth_routes`](/configuration#feature-toggles) does **not** switch this gate off, unlike
> lukk's other own-route gates. That flag exists to restore pre-`0.6` reach for tokens issued before
> abilities existed; these routes have no pre-`0.6` behaviour to restore, so honouring it would grant
> a narrow machine token an irreversible new power rather than give back an old one.

`features.account_deletion` defaults to **on**. If the application handles erasure through a separate process, disable these PHP routes in its configuration.

```php
// config/lukk.php
'features' => ['account_deletion' => false],
```

## What erasure actually does

The PHP action follows these steps.

1. **Reads the identifier**, while the user row is still whole.
2. **Revokes tracked sessions on the initiating guard.** Check other guards and independent issuers separately. A verifier that only checks a signature cannot observe early revocation.
3. **Removes the guard’s refresh tokens, passkeys, lockout counters and pending reset record**, then disposes of the user, including two-factor material. Each participating database connection has its own transaction.
4. **Fires `AccountDeleted`** after the commit.

> [!IMPORTANT]
> **Lockout counters occupy three key spaces**, and the raw identifier is none of them:
> `id:<user id>` for the account's login counter, `idn:sha256:<digest>` for the login counter on
> the folded identifier, which every login failure also counts against (`idn:<normalized identifier>` for a lock written before lukk 0.7.0, which erasure
> still sweeps), and the bare user id for the step-up and two-factor caps. Step 1 exists because
> the `idn:` space is reachable only through the identifier — read it after the row is gone and those
> rows are unreachable forever, still naming someone who asked to be forgotten.

Passkeys are erased through whatever [`PasskeyRepository`](/customization#available-contracts) is bound, and the export reads them the same way (lukk 0.7.0). Earlier releases checked for a table literally named `passkeys` first, so a store that isn't that table — Redis, another service, a renamed model — was skipped: erasure reported success while the passkeys survived, and the export omitted them. A replacement store must therefore answer an empty or not-yet-provisioned store with `0` and `[]` rather than throw.

For a user implementing `CanResetPassword`, PHP asks the broker named by [`password_reset.broker`](/password-reset#setup) or the default broker to delete the pending reset, even when reset routes are disabled. The database driver checks for its configured table on the broker's own connection. Lukk 0.8.0 also handles [cache brokers](/password-reset#cache-brokers) without a SQL table. A database rollback cannot restore a deleted cache entry.

**Go** also revokes the initiating guard's tracked sessions before disposal. If a caller owns an outer transaction, disposal waits for its commit. Check the [Go package’s transaction guidance](https://github.com/stsepelin/lukk-go/blob/main/GUIDE.md#calling-the-package-directly) and monitor failures after commit. When disposal deletes a shared account, sibling sessions lose their owner and cannot authenticate against that account. Their history can remain until expiry and pruning. Go retains local issuance markers to prevent a local token from being treated as an external token.

If disposal fails after committed revocation, the initiating guard's old sessions stay revoked. The account may still exist and be able to sign in again. Follow the [reconciliation procedure](#reconcile-partial-erasure) before marking the request complete.

## Erasing your own data

lukk owns only the auth side. Your domain data is yours to erase, and two events exist for it:

```php
use Lukk\Events\AccountDeleting;
use Lukk\Events\AccountDeleted;

// INSIDE the transaction. Throw to abort the whole erasure.
Event::listen(AccountDeleting::class, function (AccountDeleting $event) {
    $event->user->orders()->delete();      // the user model is still intact here
});

// AFTER the commit. For work that must not be rolled back.
Event::listen(AccountDeleted::class, function (AccountDeleted $event) {
    ProcessorErasure::dispatch($event->userId);
});
```

| | `AccountDeleting` | `AccountDeleted` |
|---|---|---|
| When | before anything is erased | after the commit |
| Transaction | inside it — **throwing aborts the deletion** | outside it |
| Carries | `user` (the intact model) and `guard` | `userId`, `identifier` (the `lukk.username` value, or `null`) and `guard` |
| For | erasing your own rows | telling someone else to erase theirs |

`AccountDeleted` carries identifiers rather than the model on purpose: the row is gone, and handing
a listener a deleted Eloquent instance invites someone to `save()` it back. Note it **does** carry
the identifier — keep it out of logs.

> [!WARNING]
> A listener on `AccountDeleting` runs inside a database transaction, holding it open. Erase rows;
> don't call a payment processor. That belongs in `AccountDeleted`.
>
> Throwing aborts the **deletion**, but not the session revocation — that already happened, by
> design, so a failure can't leave an account half-erased and still usable. The subject keeps their
> account and has to log in again.

> [!NOTE]
> **Transactions are local to each connection.** PHP nests transactions on the default database, the database broker's connection, the refresh-token store and the user model's connection. A failure during commit can leave one database changed while another rolls back. Check custom repositories, caches and downstream services independently. [Pruning](#reconcile-partial-erasure) covers only a subset of records.

> [!CAUTION]
> **Listen to `AccountDeleting` synchronously.** A `ShouldQueue` listener is pushed when the event is
> dispatched, not when the transaction commits (Laravel's `after_commit` is off by default) — so its
> work is already on the wire if the erasure then rolls back. Your domain data is gone and the
> account it belonged to still exists: precisely the half-erased outcome the transaction is there to
> prevent. Queue from `AccountDeleted`, which fires once the erasure is a fact.
>
> For the same reason, don't queue `AccountDeleting` itself. It carries the whole user model, so
> serializing it writes the subject's email, password hash and encrypted two-factor secret into your
> `jobs` table — and into `failed_jobs`, which nothing prunes. That residue outlives the erasure that
> triggered it.

## Anonymizing instead of deleting

Keep a record only for a defined purpose and retention period. A row linked to the same primary key may still identify a person. Replacing the email alone can also leave a working password or another login identifier.

If you use `Lukk::deleteUserUsing()`, the callback owns the remaining identity. Disable authentication in every provider, including password reset and passkey lookup. Remove all login identifiers, the password hash, remember tokens, verification state, external identity links, TOTP secret, recovery codes and confirmation time. Check the write result and throw on failure. Test that every guard refuses the retained account and that a new registration cannot inherit its records. If the schema cannot represent a disabled identity safely, use the default deletion and retain necessary business records separately.

> [!WARNING]
> The default disposal is **`forceDelete()`** where the model supports it. `delete()` on a
> `SoftDeletes` model is a silent no-op for Art. 17: the name, email, password hash and a live
> encrypted TOTP secret all survive. It also leaves the subject unable to return — re-registering
> the same address hits the database's unique index, which the `unique` validation rule's
> soft-delete scope ignores. If you want the row to survive, say so here, explicitly.

## The export

```json
{
  "generated_at": "2026-03-04T05:06:07+00:00",
  "account": { "id": 1, "identifier": "subject@example.com" },
  "sessions": [{ "session": "…", "created_at": "…", "last_rotated_at": "…", "revoked_at": null, "expires_at": "…", "amr": ["pwd", "otp", "mfa"], "authenticated_at": "2026-08-22T09:00:00+00:00" }],
  "passkeys": [{ "credential_id": "…", "name": "Yubikey at HQ", "created_at": "2026-08-01T10:00:00+00:00", "last_used_at": "2026-08-22T09:12:58+00:00", "aaguid": "…", "transports": ["usb", "nfc"] }],
  "two_factor": { "enabled": true, "confirmed_at": "…", "pending": false, "recovery_codes_remaining": 7 },
  "lockouts": [{ "purpose": "login", "attempts": 3, "locked_at": null, "first_failed_at": "2026-08-22T09:30:00+00:00", "last_failed_at": "2026-08-22T09:46:18+00:00" }],
  "password_reset": { "requested_at": "2026-08-22T09:50:00+00:00" }
}
```

`sessions` holds one entry per refresh-token row, not per session: every rotation writes a row, so a
session that refreshed ten times appears ten times under the same `session` (its family id), each with
its own times. From lukk 0.7.0 each entry also says how and when that session was signed in: `amr` (the
[RFC 8176 methods](/tokens-and-rotation#the-amr-claim)) and `authenticated_at` (its
[`auth_time`](/tokens-and-rotation#the-auth-time-claim), ISO-8601) — `null` where the row doesn't record them.

Every time in the export is an ISO-8601 string. From lukk 0.7.0 each passkey also carries
`created_at`, `aaguid` (the authenticator model) and `transports`. The `last_used_at` field uses ISO-8601. The COSE public key and the sign counter stay out. Each entry is
mapped through an allowlist, so a [`PasskeyRepository`](/customization#available-contracts) returning
more cannot publish it; a store that doesn't supply the three new fields reports them as `null`.

`lockouts` arrives with lukk 0.7.0: the [account-lockout](/account-lockout) counters held against the account, which erasure also deletes. It reports the purpose, the attempt count and ISO-8601 timestamps (`locked_at` is `null` while the counter is not locked) — never lukk's internal subject keys. A custom `LockoutRepository` must implement `summariesForSubjects()` to supply it — and, from lukk 0.7.0, it is called (with `forget()` on erasure) whether or not a `lukk_lockouts` table exists, so a store kept elsewhere no longer leaves a deleted account's counters behind or out of the export.

The export also includes these fields.

- `two_factor.pending` — a TOTP secret was enrolled and never confirmed.
- `two_factor.recovery_codes_remaining` — how many unused recovery codes are left (`null` for a user model
  without `recoveryCodesRemaining()`). Never a code or its hash.
- `password_reset` — `{ "requested_at": … }` for a pending reset row on the configured PHP database broker's connection and table. The row can retain a plaintext address after expiry. A missing row or table yields `null`. A cache broker also yields `null` because the broker exposes no request timestamp. Treat this as unavailable metadata and check the store separately.

> [!WARNING]
> **The export covers authentication metadata.** Review other records, recipients and retention periods when responding to an access request. Include relevant host and processor records through a separate authorized process.

**Credential material stays out of the export.** The response describes the enrolled factors without returning TOTP seeds, recovery codes or token hashes. Keep exported metadata private too. Session IDs, device labels and timestamps can identify or track an account.

<!-- #region client -->

## On the client

```ts
const { deleteAccount, exportAccount, busy } = useLukkAccount()
```

Both calls use the confirmation flow. When step-up is required the client presents the confirmation UI and retries once. On success, `deleteAccount()` clears local authentication state. If erasure fails, the client can still show the previous user even if the initiating guard has already revoked the session.

<!-- #endregion client -->

## What lukk does not do

- PHP has no foreign-key cascade to a host application's user table. Go's built-in schema cascades selected dependent rows and allows session families to lose their owner. Deleting a user row directly skips the package's cleanup and notification flow in either backend.
- `lukk:prune` handles expired refresh records, eligible counters and orphaned passkeys. It leaves held locks in place and does not reconcile password brokers, independent issuers or application records.
- The package does not produce a complete audit trail of a request across systems. Keep minimal, access-controlled evidence of completion under your [retention policy](/privacy).

## Reconcile partial erasure

1. Track a restricted request ID and the intended subject, guard, connection, broker and recipients before disposal. Avoid logging identifiers or credentials. If a commit fails, keep the request open even if the account row is gone.
2. Check each participating store against that identity. Inspect session history, held locks, passkeys, reset records, caches, host data and downstream jobs. Verify ownership before retrying, especially if an address has been reused or a second guard has a different account with the same numeric ID.
3. Retry only outstanding work with an idempotent job. Preserve revocation and replay markers until the associated credentials can no longer be accepted. Check sibling guards and external issuers separately.
4. Record the outcome per store, including any justified retention and recipient notices. Test recovery with a failed commit and a restricted backup restore. Reapply pending deletions and revocations before resuming service. See [Privacy and retention](/privacy#respond-to-requests).

Next: **[Multiple Guards](/multiple-guards)**
