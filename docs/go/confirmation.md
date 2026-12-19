# Confirmation (Sudo Mode)

Require a fresh proof before a sensitive operation such as [account export](/go/account-deletion#the-export). Confirmation is bound to the authenticated account, guard and session family. It can be reused within its lifetime on the same session.

## Confirm with a password {#with-a-password}

Send `POST /auth/confirm-password` with a bearer and `{"password":"…"}`. A [pinned grant](/go/abilities) needs `lukk.account` by default. Success returns 200 with `{"confirmation_token":"…"}`. Alternatively, complete a [passkey confirmation](/go/passkeys).

Send the proof alongside the bearer on subsequent protected requests.

```http
Authorization: Bearer <access-token>
X-Lukk-Confirmation: <confirmation-token>
```

## Configuration

`Config.ConfirmationHeader` (`LUKK_CONFIRM_HEADER`) sets the header name. `Config.ConfirmationTTL` (`LUKK_CONFIRM_TTL`) defaults to 300 seconds. Discard the proof on logout or a change of session.

### Recent MFA

For accounts with enforced TOTP or a verified passkey, password confirmation requires recent MFA. The access token’s `amr` must include `mfa` and `auth_time` must be within `Config.MFAMaxAge` (`LUKK_CONFIRM_MFA_MAX_AGE`, default 86400 seconds). Refresh preserves the original sign-in time so it cannot extend the reauthentication window (NIST SP 800-63B-4 §2.2.3). Set `Config.ZeroMFAMaxAge` or an explicit environment value of zero to limit this to the sign-in second, subject to clock skew.

## Protect an application route

```go
r.Middleware(auth.Via(lukk.Authenticate), lukk.RequireConfirmation()).
    Post("/billing/payout", payout)
```

Authenticate before checking the proof. For a standalone router use `auth.Via(server.Authenticate)`. To obtain the proof directly, call `server.ConfirmPassword(ctx, caller, access, password)`.

- Invalid authentication returns 401. A missing required ability returns 403. A wrong password or stale MFA returns 422 on `password`.
- Missing or expired proof returns 423 with a `message`. A proof for the same account but a different session can include `reason: "confirmation_session_mismatch"`. Discard it and confirm again in this session.
- A 423 with password field errors can be an [account lock](/go/account-lockout). Avoid prompting in a loop.
- Confirmation, [password changes](/go/change-password), passkey confirmation submissions and export share a limit of five requests per minute per user and per IP. A 429 includes `Retry-After`. Configure `LUKK_CONFIRM_MAX_ATTEMPTS` and `LUKK_CONFIRM_DECAY`.

<!--@include: ../confirmation.md#client-->
