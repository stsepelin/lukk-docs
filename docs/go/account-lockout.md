# Account Lockout

A rate limit slows repeated requests over a short interval. A lockout stops consecutive credential failures across those intervals, even when the caller changes address. The cap follows the consecutive-failure model in NIST SP 800-63B-4 §3.2.2. Rate limits apply by default. Lockouts are opt-in.

## Set a limit

Enable `Config.LockoutAttempts` with a positive cap of up to 100. `Config.ReleaseAfter` is the number of seconds before a timed lock expires. Choose a recovery path before enabling indefinite locks. Anyone who knows an identifier can deliberately exhaust its budget.

```dotenv
LUKK_FEAT_LOCKOUT=true
LUKK_LOCKOUT_MAX_ATTEMPTS=20
LUKK_LOCKOUT_RELEASE_AFTER=900
```

This example allows 20 consecutive failures and holds the lock for 15 minutes. In the standalone command, enabling the feature without a cap selects 100. An explicit cap is clamped to 1–100 when enabled. With the switch omitted, a positive cap enables lockout. Explicit `false` disables it. An omitted or nonpositive release interval disables automatic release.

## What gets locked

| Purpose | Protected operations | Subject for manual release |
| --- | --- | --- |
| `login` | [Password login](/go/authentication#sign-in), with identifier and account counters | Login identifier, including for username-based accounts |
| `confirm` | [Password confirmation](/go/confirmation) and [password changes](/go/change-password) | Public user ID |
| `two_factor` | [TOTP login challenges](/go/two-factor-authentication#complete-a-login) | Public user ID |

The default database store reserves attempts before credential verification. A successful last attempt clears the run without triggering a lock. A custom `Config.Lockouts` can implement `ReservesLockoutAttempts` as well as `LockoutRepository` for the same concurrency behavior.

A successful password login clears the confirmation counter. Changing or resetting a password clears both password counters. A valid recovery code clears a TOTP lock. Invalid recovery codes still face rate limits and do not add to the TOTP lockout count.

## Handle a locked account

An indefinite login lock returns 423 with a field error.

```json
{
  "message": "This account is locked. Contact support to restore access.",
  "errors": {
    "email": ["This account is locked. Contact support to restore access."]
  }
}
```

Timed locks include `Retry-After` in seconds. A caller that exhausts an earlier route limit can receive 429 first. The Nuxt BFF relays the header as `LukkError.retryAfter` in the client. For a cross-origin direct client, expose `Retry-After` in the API’s CORS configuration.

Use the operation, `status` and `errors` to choose between recovery and waiting. A 423 on a route requiring [confirmation](/go/confirmation) can instead mean a missing proof. A `reason` of `confirmation_session_mismatch` means the proof belongs to another session.

## Releasing a lock

From the Go repository, run the command against the same database and guard as the application.

```sh
go run ./cmd/lukk lukk:release alex@example.com --purpose=login
go run ./cmd/lukk lukk:release 42 --purpose=two_factor
go run ./cmd/lukk lukk:release 42 --purpose=confirm
```

For an installed package, use the application’s `lukk:release` command with `--guard=admin` to select a named guard. The command distinguishes a released lock from a cleared counter and fails if there was no matching counter. `server.Release(ctx, subject, purpose)` is idempotent.

## Events

`AccountLocked` announces a new lock. `AccountReleased` announces the release of a held lock. Clearing a counter below the threshold or aging out of a timed lock does not announce a release. Treat the subject as sensitive. Schedule `lukk:prune` to remove stale counters, with a default retention of 30 days. Held locks survive pruning.
