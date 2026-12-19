# Email Verification

Enable `Config.EmailVerification` to send a signed link after [registration](/go/registration). Set `Config.AuthURL` to the public API URL including the guard prefix. Use a separate random `Config.URLKey` of at least 32 bytes. Installed packages use Laravel mail unless you supply `Config.Notify`.

For the standalone command, set the following values and provide `LUKK_URL_KEY` through your secret store.

```dotenv
LUKK_FEAT_EMAIL_VERIFICATION=true
LUKK_AUTH_URL=https://api.example.com/auth
LUKK_VERIFY_URL=https://app.example.com/verified
LUKK_VERIFY_EXPIRE=60
MAIL_HOST=smtp.example.com
MAIL_PORT=587
MAIL_FROM_ADDRESS=accounts@example.com
```

`LUKK_VERIFY_EXPIRE` is in minutes. The equivalent `Config.VerificationTTL` is in seconds and defaults to 3600. For authenticated SMTP, set both `MAIL_USERNAME` and `MAIL_PASSWORD`. Remote delivery requires STARTTLS.

## Follow or resend a link

- `GET /auth/email/verify/{id}/{hash}` accepts a signed URL without a bearer. Preserve its path, `expires` and `signature`. Invalid signatures, expired links and account or email mismatches return 403. The first successful verification emits `auth.EmailVerified[lukk.Principal]`. Reopening a valid link is safe.
- JSON clients receive 204. For browser visits, `Config.VerifiedURL` or `LUKK_VERIFY_URL` enables a 302 redirect with `verified=1`. Without that URL the response is 204. Read the [user resource](/go/user) to check verification status.
- `POST /auth/email/verification-notification` requires a bearer (401 without one). It returns 202 with `{"status":"verification-link-sent"}` even when the account is already verified. Resends use a budget of six per user and per IP each minute. Signed link visits count toward the IP budget. Overflow returns 429 with `Retry-After`. Set `LUKK_VERIFY_MAX_ATTEMPTS` and `LUKK_VERIFY_DECAY` to tune it.

Direct callers can use `server.SendEmailVerification(ctx, caller, access)` and `server.VerifyEmail(ctx, caller, link)`, where `link` is a parsed `*url.URL`. Treat the signed URL as a secret. The `Notify` callback receives kind `verify` after commit.

## Require verification {#gating-routes}

By default, unverified users may sign in. Restrict selected routes with Lukk’s middleware, which returns 409 for an unverified account and skips models without verification support.

```go
r.Middleware(auth.Via(lukk.Authenticate), lukk.RequireVerifiedEmail()).
    Get("/reports", reports)
```

Laravel’s `auth.RequireVerifiedEmail{}` returns 403 instead. To block sign-in entirely, set `Config.BlockUnverified` or `LUKK_VERIFY_BLOCK_LOGIN=true`. Login then returns 403 and registration can return 201 without a session. Plan a separate recovery path for lost verification mail because the resend route requires a bearer.

<!--@include: ../email-verification.md#client-->
