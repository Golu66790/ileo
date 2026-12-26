# Shadow Store V3 — 71 route map · 53 slash commands (V3.3 includes /setup)

This package upgrades the previous V2 bot for the channels shown in your two screenshots. It does not change or create channels on your Discord server until you configure it and explicitly run the commands.

## Owner-only payment confirmation (required)
1. Set `OWNER_USER_IDS` in .env to your personal Discord user ID. For more than one authorized owner, separate exact IDs with commas. The named Discord role "Owner", Administrator and Manage Server permissions **alone do not authorize final payment confirmation**. The owner web login also has this ability.
2. Customer /buy reserves stock. Manual: customer submits /payment with actual UTR. Razorpay: signed webhook and captured-payment API validation establish the gateway payment.
3. #payment-management receives a queued payment update. Only finance staff can use /paymentinfo to see the private reference. /approve checks manual payment and sends it to the owner queue; it cannot sell stock. Optional dual staff review works as in V2; if enabled, two different finance reviewers must finish before owner confirmation.
4. Owner can click **Owner: Confirm payment** in #payment-management, read the private amount/reference and then click **Confirm payment & release**. Or use /confirmpayment order:<order-id>. In the web dashboard, sign in as owner, open **Owner confirmations**, check actual funds and click Confirm payment, typing CONFIRM in the dialog. If optional dual review is off, the owner can confirm a submitted manual payment directly after checking actual bank receipt.
5. Owner confirmation transaction records exact owner identity and timestamp, marks stock sold and unlocks /claim and /invoice. The bot queues notifications to #payment-management, #order-management, #staff-logs, #proofs and #completed-orders. Public proof/completion notifications omit payment reference, customer ID, amount and owner ID. Optional PAYMENT_NOTIFY_ROLE_ID pings only this role in private #payment-management.
6. Staff see payment status and owner confirmation in dashboard and order notifications. The customer receives a private digital delivery attempt and customer role after confirmation. Delivery can be claimed if DM fails.

Status: pending → review (manual UTR) → owner_review (staff checked or gateway captured) → paid (owner confirmed). With dual staff review disabled, owner can directly confirm manual review. A captured gateway payment cannot be cancelled or delivered before owner confirmation. Do not confirm a payment already refunded externally; resolve with owner/finance outside the bot. The ledger records external post-confirmation refunds; it does not move money.

## Configure existing channels
Enable developer mode, copy channel IDs as necessary. Start the bot with OWNER_USER_IDS configured. As an authorized owner:
- /mapchannels scans existing channel names, normalizes emoji/decorations, and binds unique matches. It does not create or delete Discord channels. Private staff channels must deny @everyone View Channel.
- /channelstatus downloads the full 71-route mapping and missing bindings. /setchannel route:payment-management channel:#your-channel binds a route explicitly. Inspect every match before use.
- The web dashboard has **Server channels** to view/decorate bindings, queue allowed announcements and view notification status. Discord validates the channel belongs to your guild and refuses to send private notifications if @everyone can view the channel. Web channel ID entry does not independently confirm a channel's permission settings.
- Bind payment-management, order-management, staff-logs and ticket-logs first. Use owner-only #payment-management access for the owner, finance and designated staff. Configure the bot's channels/role permissions and test with dummy orders. A role ping is optional.
- The 71 route entries include community chat and voice channels for mapping/reference; the bot does not listen to or record voice chat.
- Product channels are catalog-routing destinations for authorized digital products and services. No automated third-party account login, credential transfer, account resale mechanism, fake engagement, or subscription bypass is implemented. Use authorized keys/links and follow provider terms.

## Channel-to-feature map
See CHANNEL-MAP.md for every channel. New features:
- Rules, links, announcements, terms, events, partner notices, deal posts and scheduled reminders: /channelpost. Only the owner can post through this command. Use route and message, optionally a delay in minutes.
- Welcome: set WELCOME_ENABLED=true and enable Guild Members intent in Discord Developer Portal. #welcome gets a welcome notice.
- Verify: set VERIFIED_ROLE_ID to an unprivileged, manageable member role, post /verifypanel. /verify or button accepts rules and grants role.
- Voting /poll, /suggest, /giveaway and /endpoll: unique entries/votes, persistent closing timer, random winner, results sent in mapped channels. Giveaway prize delivery is manual by staff.
- /feedback submits public feedback, /review is a verified-purchase public review. Never include personal information or payment proof in public text.
- /ticketpanel posts buttons in purchase-tickets and custom-orders. /purchaseticket, /customorder and /ticket open private case channels; staff quotes and service work manually. /close closes customer's access and records a ticket event. A customer can have one open ticket at a time.
- /productchannel associates an existing listing with a route, /publishcatalog sends the dynamic browse panel to that channel. /panel posts the full catalog and ticket menu (run inside #store-catalogue). /restock and dashboard stock additions post an available-stock update without codes.
- /staffpanel posts shortcuts to private #product-panel. /warn, /timeout and /untimeout add moderation actions and send logs to #moderation-logs. /modnote logs a staff note without punishment. Timeout requires Moderate Members permission/hierarchy. Enable appropriate Discord permissions.
- #backup receives only scheduled backup status — never database files or secret stock.
- Notifications are stored in SQLite and retried; unbound routes wait until mapped. Exact-once messages cannot be guaranteed across a crash between Discord send and local acknowledgement; stock settlement is idempotent.

## Upgrade from V2
Stop V2, save private pre-upgrade snapshot of the database and .env, extract separately and copy original .env and entire data directory. Merge new keys from .env.example; set OWNER_USER_IDS explicitly. Keep STOCK_KEY unchanged. Run npm ci, npm run backup, npm start. V3 additive migrations preserve old paid orders, stock and accounts. V2 already-paid orders remain paid. New payments must pass owner confirmation. Do not run V2 and V3 together against the same database. Do not downgrade using a migrated database; use a pre-upgrade snapshot.

## Security
Keep .env secret, use HTTPS and 2FA, assign minimal permissions. Staff-managed channel visibility is checked against @everyone; manually audit individual role overwrites to ensure only intended staff have access. Confirm actual UPI funds, never trust screenshots/claimed UTR. In simulated tests the gateway uses mock responses. Run Discord and payment test-mode before accepting live payments.
