# Shadow Store V3.3 — Button Setup Center

## Upgrade (existing V3 / V3.2)
This archive uses V3.2's Railway-ready source, with the same database and features. Stop the old process. Back up the database and original environment settings, including STOCK_KEY. Use this ZIP's extracted source as your deployment (not the ZIP itself in GitHub). Preserve your existing .env or Railway Variables and persistent database. Do not generate a new STOCK_KEY for an existing database. Start one instance with `npm start`; on Railway deploy the extracted repository root as before. The bot adds its panel tracking table automatically; no data reset is needed. See START-HERE.txt and RAILWAY-GITHUB-SETUP.md if you are installing fresh.

## Setup with one command
1. Ensure the bot is online and `OWNER_USER_IDS` contains your own Discord user ID. As that owner, type `/setup`. The menu is visible only to you. It does not need any extra Discord intents.
2. Click **Auto map**: binds unique matching existing channel names; preserves existing mappings. Does not create channels. Ambiguous names are skipped.
3. Click **Channel status**: download a text list of all 71 routes. Click **Bind channel** and enter a route key and copied Discord channel ID to correct missing bindings. Private staff channels must deny @everyone View Channel. Carefully check individual role access too.
4. Click **Publish all panels → Confirm publish** to publish/refresh all 33 mapped supported panel routes. Or individually click Storefront, Tickets, Verification or Staff panel; use the catalog category dropdown to post catalogs for a selected group. Missing routes are skipped; failures are listed.
5. For rules, links, announcements, terms and similar information channels, select a route in **Write a channel information post**, type your own message, and optionally enter a delay (0–10080 minutes). This queues an announcement, rather than editing an old post.
6. Configure VERIFIED_ROLE_ID and CUSTOMER_ROLE_ID, role hierarchy, staff channel privacy, default slash command permissions, manual UPI or Razorpay settings, and inventory. These still require the standard configuration.
7. Test with dummy products and a separate customer account before accepting live payments. For all commands, see README.md and CHANNEL-MAP.md.

## What buttons do
- Storefront: Shop / My orders / Support. Product catalog has a live product dropdown and a private checkout modal.
- Purchase and custom-order tickets: open private cases.
- Verification: accept rules and grant the configured member role.
- Staff panel: inventory snapshot and payment queue (role checks).
- Catalogs: browse current listings by channel.
- Manual checkout: **Submit UPI reference** button opens a private form. Slash command /payment still works.
- Private payment notices: **Finance: Review payment** opens a private order summary; after checking actual funds, finance can click **Mark staff review complete**. If dual review is enabled, two different eligible reviewers must act. The original owner-only **Owner: Confirm payment → Confirm payment & release** remains the only final release control.
- Owner approval triggers staff notifications and unlocks digital delivery, just as before. Setup itself cannot approve a payment.

## Panel update behavior
The new setup system records message IDs in SQLite. Re-publishing via /setup edits its previously posted panel in the same route/channel. If a tracked message is known deleted, the bot creates a replacement. Older V3 panels posted using legacy slash commands are not automatically adopted; remove duplicate old panels manually after confirming the replacement works. Rebinding a route does not delete a message in the old channel. In the rare event Discord sends a message but the process crashes before recording its ID, a duplicate can occur on retry. Setup skips unbound channels; it does not create/delete channels or change permissions or stock.

## Security & testing
Setup interactions and modals are independently checked against the configured owner ID. The selected channel is validated before bind/publish. Staff approval buttons preserve finance authorization and the separate owner release requirement. Existing controls stay available. Automated tests include mock channel access and Discord component serialization; live Discord interactions, roles, and payment provider require testing with your own credentials.
