# Introduction

Use **lukk-go** when your first-party API runs on Laravel Go. The backend checks credentials and issues access and refresh tokens. The TypeScript client handles login, renewal and logout. The Nuxt module adds composables, middleware and a server proxy.

The PHP / Go switch in the header changes the documentation. It keeps you on the same topic, including shared client pages. Existing application settings, users and sessions stay on their original backend.

## Choose a starting point

- **Try the HTTP API** with the [local server](./installation#run-locally). It creates an SQLite database and exposes a profile endpoint.
- **Integrate with an application** by registering [`lukk.Package`](./installation#install-in-laravel-go), running the migrations and adding middleware to your own routes.
- **Connect a browser** using [Nuxt](./transport-modes) or call the API from a [TypeScript client](./lukk-core).

## What the backend owns

Each login starts a session family. A short-lived access JWT authenticates requests. The server stores a digest of a longer-lived refresh secret and rotates that secret on use. See [tokens and rotation](./tokens-and-rotation) for expiry, concurrent requests and revocation.

Enable [registration](./registration), [TOTP](./two-factor-authentication), [passkeys](./passkeys) and other features as needed. Use [abilities](./abilities) to narrow grants and [step-up confirmation](./confirmation) to require recent proof for a sensitive operation.

For a new project, start with [installation](./installation). For an existing deployment, review [upgrading](./upgrading) before changing the database or client.
