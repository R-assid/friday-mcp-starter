import express from "express";
import morgan from "morgan";
import cors from "cors";
import dotenv from "dotenv";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 8080;
const AUTH_TOKEN = process.env.AUTH_TOKEN || "change-me";

app.use(morgan("dev"));
app.use(cors());
app.use(express.json({ limit: "2mb" }));

// Simple in-memory stores
const todos = [];
const docs = new Map(); // id -> { title, sections }

// --- Utility ---
function authOk(req) {
  const h = req.headers["authorization"] || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : h;
  return token && token === AUTH_TOKEN;
}

function namespaceFromPath(path) {
  // Expect routes like /planner/mcp, /researcher/mcp, /writer/mcp
  const parts = path.split("/").filter(Boolean);
  return parts.length ? parts[0] : "planner";
}

// JSON-RPC 2.0 types
const RpcRequest = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string(),
  params: z.any().optional(),
});

// Tool registry per namespace
const toolSchemas = {
  planner: [
    {
      name: "break_task",
      description: "Break a task description into 3–7 actionable steps.",
      input_schema: {
        type: "object",
        properties: { task_text: { type: "string" } },
        required: ["task_text"],
      },
    },
    {
      name: "create_todo",
      description: "Create a lightweight to-do item (in-memory).",
      input_schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          due: { type: "string", description: "Optional ISO date" },
        },
        required: ["title"],
      },
    },
    {
      name: "schedule_block",
      description: "Return a proposed focus block without modifying external calendars.",
      input_schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          date: { type: "string", description: "ISO date, e.g., 2025-08-25" },
          start: { type: "string", description: "HH:MM (24h)" },
          duration: { type: "number", description: "Minutes" },
        },
        required: ["title", "date", "start", "duration"],
      },
    },
  ],
  researcher: [
    {
      name: "summarize_text",
      description: "Summarize a block of text to 3–5 bullets.",
      input_schema: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
      },
    },
    {
      name: "extract_actions",
      description: "Extract 3–7 action items from text.",
      input_schema: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
      },
    },
  ],
  writer: [
    {
      name: "simplify_text",
      description: "Rewrite text to 6th-grade level as short bullets.",
      input_schema: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
      },
    },
    {
      name: "rewrite_email",
      description: "Draft a clear email from key points.",
      input_schema: {
        type: "object",
        properties: {
          purpose: { type: "string" },
          audience: { type: "string" },
          key_points: { type: "array", items: { type: "string" } },
        },
        required: ["purpose", "audience", "key_points"],
      },
    },
    {
      name: "export_doc",
      description: "Create a faux doc and return a download id (in-memory demo).",
      input_schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          sections: { type: "array", items: { type: "string" } },
        },
        required: ["title", "sections"],
      },
    },
  ],
};

// Implementations
function summarizeToBullets(text, max=5) {
  const parts = text.split(/[.?!\n]/).map(s => s.trim()).filter(Boolean);
  return parts.slice(0, max).map(s => (s.length > 180 ? s.slice(0,177) + "..." : s));
}

function extractActions(text, max=7) {
  const lines = text.split(/\n|\r|[.?!]/).map(s => s.trim()).filter(Boolean);
  return lines.slice(0, max).map((l, i) => l || `Action ${i+1}`);
}

const impl = {
  planner: {
    break_task: ({ task_text }) => {
      const steps = summarizeToBullets(task_text, 7);
      if (steps.length < 3) {
        steps.push("Open a 30‑minute focus block");
        steps.push("List the sub‑tasks you see");
        steps.push("Complete the first sub‑task now");
      }
      return { steps };
    },
    create_todo: ({ title, due }) => {
      const id = uuidv4();
      todos.push({ id, title, due: due || null, createdAt: new Date().toISOString() });
      return { id, title, due: due || null };
    },
    schedule_block: ({ title, date, start, duration }) => {
      const eventId = uuidv4();
      return {
        eventId,
        title,
        date,
        start,
        duration,
        note: "Preview only (no external calendar write).",
      };
    },
  },
  researcher: {
    summarize_text: ({ text }) => {
      const bullets = summarizeToBullets(text, 5);
      return { bullets };
    },
    extract_actions: ({ text }) => {
      const actions = extractActions(text, 7);
      return { actions };
    },
  },
  writer: {
    simplify_text: ({ text }) => {
      const bullets = summarizeToBullets(text, 6);
      return { bullets };
    },
    rewrite_email: ({ purpose, audience, key_points }) => {
      const subject = `${purpose} — quick update`;
      const body = [
        `Hi ${audience},`,
        "",
        "Here’s a quick summary:",
        ...key_points.map(k => `• ${k}`),
        "",
        "Let me know if you'd like any changes.",
        "Best,",
        "Friday",
      ].join("\n");
      return { subject, body };
    },
    export_doc: ({ title, sections }) => {
      const id = uuidv4();
      docs.set(id, { title, sections, createdAt: new Date().toISOString() });
      return { id, download_url: `/docs/${id}` };
    },
  },
};

// Serve in-memory docs as simple text
app.get("/docs/:id", (req, res) => {
  const d = docs.get(req.params.id);
  if (!d) return res.status(404).send("Not found");
  res.type("text/plain").send(`# ${d.title}\n\n${d.sections.map((s,i)=>`${i+1}. ${s}`).join("\n")}`);
});

// Health
app.get("/healthz", (req, res) => res.json({ ok: true }));

// MCP-style endpoint per namespace: /planner/mcp, /researcher/mcp, /writer/mcp
app.post(["/planner/mcp","/researcher/mcp","/writer/mcp"], (req, res) => {
  if (!authOk(req)) return res.status(401).json({ error: "Unauthorized" });

  let parsed;
  try {
    parsed = RpcRequest.parse(req.body);
  } catch (e) {
    return res.status(400).json({ error: "Invalid JSON-RPC 2.0 request", details: e.message });
  }

  const ns = namespaceFromPath(req.path);
  const id = parsed.id ?? null;

  if (parsed.method === "tools/list") {
    return res.json({
      jsonrpc: "2.0",
      id,
      result: {
        tools: toolSchemas[ns] || [],
      }
    });
  }

  if (parsed.method === "tools/call") {
    const { name, arguments: args } = parsed.params || {};
    const tool = (impl[ns] || {})[name];
    if (!tool) {
      return res.json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` }});
    }
    try {
      const out = tool(args || {});
      return res.json({ jsonrpc: "2.0", id, result: { content: [{ type: "json", value: out }] } });
    } catch (err) {
      return res.json({ jsonrpc: "2.0", id, error: { code: -32000, message: err.message || "Tool error" }});
    }
  }

  return res.json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${parsed.method}` }});
});

// Fallback
app.use((req,res)=> res.status(404).json({ error: "Not found" }));

app.listen(PORT, () => {
  console.log(`Friday MCP starter listening on http://0.0.0.0:${PORT}`);
});
