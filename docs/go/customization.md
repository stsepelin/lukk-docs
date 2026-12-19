# Customization

Start with the smallest extension point that owns the behavior you want to change. Apply each hook to the relevant guard before constructing the package. Additional guards need their own callbacks, response renderers and custom repositories.

## Custom login logic

Supply an authenticator that verifies the submitted credential and resolves an existing **local** account. For example, an application that already has a directory adapter can install it as follows.

```go
func useDirectory(cfg *lukk.Config, verify func(context.Context, string, string) (int64, error)) {
    cfg.Hooks.AuthenticateUsing = verify
}
```

Return a positive local ID on success, zero with no error for bad credentials, and an error for an unavailable directory. A refusal ends the attempt. Lukk still checks account state and applies its challenge policy. Never return an ID based on an identifier lookup alone.

For application-specific credential fields, set `Hooks.AuthenticateCredentials` instead. It receives `LoginCredentials` with the field name, normalized identifier, submitted fields and the HTTP request when available. Choose one login hook per guard. Avoid logging its arguments.

## Registration and disposal

- Add field errors with `Hooks.RegisterValidation`. For a replacement policy, `Hooks.RegistrationRules` returns only validated fields or an error. `lukk.ValidationError` preserves Laravel validation messages and order.
- Keep rules free of side effects. If NFKC changes a password, the built-in creator runs the rules again with `RegistrationInput.CheckingStoredPassword` and considers password errors from that pass.
- `Hooks.RegistrationConflict` formats a duplicate identifier message both during validation and on an insert race. Return an empty string for the default.
- `Hooks.RegisterUsing` must create the supplied account with its generated handle using the transaction context. A custom creator owns password storage and policy. `Hooks.DeleteUserUsing` owns any retained identity fields. Return an error to roll back the current transaction.

## Claims, abilities and responses

- `TokenClaimsUsing` and `AbilitiesUsing` receive the guard, public subject, local user ID and family at issuance. A pinned grant skips ability derivation. Use the supplied context for database work. `StartSessionWith` takes trusted authentication methods and first-token claims. Never populate these from client assertions. `RateLimitKeyUsing` selects the caller identity.
- `Config.Responses` provides per-guard renderers for `Login`, `Register`, `Refresh`, `TwoFactorChallenge`, `EmailVerification` and `Logout`. They run after commit. A completed two-factor or passkey login uses `Login`. A register-only result has a nil `Pair`. The logout boolean reports whether to clear the cookie. Unset renderers retain the defaults. `Hooks.ResponseUsing` can then replace successful responses. In cookie mode the pair supplied to a renderer omits the refresh secret. Lukk adds the cookie to the final successful response. After rendering, successful 2xx authentication responses receive `Cache-Control: no-store, private` and `Pragma: no-cache`, including custom login responses. Use the default JSON shape with the standard Nuxt client.

Call `StartSession(ctx, userID, grants)` only after independent authentication. A nil grant derives permissions on mint. An empty non-nil slice pins the session to zero permissions. See [Abilities](/go/abilities).

## Token services

- `Config.TokenIssuer` controls access-token signing, refresh secret generation and hashing. Embed `JWTIssuer{SigningKey: cfg.SigningKey}` to override one operation. Sign the supplied JWT unchanged. A custom issuer must produce a signature verifiable with the configured keys. Use at least 32 cryptographically random bytes per refresh secret, encoded as hexadecimal or unpadded base64url. Changing the hash function makes old refresh secrets unresolvable.
- `Config.TokenVerifier` authenticates incoming access tokens. Implement `Verify` to check the signature, algorithm, key and token type. Return nil claims for a refusal and an error for a service failure. The server still checks issuer, audience, required timestamps, subject, local session ownership and grant.

Use [the revocation store](/go/tokens-and-rotation#shared-revocation) consistently across issuers and verifiers.

## Repositories

- `Config.RefreshTokens`, `Config.Passkeys` and `Config.Lockouts` select repositories. Embed `DatabaseRefreshTokens`, `DatabasePasskeys` or `DatabaseLockouts` to override individual operations. The refresh contract now includes family lookup, creation, claims, rotation, revocation, export, erasure and pruning. Implementations of the earlier four-method interface must add the new methods or embed the default.
- In custom repositories, use `ErasureGuard(ctx)` for refresh and lockout deletion. Use `PasskeyGuard(ctx)` for every credential operation, including pruning. An empty passkey scope means a shared store. Pass the original transaction context when delegating to an embedded repository.
- Use the supplied Laravel connection and transaction context. Leave commit and rollback to the caller. Return `sql.ErrNoRows` for a missing record. A custom refresh repository must make the exact pinned grant readable within the transaction, including an empty grant. A missing or changed pin aborts session creation. Rotation locks the user, family and token in that order. Credential updates must compare the previous encrypted value and reject stale writes. Use `Server.Prune` to include configured repositories.

For a custom identity store, see [User](/go/user). For a separate reset store, see [Password reset](/go/password-reset). A separate writer cannot commit atomically with the account database.

## Authentication providers

`Config.OTP` selects a `TwoFactorProvider`. Check only the supplied time step and avoid side effects. Lukk records consumed steps. `Config.Ceremony` selects a `WebAuthnCeremony`. Preserve challenge binding, user verification and the credential owner checks when supplying an implementation.

Use [Events](/go/events) for audit and notification work. Keep irreversible external operations outside the transaction.
