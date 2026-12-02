// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { findJob, loadJobs, searchJobs } from "./lib/jobs.js";
import { createSavedStore } from "./lib/saved.js";

const PORT = Number(process.env.PORT ?? 3000);
const MAX_SAVE_BODY_BYTES = 4096;
const publicFiles = new Map([
  ["/", ["index.html", "text/html"]],
  ["/app.js", ["app.js", "text/javascript"]],
  ["/styles.css", ["styles.css", "text/css"]],
]);

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readSaveRequest(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_SAVE_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_SAVE_BODY_BYTES) {
    return { status: 413, error: "Saved-job request body is too large" };
  }

  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return { status: 400, error: "Request body must be valid JSON" };
  }
  if (typeof body?.jobId !== "string" || !body.jobId.trim()) {
    return { status: 400, error: "jobId must be a non-empty string" };
  }
  return { jobId: body.jobId };
}

export function createApp({ savedFile } = {}) {
  const saved = createSavedStore(savedFile);
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs();
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }
      if (req.method === "GET" && url.pathname === "/api/saved") {
        const [ids, jobs] = await Promise.all([saved.list(), loadJobs()]);
        const savedJobs = ids.map((id) => findJob(jobs, id)).filter(Boolean);
        res.setHeader("cache-control", "no-store");
        return sendJson(res, 200, savedJobs);
      }
      if (req.method === "POST" && url.pathname === "/api/saved") {
        const { jobId, status, error } = await readSaveRequest(req);
        if (error) return sendJson(res, status, { error });

        const job = findJob(await loadJobs(), jobId);
        if (!job) return sendJson(res, 404, { error: "Job not found" });

        const added = await saved.setSaved(job.id, true);
        return sendJson(res, added ? 201 : 200, job);
      }
      if (req.method === "DELETE") {
        const match = /^\/api\/saved\/([^/]+)$/.exec(url.pathname);
        if (match) {
          let jobId;
          try {
            jobId = decodeURIComponent(match[1]);
          } catch {
            return sendJson(res, 400, { error: "Invalid job ID encoding" });
          }
          const job = findJob(await loadJobs(), jobId);
          if (!job) return sendJson(res, 404, { error: "Job not found" });

          await saved.setSaved(job.id, false);
          res.writeHead(204);
          return res.end();
        }
      }
      const asset = publicFiles.get(url.pathname);
      if (req.method === "GET" && asset) {
        const [file, type] = asset;
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }
      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (res.destroyed) return;
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
