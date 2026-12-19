# Account Deletion & Export

Both routes are enabled on the default guard. Set `Config.DisableAccountDeletion` or `LUKK_FEAT_ACCOUNT_DELETION=false` to remove both. Require the user to [confirm](/go/confirmation) before requesting either operation.

Send the bearer and `X-Lukk-Confirmation` proof together. Missing authentication returns 401. A [pinned token](/go/abilities) without `lukk.account.delete` receives 403 even when other account gates are disabled. Missing, expired or mismatched proof returns 423. A pinned client using password confirmation also needs `lukk.account` to obtain the proof.

## The export

`GET /auth/account/export` returns 200 with a JSON object. The request shares the confirmation budget of five per user and per IP each minute. A 429 includes `Retry-After`.

| Field | Contents |
| --- | --- |
| `account` and `generated_at` | Public ID, login identifier and export time |
| `sessions` | Retained session history for this guard, including timestamps and authentication methods. The default repository reports individual refresh records |
| `passkeys` | Credential IDs, names, creation and last-use times, AAGUIDs and transports |
| `two_factor` | Enabled and pending state, confirmation time and recovery codes remaining |
| `lockouts` | Retained lockout metadata |
| `password_reset` | Request time if a record remains, otherwise null. An expired request may remain until pruning |

The export omits raw tokens, password hashes, TOTP seeds, recovery secrets and stored WebAuthn credentials. Treat the response as private. For requests under GDPR Articles 15 and 17, review application-owned data and retention obligations separately.

## Delete an account

`DELETE /auth/account` returns 204 on success. Lukk commits revocation before erasing the account. If disposal fails, the sessions already revoked stay revoked. After taking the account lock again, Lukk checks that the account still matches the original request.

`AccountDeleting` runs inside the disposal transaction. Use `Config.Hooks.DeleteUserUsing` to replace default user deletion, including any policy for retained identity fields. `AccountDeleted` follows a successful commit. Make external cleanup retryable and handle application records, backups and retention policies separately.

For [multiple guards](/go/multiple-guards), erasure targets the selected guard’s session history. Deleting a shared identity prevents authentication on sibling guards too. Their retained session history can remain until expiry and pruning. Custom repositories should use `lukk.ErasureGuard(ctx)` to identify the guard being erased.

## Trusted application calls

`server.ExportAccount(ctx, subject)` returns a map and `server.DeleteAccount(ctx, subject)` performs disposal. Both take a public subject. The caller must independently verify authorization and recent confirmation before invoking either method.

<!--@include: ../account-deletion.md#client-->
