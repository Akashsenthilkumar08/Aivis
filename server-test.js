// server-minimal.ts
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import Groq from "groq-sdk";
import http from "http";
import { WebSocketServer } from "ws";
dotenv.config({ override: true });
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var app = express();
var PORT = Number(process.env.PORT) || 9e3;
app.use(express.json({ limit: "50mb" }));
app.use(express.static(path.join(__dirname, "dist")));
var groq = null;
if (process.env.GROQ_API_KEY) {
  groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
}
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    hasGroqKey: Boolean(process.env.GROQ_API_KEY),
    ready: true
  });
});
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "dist", "index.html"));
});
var server = http.createServer(app);
var wss = new WebSocketServer({ server });
server.listen(PORT, () => {
  console.log(`\u2713 Server running on http://localhost:${PORT}`);
  console.log(`\u2713 Groq: ${groq ? "\u2713" : "\u2717"}`);
});
