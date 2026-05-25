import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import {
  searchEmails,
  readEmail,
  listRecentEmails,
  getAvailableAccounts,
} from './gmail.js';

const server = new Server(
  { name: 'gmail-mcp', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'list_accounts',
      description: 'List all authenticated Gmail accounts available in this MCP server',
      inputSchema: {
        type: 'object',
        properties: {},
        required: [],
      },
    },
    {
      name: 'search_emails',
      description:
        'Search emails in a Gmail account using Gmail query syntax (e.g. from:, subject:, is:unread, after:, before:)',
      inputSchema: {
        type: 'object',
        properties: {
          account: {
            type: 'string',
            description: 'Account name — use list_accounts to see available options (e.g. getuWired, epicteq, personal)',
          },
          query: {
            type: 'string',
            description:
              'Gmail search query. Examples: "from:john@example.com", "subject:invoice is:unread", "after:2024/01/01"',
          },
          maxResults: {
            type: 'number',
            description: 'Maximum number of results to return (default: 10, max: 50)',
          },
        },
        required: ['account', 'query'],
      },
    },
    {
      name: 'list_recent_emails',
      description: 'List the most recent inbox emails for a Gmail account',
      inputSchema: {
        type: 'object',
        properties: {
          account: {
            type: 'string',
            description: 'Account name (e.g. getuWired, epicteq, personal)',
          },
          maxResults: {
            type: 'number',
            description: 'Maximum number of results to return (default: 10)',
          },
        },
        required: ['account'],
      },
    },
    {
      name: 'read_email',
      description: 'Read the full content of a specific email by its message ID',
      inputSchema: {
        type: 'object',
        properties: {
          account: {
            type: 'string',
            description: 'Account name (e.g. getuWired, epicteq, personal)',
          },
          messageId: {
            type: 'string',
            description: 'Gmail message ID returned from search_emails or list_recent_emails',
          },
        },
        required: ['account', 'messageId'],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'list_accounts': {
        const accounts = getAvailableAccounts();
        const text =
          accounts.length > 0
            ? `Authenticated accounts: ${accounts.join(', ')}`
            : 'No accounts authenticated yet. Run: npm run auth -- --account <name>';
        return { content: [{ type: 'text', text }] };
      }

      case 'search_emails': {
        const { account, query, maxResults } = args as {
          account: string;
          query: string;
          maxResults?: number;
        };
        const emails = await searchEmails(account, query, Math.min(maxResults ?? 10, 50));
        return {
          content: [
            {
              type: 'text',
              text:
                emails.length > 0
                  ? JSON.stringify(emails, null, 2)
                  : `No emails found for query: "${query}" in account: ${account}`,
            },
          ],
        };
      }

      case 'list_recent_emails': {
        const { account, maxResults } = args as { account: string; maxResults?: number };
        const emails = await listRecentEmails(account, maxResults);
        return {
          content: [
            {
              type: 'text',
              text: emails.length > 0 ? JSON.stringify(emails, null, 2) : `No recent emails found in account: ${account}`,
            },
          ],
        };
      }

      case 'read_email': {
        const { account, messageId } = args as { account: string; messageId: string };
        const email = await readEmail(account, messageId);
        return { content: [{ type: 'text', text: JSON.stringify(email, null, 2) }] };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
