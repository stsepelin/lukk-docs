# Transport Modes

Pick the transport that matches where your Nuxt app runs. Both modes use the same composables.

| Setup | Nuxt `mode` | Go `Config.CookieMode` | Refresh credential |
| --- | --- | --- | --- |
| Nuxt with Nitro | `'bff'` (default) | `false` (default) | Inside a sealed Nuxt session |
| Browser or static site | `'direct'` | `true` | HttpOnly cookie issued by Go |

## BFF Mode

The browser calls `/api/_lukk/**` on the Nuxt origin. Nitro forwards authentication calls to the Go `/auth` routes. Keep `LUKK_COOKIE_MODE=false` so Nitro can read both tokens from the response body and seal them in the browser's session cookie.

Set [`NUXT_LUKK_SESSION_PASSWORD`](./configuration#session-password) consistently on all instances. Restrict upstream access and [check the resolved client IP](./configuration#clientipheader). The proxies require a matching `Origin` or `Sec-Fetch-Site: same-origin` on requests with cookies other than GET or HEAD. Preserve the browser's original headers.

<!--@include: ../transport-modes.md#renewal-->

### Authenticating your own API in BFF

Use a fixed upstream for your protected application routes. For the standalone server use the following module options.

```ts
lukk: {
  mode: 'bff',
  baseURL: 'http://127.0.0.1:8000/auth',
  api: { path: '/api', target: 'http://127.0.0.1:8000' },
  user: { endpoint: '/api/user' },
}
```

Calling `/api/user` reaches `GET /user` with the access token supplied by Nitro. Keep auth mounts out of the application proxy, including any [additional guards](./multiple-guards). A custom Nitro route can use `getLukkAccessToken(event)` server-side. Send that bearer only to your trusted API.

<!--@include: ../transport-modes.md#direct-->

Set `LUKK_COOKIE_MODE=true` on the command or `CookieMode: true` in the package. Route `/auth/**` and `/user` to Go on the same HTTPS origin as the Nuxt site.

```ts
lukk: {
  mode: 'direct',
  baseURL: '/auth',
  user: { endpoint: '/user' },
}
```

Use [`useLukkFetch`](./use-lukk-fetch) for your application API. On a full reload the client restores the session from the refresh cookie. Any script executing on the page can access the in-memory bearer, so review the [security model](./security).

## Switching modes

Deploy the matching Go output mode and Nuxt transport together. End existing sessions before a cutover and test a fresh sign-in, reload, refresh and logout. If you also change backends, read [upgrading](./upgrading) first.
