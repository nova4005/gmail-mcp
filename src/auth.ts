import { google } from 'googleapis';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOKENS_DIR = path.join(__dirname, '..', 'tokens');
const CREDENTIALS_PATH = path.join(__dirname, '..', 'credentials.json');
const SCOPES = ['https://www.googleapis.com/auth/gmail.readonly'];

async function main() {
  const args = process.argv.slice(2);
  const accountFlagIndex = args.indexOf('--account');

  if (accountFlagIndex === -1 || !args[accountFlagIndex + 1]) {
    console.error('Usage: npm run auth -- --account <account-name>');
    console.error('Example accounts: getuWired, epicteq, personal');
    process.exit(1);
  }

  const account = args[accountFlagIndex + 1];

  if (!fs.existsSync(CREDENTIALS_PATH)) {
    console.error('❌ credentials.json not found in project root.');
    console.error('   Download it from Google Cloud Console → APIs & Services → Credentials.');
    process.exit(1);
  }

  const raw = fs.readFileSync(CREDENTIALS_PATH, 'utf-8');
  const creds = JSON.parse(raw);
  const { client_id, client_secret, redirect_uris } = creds.installed;

  const auth = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

  const authUrl = auth.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent', // ensures we always get a refresh_token
  });

  console.log(`\n🔐 Authenticating account: "${account}"`);
  console.log('\nOpen this URL in your browser (make sure you sign in with the correct Google account):\n');
  console.log(authUrl);
  console.log('\nWaiting for authorization on http://localhost:3000 ...\n');

  const code = await new Promise<string>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url!, 'http://localhost:3000');
      const code = url.searchParams.get('code');
      if (code) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><h2>✅ Authorization successful!</h2><p>You can close this tab and return to your terminal.</p></body></html>');
        server.close();
        resolve(code);
      } else {
        res.writeHead(400);
        res.end('No authorization code received.');
        reject(new Error('No code in OAuth callback'));
      }
    });
    server.listen(3000, () => {
      console.log('Listening on http://localhost:3000 ...');
    });
  });

  const { tokens } = await auth.getToken(code);

  if (!fs.existsSync(TOKENS_DIR)) {
    fs.mkdirSync(TOKENS_DIR, { recursive: true });
  }

  const tokenPath = path.join(TOKENS_DIR, `${account}.json`);
  fs.writeFileSync(tokenPath, JSON.stringify(tokens, null, 2));

  console.log(`\n✅ Token saved for account: "${account}"`);
  console.log(`   File: ${tokenPath}`);
  process.exit(0);
}

main().catch((err) => {
  console.error('Auth failed:', err.message);
  process.exit(1);
});
