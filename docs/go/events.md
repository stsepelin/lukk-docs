# Events

Each Lukk notification is a `lukk.Event`. Use `Kind` to select events. Every event includes `Guard`, with the numeric local `UserID` and `FamilyID` when available. An identifier-only lock can have a zero user ID. Empty fields carry no evidence of an account or session.

## Subscribe

Set `Hooks.OnEvent` on a guard, or register a Laravel Go listener in the application. This example records an aggregate signal without logging the family or identifier.

```go
cfg.Hooks.OnEvent = func(ctx context.Context, e lukk.Event) {
    if e.Kind == lukk.RefreshTokenReused {
        slog.WarnContext(ctx, "Refresh token reuse", "guard", e.Guard)
    }
}
```

An installed package calls the hook before Laravel Go dispatch. Use `laravel.Listen(func(ctx context.Context, e lukk.Event) error { ... })` for a framework listener. Registering both for the same work can duplicate notifications.

## RefreshTokenReused

The server emits this event when it revokes a family for replay outside grace. `FamilyID` identifies the affected family and `Reason` is `reuse`. A further request against an already revoked family does not issue another replay event. `Config.OnReuse(familyID)` runs first after commit. Alert on reuse without including tokens in the notification.

## RefreshFamilyForked

This event reports a high number of live successors. Unlike `RefreshTokenReused`, it can occur during legitimate concurrent refreshes. Compare the count with your [configured threshold](./configuration#token-lifetimes) before taking action.

## Session and authorization events

| Kind | When and how often | Additional data |
| --- | --- | --- |
| `RefreshFamilyForked` | Each grace rotation above the live-token threshold | `FamilyID`, `LiveTokens` |
| `SessionUnclaimed` | On revocation for missing the first-use deadline | `FamilyID` |
| `TokenAbilityDenied` | Each denied ability check that dispatches the event | `Ability`, `Required` and `RequiresAll` |

## Authenticator events

| Kind | When and how often | Additional data |
| --- | --- | --- |
| `PasskeyRegistered` | Each new credential | `CredentialID` and personal label `Name` |
| `PasskeyDeleted` | Each credential explicitly removed, including reset removals | `CredentialID` |
| `PasskeyCloneDetected` | Each rejected signature counter regression | `CredentialID` |
| `PasswordChanged` | Each successful authenticated password change | Session context |
| `TwoFactorAuthenticationConfirmed` | On completing enrollment | Session context |
| `TwoFactorAuthenticationDisabled` | On disabling the factor | Session context |
| `RecoveryCodesGenerated` | Each successful regeneration after enrollment | Session context |
| `RecoveryCodeUsed` | Each successful redemption | `Remaining` count |

Send independent notifications for authenticator binding and changes. Avoid including codes, links or device labels.

## Account events

| Kind | When and how often | Additional data |
| --- | --- | --- |
| `AccountLocked` | Each counter that reaches a lock | `Purpose` and `Subject` |
| `AccountReleased` | Each active lock explicitly cleared, excluding expired locks and failure-only counters | `Purpose` and `Subject` |
| `AccountDeleting` | Once per disposal attempt, inside the transaction | Account and session context |
| `AccountDeleted` | After successful disposal | `Identifier`, the personal login identifier |

Password login can lock both a folded identifier (`idn:sha256:…`) and an account (`id:…`). Other purposes use the public subject. Count the account event for user notifications to avoid duplicate notices. Identifier digests are still linkable.

## Delivery and queues

`AccountDeleting` requires a synchronous listener. Use its transaction context for related writes. A returned Laravel listener error rolls back disposal. The prior session revocation stays committed. A void hook cannot return an error.

Other Lukk transaction events are dispatched after commit. Listener errors are logged and cannot undo the write. Queue a minimal, allowlisted projection for follow-up work. Treat IDs, credential metadata, login identifiers and IPs as sensitive. Use idempotent handlers and a transactional outbox if losing a notification is unacceptable. In-process dispatch has no durable delivery guarantee.

## Laravel Go authentication events

- Password attempts emit Laravel's `auth.AttemptingLogin`, `auth.LoginFailed[lukk.Principal]`, `auth.LoginThrottled` and `auth.CredentialsValidated[lukk.Principal]` as applicable. A completed session emits `auth.LoggedIn[lukk.Principal]` and `auth.UserAuthenticated[lukk.Principal]` after commit. A pending challenge or a refresh does not emit a new login. The request guard also emits `UserAuthenticated` on successful bearer authentication.
- A successful reset notification emits `auth.PasswordResetLinkSent[lukk.Principal]`. A password change emits `auth.OtherDevicesLoggedOut[lukk.Principal]` after revocation.
- The installed package also dispatches Laravel Go’s `auth.Registered[lukk.Principal]`, `auth.EmailVerified[lukk.Principal]` and `auth.PasswordReset[lukk.Principal]`. Verification is idempotent. A password reset dispatches a deletion event per removed credential when `RevokePasskeysOnReset` is enabled.

`AttemptingLogin` carries the submitted login. `LoginThrottled` includes the login, IP and retry delay. `LoginFailed` includes the login and an optional principal. User-bearing events carry a principal when available. These authentication signals can fire during processing. Avoid queuing the entire framework payload or counting every bearer authentication as a new session.
