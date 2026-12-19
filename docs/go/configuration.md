# Configuration

The standalone `lukk` executable reads its process environment at startup. Export the variables before running the command. In Laravel Go, pass a `lukk.Config` to `lukk.Package.Default` and configure additional guards in `Guards`. Your application decides how to read secrets and settings.

```go
cfg := lukk.Config{
    Issuer:            "https://accounts.example.com",
    Audience:          "shop-api",
    SigningKey:        []byte(os.Getenv("LUKK_SECRET")),
    LocalSessionsOnly: true,
    AccessTTL:         600,
    Limits: map[string]lukk.RateLimit{
        "login": {Attempts: 4, DecaySeconds: 90},
    },
}
```

The tables give **standalone defaults**. Times are integer seconds unless marked otherwise. A zero Go value often selects a default. Use the explicit flags below to request zero. For inheritance, named connections and route prefixes see [Multiple guards](/go/multiple-guards).

## Server and identities

| Environment | Go field | Default and behavior |
| --- | --- | --- |
| `LUKK_PORT` | Listener | `8000` on `127.0.0.1` |
| `LUKK_TLS_CERT_FILE`, `LUKK_TLS_KEY_FILE` | Listener | Unset. Supply both PEM paths for TLS |
| `LUKK_TLS_MODE` | Listener | `prefer-hybrid` with certificates. [Hybrid TLS](/go/deployment#hybrid-tls) also supports `require-hybrid` |
| `LUKK_DATABASE_URL` | `Connection` in Laravel | Unset. A Laravel database URL takes precedence over the SQLite path |
| `LUKK_DB` | Standalone SQLite file | `lukk.sqlite` in the working directory |
| `LUKK_GUARD` | `Guard` | `api` |
| `LUKK_PATH` | `Path` | `auth`, without the leading slash |
| `LUKK_DOMAIN` | `Domain` | Any host. Set a host name to restrict routing |
| `LUKK_USERNAME` | `Identifier` | `email`. Other ASCII field names use the built-in username column |
| `LUKK_LOWERCASE_IDENTIFIERS` | `LowercaseIdentifiers` | `false`. Input is trimmed. Case is preserved by default |
| `LUKK_SUBJECT_TYPE` | `Users` | `integer`. `uuid` or `ulid` selects `SubjectUsers` for new accounts. Existing accounts need mappings before switching |
| `APP_NAME` | Application name | `Laravel`. Supplies the two-factor and passkey labels |

## Signing and encryption

| Environment | Go field | Default and behavior |
| --- | --- | --- |
| `LUKK_ISSUER` | `Issuer` | `http://127.0.0.1:8000` even if the port changes |
| `LUKK_AUDIENCE` | `Audience` | Issuer. Comma-separated, trimmed, with empty entries and `0` removed. At least one must remain |
| `LUKK_LOCAL_SESSIONS_ONLY` | `LocalSessionsOnly` | `false`. Enable to require a local family even for [trusted co-issuers](/go/tokens-and-rotation#trusted-co-issuers) |
| `LUKK_ALGORITHM` | `Algorithm` | `HS256`. The package can infer the method from the signing key |
| `LUKK_SECRET` | `SigningKey` | Required for HMAC. Use at least 32, 48 or 64 random bytes for HS256, HS384 or HS512 |
| `LUKK_PRIVATE_KEY` | `SigningKey` | Required for asymmetric signing. Inline PEM, file path or `@/path/to/key.pem` |
| `LUKK_PUBLIC_KEY` | Derived from signing key | Optional matching public PEM, same input formats |
| `LUKK_KEY_PASSPHRASE` | Decrypt before supplying the key | Unset. For encrypted PKCS #8 private keys |
| `LUKK_ACTIVE_KID` | `KeyID` | `default` for asymmetric keys. Omit the variable to use the default |
| `LUKK_ENCRYPTION_KEY` | `EncryptionKey` | Independent 32-byte key for TOTP and passkeys. Base64 in the environment, raw bytes in Go |

Set `Issuer` and `Audience` explicitly when embedding. See [Security](/go/security) for algorithm choices and [Deployment](/go/deployment) for rotation.

## Token lifetimes

| Environment | Go field | Default and behavior |
| --- | --- | --- |
| `LUKK_ACCESS_TTL` | `AccessTTL` | `900`. The command truncates fractions and falls back to 900 for nonnumeric input |
| `LUKK_REFRESH_TTL` | `RefreshTTL` | `2592000`. Absolute family lifetime |
| `LUKK_GRACE` | `Grace` | `30`. `0` or `NoGrace` allows retries only within the rotation second |
| `LUKK_FORK_THRESHOLD` | `ForkThreshold` | `3`. Alert when the live count exceeds the threshold, minimum 2 |
| `LUKK_CLAIM_SECONDS` | `ClaimSeconds` | `0` disables the first-use deadline. Positive values have a floor of 60 and of access lifetime plus leeway |
| `LUKK_LEEWAY` | `Leeway` | `5`, clamped to 0–300. Use `NoLeeway` for zero |
| `LUKK_CONFIRM_HEADER` | `ConfirmationHeader` | `X-Lukk-Confirmation` |
| `LUKK_CONFIRM_TTL` | `ConfirmationTTL` | `300` |
| `LUKK_CONFIRM_MFA_MAX_AGE` | `MFAMaxAge` | `86400` from sign-in. `0` or `ZeroMFAMaxAge` allows only the sign-in second subject to clock skew |

### Refresh behavior

`LUKK_GRACE` controls concurrent retries. Keep the default of 30 seconds unless you have tested your slowest refresh path. `LUKK_CLAIM_SECONDS` controls the deadline for a new session’s [first use](./tokens-and-rotation#claim-a-session). It is independent of the family’s absolute expiry.

## Output mode

| Environment | Go field | Default and behavior |
| --- | --- | --- |
| `LUKK_COOKIE_MODE` | `CookieMode` | `false` returns both tokens in JSON. `true` moves the refresh token to an HttpOnly, SameSite=Strict cookie |
| `LUKK_COOKIE_REFRESH_NAME` | `CookieName` | `__Host-refresh`. Additional guards append the guard name |
| `LUKK_COOKIE_SECURE` | `CookieSecure` | `true`. For local HTTP only, `false` or `new(false)` in Go strips the Secure flag and any `__Host-` or `__Secure-` prefix |

Cookies are host-only with path `/`. In cookie mode, send a single `Content-Type: application/json` header. Without JSON or a `Sec-Fetch-Site` value of `same-origin` or `none`, token-issuing requests return 415 and logout ignores the refresh cookie. An explicitly empty `LUKK_COOKIE_SECURE` or `0` also disables Secure. Leave it unset in production.

## Features

All settings in this table are booleans. A field prefixed with `!` has the inverse value in Go.

| Environment | Go field | Default |
| --- | --- | --- |
| `LUKK_FEAT_REGISTRATION` | `Registration` | `false` |
| `LUKK_REGISTER_LOGIN` | `!RegisterOnly` | `true` |
| `LUKK_FEAT_LOGOUT_ALL` | `!DisableLogoutAll` | `true` |
| `LUKK_FEAT_CHANGE_PASSWORD` | `!DisableChangePassword` | `true` |
| `LUKK_FEAT_ACCOUNT_DELETION` | `!DisableAccountDeletion` | `true` |
| `LUKK_FEAT_ABILITIES` | `Abilities` | `false` |
| `LUKK_FEAT_GATE_AUTH_ROUTES` | `!DisableAuthGates` | `true` |
| `LUKK_FEAT_2FA` | `TwoFactor` | Off. Explicit `false` sets `DisableTwoFactor`, allowing first-factor login even for enrolled accounts |
| `LUKK_FEAT_EMAIL_VERIFICATION` | `EmailVerification` | `false` |
| `LUKK_VERIFY_BLOCK_LOGIN` | `BlockUnverified` | `false` |
| `LUKK_FEAT_PASSWORD_RESET` | `PasswordReset` | `false` |
| `LUKK_RESET_REVOKE_SESSIONS` | `!PreserveSessionsOnReset` | `true` |
| `LUKK_RESET_REVOKE_PASSKEYS` | `RevokePasskeysOnReset` | `false` |

## Passwords

| Environment | Go field | Default and behavior |
| --- | --- | --- |
| `LUKK_PASSWORD_DRIVER` | `PasswordDriver` | `argon2id` unless a bcrypt cost is supplied. Installed packages inherit the host bcrypt cost by default |
| `BCRYPT_ROUNDS` | `PasswordCost` | Bcrypt default 12, range 4–16 |
| `LUKK_ARGON_MEMORY` | `Argon2id.Memory` | 65536 KiB, range 19456–131072 |
| `LUKK_ARGON_TIME` | `Argon2id.Time` | 4 passes, range 2–8 |
| `LUKK_ARGON_THREADS` | `Argon2id.Threads` | 1 lane, range 1–4 |
| `LUKK_REHASH_ON_LOGIN` | `RehashOnLogin` | `true`. `new(false)` disables upgrades |
| `LUKK_MIGRATE_BCRYPT` | `MigrateBcrypt` | `false`. Opt in with Argon2id to upgrade bcrypt on successful login |
| `LUKK_PASSWORD_BLOCKLIST_FILE` | `PasswordPolicy` | Unset. Optional UTF-8 file of complete passwords, one per line |

## Authenticators

| Environment | Go field | Default and behavior |
| --- | --- | --- |
| `LUKK_2FA_ISSUER` | `OTPIssuer` | Application name |
| `LUKK_2FA_CHALLENGE_TTL` | `ChallengeTTL` | `300` |
| `LUKK_2FA_WINDOW` | `OTPWindow` | 1 step on either side. Use `ExactOTP` for the current step. Zero, negative or malformed CLI values require the exact step |
| `LUKK_2FA_RECOVERY_CODES` | `RecoveryCodes` | 8, clamped to 1–100. Explicit CLI zero yields one |
| `LUKK_PASSKEY_RP_ID` | `RPID` | Unset. Supply a relying party domain, allowed origins and encryption key to enable passkeys |
| `LUKK_PASSKEY_ORIGINS` | `Origins` | Comma-separated browser origins including scheme and nondefault port |
| `LUKK_PASSKEY_RP_NAME` | `RPName` | Application name |
| `LUKK_PASSKEY_UV` | `UserVerification` | `required`. Also accepts `preferred` or `discouraged` |
| `LUKK_PASSKEY_CHALLENGE_TTL` | `PasskeyTTL` | `300` plus 30 seconds for delivery. Nonpositive values omit the browser hint. Malformed input or `ZeroPasskeyTTL` leaves only 30 seconds. At −30 or less the challenge immediately expires |

## Verification, reset and mail

| Environment | Go field | Default and behavior |
| --- | --- | --- |
| `LUKK_AUTH_URL` | `AuthURL` | Issuer plus auth path. Use the public API URL |
| `LUKK_URL_KEY` | `URLKey` | Independent random key of at least 32 bytes for verification links |
| `LUKK_VERIFY_URL` | `VerifiedURL` | Optional browser redirect after verification |
| `LUKK_VERIFY_EXPIRE` | `VerificationTTL` | 60 **minutes** in the environment, 3600 seconds in Go |
| `LUKK_RESET_URL` | `ResetURL` | Frontend page URL required for reset |
| `LUKK_RESET_TTL` | `ResetTTL` | `3600` |
| `LUKK_RESET_THROTTLE` | `ResetThrottle` | `60` between links. Set `0` or `NoResetThrottle` to disable |
| `LUKK_RESET_BROKER` | `ResetTokens` | Shared challenge table. A name of 1–32 lowercase letters, digits or underscores selects `lukk_resets_<name>` |
| `MAIL_HOST`, `MAIL_PORT` | `Notify` | SMTP host required with either mail feature, port 587 |
| `MAIL_FROM_ADDRESS` | `Notify` | Required sender mailbox |
| `MAIL_USERNAME`, `MAIL_PASSWORD` | `Notify` | Optional pair, both or neither |

## Rate limits

Set each attempt count and window independently. The default decay is 60 seconds. A zero inherits the default. Go uses `Config.Limits` with the keys below. `RateMultiplier` defaults to 1 and scales attempts.

| Attempt variable | Window variable | Go key | Default attempts |
| --- | --- | --- | --- |
| `LUKK_LOGIN_MAX_ATTEMPTS` | `LUKK_LOGIN_DECAY` | `login` | 5 per caller and identifier |
| `LUKK_LOGIN_IP_MAX_ATTEMPTS` | `LUKK_LOGIN_DECAY` | `ip` | 30 per caller |
| `LUKK_LOGIN_ACCOUNT_MAX_ATTEMPTS` | `LUKK_LOGIN_DECAY` | `account` | 20 per identifier |
| `LUKK_2FA_MAX_ATTEMPTS` | `LUKK_2FA_DECAY` | `two_factor` | 5 |
| `LUKK_CONFIRM_MAX_ATTEMPTS` | `LUKK_CONFIRM_DECAY` | `confirm` | 5 |
| `LUKK_REFRESH_MAX_ATTEMPTS` | `LUKK_REFRESH_DECAY` | `refresh` | 30 |
| `LUKK_PASSKEY_MAX_ATTEMPTS` | `LUKK_PASSKEY_DECAY` | `passkeys` | 30 |
| `LUKK_VERIFY_MAX_ATTEMPTS` | `LUKK_VERIFY_DECAY` | `email_verification` | 6 |
| `LUKK_RESET_MAX_ATTEMPTS` | `LUKK_RESET_DECAY` | `password_reset` | 6 |
| `LUKK_REGISTER_MAX_ATTEMPTS` | `LUKK_REGISTER_DECAY` | `registration` | 10 |

### Throttles without a key of their own

Claim uses a per-subject bucket. Failed logout refresh lookups and refresh use separate caller buckets. All three take the refresh policy by default. TOTP login checks caller and account budgets. Enrollment confirmation uses the caller budget. Account export and passkey confirmation use confirmation limits by caller and user. A 429 includes `Retry-After`.

IPv6 caller keys default to a /64. The server clamps `LUKK_RATE_LIMIT_IPV6_PREFIX` to /32–/128, including prefixes that split a byte. IPv4-mapped and well-known NAT64 addresses use the embedded IPv4 address. A successful login clears only the caller’s failed attempts. Login and confirmation check their budgets before password verification. Logout meters failed refresh-token lookups separately from rotation. A newly revoked bearer can end a session even if that budget is exhausted. A replayed bearer cannot bypass the limit.

| Environment | Go field | Default and behavior |
| --- | --- | --- |
| `LUKK_LOGIN_TIMEBOX_MICROS` | `LoginTimebox` | 500000 microseconds. `NoLoginTimebox` disables the delay |
| `LUKK_RESET_TIMEBOX_MICROS` | `ResetTimebox` | 1000000 microseconds. `NoResetTimebox` disables the delay |
| `LUKK_FEAT_LOCKOUT` | `DisableLockout`, `LockoutAttempts` | Off unless a positive cap is supplied. Explicit `false` disables locking |
| `LUKK_LOCKOUT_MAX_ATTEMPTS` | `LockoutAttempts` | 100 when explicitly enabled, clamped to 1–100 |
| `LUKK_LOCKOUT_RELEASE_AFTER` | `ReleaseAfter` | `0` requires manual release. Positive values enable timed release |

The Go timeboxes use `time.Duration`. Explicit CLI zero disables the delay. See [Account lockout](/go/account-lockout) for recovery and release.

<!--@include: ../configuration.md#client-->

### `api` (BFF app-API proxy)

```ts
api: { path: '/api', target: 'http://127.0.0.1:8000' },
user: { endpoint: '/api/user' },
```

Set both fields to enable the proxy. The browser requests `/api/user` and Nitro sends the bearer to the standalone `/user` endpoint. Keep the upstream fixed and private. Use a separate public path for application routes so auth requests can only go through the auth proxy. Only forward response cookies by name with `forwardSetCookie` if an application needs them. Leave `forceJson` on for JSON error responses. See [transport modes](./transport-modes#authenticating-your-own-api-in-bff).

<!--@include: ../configuration.md#session-->

### `clientIpHeader`

By default the backend sees the BFF's IP address. Users can then share one throttle budget. If a trusted edge **overwrites** a header with the verified client address and Nitro accepts traffic only from that edge, set `clientIpHeader` to that header's name. The BFF sends the address upstream in `X-Forwarded-For`. Never trust a value supplied by the browser.

Configure the Laravel Go host to trust only the known proxy addresses and verify the resolved IP. If the listener cannot distinguish clients, enforce per-client limits at the edge as well. See [deployment](./deployment).

<!--@include: ../configuration.md#overrides-->
