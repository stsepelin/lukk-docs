# Local development

Start with a disposable SQLite database. From a [lukk-go checkout](https://github.com/stsepelin/lukk-go) using Go 1.27 or newer, run the following in a terminal.

```sh
unset LUKK_DATABASE_URL
export LUKK_DB="$(mktemp -d)/lukk.sqlite"
export LUKK_SECRET="$(openssl rand -hex 32)"
export LUKK_FEAT_REGISTRATION=true
go run ./cmd/lukk
```

Keep the shell open. The key stays in this shell across restarts. A new key invalidates signatures from the previous run. The server migrates the database before it starts listening. The executable has no preconfigured accounts.

## Exercise the API

In a second terminal, check the loopback listener and register a disposable user. The example discards the response body to keep tokens out of terminal logs.

```sh
curl -fsS http://127.0.0.1:8000/up
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H 'Content-Type: application/json' \
  --data '{"name":"Taylor","email":"taylor@example.test","password":"local-only-example-123","password_confirmation":"local-only-example-123"}' \
  http://127.0.0.1:8000/auth/register
```

A fresh default registration returns 200 and issues a session. Repeating the same registration gives 422. To sign in again, post `email` and `password` to `/auth/login`. Read `GET /user` with the access token as a bearer. The authenticated user endpoint lives outside `/auth`.

## Test optional features

- For TOTP, set `LUKK_FEAT_2FA=true` and generate `LUKK_ENCRYPTION_KEY` once with `openssl rand -base64 32`. Preserve that key when restarting with the same database.
- For passkeys, use a browser origin accepted by WebAuthn. Set the RP ID to the domain and list the exact browser origin in `LUKK_PASSKEY_ORIGINS`. A changed port means a different origin.
- For mail, point `MAIL_HOST` and `MAIL_PORT` at a local development sink and set `MAIL_FROM_ADDRESS`. Configure the relevant [verification or reset settings](/go/configuration#verification-reset-and-mail).
- For direct cookies, prefer a trusted local HTTPS origin. A local HTTP test can set `LUKK_COOKIE_SECURE=false`. Check the unprefixed cookie name when debugging.

## Troubleshooting

If another process owns port 8000, change `LUKK_PORT`. Update `LUKK_ISSUER` and `LUKK_AUDIENCE` separately. If calls get 429, wait for `Retry-After`. Restarting the process leaves counters in the database.

For a new test run, stop the server and point `LUKK_DB` at another empty directory. If `LUKK_DATABASE_URL` is set, it overrides that path. Never use a production database for development or conformance tests.
