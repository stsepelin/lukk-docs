# Deployment

Use [the package](/go/installation) inside Laravel Go for application routes, multiple guards and host services. The standalone command binds to loopback. Place a trusted reverse proxy on the same host if it needs to accept external traffic.

## Prepare the service

1. Set a stable issuer, audience and signing key for each trust boundary. Set `LUKK_LOCAL_SESSIONS_ONLY=true` unless other services should be able to assert identities. Keep encryption and URL keys separate from signing keys.
2. Select a persistent writer database. Back it up with the matching encryption key secured separately. Test restore, migrations and rollback before opening traffic.
3. Restrict allowed hosts and proxy addresses. Check the client address Laravel Go actually resolves. If all traffic appears to come from the proxy, caller-based throttles will be shared. Configure trusted proxies in the host or add limits at the edge.
4. Redact bearer headers, cookies, request bodies and verification and reset URLs from access logs, tracing and exception reports. Bypass shared response caches for private routes.
5. Check clock synchronization on every node. Confirm login, refresh, a protected request and logout against the same deployment. `GET /up` on the standalone listener checks liveness. Test storage and notification delivery separately.

## Hybrid TLS

The standalone listener uses HTTP when all three TLS settings are empty. To serve HTTPS, provide a certificate chain and its matching private key in PEM files. Restrict key access to the service account and restart after rotating the pair.

```sh
export LUKK_TLS_CERT_FILE=/run/secrets/lukk-tls-chain.pem
export LUKK_TLS_KEY_FILE=/run/secrets/lukk-tls-key.pem
export LUKK_TLS_MODE=require-hybrid
go run ./cmd/lukk
```

With the file pair set, the default `prefer-hybrid` uses Go's TLS 1.3 group preferences and permits classical fallback. `require-hybrid` accepts only X25519MLKEM768, SecP256r1MLKEM768 and SecP384r1MLKEM1024. Missing files, unreadable or mismatched keys and invalid modes fail startup. Neither mode changes JWT signing, SMTP or a host application's TLS settings. Configure the public issuer and audience separately.

Use the certificate hostname and a trusted CA. Verify the negotiated group at every TLS boundary, including the public endpoint. Before requiring hybrid groups, check a connection through the actual proxy and test that classical-only connections fail. The listener limits headers to 32768 bytes. Its timeouts are 5 seconds for headers, 15 for reads, 35 for writes and 60 for idle connections.

## Storage and migrations

The loopback executable accepts a Laravel database URL in `LUKK_DATABASE_URL` for PostgreSQL, MySQL, MariaDB or SQLite. Use `mariadb://` for MariaDB so the driver selects its snapshot handling. Without it, `LUKK_DB` selects a local SQLite file. The package uses the application's connection. Declare each named `Config.Connection` in the Laravel database configuration before registration. With `New` or `NewWithDatabase`, leave the connection name empty and pass the database directly. Run `MigrateDatabase` on each separate named connection before using it. In a standalone embedding use `Connect`, `MigrateDatabase` and `NewWithDatabase`. The original SQLite helpers remain available.

The command migrates before serving and before `lukk:release` or `lukk:prune`, including the dedicated reset table when configured. Use the correct database and permissions for maintenance. SQLite serializes writers. Test concurrent logins and rotations with the production engine.

## Rotate signing keys

For an asymmetric signer, generate a new pair with a new key ID in a secure terminal. Keep private output out of deployment logs.

```sh
go run ./cmd/lukk lukk:keygen --algorithm=ES256 --kid=next
```

In a host application, distribute the new public key to all verifiers before issuing tokens with it. Set `Config.SigningKey` and `KeyID` together. Keep the retiring public key in `Previous` until old tokens and proofs have expired, including leeway. All verification keys must match the pinned algorithm. When loading PEM sources through `cfg.SetPublicKeys(activeID, sources)`, verify the resulting key set because unreadable older files are skipped.

Check `GET /auth/jwks` and allow for cache propagation. Replace the server instance when changing keys. The command reads the key files once and exposes one active signer. Plan for reauthentication if replacing that key without an overlap. Signing key rotation leaves stored TOTP and passkey encryption unchanged.

## Notifications

Set `MAIL_HOST`, `MAIL_PORT` (default 587) and `MAIL_FROM_ADDRESS`. When authentication is required, set both `MAIL_USERNAME` and `MAIL_PASSWORD`. The standalone sender requires STARTTLS and certificate verification for remote servers and for all authenticated connections. Only an unauthenticated loopback development sink can receive plaintext. Delivery is synchronous, with a ten-second timeout. For queued delivery use the installed package and a custom `Notify` callback.

Laravel Go installations can use Laravel mail. A custom `Notify(ctx, email, kind, link)` runs after commit. Monitor failures and retry safely. The HTTP response intentionally hides delivery failures.

## Maintenance

```sh
go run ./cmd/lukk lukk:prune --lockout-days=30
go run ./cmd/lukk lukk:release user@example.com --purpose=login
go run ./cmd/lukk lukk:release 42 --purpose=two_factor
```

- `lukk:release` accepts a login identifier or, for `confirm` and `two_factor`, the public user ID. Select a named guard with `--guard`. It reports a released lock or a cleared failure counter. A missing counter exits with an error. Application calls to `Server.Release` remain idempotent.
- Installed applications schedule `lukk:prune` daily unless `DisableScheduling` is set. It visits all guards and their connections, committing a separate transaction for each guard. It removes expired refresh families, expired temporary locks, stale unlocked counters (minimum one day), orphaned passkeys and expired internal records. Revoked refresh tokens stay until expiry. Linked passkeys are removed only when their owning host account is missing, including a check for accounts hidden by the authentication filter.
- `Server.PruneWithReport(ctx, days)` returns counts for refresh tokens including spent parents, lockout rows and orphaned passkeys. A custom repository with an error-only pruning method returns no count, shown as `-1` in the report and `count unavailable` at the console. `Server.Prune` returns just the error.

The command also prunes at startup and hourly. Check [retention and erasure](/go/privacy) before choosing the counter retention interval.

<!--@include: ../deployment.md#client-->
