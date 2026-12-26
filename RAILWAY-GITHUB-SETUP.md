# Shadow Store V3.2 — deploy directly from GitHub to Railway

This ZIP contains the actual application at its root. **Extract it first. Never upload just the ZIP to GitHub.**

## 1. GitHub

**Windows shortcut:** run UPLOAD-TO-GITHUB.cmd from the extracted directory. It uses GitHub CLI to sign in, create a private repository if requested, clone and update the repo, commit only allowlisted source files, and verify the pushed commit. The helper detects missing Node.js, Git and GitHub CLI and can offer installation through Windows Package Manager. It requires your approval for each. For a new installation only, GENERATE-RAILWAY-SECRETS.cmd copies fresh random credentials for the Railway Variables Raw Editor. For an existing database, keep the old STOCK_KEY.


Create or use a private repository. Open the extracted folder: `package.json`, `package-lock.json`, `src`, `public` and the other files should be at its root. Upload those files and directories using GitHub's Add file / Upload files, GitHub Desktop, or the Git CLI from that folder. Include hidden files such as `.gitignore`, `.node-version` and `.env.example` if possible. Do not upload `.env`, genuine credentials, databases or node_modules.

If GitHub already contains the ZIP only, add the extracted contents to the same repository root and delete the obsolete ZIP if desired. Commit changes to the branch your Railway service uses.

### New private repository (optional Git CLI)
With Git and GitHub CLI installed, run these commands from the extracted directory. GitHub CLI opens a browser for your own sign-in if necessary. The last command creates a NEW private repo with the name you specify.

```powershell
gh auth login
git init -b main
git add .
git commit -m "Deploy Shadow Store V3.2"
gh repo create shadow-store-bot --private --source=. --remote=origin --push
```

For an existing repository, clone it first and copy just the extracted files into the clone. Review `git status`, commit and push; don't force-push or overwrite unrelated projects.

## 2. Railway

Use a **GitHub repo service**, not a static website. Connect your private repo and select its actual branch. In the repository root, Railpack can now detect `package.json`. Set:

- Builder: Railpack
- Root Directory: / (if you uploaded the entire folder instead, use /YOUR_FOLDER)
- Build Command: leave blank (Railpack detects dependencies automatically)
- Start Command: npm start (can also be auto-detected)
- Healthcheck Path: /health
- Replicas: 1 (SQLite database)
- Restart policy: On Failure
- Turn off serverless/app sleeping for a continuously online Discord bot, if enabled.

Node is pinned to major version 24 in `package.json` and `.node-version`. If needed set `RAILPACK_NODE_VERSION=24` in Railway Variables. No old railway.toml is included: set the service configuration in Railway's dashboard.

## 3. Service Variables (not GitHub)

Use .env.example as the exact variable list. For the bot + dashboard:

| Variable | Value |
|---|---|
| ADMIN_PASSWORD | private, random password at least 24 characters (max 256) |
| STOCK_KEY | private fixed 64 hexadecimal character key |
| DISCORD_TOKEN | bot token (secret) |
| DISCORD_CLIENT_ID | application ID |
| DISCORD_GUILD_ID | server ID |
| OWNER_USER_IDS | your personal Discord user ID(s), comma-separated |
| HOST | 0.0.0.0 (automatic on Railway) |
| SECURE_COOKIE | true (automatic on Railway; use HTTPS URL) |
| RAILPACK_NODE_VERSION | 24 |
| STORE_NAME | Shadow Store |
| MANUAL_UPI | your receiving UPI ID, if manual payment desired |
| STAFF_ROLE_ID | staff role ID for role-restricted commands |
| CUSTOMER_ROLE_ID | buyer role ID, if using automatic roles |
| TICKET_CATEGORY_ID | category ID for private support channels |

Create ADMIN_PASSWORD and STOCK_KEY locally, never paste them in public files. Node command for STOCK_KEY:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Keep STOCK_KEY forever for existing databases**. If migrating an older bot, copy your existing key and database rather than generating a new key.

Do NOT force PORT to a random fixed value; Railway passes its own PORT and routes to it. The bot will listen on it automatically. Without DISCORD_TOKEN, the dashboard runs but Discord slash commands and notifications do not work. For Razorpay add the three RAZORPAY_* variables listed in .env.example and configure the actual webhook URL.

## 4. Persistence (important)

Add a Railway Volume to the bot service and mount it at `/app/data`. The app automatically uses Railway's supplied volume path for store.sqlite and backups; if Railway does not supply the path, set `DB_PATH=/app/data/store.sqlite` and `BACKUP_DIR=/app/data/backups` yourself. Existing explicit variables are respected. Keep only one bot instance. Without persistent storage a redeploy may lose all business records.

If you migrated from V3 and set DB_PATH previously, do not change it until you have copied your database and verified your backup.

## 5. Deploy

Commit the extracted files, set variables, attach the volume and deploy the service. In Settings > Networking, generate the public HTTPS domain to reach your private admin login (do not expose credentials). Login username: owner. Attach a custom domain if desired.

After the Discord bot is online, use /mapchannels and /channelstatus to bind the screenshot-based server routes. The payment confirmation gate remains owner-only, exactly as in V3. Test with dummy payments and no valuable stock.

## 6. Local verification

Requires Node.js 24 and npm.

```sh
npm ci
npm run check
npm test
npm run smoke:hosting
```

The hosting smoke test uses temporary random secrets and a temporary volume, no Discord token. It checks app start, /health, dashboard HTML, database persistence location and secure owner login. It does not deploy to Railway or contact Discord.

## Troubleshooting

- If Railpack says no application found, check that GitHub shows package.json as a normal file, not a ZIP archive or an inner directory unsupported by the configured Root Directory.
- If it says HOST or startup port is wrong, confirm HOST=0.0.0.0 and let Railway assign PORT.
- If the log says ADMIN_PASSWORD is invalid, enter 24–256 characters.
- If STOCK_KEY invalid, use exactly 64 hex characters; never replace a key for an existing database.
- If Discord bot login fails, check DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_GUILD_ID and OWNER_USER_IDS. Configure bot roles and intents per the original documentation.
- For other errors, inspect the build log and deployment log separately.

See SHADOW-STORE-V3.md for all bot features and channel setup.

Optional Docker fallback: deploy/Dockerfile uses Node 24 and npm ci. Only use it if you explicitly configure the Dockerfile path and the mounted volume is writable by the container node user. Railpack remains the recommended default. The Docker image itself was not built in this environment.
