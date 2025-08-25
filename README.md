# Friday/JARVIS – MCP Server (Render Free Tier) Starter

Minimal HTTP JSON-RPC endpoint that mimics MCP `tools/list` and `tools/call` for three namespaces:
- `/planner/mcp`
- `/researcher/mcp`
- `/writer/mcp`

⚠️ This is a pragmatic starter for ChatGPT Custom Connectors. It is **not** a full MCP SDK server,
but it implements the two methods Connectors care about for simple tool use.

## Quick Start (Local)

1) Copy `.env.example` to `.env` and set `AUTH_TOKEN`.
2) Install and run:
   ```bash
   npm install
   npm run dev
   ```
3) Test health:
   - GET http://localhost:8080/healthz

4) Test MCP list (example for Planner):
   ```bash
   curl -X POST http://localhost:8080/planner/mcp        -H "Authorization: Bearer YOUR_TOKEN"        -H "Content-Type: application/json"        -d '{"jsonrpc":"2.0","id":"1","method":"tools/list"}'
   ```

5) Test a tool call:
   ```bash
   curl -X POST http://localhost:8080/planner/mcp        -H "Authorization: Bearer YOUR_TOKEN"        -H "Content-Type: application/json"        -d '{"jsonrpc":"2.0","id":"2","method":"tools/call","params":{"name":"break_task","arguments":{"task_text":"Plan website launch. Write copy. Publish homepage."}}}'
   ```

## Deploy to Render (Free)

1) Create a new Web Service.
2) Runtime: Node.
3) Build Command: `npm install`
4) Start Command: `npm start`
5) Env Vars:
   - `PORT` = `10000` (Render sets it dynamically; leave blank or 10000 is fine)
   - `AUTH_TOKEN` = (generate a strong token)

Your base URL will look like: `https://your-app.onrender.com`

Connectors should point at:
- Planner:     `https://your-app.onrender.com/planner/mcp`
- Researcher:  `https://your-app.onrender.com/researcher/mcp`
- Writer:      `https://your-app.onrender.com/writer/mcp`

Each request must include: `Authorization: Bearer <AUTH_TOKEN>`

## ChatGPT Custom Connector Setup

- Open ChatGPT (web/desktop) → Settings → **Connectors** → **Add custom connector**
- Name: `Planner` (repeat for Researcher and Writer)
- URL: `https://your-app.onrender.com/planner/mcp` (use the other routes for the other two)
- Add Header: `Authorization: Bearer <AUTH_TOKEN>`
- Save

## Notes

- Planner tools: `break_task`, `create_todo`, `schedule_block`
- Researcher tools: `summarize_text`, `extract_actions`
- Writer tools: `simplify_text`, `rewrite_email`, `export_doc` (returns `/docs/:id` as a simple text download)

Extend these to call Microsoft 365, SharePoint, etc.
