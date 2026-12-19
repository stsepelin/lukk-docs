# Multiple guards (admin + users)

Install one `lukk.Package` with a default guard for user accounts and an additional guard for admin sessions. The standalone command runs one guard. Use the Laravel Go package for multiple guards in the same process.

## Configure the guards

This example assumes a configured `admin` database connection with its own migrations and accounts. Supply independent signing keys from your secret store.

```go
pkg := lukk.Package{
    Default: lukk.Config{
        Guard: "api", Path: "auth",
        Issuer: "https://api.example.com", Audience: "users",
        SigningKey: userKey,
    },
    Guards: []lukk.Config{{
        Guard: "admin", Path: "admin/auth",
        Audience: "admin", Connection: "admin",
        SigningKey: adminKey, AccessTTL: 300,
    }},
}
```

Add `pkg` to `laravel.Options.Packages`. The guards serve `/auth` and `/admin/auth`, independent of the application’s API prefix. For separate subdomains you can reuse a path with distinct `Domain` values on **both** guards. Startup rejects overlapping routes, repeated guard names, shared audiences and duplicate refresh cookie names in cookie mode.

Omitted settings such as the issuer, connection, user provider, login field, token lifetimes and limits inherit from the default guard. Omitting `SigningKey`, `KeyID` and `Previous` also inherits signing material. Configure application hooks, custom token issuers, verifiers and response handlers per guard. To override inherited values with zero, use explicit switches such as `NoClaimDeadline` or `NoGrace`.

## Select a guard on host routes

Place `UseGuard` before `auth.Via(lukk.Authenticate)` on application routes. For a profile route, `User()` already authenticates the bearer.

```go
r.Middleware(lukk.UseGuard("admin")).Get("/admin/user", func(req *web.Request) *web.Response {
    return lukk.From(req).User()(req)
})
```

A bearer for the wrong audience receives 401. Check authorization for each admin action separately. Use `lukk.Guard(ctx, "admin")` to resolve a server outside a request or `lukk.WithGuard(ctx, "admin")` to derive a context. Handle unknown guards as errors. `lukk.GuardNames(ctx)` lists the installed guards, default first.

## What each guard owns

Additional guards serve [login, refresh, claim, logout and session deletion](/go/authentication), signing keys at `/jwks`, password confirmation and an enforced two-factor challenge. They inherit the login policy for enrolled accounts. The default guard owns registration, verification, password reset and change, factor management, passkey routes, export and deletion. An independent admin directory therefore needs its own account provisioning and recovery process.

A guard name alone does not restrict which accounts may sign in. If guards share the same account directory, they can share passwords, TOTP and recovery codes. Restrict admin membership through an appropriate provider or use separate accounts as above. [Deleting a shared account](/go/account-deletion#delete-an-account) affects sign-in on every guard using that identity.

In cookie mode the primary guard uses `__Host-refresh` and the other guard appends its name, for example `__Host-refresh-admin`. Use `BodyMode: true` to opt an additional guard out of inherited cookie mode.

## Configure the Nuxt apps

Point each deployment at its own guard and authenticated profile route. With the paths above and no API prefix, the admin app uses this configuration.

```ts
export default defineNuxtConfig({
  modules: ['lukk-nuxt'],
  lukk: {
    baseURL: 'https://api.example.com/admin/auth',
    api: { path: '/api', target: 'https://api.example.com' },
    user: { endpoint: '/api/admin/user' },
  },
})
```

The BFF removes the `/api` proxy prefix and attaches the admin bearer before forwarding to `/admin/user`. The user app uses the same proxy with `baseURL` set to `https://api.example.com/auth` and `user.endpoint` set to `/api/user`. Include any host API prefix after the proxy prefix. Keep the two BFF session cookies and sealing secrets separate, for example by deploying the apps on different hosts with independent secrets.
