# Architecture

The Go module exposes a reusable Laravel Go package and a standalone loopback API. Both call the same authentication actions. The PHP package and Go module implement a common HTTP contract with independent storage.

## Layer map

| Location in [lukk-go](https://github.com/stsepelin/lukk-go) | Responsibility |
| --- | --- |
| `cmd/lukk/`, `internal/settings/` | Command entry point, environment parsing, listener, TLS, SMTP and startup tasks |
| `package.go`, `guard_config.go` | Laravel Go registration, guard selection, inheritance and service resolution |
| `config.go`, `options.go` | Per-guard settings, validation, hooks and provider defaults |
| `routes.go`, `middleware.go` | Route registration, bearer checks, authorization gates and HTTP responses |
| `authentication.go`, `passwords.go`, `step_up.go` | Login and registration actions, password policy and recent confirmation |
| `sessions.go`, `mint.go`, `tokens.go`, `rotation.go`, `logout.go` | Session creation, signing, refresh and revocation |
| `enrollment.go`, `twofactor.go`, `passkeys.go` | TOTP, recovery and WebAuthn operations |
| `user_provider.go`, `models/` | Account identity, public subjects and database records |
| `contracts.go`, `database.go`, `database/migrations/` | Repository contracts, database connections and schema |
| `events.go`, `commands.go` | Audit events and maintenance commands |
| `testdata/`, `scripts/` | Cross-backend traces, database checks and mutation testing |

## Request lifecycle

The router selects a guard. A protected request verifies the token before loading its account and checking local session state. The action performs its own authorization and validation. A successful login starts a family only after completing any required second factor.

Expected refusals can commit security state. For example, an out-of-grace refresh replay must revoke the family even though the response is 401. A storage error rolls back the transaction. Repositories receive the selected connection and transaction context. The caller owns commit and rollback. [Events](/go/events) describes the synchronous deletion exception and post-commit dispatch.

## Integration choices

Use `lukk.Package` to register guards, framework events and maintenance commands. A host can also mount routes on an existing Laravel Go router. The following example assumes a long-lived router, a configured `cfg` and a startup function that returns an error. Arrange for the database to close at shutdown.

```go
db, err := lukk.Open("lukk.sqlite")
if err != nil { return err }
if err := lukk.Migrate(ctx, db); err != nil { return err }
auth, err := lukk.New(db, cfg)
if err != nil { return err }
auth.Routes(router.Prefix("/auth"))
router.Get("/user", auth.User())
router.Get("/orders", auth.Protect(func(r *web.Request, p lukk.Principal) *web.Response {
    if !p.Can("orders.read") {
        return web.JSON(map[string]string{"message": "Forbidden"}).WithStatus(403)
    }
    return web.JSON(map[string]any{"owner": p.AuthIdentifier()})
}))
```

Use a stateless API group. Protect operations with the [required abilities](/go/abilities) and confirmation where appropriate. A custom installation must arrange [pruning](/go/deployment#maintenance).

## Conformance

The [PHP test inventory](https://github.com/stsepelin/lukk-go/blob/main/PHP_TESTS.md) maps PHP behaviors to Go tests. Matching route names alone cannot establish behavioral equivalence. The integration suite also replays recorded scenarios, resolving fresh credentials and checking status codes, validation errors, headers, token metadata, replay, expiry and recovery.

From the Go checkout, use the local integration suite for recorded cases. The inventory comparison also needs the sibling PHP checkout.

```sh
go test -count=1 -tags integration ./...
go test -count=1 -tags conformance -run '^TestPHP(Contract|TestInventory)$' -v
```

Run `scripts/compare-php.sh` with the sibling Composer installation and local `php:8.5-cli-bookworm` Docker image for a fresh comparison. `scripts/compare-cases.sh` also needs PHP CLI and a disposable PostgreSQL 17 container on port 55432. Compare the TypeScript and Nuxt clients separately using the sibling JavaScript workspace.

```sh
go test -count=1 -tags conformance -run '^TestClient$' -v
go test -count=1 -tags 'integration conformance' -run '^Test(PasskeyAction|ExternalPasskey|PHPCredential)Conformance$' -v
LUKK_RUN_NUXT=1 go test -count=1 -tags conformance -run '^TestNuxt$' -timeout 12m -v
```

The browser suite requires built client packages, OpenSSL, Playwright Chromium and free loopback ports 3100, 3101, 8010 and 8443. For real database concurrency run `scripts/databases.sh --mariadb --coverage` with Docker. Use only disposable test databases.

These checks cover observed behavior. They do not make PHP model subclasses, service bindings, session rows or credentials interchangeable. Never alternate backends within a session.
