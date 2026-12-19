# Change Password

Use `POST /auth/password` to change a password while signed in. For a forgotten password, use [password reset](/go/password-reset). Password changes are enabled on the default guard. Set `Config.DisableChangePassword` or `LUKK_FEAT_CHANGE_PASSWORD=false` to remove the route.

## Submit a change

Send a bearer and three JSON fields, `current_password`, `password` and `password_confirmation`. A [pinned token](/go/abilities) needs `lukk.account` under the default policy. The new password must differ from the current one and meet the [password policy](/go/registration#password-policy).

The request verifies the current password directly. A [confirmation proof](/go/confirmation) cannot replace it. If the account requires recent MFA, sign in again with the second factor or a verifying passkey before submitting the change.

A successful change returns 200 with `{"status":"password-changed"}`. Lukk keeps the current local family, revokes the other local sessions on this guard, clears outstanding challenges and resets login and confirmation counters. It emits `PasswordChanged` and `auth.OtherDevicesLoggedOut[lukk.Principal]`.

| Status | Meaning |
| --- | --- |
| 401 or 403 | Invalid bearer or missing ability |
| 422 | Incorrect current password, stale MFA or invalid new password. Inspect `errors` by field |
| 423 | Password [confirmation lock](/go/account-lockout) |
| 429 | Shared confirmation budget exhausted. Wait for `Retry-After` |

The default budget is five per IP and per user each minute. Tune `LUKK_CONFIRM_MAX_ATTEMPTS` and `LUKK_CONFIRM_DECAY`.

## Call from Go

```go
err := server.ChangePassword(ctx, caller, access, lukk.PasswordChange{
    CurrentPassword: current,
    Password: password, PasswordConfirmation: confirmation,
})
```

Use the resolved caller address and the raw access token. The action reserves the attempt before hashing, then rechecks the account, live session and stored hash before saving the replacement. Handle expected refusals as `*lukk.AuthError`.

<!--@include: ../change-password.md#client-->
