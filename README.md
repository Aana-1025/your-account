# Job board

I wanted students to be able to save a job they like and keep looking. **Saved jobs** keeps a shortlist on the same page, so it’s easy to come back to a listing after a new search, a refresh, or a server restart. The count updates as jobs are saved or removed. The listings in this demo are fictional.

**Watch the 20-second demo.** Give the GIF one loop to see the full save, search, refresh, and remove flow.

![20-second demo showing a job being saved, a search for Pune, a page reload with the saved job still visible, and the job being removed.](docs/saved-jobs-demo.gif)

## Try it locally

From the project folder, run this with Node.js 20 or newer.

```sh
npm start
```

Open [the job board](http://localhost:3000). Find a job you like, hit **Save**, and try a different search. Your job will be right where you left it in **Saved jobs**.

To run the tests in a separate terminal, use this command from the same folder.

```sh
npm test
```

The 11 tests cover search, repeat saves, overlapping requests, invalid input, and what happens to saved and removed jobs when the server restarts.

### Optional browser check

The app and `npm test` use only Node’s built-in modules. To repeat the demo in a real browser, set up Playwright and Chromium from the project folder.

```sh
npm install --no-save --package-lock=false playwright@1.65.1
npx playwright install chromium
npm run test:browser
```

The browser check starts its own server with temporary data. It checks that the stylesheet loads, saves a job with the keyboard, searches for Pune, reloads the page, and removes the job on a narrow screen. The saved count goes from zero to one and back to zero.

## How I kept saves simple

I used Node’s built-in modules and one shared file, `saved-jobs.json`. The file holds just job IDs, so titles, companies, and locations still come from the job catalog.

A quick double-click should leave you with one saved job. The write queue assumes a single running Node server and handles changes one at a time. Each save reads the latest list and adds the job only if it’s new. That way, two different jobs saved at the same moment both make it onto the list. The server writes a complete copy before replacing the old file.

## Saved jobs API

| Request | Result |
| --- | --- |
| `GET /api/saved` | `200` with the saved jobs in save order |
| `POST /api/saved` with `{ "jobId": "j1" }` | `201` with the saved job, or `200` with the same job when already saved |
| `DELETE /api/saved/j1` | `204`, including when the known job was already removed |

Malformed JSON or invalid IDs return `400`, unknown jobs return `404`, and request bodies over 4 KiB return `413`.

## What I’d add next

I’d add accounts so each student could keep their own shortlist.

## Screenshots

### Desktop

![Desktop layout with search results next to a two-job shortlist.](docs/job-board-desktop.png)

### Mobile

![Mobile layout showing a Pune search result, the saved jobs shortcut, and a one-job shortlist.](docs/job-board-mobile.png)
