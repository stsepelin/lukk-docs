---
layout: home
hero:
  name: lukk
  text: JWT authentication for Laravel Go
  tagline: Run the standalone server or add Lukk to Laravel Go, then sign in from Nuxt or TypeScript.
  actions:
    - theme: brand
      text: Install for Go
      link: /go/installation
    - theme: alt
      text: How it works
      link: /go/how-it-works
    - theme: alt
      text: View on GitHub
      link: https://github.com/stsepelin/lukk-go

features:
  - title: Sign in and manage sessions
    details: Follow a login from the first request through refresh, reuse detection and logout.
    link: /go/authentication
    linkText: Authentication
  - title: Connect Nuxt
    details: Choose between a Nitro proxy with a sealed session and a direct connection with a refresh cookie.
    link: /go/transport-modes
    linkText: Transport modes
  - title: Protect sensitive actions
    details: Require a recent confirmation before changing a password, exporting personal data or closing an account.
    link: /go/confirmation
    linkText: Step-up confirmation
---
