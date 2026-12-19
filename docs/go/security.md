# Security

Define which services can issue identities, where tokens travel and which guard owns the data before deploying. A trusted signer can assert an identity, its abilities and its authentication methods. Keep that authority narrowly scoped.

## Standards mapping

| Control | Reference and scope |
| --- | --- |
| Pin the signing algorithm and check issuer, audience, type and expiry | RFC 7519 and RFC 8725. Explicit `at+jwt` typing separates access tokens from other proofs |
| Access claims | RFC 9068 shape only. Lukk has no OAuth client or `client_id` |
| HMAC secret size | RFC 7518 §3.2. Use a random key at least as long as the hash output |
| Opaque refresh tokens, rotation and family revocation | RFC 9700 §4.14.2 with a deliberate [grace window](/go/tokens-and-rotation#a-deliberate-deviation-from-the-spec) |
| Sign-in evidence | RFC 8176 [authentication methods](/go/tokens-and-rotation#the-amr-claim) |
| Authenticator binding and notifications | NIST SP 800-63B-4 §4.1.2.1. The host delivers independent notices using [events](/go/events#authenticator-events) |
| Opt-in consecutive failure limits | NIST SP 800-63B-4 §3.2.2. The host owns authenticator disabling and rebinding |
| Time-based codes | RFC 6238. The default window accepts the current 30-second step and one neighboring step on either side. Go tracks consumed steps and repeated codes |
| WebAuthn | Level 3 §4, §6.1.1 and §7.1–7.2. Check RP, origin, credential owner and signature counter. Only trusted user verification establishes MFA |

## Signing keys

Use [the configuration reference](/go/configuration#signing-and-encryption) to choose one algorithm per verifier. HS256, HS384 and HS512 require a shared secret. Every service holding that secret can sign. For public verification use RS256, RS384 or RS512 with at least 2048-bit RSA, or ES256, ES384 or ES512 with P-256, P-384 or P-521 respectively. Check support across consumers before selecting ES512.

Distribute only public keys through `GET /auth/jwks`. A key ID selects a trusted local key. Keep private keys immutable and reload the service after rotation. Follow [the deployment sequence](/go/deployment#rotate-signing-keys).

### ML-DSA

The Go signer also supports ML-DSA-44, ML-DSA-65 and ML-DSA-87. The key generator emits seed-only PKCS #8 private keys. Public JWKs use `AKP` and signatures use an empty context. Verify key format, algorithm support, token sizes and header limits across every consumer before deploying. Test the largest real token through the full proxy chain. A single oversized Authorization header can make an otherwise valid login unusable.

[Hybrid TLS](/go/deployment#hybrid-tls) negotiates transport key exchange separately. Enabling it does not change JWT signatures, certificate signatures, password hashes, WebAuthn credentials or SMTP.

## Password storage

The standalone command requires at least 15 Unicode code points after NFKC normalization. Password input is capped at 255 characters. Bcrypt also limits the normalized value to 72 bytes. Update validation hints in your clients. Registration, changes and resets apply the same rule. Existing passwords remain usable for sign-in and confirmation. Installing the library in a Laravel Go application leaves the host policy in control.

Set `LUKK_PASSWORD_BLOCKLIST_FILE` to a trusted local UTF-8 file of common, compromised and service-specific values. Put one complete value per line, without a header or comments. Spaces and case matter. Empty lines are skipped. The server indexes the NFKC-normalized entries in memory at startup and compares entire candidate passwords locally. Keep the list sized for the server's memory budget, refresh it regularly and restart to apply changes. A missing, empty, unreadable or malformed configured list stops startup. Leaving the variable unset applies the length rule alone. Use a maintained blocklist when deploying password authentication.

- Select `argon2id` or `bcrypt` with `Config.PasswordDriver` or the standalone `LUKK_PASSWORD_DRIVER`. An explicit `PasswordCost` or `BCRYPT_ROUNDS` selects bcrypt when the driver is omitted. Laravel Go packages inherit the application's bcrypt cost by default. Explicitly select Argon2id only if every consumer of the host password column supports it.
- Both drivers verify supported bcrypt and Argon2id credentials. Successful logins can raise work factors within the selected algorithm. Go never rehashes Argon2id as bcrypt on login. To upgrade bcrypt rows during successful login, select Argon2id and enable `Config.MigrateBcrypt` or `LUKK_MIGRATE_BCRYPT=true`. Login uses the password spelling that verified, only after a full match. An old password matching only its first 72 bytes requires a reset.
- To disable all login rehashing, set `Config.RehashOnLogin = new(false)` or `LUKK_REHASH_ON_LOGIN=false`. Additional guards inherit the primary guard's policy unless overridden. Plan the rollout for all guards sharing a password column.
- Argon2id defaults to 65536 KiB, four passes and one lane. Tune `Config.Argon2id` using `Argon2idOptions{Memory: 65536, Time: 4, Threads: 1}` or the standalone variables `LUKK_ARGON_MEMORY`, `LUKK_ARGON_TIME` and `LUKK_ARGON_THREADS`. Zero selects the default. New hashes require 19456–131072 KiB, 2–8 passes and 1–4 lanes. The process admits two concurrent Argon2id derivations across all guards. Benchmark memory, concurrency and login timing under load, including the cost of checking each imported recovery code.
- Argon2id verification accepts PHP's version 19 PHC format with a 16-byte salt, 32-byte output and the same upper limits. Older records can use as little as eight KiB per lane and one pass. Malformed or excessive parameters fail before allocation. Bcrypt costs must be 4–16, with 12 as the bcrypt default and at least 10 recommended in production. Inventory stored formats and work factors before switching. See the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

## Known limitations

- **Concurrent rotation.** A copied refresh secret can obtain a sibling during the default 30-second grace window. Immediate replay revocation would also terminate genuine concurrent sessions. Monitor forks and shorten grace only after testing retries. Even zero allows same-second retries.
- **Trusted co-issuers.** A trusted external JWT without a token or family ID can remain usable until expiry. Accepting it supports existing issuers. Require local sessions when independent issuance is unnecessary.
- **Lockout.** Automatic lockout is opt-in because it also lets an attacker lock a known account. Throttling alone does not impose a permanent consecutive-failure cap. Plan [release and recovery](/go/account-lockout) before enabling it.
- **Passkey counters.** A stored zero cannot prove a regression for synchronized authenticators. Rejecting every zero would exclude those authenticators. Monitor clone events once the counter is positive.
- **Account disposal.** Revocation commits before erasure so a failed delete cannot restore old sessions. Data in other guards, application tables and backups can outlive that transaction. Verify [retention](/go/privacy).
- **Separate writers.** A reset broker in another database cannot commit atomically with the account writer. Broker redemption can succeed before a failed account commit, requiring a new link. Prefer one writer when isolation is unnecessary.

## Security checklist

- [ ] Pin issuer, audience and algorithm. Decide whether to require local families. Keep signing, notification and encryption keys separate.
- [ ] Verify HTTPS and proxy handling at every hop. Keep host-only cookies Secure and redact credentials and links from logs.
- [ ] Configure the login limit, password blocklist and failure timeboxes. Benchmark the chosen work factors under concurrent traffic.
- [ ] Verify passkey origins and RP ID. Preserve encryption keys and test recovery before enabling MFA.
- [ ] Test expiry, replay, logout, confirmation, revocation and guard isolation with the production database engine.
- [ ] Monitor notification delivery, replay alerts and pruning. Exercise key rotation and restore with a disposable copy.
