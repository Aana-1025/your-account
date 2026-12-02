import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const defaultFile = fileURLToPath(new URL("../saved-jobs.json", import.meta.url));

export function createSavedStore(file = defaultFile) {
  let lastWrite = Promise.resolve();

  async function list() {
    let contents;
    try {
      contents = await readFile(file, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }

    const ids = JSON.parse(contents);
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !id.trim())) {
      throw new Error("Saved jobs must be a JSON array of job IDs");
    }
    return [...new Set(ids)];
  }

  async function write(ids) {
    const temporaryFile = `${file}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryFile, `${JSON.stringify(ids, null, 2)}\n`);
      await rename(temporaryFile, file);
    } catch (error) {
      await rm(temporaryFile, { force: true }).catch(() => {});
      throw error;
    }
  }

  function setSaved(id, shouldSave) {
    // Queue the whole read-modify-write so overlapping requests see the latest file.
    const operation = lastWrite.then(async () => {
      const ids = await list();
      if (ids.includes(id) === shouldSave) return false;

      const next = shouldSave ? [...ids, id] : ids.filter((savedId) => savedId !== id);
      await write(next);
      return true;
    });
    // The caller receives the failure while the next request can still run.
    lastWrite = operation.catch(() => {});
    return operation;
  }

  return { list, setSaved };
}
