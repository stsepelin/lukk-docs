# Passkeys

To enable WebAuthn on the default guard, configure the relying party ID, the allowed browser origins and a stable encryption key. The RP ID is a domain name. Each origin includes the scheme and any non-default port. Use the site where the browser runs the ceremony.

```go
cfg.RPID = "example.com"
cfg.RPName = "Example"
cfg.Origins = []string{"https://app.example.com"}
cfg.EncryptionKey = encryptionKey
```

Supply 32 raw bytes in Go. The standalone command accepts `LUKK_PASSKEY_RP_ID`, `LUKK_PASSKEY_RP_NAME`, comma-separated `LUKK_PASSKEY_ORIGINS` and a base64-encoded `LUKK_ENCRYPTION_KEY`. Keep the key stable across deployments.

`Config.UserVerification` (`LUKK_PASSKEY_UV`) defaults to `required`. Other values are `preferred` and `discouraged`. Only credentials that establish user verification at enrollment and verify the current assertion can count as MFA. `Config.PasskeyTTL` (`LUKK_PASSKEY_CHALLENGE_TTL`) defaults to 300 seconds. The server allows 30 additional seconds for delivery.

## Split-domain BFF deployments

If Nuxt serves `https://app.example.com` and Go serves `https://api.example.com/auth`, the browser creates and uses the credential on the Nuxt site. Configure the standalone server for that browser origin.

```dotenv
LUKK_PASSKEY_RP_ID=example.com
LUKK_PASSKEY_RP_NAME=Example
LUKK_PASSKEY_ORIGINS=https://app.example.com
```

For credentials limited to that host you can choose `app.example.com` as the RP ID before enrolling users. Keep the chosen RP ID stable. For local development, include the port in the origin, for example `http://localhost:3000` with RP ID `localhost`. Use HTTPS in production.

## Register and manage credentials

Send a bearer and a fresh [confirmation proof](/go/confirmation) for registration and deletion.

1. `POST /auth/passkeys/registration-options` returns 200 with creation options directly. Decode the binary fields and call `navigator.credentials.create`.
2. `POST /auth/passkeys` with the serialized `credential` and optional `name` returns 204. Lukk emits `PasskeyRegistered`. Registration uses the session’s pending challenge.
3. `GET /auth/passkeys` needs a bearer and returns 200 with `{"passkeys":[…]}`. Entries contain `id`, `name` and `last_used_at`. Listing does not require confirmation.
4. `DELETE /auth/passkeys/{credentialId}` returns 204. Removing an owned credential emits `PasskeyDeleted` and revokes other local sessions. A missing credential is a no-op.

## Sign in or confirm

Both flows start with a POST that returns 200 with `ceremony_id` and `options`. Use the options with `navigator.credentials.get`, then POST the same `ceremony_id` and serialized `credential`. Request fresh options for a new attempt.

| Flow | Start | Finish | Success |
| --- | --- | --- | --- |
| Discoverable login | `/auth/passkeys/login-options` | `/auth/passkeys/login` | 200 with a [token pair or pending second factor](/go/authentication#sign-in) |
| Bearer confirmation | `/auth/confirm-passkey/options` | `/auth/confirm-passkey` | 200 with `confirmation_token` |

For direct calls use `StartPasskeyLogin` and `FinishPasskeyLogin`, or `StartPasskeyConfirmation` and `FinishPasskeyConfirmation`. Both finish methods accept `lukk.PasskeyAssertion{CeremonyID: id, Credential: credential}`. For login, check `LoginResult.Pair` before granting access.

## Refusals and limits

A missing bearer on a protected operation returns 401. Listing and both confirmation routes require `lukk.account` on pinned tokens by default. Missing scope and blocked unverified accounts return 403. Missing proof returns 423. Invalid or expired ceremonies return 422. A signature counter regression flagged by the authenticator library rejects the assertion and emits `PasskeyCloneDetected`. Investigate this signal before drawing conclusions about a cloned credential (WebAuthn Level 3 §6.1.1).

Login options, login submissions and confirmation options share 30 requests per IP per minute (`LUKK_PASSKEY_MAX_ATTEMPTS`, `LUKK_PASSKEY_DECAY`). Confirmation submissions use the [confirmation budget](/go/confirmation#protect-an-application-route). Throttling returns 429 with `Retry-After`.

<!--@include: ../passkeys.md#client-->
