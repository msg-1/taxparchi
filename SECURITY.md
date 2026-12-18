# TaxParchi security design

| Threat | Mitigation |
| --- | --- |
| Password theft from DB leak | bcrypt cost 12; reset and verify tokens stored only as SHA-256 hashes |
| Credential stuffing / brute force | Per-IP rate limits, 5-attempt account lockout (15 min), generic errors |
| Account enumeration | Same error for unknown email and wrong password; dummy bcrypt compare; forgot-password always 204; emails sent asynchronously |
| XSS stealing tokens | Access token only in memory; refresh token `httpOnly`; strict CSP from nginx; React escaping |
| CSRF | Refresh cookie is `SameSite=Strict`, scoped to `/api/auth`; cookie endpoints require `X-Requested-With`, which cross-origin pages cannot send past the CORS allowlist |
| Stolen refresh token | Rotation on every use; replay of a rotated token revokes the whole session family |
| Stale sessions after password change / ban | `tokenVersion` checked on every request; all refresh tokens revoked |
| NoSQL injection / mass assignment | zod schemas on every body and query (`.strict()` on updates); `strictQuery`; regex input escaped |
| Payment forgery | HMAC verification (timing-safe) of checkout and webhook; orders bound to the user; amount and currency checked on webhooks |
| Webhook replays | Event ids stored after successful processing; processing is idempotent |
| Admin takeover via signup | Admin role granted only after the `ADMIN_EMAILS` address is verified; admins cannot demote or disable themselves |
| Misconfiguration | Env validated at boot; production refuses to start without HTTPS client URL, Razorpay and SMTP settings, or with a short JWT secret |
| Log leakage | pino redacts auth headers, cookies, passwords and tokens |
| One person reading another's tax plan or questions | Plans and questions are always looked up by the signed-in user's id; the CA desk needs the `ca` or `admin` role (tested) |
| Wrong tax figures from bad input | Every answer is validated (types, ranges, known fields only) before any calculation; unsupported situations show no numbers and go to a CA |
| The assistant inventing an answer | No generative model: answers come only from the written guide, the person's own computed figures, or a CA's published answer; below a match threshold it declines |
| Abuse of the public estimate and question endpoints | Per-IP rate limits; no personal data is stored for guests |
| Container breakout impact | Non-root images; MongoDB not published to the host |

## Go-live checklist
- [ ] `JWT_SECRET` is 48+ random characters and is never committed
- [ ] HTTPS is in front of the app, and `CLIENT_URL` uses `https://`
- [ ] `TRUST_PROXY` matches your proxy count (1 behind nginx alone; 2 behind Cloudflare plus nginx)
- [ ] Razorpay live keys are set, the webhook is configured, and a real ₹1 purchase plus refund has been tested
- [ ] MongoDB has authentication on, backups enabled, and no public access
- [ ] SMTP domain has SPF and DKIM set so emails do not land in spam
- [ ] CI is green, including `npm audit`

Report vulnerabilities to the address in your product's contact page.
