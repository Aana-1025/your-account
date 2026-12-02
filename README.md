# Job board

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```sh
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## Saved jobs

Use **Save** on a search result and **Remove** in the **Saved jobs** list. The saved list is independent of search and survives page reloads and server restarts. It is shared by everyone using this server.

| Request | Result |
| --- | --- |
| `GET /api/saved` | `200` with the saved jobs in save order |
| `POST /api/saved` with `{ "jobId": "j1" }` | `201` with the saved job, or `200` with the same job when already saved |
| `DELETE /api/saved/j1` | `204`, including when the known job was already removed |

Malformed JSON or invalid IDs get a `400` JSON error, unknown jobs get a `404`, and bodies over 4 KiB get a `413`. The built-in tests exercise the HTTP routes with isolated files, including overlapping saves and persistence across restarts.

**Design decision.** `saved-jobs.json` stores job IDs so the catalog remains the source for job details. The server queues writes and replaces the file only after writing a complete new copy, so overlapping saves in one server process preserve both changes.

**Next step.** Add accounts and a separate saved list for each user.
