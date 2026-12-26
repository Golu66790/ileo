> **Important:** Open START-HERE.txt before deploying. Run UPLOAD-TO-GITHUB.cmd after extraction; it uploads the real root files, not this archive.

> **Railway / GitHub deployment (V3.2):** Start with [RAILWAY-GITHUB-SETUP.md](RAILWAY-GITHUB-SETUP.md). Extract this package; the app files belong directly in the GitHub repository root.

# Shadow Store · Premium V3.3 — Button Setup

**New: type /setup for the private owner-only button setup center. Read [BUTTON-SETUP.md](BUTTON-SETUP.md) first.**

**Start with [SHADOW-STORE-V3.md](SHADOW-STORE-V3.md) for the new owner-only payment workflow and 71 channel routes.** The remaining installation, storage and security setup follows V2.
**Original single-server Discord digital store** with a private web control center. Node.js 24, Discord.js 14, SQLite. V3 extends V2 and includes non-destructive database migrations. Source code, tests, and dependency lockfile are included; no real credentials or customer data are bundled.

## What's new in V2
- **Interactive storefront**: searchable/paginated catalog, featured listings and categories, selectable products, private checkout form, product details, individual order tracking, customer profile.
- **Inventory**: bulk digital stock ingestion, encrypted values with keyed duplicate detection across products, low-stock dashboard and optional Discord alerts, one-time stock watch DMs, lifetime quantity limits per customer.
- **Promotions**: coupon expiry, minimum spend, per-customer usage limits, remaining global uses, activation.
- **Payments**: optional two-account manual approval, existing signed Razorpay UPI verification and reconciliation, order search/filter, private order notes, external refund records, receipts with refund history.
- **Reports**: gross and net recorded sales, margin estimates, daily and top-product reports with configurable periods, order CSV download.
- **Protection**: role-separated web accounts, optional authenticator MFA for owner/staff, enforced MFA configuration option, scrypt password hashing, session expiration/revocation, CSRF, same-site cookies, login/request limits, account age, checkout cooldown, pending-order cap, blocklist, maintenance mode.
- **Reliability**: staged delivery notifications, optional periodic SQLite backup with retention, tested V1 migration and stock encryption key verification.

## Quick start
1. Install Node.js **24 LTS**; run `node -v`.
2. Extract this ZIP to a folder. From that folder run `npm ci`.
3. Copy `.env.example` to `.env` (Windows CMD: `copy .env.example .env`; Linux: `cp .env.example .env`).
4. Run this twice to generate separate random values for ADMIN_PASSWORD and STOCK_KEY:
   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
   Keep STOCK_KEY unchanged for existing databases. Protect the .env file and back up the key securely.
5. Configure Discord and payments below. Launch using `npm start`.
6. Open http://127.0.0.1:3000. Login username is **owner** plus ADMIN_PASSWORD. Without a Discord token, dashboard-only mode works.
7. Create listings under Products & stock, add one digital code/link per line, create coupons, configure security. Post your shop with /panel.

## Upgrade V1 installation
**Read UPGRADE.md before replacing files.** Save your current database and original encryption key. V3 migrates the existing SQLite database automatically when started. Never overwrite your .env or data folder with the example or a blank copy.

## Discord setup
- Create an application at https://discord.com/developers/applications and enable its bot. Copy the bot token (DISCORD_TOKEN) and application ID (DISCORD_CLIENT_ID). Enable Developer Mode in Discord and copy your intended server ID into DISCORD_GUILD_ID.
- Install to your guild with bot and applications.commands scopes. Grant View Channels, Send Messages, Embed Links, Attach Files, Read Message History, Manage Channels, and Manage Roles. Avoid unnecessary Administrator access.
- Configure STAFF_ROLE_ID for support; optionally set FINANCE_ROLE_ID and INVENTORY_ROLE_ID to distinct roles. If those two are empty, STAFF_ROLE_ID is the fallback. Configure CUSTOMER_ROLE_ID, optional TICKET_CATEGORY_ID, LOG_CHANNEL_ID and STOCK_ALERT_CHANNEL_ID. The bot role must outrank roles it manages.
- In Server Settings > Integrations, allow the appropriate staff roles to invoke relevant commands; default staff commands require Manage Server until Discord command access is configured. Bot handlers independently enforce the role or Manage Server for staff tasks. Owner-only controls require exact OWNER_USER_IDS, not Manage Server. Do not grant it to ordinary staff.
- /panel, /maintenance, /blockcustomer and /unblockcustomer require a configured OWNER_USER_IDS identity. Ticket support uses STAFF_ROLE_ID. Finance and inventory commands use their respective roles.
- Run the bot; slash commands register to the configured guild only. Use /panel to post a public shop. Press Shop, select a product, enter quantity/payment method/coupon in the private checkout form; /buy is also available.
- Final owner confirmation after payment verification triggers a DM delivery attempt and customer role. Customers can securely use /claim and /invoice if DMs are closed. Full recorded refunds prevent new claims but cannot retract already delivered digital items.

## Original V2 commands (V3 adds 23 more; see SHADOW-STORE-V3.md)
| Customer | Staff |
|---|---|
| /shop | /panel |
| /productinfo | /product |
| /buy | /restock |
| /orders | /removestock |
| /order | /coupon |
| /payment | /approve |
| /claim | /cancelorder |
| /invoice | /sales |
| /ticket | /refundrecord |
| /close | /ordernote |
| /review | /stockalerts |
| /profile | /blockcustomer |
| /watch | /unblockcustomer |
| /unwatch | /maintenance |
| /storestatus | |

Dashboard prices use rupees; Discord commands use **paise** (₹199 = 19900). Quantity is 1–10 per order. Use the HTTPS dashboard for secret stock entry rather than putting secret codes into Discord command text. The system sells discrete digital items; one order is a single product with quantity.

## Payment setup
### Razorpay UPI (automatic)
Use an activated, eligible merchant account and test credentials first.
- Configure RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET. Set the same webhook secret on the Razorpay dashboard. Route HTTPS to the web service.
- Register `https://YOUR-DOMAIN/webhooks/razorpay`, subscribe to `payment_link.paid`.
- Checkout creates an INR UPI Payment Link with a one-hour expiry, no partial payments. The app stores the returned link ID. It verifies the raw webhook signature (HMAC-SHA256), fetches the link and captured payment directly from Razorpay, checks the amount, currency, IDs, and order reference, and queues owner review; the owner confirms before final transactional settlement. Duplicate events cannot deduct stock twice.
- Pending links reconcile periodically. Cancelled/expired zero-paid links release inventory; do not release an ambiguous link. If the provider created a link before an interrupted local write, find the matching link in Razorpay and use **Attach link** in Orders, which validates the provider details. If no link exists, investigate and resolve the order after confirming there is no possibility of payment.
- Test and validate the full flow in Razorpay sandbox before live payments; the included tests simulate the provider.
### Manual UPI fallback
Set MANUAL_UPI to your business UPI ID. The customer pays the exact amount and submits a transaction reference using /payment. Staff must check the bank/merchant statement, amount, and reference; final owner confirmation is mandatory. Screenshots and typed UTRs are not independent proof. Duplicate transaction references are rejected.
- Optional dual approval in Security center: two distinct reviewer accounts must approve through the **same** interface (both Discord or both dashboard). All staff reviews only forward an order to the owner; no release until owner confirmation. A staff member cannot approve their own order on Discord. Assign accounts to different people; this is an account-level control, not proof of two humans.
- Manual pending orders do not auto-expire, because late transfers may arrive. Staff should cancel only after checking actual payment status. Releasing a reservation restores available units and coupon use.
### Refunds and receipts
Refunds are completed externally using your bank/provider. **Record refund** or /refundrecord records an external reference, amount and reason; it does not send funds. Partial refunds and duplicate-reference rejection are supported; cumulative refunds cannot exceed the purchase. Sold stock is never automatically restored. Receipt is a payment receipt, not a GST tax invoice. Real tax invoicing and external accounting are separate.

Provider references: https://razorpay.com/docs/api/payments/payment-links/create-upi/ · https://razorpay.com/docs/payments/payment-links/apis/ · https://razorpay.com/docs/webhooks/ · https://discord.js.org/docs/packages/discord.js/14

## Dashboard and staff security
- Owner account is environment-controlled; do not share its password. Create named staff accounts from Staff accounts. Finance can manage purchases/payments/refund records and reports; Inventory can create/edit products, manage stock and coupons; Support can view tickets and verified reviews; Analyst sees aggregate reports only. Dashboard permissions are enforced on server endpoints, not just hidden buttons.
- Staff passwords: minimum 14 characters; owner minimum 24. Staff passwords are salted scrypt hashes. Reset/disable immediately revokes the current web session. Only one active session per username; 30-minute idle timeout, 8-hour maximum.
- Optional authenticator MFA for owner and staff. Enable `REQUIRE_2FA=true` to require MFA for each account. See SECURITY.md for a setup script and practical hardening.
- Security center sets maintenance, pending-order cap, account-age threshold, checkout cooldown, dual approval, blocklist. Blocklist affects future purchases, not existing paid orders.
- Reports cover gross sales, recorded refunds, net recorded sales, and estimated margin. Sales and refund flows are counted by their respective event dates; refunds may concern previous-period purchases. Gateway fees, taxes and other expenses are not included.
- Orders view shows most recent 500 with client-side filtering. CSV exports up to 10,000 newest orders for owner/finance, with amounts in paise, timestamps in epoch milliseconds, and formula-injection guards. Reports aggregate all matching paid/refund events. Backups are private local files, never exposed by the dashboard.

## Pterodactyl deployment
1. Use a Node.js server/egg with Node.js 24 runtime and persistent storage. Choose an allocation port.
2. Upload the archive, extract, and ensure the server working directory contains package.json, src/ and public/.
3. Configure .env (or secure environment variables provided by the egg). Set HOST=0.0.0.0, PORT to the assigned allocation. The process needs outbound HTTPS and Discord WebSocket access.
4. Install dependencies with `npm ci --omit=dev`. Startup: `npm start`. If the egg supports only a main file, use src/index.js and ensure Node is passed --env-file-if-exists=.env or the settings are injected by the panel.
5. Have your host create an HTTPS reverse proxy to the allocated port. Set SECURE_COOKIE=true after HTTPS works. Do not transmit dashboard passwords over public HTTP. Restrict the dashboard to known networks/VPN where possible, but leave the Razorpay webhook path accessible if gateway payment is enabled.
6. Protect the port from direct public access when HTTPS uses a proxy. The built-in login limiter uses socket IP and intentionally does not trust arbitrary forwarded headers; behind a proxy, add per-client rate limiting at the trusted proxy. See SECURITY.md.
7. Start server, open dashboard, verify Discord role hierarchy and checkout using dummy stock. Run `npm run check`, `npm test`, and live sandbox testing before accepting payments.

## Data and backups
Run `npm run backup` for a consistent online SQLite snapshot. Set BACKUP_INTERVAL_MINUTES (0 disables), BACKUP_DIR and BACKUP_KEEP for optional periodic snapshots and retention. Backups contain customer/order metadata; store off-host copies privately and encrypt them at rest. Preserve STOCK_KEY separately. See UPGRADE.md for restore.
 
## Limitations / release readiness
- Single guild and single process. No multi-guild tenancy, multi-product cart, public web shop, external tax invoicing, automatic outbound refunds, or guaranteed Discord notification delivery. A paid checkout is transactional; external DM/role/log delivery uses retries and may duplicate on a crash between network success and DB marking.
- The bot includes actual checkout, payment, ticket, role, stock, and dashboard logic; real Discord server operations and Razorpay sandbox transactions require your own credentials. Automated integration tests cover storage, simulated webhooks, permissions, MFA, order rules, refunds, backups, and command/component serialization. No independent security audit. Browser visual inspection is not completed in the build environment.
- Test-mode validate, configure least privilege, run securely over HTTPS, maintain backups and monitor logs. Never enter real keys or payment secrets in chat.
