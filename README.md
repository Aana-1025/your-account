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

Found a job you like? Click **Save**. Try a different search, then refresh the page. Your job will be right where you left it in **Saved jobs**. Click **Remove** to take it off the list. The list also survives a server restart and is shared by everyone using this server.

| Request | Result |
| --- | --- |
| `GET /api/saved` | `200` with the saved jobs in save order |
| `POST /api/saved` with `{ "jobId": "j1" }` | `201` with the saved job, or `200` with the same job when already saved |
| `DELETE /api/saved/j1` | `204`, including when the known job was already removed |

Malformed JSON or invalid IDs get a `400` JSON error, unknown jobs get a `404`, and bodies over 4 KiB get a `413`. The built-in tests exercise the HTTP routes with isolated files, including overlapping saves and persistence across restarts.

**Design decision.** Two quick clicks on the same job should leave you with one saved job. The server handles changes one at a time. Each save reads the latest list and adds the job only if it’s new, so two different jobs saved at the same moment both make it onto the list.

The file stores just the job IDs so the catalog keeps all the job details in one place. Each update writes a complete copy before replacing the old file.

**Next step.** Add accounts and a separate saved list for each user.
