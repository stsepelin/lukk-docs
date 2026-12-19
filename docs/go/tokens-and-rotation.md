# Tokens and rotation

Login creates a session family. A bearer access JWT authorizes requests. An opaque refresh secret obtains the next pair. The database keeps a SHA-256 digest of each refresh secret, including spent parents, until the family expires and is pruned.

## Access tokens

The signed header carries `typ=at+jwt`. The issuer includes `iss`, `aud`, `sub`, `jti`, timestamps and the family ID `fid`. An access token lasts 900 seconds by default. Family expiry and revocation can end access sooner. On a protected request the issuing guard checks the account, grant and local family. Never use a decoded JWT alone to authorize a request.

`scope` carries space-separated abilities. A literal `pin: true` limits the session to a fixed grant. An empty pinned grant allows no abilities. With no pin, the issuer can derive a new grant on refresh. See [Abilities](/go/abilities).

## The amr claim

`amr` records how the user signed in. `auth_time` is the original authentication time. Refresh preserves both, so a new `iat` cannot satisfy a recent MFA requirement.

| Sign-in | Values in `amr` |
| --- | --- |
| Password | `pwd` |
| Password and one-time code | `pwd`, `otp`, `mfa` |
| Passkey with trusted user verification | `pop`, `user`, `mfa` |
| Possession-only passkey | `pop`, `user` |
| Possession-only passkey and one-time code | `pop`, `user`, `otp` |

Two possession checks do not establish two independent factors. Missing sign-in evidence cannot satisfy recent MFA. Custom repositories can use `SessionAuthentication.Encode` and `DecodeSessionAuthentication` to preserve methods and time. Each method may occupy up to 64 bytes and the PHP-escaped JSON list up to 256 bytes.

## Rotation

1. Send `POST /auth/refresh` using the configured [output mode](/go/configuration#output-mode). The server reads the family and resolves issuance hooks before taking rotation locks.
2. It locks the user, family and token in order, then rechecks ownership, expiry, revocation and the original grant. On first rotation it marks the parent spent.
3. A successful response issues a new pair. The family keeps its original deadline, 30 days after creation by default. Replace the old refresh secret immediately.

### The grace window

A refresh received within the window may be a retry from a second tab. Each successful retry creates a separate successor.

#### A deliberate deviation from the spec

The default 30-second window departs from strict replay handling under RFC 9700 §4.14.2 to avoid revoking a family when tabs race. The window starts at the **first** rotation. A retry never extends it. With zero grace, retries within that same Unix second still qualify.

### Reuse detection

By default, each grace rotation that leaves more than three live tokens emits `RefreshFamilyForked`. The threshold raises an alert. It does not cap the number of successors. Reuse outside grace revokes the family before the 401 and emits [RefreshTokenReused](/go/events#refreshtokenreused).

Direct refresh callers can use `errors.As` with `*lukk.InvalidRefreshTokenError` to distinguish `unknown`, `expired`, `revoked`, `reuse` and `unclaimed` for internal metrics. Keep the reason private. The HTTP response is the same 401 for all five. A shared family revocation observed during rotation is recorded locally before the refusal commits. Expiry of the shared marker cannot restore the session.

If the grant changed during preflight, `errors.Is(err, lukk.ErrRefreshReadConflict)` identifies a rolled-back operation. The same refresh token can be retried.

## Claim a session

A positive `LUKK_CLAIM_SECONDS` limits the time to first use for unpinned sessions. Pinned sessions are exempt. Its effective minimum is the larger of 60 seconds and the access lifetime plus leeway. A successful local bearer authentication, refresh or `POST /auth/session/claim` can claim a family. The explicit route returns 204. A missed deadline revokes the family on use and emits `SessionUnclaimed`. The default is off.

## Revocation

`POST /auth/logout` can receive a bearer, refresh token or both. The server spends the bearer separately and can revoke distinct families. `RevokeAccess`, `RevokeSession` and `RevokeSessions` are the application methods for a token, a family and the subject's sessions.

## Trusted co-issuers

The built-in JWT verifier accepts an access token from another service trusted to sign for the configured issuer and audience. This grants that service authority to assert a local identity, abilities and authentication methods. Set `Config.LocalSessionsOnly` or `LUKK_LOCAL_SESSIONS_ONLY=true` to require a local session. Additional guards inherit this restriction. A custom `Config.TokenVerifier` always requires a local session.

- The subject must be a nonempty string that resolves to an account on this guard. The token must have a valid `exp`. Co-issued tokens may omit `iat` and `nbf`. Both are checked when present. Claim names are case-sensitive. The verifier accepts scalar `jti`, `fid` and audience values using PHP’s string conversion. Use strings for interoperable IDs.
- Include a unique `jti` and a stable `fid` whenever possible. A trusted token missing both is accepted until expiry and cannot be individually revoked. It never exempts a logout request from refresh lookup limits.
- A locally issued family ID requires a live family, matching owner and grant. Other services can independently issue UUIDs and 43-character family IDs. A co-issued token creates no local refresh session. Confirmation proofs and passkey ceremonies bind to the account, guard and family. Without a family they bind to the account and guard.
- Logout ends the presented family, or only the token when there is no family. `RevokeAccess` requires a `jti`. Use `RevokeSession` to end a family by ID. With no family, `DELETE /auth/sessions/others` returns 409 and leaves local sessions untouched. With an external family it ends all local sessions on this guard and keeps the caller.
- `DELETE /auth/sessions` ends the account's tracked sessions on this guard and the presented token or family. Other co-issued tokens without a matching identifier cannot be enumerated locally. Configure `Config.Denylist` with a shared `RevocationStore` to propagate revocations between services. Family revocations cover the configured access lifetime, the longest still-live lifetime recorded for this guard, and the remaining validity of a presented bearer, plus leeway. Set `AccessTTL` to cover any longer lifetimes minted by other services.

## Shared revocation

- `Config.Denylist` optionally shares revocations with other services alongside local enforcement. Give each guard its own namespace. `Revoked` checks either ID or both in one call. `RevokeToken` and `RevokeFamily` receive absolute expiry times. Writes must be idempotent and preserve longer expiries. Use the transaction context for database operations. An external write may survive a database rollback. A store failure aborts authentication or revocation.
- `NewCacheDenylist(store, "shop-api")` accepts a Laravel Go `cache.Store`. Give the result to both `Config.Denylist` and the public-key verifier. Choose a separate namespace for each application and guard, using 1–48 letters, digits, underscores or hyphens. The adapter supplies the cache prefix and uses atomic compare-and-swap to preserve the longest revocation. Its key format is specific to Go services.
- Use a shared persistent store with consistent reads and no early eviction. The adapter rejects Laravel’s memory, discard and failover stores. In a Go test binary, `NewTestingCacheDenylist("shop-api")` creates an isolated in-memory store per call. For the database driver, install Laravel’s cache tables and use the writer connection. Avoid flushing the store while revoked tokens could still be valid. The local database continues to enforce revocations independently.

A separate service can verify asymmetric tokens using `NewVerifierWithConfig` and the same revocation checker. Pin the algorithm, issuer, audience and leeway. A standalone public-key verifier cannot perform the guard's local account and first-use checks.
