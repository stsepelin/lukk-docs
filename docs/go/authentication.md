# Authentication

The default guard mounts its routes at `/auth`. Change `Config.Path` or the standalone command’s `LUKK_PATH` if you need a different prefix. Send JSON and request `Accept: application/json`. The examples below use the default response handlers.

## Sign in

Send `POST /auth/login` with `email` and `password`. For username login, change `Config.Identifier` or `LUKK_USERNAME` to `username` and send that field instead of `email`.

```json
{
  "access_token": "…",
  "refresh_token": "…",
  "token_type": "Bearer",
  "expires_in": 900
}
```

A 200 response can also be `{"two_factor":true,"challenge_token":"…"}`. Complete the [second factor](/go/two-factor-authentication) before treating the user as signed in. Bad credentials return 422 on the identifier. A policy that blocks [unverified accounts](/go/email-verification) returns 403.

Token responses set `Cache-Control: no-store, private`. Use `Authorization: Bearer <access_token>` on protected requests. The default access lifetime is 900 seconds (`LUKK_ACCESS_TTL`). Local tokens require a live session family. If other services share your signing authority, set `Config.LocalSessionsOnly` or `LUKK_LOCAL_SESSIONS_ONLY=true` to require a local session for their tokens too.

## Session endpoints {#endpoints}

| Request | What to send | Success |
| --- | --- | --- |
| `POST /auth/refresh` | `refresh_token` or the refresh cookie | 200 with a replacement pair |
| `POST /auth/session/claim` | Bearer | 204, marks first use |
| `POST /auth/logout` | Bearer and available refresh credentials | 204, ends the presented sessions and clears a supplied refresh cookie |
| `DELETE /auth/sessions/others` | Bearer | 204, keeps the current family and ends other local sessions on this guard |
| `DELETE /auth/sessions` | Bearer | 204, ends all tracked sessions on this guard |

The default refresh lifetime is 30 days (`LUKK_REFRESH_TTL=2592000`). Serialize refresh calls and replace both credentials together. Lukk delays replay revocation for 30 seconds (`LUKK_GRACE`) to accommodate concurrent requests. This is a deliberate exception to immediate replay handling under RFC 9700 §4.14.2. During grace a retry can create another live token in the same family. All replacements retain the family’s original expiry. A retry that leaves more than three live tokens by default (`LUKK_FORK_THRESHOLD`) emits `RefreshFamilyForked`. Setting grace to zero still allows retries within the rotation second. Reuse outside grace revokes the family, emits `RefreshTokenReused` and returns 401. Invalid or expired refresh tokens also return 401.

A positive `LUKK_CLAIM_SECONDS` sets a deadline for first use of unpinned sessions. The effective window is at least 60 seconds and at least the access lifetime plus clock tolerance (5 seconds by default). A protected request can claim the session implicitly. A late claim revokes the family, emits `SessionUnclaimed` and returns 401. The default is zero, with no deadline.

Logout accepts a refresh credential even after the access token expires. Both session deletion routes require `lukk.sessions` on [pinned tokens](/go/abilities). A bearer without a family cannot identify which session to keep, so deleting other sessions returns 409. Set `Config.DisableLogoutAll` or `LUKK_FEAT_LOGOUT_ALL=false` to remove the all-sessions route.

## Refresh cookies

With `Config.CookieMode` or `LUKK_COOKIE_MODE=true`, the HTTP adapter omits `refresh_token` from the pair and sets `__Host-refresh` with `Secure`, `HttpOnly`, `SameSite=Strict` and `Path=/`. Keep the cookie host-only. Use `Content-Type: application/json` on requests that issue cookies. Lukk can return 415 for other content types without same-origin or direct-navigation fetch metadata.

## Errors and limits

The API uses the bearer challenge format from RFC 6750 §3. Errors include a `message`.

- A missing or invalid bearer returns 401 with `WWW-Authenticate: Bearer`. A rejected bearer includes `error="invalid_token"`. Insufficient scope returns 403 with `error="insufficient_scope"`.
- Validation errors return 422 with `message` and `errors` keyed by field. A 423 can indicate [account lockout](/go/account-lockout) or missing [confirmation](/go/confirmation).
- A 429 includes `Retry-After` in seconds. Login defaults to 30 requests per IP, 5 failures per IP and identifier, and 20 failures per identifier each minute. Configure `LUKK_LOGIN_IP_MAX_ATTEMPTS`, `LUKK_LOGIN_MAX_ATTEMPTS`, `LUKK_LOGIN_ACCOUNT_MAX_ATTEMPTS` and `LUKK_LOGIN_DECAY`. Only the caller’s failure count clears on success.
- Refresh and failed logout lookups have separate budgets of 30 per IP per minute. Claim allows 30 per subject. Use `LUKK_REFRESH_MAX_ATTEMPTS` and `LUKK_REFRESH_DECAY` or `Config.Limits`. Configure trusted proxies before depending on client addresses.

## Starting sessions manually

For password login, use `server.Attempt(ctx, caller, identifier, password)` or `AttemptWith` for extra fields. Supply a trusted caller key such as the resolved client IP. Check `err` and then `result.Pair`. Only a non-nil pair grants access. Expected refusals are `*lukk.AuthError` values with a status, field errors and an optional retry interval.

Use `StartSession` only after your application authenticates the user independently. This example limits the new session to reading orders.

```go
pair, err := server.StartSession(ctx, userID, []string{"orders.read"})
if err != nil {
    return err
}
```

Here `userID` is the local `int64` key. For a public subject use `StartSessionForSubject(ctx, subject, lukk.SessionOptions{Abilities: grants})`. A nil grant derives abilities on each mint. An empty non-nil grant pins zero abilities. Direct calls return the raw refresh secret even in cookie mode. Keep it out of logs and handle cookie delivery in your HTTP adapter.

<!--@include: ../authentication.md#client-->
