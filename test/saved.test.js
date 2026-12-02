import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadJobs } from "../lib/jobs.js";
import { createApp } from "../server.js";

const [firstJob, secondJob] = await loadJobs();

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "saved-jobs-test-"));
  const savedFile = join(directory, "saved-jobs.json");
  const servers = new Set();
  t.after(async () => {
    await Promise.all([...servers].map((server) => new Promise((resolve) => server.close(resolve))));
    await rm(savedFile, { force: true });
    await rmdir(directory);
  });

  async function start() {
    const server = createApp({ savedFile });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    servers.add(server);

    return {
      url: `http://127.0.0.1:${server.address().port}/api/saved`,
      async close() {
        await new Promise((resolve) => server.close(resolve));
        servers.delete(server);
      },
    };
  }

  return { start, savedFile };
}

function post(url, body) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

function save(url, jobId) {
  return post(url, JSON.stringify({ jobId }));
}

function remove(url, jobId) {
  return fetch(`${url}/${encodeURIComponent(jobId)}`, { method: "DELETE" });
}

async function assertSaved(url, jobs) {
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), jobs);
}

test("a new saved list is empty without creating a file", async (t) => {
  const { start, savedFile } = await fixture(t);
  const { url } = await start();

  await assertSaved(url, []);
  await assert.rejects(readFile(savedFile), { code: "ENOENT" });
});

test("saving twice returns the same job and stores only one ID", async (t) => {
  const { start, savedFile } = await fixture(t);
  const { url } = await start();

  const first = await save(url, firstJob.id);
  assert.equal(first.status, 201);
  assert.deepEqual(await first.json(), firstJob);

  const duplicate = await save(url, firstJob.id);
  assert.equal(duplicate.status, 200);
  assert.deepEqual(await duplicate.json(), firstJob);

  await assertSaved(url, [firstJob]);
  assert.deepEqual(JSON.parse(await readFile(savedFile, "utf8")), [firstJob.id]);
});

test("removing a job twice leaves the other job saved", async (t) => {
  const { start } = await fixture(t);
  const { url } = await start();

  assert.equal((await save(url, secondJob.id)).status, 201);
  assert.equal((await save(url, firstJob.id)).status, 201);
  await assertSaved(url, [secondJob, firstJob]);

  const removed = await remove(url, secondJob.id);
  assert.equal(removed.status, 204);
  assert.equal(await removed.text(), "");
  assert.equal((await remove(url, secondJob.id)).status, 204);
  await assertSaved(url, [firstJob]);

  assert.equal((await save(url, secondJob.id)).status, 201);
  await assertSaved(url, [firstJob, secondJob]);
});

test("malformed requests get clear errors and preserve saved jobs", async (t) => {
  const { start } = await fixture(t);
  const { url } = await start();
  assert.equal((await save(url, firstJob.id)).status, 201);

  const invalidJson = await post(url, "{");
  assert.equal(invalidJson.status, 400);
  assert.deepEqual(await invalidJson.json(), { error: "Request body must be valid JSON" });

  for (const body of [{}, { jobId: 45 }, { jobId: " " }, null]) {
    const invalidId = await post(url, JSON.stringify(body));
    assert.equal(invalidId.status, 400);
    assert.deepEqual(await invalidId.json(), { error: "jobId must be a non-empty string" });
  }

  const oversized = await save(url, "x".repeat(4096));
  assert.equal(oversized.status, 413);
  assert.deepEqual(await oversized.json(), { error: "Saved-job request body is too large" });

  const invalidDelete = await fetch(`${url}/%ZZ`, { method: "DELETE" });
  assert.equal(invalidDelete.status, 400);
  assert.deepEqual(await invalidDelete.json(), { error: "Invalid job ID encoding" });
  await assertSaved(url, [firstJob]);
});

test("unknown jobs return 404 when saving or removing them", async (t) => {
  const { start } = await fixture(t);
  const { url } = await start();
  assert.equal((await save(url, firstJob.id)).status, 201);

  const unknownSave = await save(url, "missing");
  const unknownRemove = await remove(url, "missing");
  for (const response of [unknownSave, unknownRemove]) {
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Job not found" });
  }
  await assertSaved(url, [firstJob]);
});

test("saved and removed jobs stay that way when the server restarts", async (t) => {
  const { start } = await fixture(t);
  const first = await start();
  assert.equal((await save(first.url, firstJob.id)).status, 201);
  await first.close();

  const second = await start();
  await assertSaved(second.url, [firstJob]);
  assert.equal((await remove(second.url, firstJob.id)).status, 204);
  await second.close();

  const third = await start();
  await assertSaved(third.url, []);
});

test("overlapping saves keep both jobs without duplicating either one", async (t) => {
  const { start } = await fixture(t);
  const { url } = await start();

  const responses = await Promise.all([
    save(url, firstJob.id),
    save(url, secondJob.id),
    save(url, firstJob.id),
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 201, 201]);
  const list = await fetch(url);
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).map(({ id }) => id).sort(), [firstJob.id, secondJob.id]);
});

test("a broken saved file is preserved and later saves can recover", async (t) => {
  const { start, savedFile } = await fixture(t);
  const { url } = await start();
  t.mock.method(console, "error", () => {});
  await writeFile(savedFile, "{");

  const failed = await save(url, firstJob.id);
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: "Something went wrong" });
  assert.equal(await readFile(savedFile, "utf8"), "{");

  await writeFile(savedFile, JSON.stringify([secondJob.id]));
  assert.equal((await save(url, firstJob.id)).status, 201);
  await assertSaved(url, [secondJob, firstJob]);
});
