# Installation

Choose the standalone command for a local trial or register the package in an existing Laravel Go application. The examples use `lukk-go` v0.1.0, Go 1.27 or newer and the same Nuxt module as the PHP backend.

## Run locally

Start in an empty directory. The command creates `lukk.sqlite` there, runs migrations and listens on `127.0.0.1:8000`. Registration is off by default, so enable it for this trial.

```sh
export LUKK_SECRET="$(openssl rand -hex 32)"
export LUKK_FEAT_REGISTRATION=true
go run github.com/stsepelin/lukk-go/cmd/lukk@v0.1.0
```

From a source checkout, use `go run ./cmd/lukk` with the same environment. Keep the signing secret stable across restarts if you want to keep sessions. Set `LUKK_PORT` and `LUKK_DB` to change the listener port and database path.

### Check the API

In another terminal, check the health route and create a disposable local account. There are no seeded users. The standalone command requires at least 15 characters after normalization for new passwords. The example uses `jq` to extract just the access token without printing the token pair.

```sh
curl -fsS http://127.0.0.1:8000/up
ACCESS_TOKEN=$(curl -fsS http://127.0.0.1:8000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Sam","email":"sam@example.com","password":"local trial password","password_confirmation":"local trial password"}' | jq -er .access_token)
```

Check the authenticated profile in the same terminal.

```sh
curl -fsS http://127.0.0.1:8000/user \
  -H "Authorization: Bearer $ACCESS_TOKEN"
unset ACCESS_TOKEN
```

Expect a `data` object with the account profile. Use [login](./authentication) for subsequent requests instead of registering the account again.

## Install in Laravel Go

Add the package in the directory containing your application's `go.mod`.

```sh
go get github.com/stsepelin/lukk-go@v0.1.0
```

Set a stable `LUKK_SECRET` in the host environment, then merge the package and routes into your existing options. This example uses `os`, `github.com/stsepelin/lukk-go` as `lukk`, `go.laravel.com` as `laravel` and its `auth`, `config`, `db`, `db/sqlite`, `routing` and `web` packages.

```go
options := laravel.Options{
    Drivers: []db.Driver{sqlite.Driver},
    Packages: []laravel.Package{lukk.Package{
        Default: lukk.Config{
            Issuer: "https://api.example.com",
            Audience: "orders",
            SigningKey: []byte(os.Getenv("LUKK_SECRET")),
            Abilities: true,
        },
    }},
    Routes: laravel.Routes{API: func(r *routing.Router, _ *config.Config) {
        r.Get("/user", func(req *web.Request) *web.Response {
            return lukk.From(req).User()(req)
        })
        r.Middleware(auth.Via(lukk.Authenticate), lukk.RequireAbilities("orders.read")).
            Get("/orders", func(req *web.Request) *web.Response {
                return web.JSON(map[string]any{"owner": req.User[lukk.Principal]().AuthIdentifier()})
            })
    }},
}
```

Run the host application's migration command before accepting traffic. The package mounts `/auth` independently of the application's API prefix. The profile and orders routes above inherit that prefix. An order request needs both authentication and the [`orders.read` grant](./abilities). Configure [registration](./registration) explicitly if your application needs it.

## Connect Nuxt

For the standalone server, install the module and set an independent session secret in the Nuxt server environment.

```sh
npm install lukk-nuxt@0.13.1
export NUXT_LUKK_SESSION_PASSWORD="$(openssl rand -base64 32)"
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['lukk-nuxt'],
  lukk: {
    mode: 'bff',
    baseURL: 'http://127.0.0.1:8000/auth',
    api: { path: '/api', target: 'http://127.0.0.1:8000' },
    user: { endpoint: '/api/user' },
  },
})
```

Nitro strips the proxy prefix, so `/api/user` reaches `/user`. If a hosted route lives at `/api/user` upstream, include that prefix in `api.target`. Keep `baseURL` pointed at the auth mount. For a static Nuxt site, follow [direct mode](./transport-modes#direct-mode).

Before deployment, review [issuer and audience settings](./configuration), [storage and keys](./deployment) and [the security checklist](./security).

<!--@include: ../installation.md#module-->
