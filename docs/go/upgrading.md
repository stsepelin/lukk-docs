# Upgrading

`github.com/stsepelin/lukk-go` v0.1.0 is the first tagged release. New installations can start with [installation](./installation). For an earlier checkout, compare the [migration history](https://github.com/stsepelin/lukk-go/blob/main/UPGRADE.md) with your database before updating.

## Existing Go installations

1. Back up the database and test restoration. Apply the package migrations on a copy with the same driver. The standalone command runs migrations on startup. A hosted application uses its own migration command.
2. Review [guard paths](./multiple-guards) and passkey ownership. Credentials without a trusted guard assignment require backfilling or re-enrollment in multi-guard setups.
3. Check [password settings](./configuration#passwords) and identifiers. The standalone command defaults to Argon2id for new hashes. Existing lowercased identifiers may require `LUKK_LOWERCASE_IDENTIFIERS=true`.
4. Check [local issuance and co-issuers](./tokens-and-rotation#trusted-co-issuers). Finish migrating all writers before accepting externally issued tokens.
5. Test login, rotation, logout and account recovery with the [deployed configuration](./deployment). Keep a rollback plan for both code and schema.

## Connecting an existing Nuxt application

Update `lukk-nuxt` and, if installed directly, `lukk-core` together. For 0.13.1, review [the client upgrade guide](https://github.com/stsepelin/lukk-js/blob/main/UPGRADE.md). Version 0.13.0 introduced multi-cookie sessions and stricter proxy checks. Version 0.13.1 replaces a raw family ID in a direct-mode logout note with a scoped digest.

Check both `baseURL` and `api.target` in [BFF mode](./transport-modes#bff-mode). Test the profile endpoint and any application route prefixes in addition to the auth endpoints.

## Moving from PHP

The PHP and Go packages use separate schemas and credential storage. Changing the upstream leaves accounts and sessions in the original database. Never alternate backends for one session.

A new project needs no import. If your application already has users, review the [offline import procedure and its limits](https://github.com/stsepelin/lukk-go/blob/main/UPGRADE.md#importing-php-accounts-offline) before moving accounts. Plan for a fresh sign-in. For an upgrade within PHP, use the [PHP upgrade guide](/upgrading).
