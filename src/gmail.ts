import { google, gmail_v1 } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOKENS_DIR = path.join(__dirname, '..', 'tokens');
const CREDENTIALS_PATH = path.join(__dirname, '..', 'credentials.json');

export interface EmailMessage {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  body?: string;
}

function getCredentials() {
  if (!fs.existsSync(CREDENTIALS_PATH)) {
    throw new Error('credentials.json not found in project root. See README.md for setup.');
  }
  const raw = fs.readFileSync(CREDENTIALS_PATH, 'utf-8');
  const creds = JSON.parse(raw);
  const { client_id, client_secret, redirect_uris } = creds.installed;
  return { client_id, client_secret, redirect_uri: redirect_uris[0] };
}

function getTokenPath(account: string): string {
  return path.join(TOKENS_DIR, `${account}.json`);
}

function createAuthClient(account: string): OAuth2Client {
  const { client_id, client_secret, redirect_uri } = getCredentials();
  const auth = new google.auth.OAuth2(client_id, client_secret, redirect_uri);

  const tokenPath = getTokenPath(account);
  if (!fs.existsSync(tokenPath)) {
    throw new Error(
      `No token found for account "${account}". Run: npm run auth -- --account ${account}\nAvailable accounts: ${getAvailableAccounts().join(', ') || 'none'}`
    );
  }

  const token = JSON.parse(fs.readFileSync(tokenPath, 'utf-8'));
  auth.setCredentials(token);

  // Auto-persist refreshed tokens
  auth.on('tokens', (tokens) => {
    const existing = JSON.parse(fs.readFileSync(tokenPath, 'utf-8'));
    fs.writeFileSync(tokenPath, JSON.stringify({ ...existing, ...tokens }, null, 2));
  });

  return auth;
}

export function getAvailableAccounts(): string[] {
  if (!fs.existsSync(TOKENS_DIR)) return [];
  return fs
    .readdirSync(TOKENS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace('.json', ''));
}

function getHeader(headers: gmail_v1.Schema$MessagePartHeader[], name: string): string {
  return headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
}

function decodeBody(payload: gmail_v1.Schema$MessagePart): string {
  if (payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64').toString('utf-8');
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return Buffer.from(part.body.data, 'base64').toString('utf-8');
      }
    }
    for (const part of payload.parts) {
      if (part.mimeType === 'text/html' && part.body?.data) {
        return Buffer.from(part.body.data, 'base64').toString('utf-8');
      }
    }
  }
  return '';
}

export async function searchEmails(
  account: string,
  query: string,
  maxResults = 10
): Promise<EmailMessage[]> {
  const auth = createAuthClient(account);
  const gmail = google.gmail({ version: 'v1', auth });

  const res = await gmail.users.messages.list({ userId: 'me', q: query, maxResults });
  const messages = res.data.messages ?? [];

  const results: EmailMessage[] = [];
  for (const msg of messages) {
    if (!msg.id) continue;
    const detail = await gmail.users.messages.get({
      userId: 'me',
      id: msg.id,
      format: 'metadata',
      metadataHeaders: ['Subject', 'From', 'To', 'Date'],
    });
    const headers = detail.data.payload?.headers ?? [];
    results.push({
      id: msg.id,
      threadId: msg.threadId ?? '',
      subject: getHeader(headers, 'Subject'),
      from: getHeader(headers, 'From'),
      to: getHeader(headers, 'To'),
      date: getHeader(headers, 'Date'),
      snippet: detail.data.snippet ?? '',
    });
  }

  return results;
}

export async function readEmail(account: string, messageId: string): Promise<EmailMessage> {
  const auth = createAuthClient(account);
  const gmail = google.gmail({ version: 'v1', auth });

  const res = await gmail.users.messages.get({ userId: 'me', id: messageId, format: 'full' });
  const headers = res.data.payload?.headers ?? [];

  return {
    id: messageId,
    threadId: res.data.threadId ?? '',
    subject: getHeader(headers, 'Subject'),
    from: getHeader(headers, 'From'),
    to: getHeader(headers, 'To'),
    date: getHeader(headers, 'Date'),
    snippet: res.data.snippet ?? '',
    body: res.data.payload ? decodeBody(res.data.payload) : '',
  };
}

export async function listRecentEmails(account: string, maxResults = 10): Promise<EmailMessage[]> {
  return searchEmails(account, 'in:inbox', maxResults);
}
