# Two-Factor Authentication

Enable `Config.TwoFactor` on the default guard and supply a stable, independent 32-byte `Config.EncryptionKey`. The standalone command takes a base64-encoded key in `LUKK_ENCRYPTION_KEY`. Generate it once with `openssl rand -base64 32` and store it with your deployment secrets.

```dotenv
LUKK_FEAT_2FA=true
LUKK_2FA_ISSUER=Example
LUKK_2FA_CHALLENGE_TTL=300
LUKK_2FA_WINDOW=1
LUKK_2FA_RECOVERY_CODES=8
```

Enrollment is off by default. Lukk still challenges previously enrolled accounts unless you explicitly set `Config.DisableTwoFactor` or `LUKK_FEAT_2FA=false`. Keep the encryption key available to verify those accounts.

## Enroll an authenticator

Send a bearer and a [confirmation proof](/go/confirmation) on both requests.

1. `POST /auth/two-factor` returns 200 with `otpauth_uri` and `recovery_codes`. Show the provisioning URI as a QR code locally and let the user save the recovery codes. Starting again replaces a pending enrollment.
2. `POST /auth/two-factor/confirm` with a string `code` returns 204 and emits `TwoFactorAuthenticationConfirmed`. Only then does login require the factor. Attempting to enroll or confirm an already enabled factor returns 409. A wrong code returns 422.

The built-in `lukk.TOTPProvider` uses six digits, SHA-1 and a 30-second step. For replay protection (RFC 6238 §5.2), the default window accepts the current step and one adjacent step on each side. Set `Config.ExactOTP` or `LUKK_2FA_WINDOW=0` for the current step only. Lukk records the last accepted step in the database, including at enrollment. Wait for a new code before signing in again.

## Complete a login

A pending [login](/go/authentication#sign-in) returns `two_factor: true` and a `challenge_token`. Within 300 seconds by default (`Config.ChallengeTTL`), send `POST /auth/two-factor-challenge` with that token and exactly one of `code` or `recovery_code`. Preserve leading zeros. Success consumes the challenge and returns a token pair with status 200.

```go
pair, err := server.CompleteChallenge(ctx, caller, lukk.Challenge{
    Token: result.ChallengeToken,
    Code: code,
})
```

Expired challenges and invalid factors return 422. Restart login for a `challenge_token` error. An unverified account blocked by policy returns 403. A TOTP [lock](/go/account-lockout) returns 423. A valid recovery code clears that lock and emits `RecoveryCodeUsed`. A possession-only passkey followed by TOTP proves possession twice and does not qualify as MFA.

The default limit is five challenge attempts per IP and per account per minute. Enrollment confirmation also uses the IP budget. Set `LUKK_2FA_MAX_ATTEMPTS` and `LUKK_2FA_DECAY` to tune these limits. A 429 includes `Retry-After`.

## Manage recovery and removal

| Request | Authorization and result |
| --- | --- |
| `GET /auth/two-factor/recovery-codes` | Bearer, with `lukk.account` on pinned grants by default. Returns 200 with `remaining` and `total` counts |
| `POST /auth/two-factor/recovery-codes` | Bearer and proof. Replaces all codes, returns 200 with `recovery_codes` and emits `RecoveryCodesGenerated`. Without enrollment, returns 409 |
| `DELETE /auth/two-factor` | Bearer and proof. Returns 204, removes the seed and recovery codes, and clears pending login challenges. Removing a confirmed factor revokes other local sessions |

A missing bearer returns 401, a missing required ability 403 and a missing proof 423. Removing an enrolled factor emits `TwoFactorAuthenticationDisabled`. For trusted Go code, `EnableTwoFactor`, `ConfirmTwoFactor` and `DisableTwoFactor` take a public subject. Authorize the subject and enforce confirmation before calling these methods.

<!--@include: ../two-factor-authentication.md#client-->
