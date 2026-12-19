# How It Works

In the default Nuxt setup, Nitro holds the tokens and calls Laravel Go on behalf of the browser. The diagram follows a password login without a second factor.

```mermaid
sequenceDiagram
    participant C as Client
    participant G as Laravel Go
    participant D as Database
    C->>G: POST /auth/login
    G->>D: Check account and create a session family
    G-->>C: Access JWT and refresh token
    C->>G: GET /user with bearer
    G-->>C: Authenticated profile
    C->>G: POST /auth/refresh
    G->>D: Consume the refresh token and record its successor
    G-->>C: New access JWT and refresh token
    C->>G: POST /auth/logout
    G->>D: Revoke the session
    G-->>C: Logout response
```

## Sign in

Send credentials to [`POST /auth/login`](./authentication). A successful response may require a [second factor](./two-factor-authentication). In that case, finish the challenge before making authenticated calls. [Passkey sign-in](./passkeys) starts with its own options request.

## Read the current user

The standalone server serves [`GET /user`](./user). In a host application you mount that route. For other protected routes, `auth.Via(lukk.Authenticate)` checks the bearer and makes the principal available to your handler. A verified identity still needs permission to perform the requested operation.

## Refresh and retry

Access tokens last 15 minutes by default. When an authenticated request needs renewal, the client can exchange its refresh token and retry once. Store the new pair together. The default 30-day family deadline stays fixed across rotations. Reuse outside the [grace window](./tokens-and-rotation) revokes the family.

## Sign out

Send the bearer and the refresh credential to end the session. In [direct mode](./transport-modes#direct-mode) the browser supplies the refresh cookie. In BFF mode Nitro reads the sealed session. Clear client state when the session ends.

Next, [run the server](./installation) and check a profile request.
