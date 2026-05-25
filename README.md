# gmail-mcp

A local TypeScript MCP server that connects multiple Gmail accounts to Claude Desktop.
Read/search only. No cloud hosting required — runs entirely on your machine via stdio.

## Accounts

- `getuWired` — GetUWired work account
- `epicteq` — Epicteq LLC work account
- `personal` — Personal Gmail

---

## Setup

### 1. Install dependencies

```bash
cd ~/Code/gmail-mcp
npm install
```

### 2. Google Cloud Project

1. Go to [https://console.cloud.google.com](https://console.cloud.google.com)
2. Create a new project (e.g. `gmail-mcp`)
3. Go to **APIs & Services → Library**
4. Search for **Gmail API** and click **Enable**

### 3. Create OAuth Credentials

1. Go to **APIs & Services → Credentials**
2. Click **+ Create Credentials → OAuth client ID**
3. If prompted to configure the consent screen:
   - User Type: **External**
   - Fill in App name (e.g. `gmail-mcp`), your email for support + developer contact
   - No scopes needed on this screen — click through to finish
   - Add yourself (all 3 Gmail addresses) as **Test users**
4. Back on Create Credentials → OAuth client ID:
   - Application type: **Desktop app**
   - Name: `gmail-mcp`
5. Click **Create**
6. Click **Download JSON** — save as `credentials.json` in `~/Code/gmail-mcp/`

> ⚠️ `credentials.json` and `tokens/` are gitignored — never commit them.

### 4. Build

```bash
npm run build
```

### 5. Authenticate each account

Run this once per account. A browser window will open — make sure you're signed into
the correct Google account before authorizing.

```bash
npm run auth -- --account getuWired
npm run auth -- --account epicteq
npm run auth -- --account personal
```

Each command will:
1. Print an auth URL — open it in your browser
2. Start a local server on port 3000 to capture the OAuth callback
3. Save a token file to `tokens/<account>.json`

### 6. Configure Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "gmail-mcp": {
      "command": "node",
      "args": ["/Users/YOUR_USERNAME/Code/gmail-mcp/dist/index.js"]
    }
  }
}
```

Replace `YOUR_USERNAME` with your actual macOS username (`whoami` in terminal).

If you have existing MCP servers configured, add `gmail-mcp` inside the existing
`mcpServers` object — don't replace the whole file.

### 7. Restart Claude Desktop

Quit and reopen Claude Desktop. The Gmail tools will appear automatically.

---

## Usage in Claude

```
List my authenticated Gmail accounts
Show recent emails in my getuWired account
Search for unread emails from clients in my epicteq account
Search getuWired for emails with subject "invoice" from last month
Read email <messageId> from my personal account
```

## Tools

| Tool | Description |
|------|-------------|
| `list_accounts` | Show all authenticated accounts |
| `list_recent_emails` | List inbox emails for an account |
| `search_emails` | Search using Gmail query syntax |
| `read_email` | Read full email body by message ID |

### Gmail Query Examples

```
is:unread
from:client@example.com
subject:invoice
after:2024/01/01 before:2024/12/31
has:attachment
label:important
```

---

## Re-authenticating an Account

If a token expires or stops working:

```bash
rm tokens/<account>.json
npm run auth -- --account <account>
```

## Adding More Accounts

```bash
npm run auth -- --account <new-account-name>
```

No code changes needed — the server auto-discovers authenticated accounts from the `tokens/` directory.
