# Password Reset

Enable `Config.PasswordReset` and point `Config.ResetURL` at the application’s reset form. The feature is off by default. The standalone command needs [mail delivery](/go/email-verification) and these settings.

```dotenv
LUKK_FEAT_PASSWORD_RESET=true
LUKK_RESET_URL=https://app.example.com/reset-password
LUKK_RESET_TTL=3600
LUKK_RESET_THROTTLE=60
```

## Request and redeem a link

1. Send `POST /auth/forgot-password` with `email`. A valid address receives a 200 response with `{"status":"password-reset-link-sent"}` whether or not an account exists. Suppressed duplicates and delivery failures produce the same response. Monitor mail delivery separately.
2. The link opens your form with `token` and `email` query parameters. Keep the token out of logs and analytics. Submit both values with `password` and `password_confirmation` to `POST /auth/reset-password`.
3. On 200 with `{"status":"password-reset"}`, direct the user to sign in again. Lukk consumes the token and dispatches `auth.PasswordReset[lukk.Principal]`. Neither endpoint requires a bearer or returns a session.

Invalid input returns 422 with field errors. A used, expired or mismatched token produces an error on `email`. New passwords follow the [registration policy](/go/registration#password-policy). Both routes share six attempts per IP per minute (`LUKK_RESET_MAX_ATTEMPTS`, `LUKK_RESET_DECAY`). A 429 includes `Retry-After`.

## Storage and revocation

A replacement invalidates the previous link. `Config.ResetTTL` defaults to 3600 seconds and `Config.ResetThrottle` suppresses resends for 60 seconds. Use `Config.NoResetThrottle` or `LUKK_RESET_THROTTLE=0` for immediate replacement. The standalone command stores digests in the challenge table by default. `LUKK_RESET_BROKER=members` uses `lukk_resets_members` instead. Changing stores leaves outstanding links in the previous one.

A reset clears password login and confirmation locks and revokes sessions on this guard by default. `Config.PreserveSessionsOnReset` or `LUKK_RESET_REVOKE_SESSIONS=false` keeps sessions. Passkeys remain registered unless you set `Config.RevokePasskeysOnReset` or `LUKK_RESET_REVOKE_PASSKEYS=true`. TOTP enrollment survives the reset.

## Call from Go

Use `server.SendResetLink(ctx, caller, email)` to request the link. Laravel mail handles delivery by default in installed applications. A custom `Config.Notify` receives kind `reset` and the complete URL after commit.

```go
err := server.ResetPassword(ctx, caller, lukk.PasswordReset{
    Email: email, Token: token,
    Password: password, PasswordConfirmation: confirmation,
})
```

Pass a trusted caller key for throttling. Use `Config.ResetTokens` to supply a `ResetTokenRepository` if the application manages its own reset records.

<!--@include: ../password-reset.md#client-->
