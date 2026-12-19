# The User

The standalone command serves `GET /user`. In a Laravel Go application, register a profile route in the API router. Set the client’s user endpoint to include any API prefix used by your application.

```go
r.Get("/user", func(req *web.Request) *web.Response {
    return lukk.From(req).User()(req)
})
```

The handler checks the bearer, returns 401 with `{"message":"Unauthenticated."}` if authentication fails and sets `Cache-Control: no-store`. A successful response uses a `data` envelope.

```json
{
  "data": {
    "id": 42,
    "email": "alex@example.com",
    "name": "Alex",
    "email_verified": true,
    "abilities": ["orders.read"],
    "token_pinned": false
  }
}
```

Empty names and usernames are omitted. `email_verified` is null for accounts that do not support verification. When the [abilities](/go/abilities) fields are absent, the request has no reported grant. An empty array explicitly grants nothing.

## Use the authenticated principal

On a host route, authenticate with `auth.Via(lukk.Authenticate)`. Read the resulting `lukk.Principal` with `req.User[lukk.Principal]()` or `auth.User[lukk.Principal](req)`. The principal holds the request’s guard, family and verified grant. Use `AuthIdentifier()` for the public subject and `ID` for the local database key. The default JSON ID is numeric. UUID and ULID subjects are strings.

To add profile fields, embed `lukk.UserResource` and initialize it with the authenticated principal’s `Resource()`. This preserves the public ID and the request’s scope.

```go
r.Middleware(auth.Via(lukk.Authenticate)).Get("/profile", func(req *web.Request) *web.Response {
    p := req.User[lukk.Principal]()
    data := struct {
        lukk.UserResource
        Name string `json:"name"`
    }{p.Resource(), p.Name}
    return web.JSON(map[string]any{"data": data}).WithHeader("Cache-Control", "no-store")
})
```

Keep the persisted `models.User` private. It contains a password hash and factor state. If an application policy looks up the current token by model, add `lukk.RecordToken()` after `auth.Via(lukk.Authenticate)`. A standalone `server.Protect` handler already records the token.

<!--@include: ../user.md#client-->
