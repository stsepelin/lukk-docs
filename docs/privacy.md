# Privacy and retention

Use this checklist when deploying PHP or Go behind a Nuxt application. It covers the data handled by authentication. The controller determines the purposes, legal bases, recipients, retention periods and applicable rights for the entire service. See [EDPB guidance on individual rights](https://www.edpb.europa.eu/sme-data-protection-guide/respect-individuals-rights_en) and the [official GDPR text](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng), especially Articles 5, 6, 12–20, 25 and 32–34.

<!-- #region data -->

## Minimize data at each boundary

| Boundary | What to check |
| --- | --- |
| Identity provider | Map the guard, provider, connection and public subject. The same numeric ID can name different people in different stores. Restrict profile fields to those each client needs. |
| PHP and Go | Treat account IDs, device labels, credential IDs, session history, network addresses and identifier digests as potentially personal. A deterministic hash can still be matched to a known email. Keep secrets and encryption keys separate from database backups. |
| Nuxt and Vue | Only serialize fields safe for the current browser. Review the user resource, SSR payload, error pages, client state, analytics and crash reporting. Never render user input as a Vue template. Avoid prerendering authenticated pages. |
| Reverse proxy and CDN | Honor `Cache-Control: no-store` on sensitive responses. Preserve `Vary: Cookie` on personalized renders and bypass shared caches for authenticated routes. Never log cookies, bearer or confirmation headers, request bodies, reset links, verification signatures or full query strings. |
| Listeners and processors | Restrict queue access, encrypt sensitive payloads and expire retries and failed jobs. Use an opaque work ID when a listener does not need the identifier. Avoid copying personal data into audit logs. |

<!-- #endregion data -->

Check structured log context and exception serializers as well as messages. Database errors can carry password hashes in query bindings even when the displayed message is masked. Exercise failures with synthetic accounts. In lukk 0.8.0, monitor these fixed warnings.

| Warning | Operator response |
| --- | --- |
| `lukk: login password upgrade failed.` | Check hash settings and write availability. The next valid sign-in retries the upgrade. |
| `lukk: password changed but pending reset cleanup failed.` | The new password was stored. Check the broker and reconcile any older reset link. |
| `lukk: failed to revoke an unclaimed session.` | The request was denied. Check the denylist and issuer’s token store for incomplete revocation. |

Restrict access to historical logs, backups and APM traces, check retention and assess any past exposure under the incident process below. Keep notice delivery independent of the action being reported and [test retries after commit](/events#authenticator-events).

Test the real CDN with two synthetic identities and a signed-out request. Check the delivered HTML, serialized payload, response headers, cache status and access logs. A local application test cannot verify the proxy’s configuration. See [Nuxt state serialization](https://nuxt.com/docs/4.x/api/composables/use-state), [Vue security](https://vuejs.org/guide/best-practices/security.html), [RFC 9111 §§4.1 and 5.2.2.5](https://www.rfc-editor.org/rfc/rfc9111.html) and [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#data-to-exclude).

## Respond to requests

<!-- #region requests -->

1. Verify the requester proportionately. Provide a recovery or assisted process if they cannot sign in. Record the request and track the applicable deadline under Article 12.
2. For access under Article 15, combine the [account export](./account-deletion) with applicable host, processor and other guard data. Include information about processing, recipients, sources and retention. Protect other people’s rights and deliver the result securely.
3. Assess portability under Article 20 separately. It concerns qualifying data provided by the person where processing is automated and based on consent or contract. JSON alone does not determine the scope.
4. For Article 17, check the grounds for erasure and any exceptions. Revoke sessions and verify each relevant store. Where Article 19 applies, communicate the change to recipients. Record failures and retry safely.
5. Confirm that old credentials no longer authorize access. Check that the identifier can only be used as intended and that a new account cannot inherit historical grants. Preserve only necessary evidence of completion.

<!-- #endregion requests -->

## Plan retention and recovery

Set and document a purpose, owner, retention limit and deletion check for each store. Test the scheduler and verify actual deletion times. Expiry of a credential can precede physical removal of its records.

- Review [Nuxt browser storage](/transport-modes#direct-mode). Since lukk-nuxt 0.13.1 a direct-mode logout note can carry a scoped digest of the family ID for one minute. Earlier versions stored the ID itself. Treat both as pseudonymous data. The shared sign-in timestamp in both modes has a 24-hour retention window. Actual cleanup depends on when the browser next runs the app and permits storage access. Avoid clearing the timestamp during a sign-out that could race a newer sign-in.
- Run `lukk:prune` for the configured guards. Check password-broker cleanup, stale lockouts and orphaned credentials separately. PHP’s reset broker can retain an email address after a link expires.
- Keep revocation and replay markers until the affected credentials can no longer be accepted. A cache flush or early eviction can undo a security decision. Separate these keys from disposable application caches.
- Go tracks local issuance even after deletion so a locally issued token cannot become a trusted external token. The initiating guard erases its session history. Check sibling guards and external issuers individually.
- [Reconcile every participating store](/account-deletion#reconcile-partial-erasure) after a partial commit. Use idempotent downstream erasure jobs. Test a restore from backups with access restricted and reapply pending deletions and revocations before resuming service.
- Have an incident process for credential exposure and personal data breaches. Contain access, assess risk, document decisions and check Articles 33 and 34 for notification duties. Where supervisory notification is required, the controller should notify without undue delay and, where feasible, within 72 hours of awareness.
