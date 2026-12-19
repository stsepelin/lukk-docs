# Acknowledgements

## Server — lukk-go

- [Laravel Go](https://laravel.com/go) provides the application, request authentication, routing, database and migration APIs.
- [golang-jwt](https://github.com/golang-jwt/jwt) handles JWTs. [Go Cryptography](https://pkg.go.dev/golang.org/x/crypto) provides Argon2 and bcrypt.
- [pquerna/otp](https://github.com/pquerna/otp) and [go-webauthn](https://github.com/go-webauthn/webauthn) support authenticator apps and passkeys.
- The [PHP package](https://github.com/stsepelin/lukk) defines the HTTP contract shared with the Go backend.

<!--@include: ../acknowledgements.md#client-->

## This documentation

The site uses [VitePress](https://vitepress.dev) and [Mermaid](https://mermaid.js.org). [Source and contribution instructions](https://github.com/stsepelin/lukk-docs) are available on GitHub.
