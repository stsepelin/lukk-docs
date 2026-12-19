# Registration

Enable `Config.Registration` or set `LUKK_FEAT_REGISTRATION=true` to add `POST /auth/register` to the default guard. Registration is off by default.

## Create an account

Send `name`, `email`, `password` and `password_confirmation` as JSON. With `LUKK_USERNAME=username`, also send `username`. Email becomes optional in that mode unless verification or password reset needs it.

| Response | Next step |
| --- | --- |
| 200 with a [token pair](/go/authentication#sign-in) | Use the access token |
| 200 with `two_factor` and `challenge_token` | Complete the [challenge](/go/two-factor-authentication) |
| 201 with `{"registered":true,"requires_verification":false}` | Sign in separately |
| 201 with `requires_verification: true` | Follow the [verification link](/go/email-verification) before signing in |

Automatic login is on by default. To create accounts without starting sessions, set `Config.RegisterOnly` or `LUKK_REGISTER_LOGIN=false`. Verification can independently block login. A duplicate identifier or invalid input returns 422 with field errors. The default limit is 10 attempts per IP per minute (`LUKK_REGISTER_MAX_ATTEMPTS` and `LUKK_REGISTER_DECAY`). Excess requests return 429 with `Retry-After`.

## Password policy

Registration, [password changes](/go/change-password) and [resets](/go/password-reset) apply the password rule after NFKC normalization. The standalone command requires at least 15 characters and supports a blocklist via `LUKK_PASSWORD_BLOCKLIST_FILE`. An installed package inherits Laravel Go’s application rule, with an eight-character minimum by default. Override `Config.PasswordPolicy` to set a stricter rule for Lukk.

Both backends retain NFKC for compatibility. NIST SP 800-63B-4 §3.1.1.2 recommends NFC. The built-in rules cap input at 255 characters. The standalone driver defaults to Argon2id. Hosted installations inherit Laravel’s bcrypt settings by default. With bcrypt, the normalized password must also fit in 72 bytes. Two passwords with the same character count can have different byte lengths.

## Register from Go

```go
result, err := server.Register(ctx, caller, lukk.Registration{
    Name: name, Email: email,
    Password: password, PasswordConfirmation: confirmation,
})
if err != nil {
    return err
}
```

Pass the application context and a trusted caller key. Check `result.Pair`, `result.ChallengeToken` and `result.RequiresVerification` before choosing the response. On a shared connection, `Register` joins the caller’s transaction. Wait for the outer commit before releasing credentials. Registration dispatches `auth.Registered[lukk.Principal]` and schedules verification when enabled.

Use `Config.Hooks.RegisterValidation` to add errors, `RegistrationRules` to replace validation or `RegisterUsing` to create a custom account. A custom creator must insert a new user with the supplied handle in the transaction context. Put extra application fields in `Registration.Extra`.

<!--@include: ../registration.md#client-->
