# Abilities (Scopes)

Enable `Config.Abilities` or `LUKK_FEAT_ABILITIES=true` to derive token scopes from account grants. The feature is off by default. Set grants in trusted application code after checking the account’s permissions.

```go
if err := server.SetAbilitiesForSubject(ctx, subject, []string{"orders.read"}); err != nil {
    return err
}
```

For the local `int64` user key use `SetAbilities`. Both methods replace the stored grant. An existing access token keeps its scope until it expires or is revoked.

## Derived and pinned grants

A normal login derives abilities on each mint, including refresh. When [starting a session manually](/go/authentication#starting-sessions-manually), choose the grant explicitly.

| Argument to `StartSession` | On refresh |
| --- | --- |
| `nil` | Resolve the current account grant |
| `[]string{"orders.read"}` | Keep the fixed grant |
| `[]string{}` | Keep a fixed grant with no abilities |

A fixed grant is pinned even when account abilities are disabled. Keep `scope` out of custom claims unless you intend to authorize those operations. For an unpinned session with abilities off, a trusted issuer can supply a scope.

## Protect routes

```go
r.Middleware(auth.Via(lukk.Authenticate), lukk.RequireAbilities("orders.read", "orders.export")).
    Get("/orders/export", exportOrders)
```

`RequireAbilities` checks all listed grants. `RequireAbility` accepts any one. For conditional checks, use `p.Can`, `p.CanAny` or `p.CanAll` on the authenticated principal. Checks are case-sensitive. `orders.*` matches `orders.read` and `*` grants every ability. Check resource ownership separately.

Scope names are separated by literal spaces (RFC 6749 §3.3). Lukk accepts printable ASCII excluding spaces, double quotes, backslashes and commas. Names can be at most 128 bytes and the deduplicated scope at most 2048 bytes. Validate a grant with `lukk.Abilities.Scope()` before issuance.

## Built-in gates

`RequirePinnedAbility` allows derived sessions through and checks fixed grants. The built-in routes apply these restrictions to pinned tokens.

| Grant | Operations |
| --- | --- |
| `lukk.sessions` | Delete all sessions or all other sessions |
| `lukk.account` | Password change, password and passkey confirmation, list passkeys and count recovery codes |
| `lukk.account.delete` | [Export or delete an account](/go/account-deletion) |

`Config.DisableAuthGates` or `LUKK_FEAT_GATE_AUTH_ROUTES=false` relaxes the first two gates. The export and deletion gate remains active. Add `lukk.AlwaysGate` to a custom `RequirePinnedAbility` to enforce it regardless of that setting.

A missing bearer returns 401. Failed scope checks return 403 with a `WWW-Authenticate` challenge containing `error="insufficient_scope"` and the required scope. Lukk emits `TokenAbilityDenied`. This check is local to the authenticated request and has no separate rate limit.

<!--@include: ../abilities.md#client-->
