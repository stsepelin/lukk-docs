# Privacy and retention

Lukk stores authentication records. An application can also hold profile data, billing records, audit logs, backups and data at service providers. Map each store to a purpose, retention period and owner. Include the relevant stores when handling a request.

<!--@include: ../privacy.md#data-->

## What the backend holds

| Data | Retention and use |
| --- | --- |
| Account | Local ID, public subject, login identifier, profile fields, password hash, verification time and grants. The provider determines which fields belong to the host |
| Sessions | Family and token identifiers, token digests, deadlines, rotation and revocation times, grants and sign-in evidence. Spent and revoked records remain until expiry and pruning |
| Authenticators | Encrypted TOTP seeds, replay state, recovery code hashes and sealed passkey credentials. Labels, transports, AAGUIDs and timestamps can identify devices |
| Challenges and resets | Short-lived challenge state and reset requests. An expired reset request can remain visible until pruning |
| Abuse prevention | Caller and identifier buckets, attempt counts, lock state and dates. Hashing an identifier still permits correlation |
| External delivery | Verification and reset messages, notifications, audit listeners and shared revocation caches have separate retention policies |

Avoid recording passwords, authorization headers, cookies, one-time codes, request bodies or signed links. Configure redaction at every proxy and monitoring service. Review [event metadata](/go/events) before forwarding it.

## Respond to requests

When handling a request under the GDPR, include the application and its service providers in your review.

<!--@include: ../privacy.md#requests-->

### Access and portability

On the primary guard with account deletion enabled, `GET /auth/account/export` requires a bearer and recent [confirmation](/go/confirmation). A pinned session needs `lukk.account.delete` under the default gates. Return the resulting JSON only through an authenticated channel.

| Field | Contents |
| --- | --- |
| `account`, `generated_at` | Public ID, login identifier and export time |
| `sessions` | Retained token history with IDs, timestamps and `amr`. A family-only repository supplies family records instead |
| `passkeys` | Credential IDs, names, creation and last-use times, AAGUIDs and transports |
| `two_factor` | Enabled and pending flags, confirmation time and remaining recovery count |
| `lockouts` | Account lockout records |
| `password_reset` | Request time for the current address, or null |

The response omits password hashes, token secrets, recovery values, TOTP seeds and sealed credentials. Treat the export itself as sensitive. Trusted host code can call `server.ExportAccount(ctx, subject)` after independently checking authorization and step-up. Collect additional application records separately.

### Erasure

`DELETE /auth/account` uses the same authorization and confirmation requirements. The server commits session revocation for the initiating guard first. It then locks and rechecks the account, runs `AccountDeleting` and disposes of the selected records. A successful request returns 204. If disposal fails, the initiating guard's previous sessions stay revoked. Investigate before retrying.

[Multiple guards](/go/multiple-guards) can share one account. Removing that identity prevents sibling sessions from authenticating. Sibling session history can remain until expiry and pruning. A custom `DeleteUserUsing` hook must handle retained identity fields. Include separate stores, linked host models and backups in the erasure procedure.

## Retention checks

Include [Nuxt browser storage](./transport-modes#direct-mode) in your inventory. In 0.13.1 a pending direct logout can store a scoped digest of a session family ID for one minute. Earlier versions stored the ID itself. The shared sign-in timestamp lasts up to 24 hours. Treat these as pseudonymous data. A suspended tab can defer physical cleanup.

Schedule [pruning](/go/deployment#maintenance), review its counts and investigate missing runs. A manual lock persists until release. Keep a record of what was removed, what was retained and why. Apply pending erasures after a backup restore. Export and deletion endpoints cover only Lukk's part of a wider privacy process.
