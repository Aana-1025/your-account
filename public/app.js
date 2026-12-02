const jobsList = document.getElementById("jobs");
const search = document.getElementById("search");
const searchStatus = document.getElementById("search-status");
const savedList = document.getElementById("saved-jobs");
const savedHeading = document.getElementById("saved-heading");
const savedCount = document.getElementById("saved-count");
const savedStatus = document.getElementById("saved-status");
const emptySaved = document.getElementById("empty-saved");
const retrySaved = document.getElementById("retry-saved");

const savedIds = new Set();
let savedReady = false;
let pending = false;
let searchVersion = 0;

function updateActions() {
  for (const button of jobsList.querySelectorAll("button")) {
    const isSaved = savedIds.has(button.dataset.jobId);
    const label = isSaved ? "Saved" : "Save";
    button.textContent = label;
    button.setAttribute("aria-label", `${label} ${button.dataset.jobTitle}`);
    button.setAttribute("aria-disabled", String(!savedReady || pending || isSaved));
  }
  for (const button of savedList.querySelectorAll("button")) {
    button.setAttribute("aria-disabled", String(pending));
  }
  savedCount.textContent = savedIds.size;
  savedCount.hidden = !savedReady;
  emptySaved.hidden = !savedReady || savedIds.size > 0;
}

function jobCard(job, action) {
  const card = document.createElement("li");
  card.className = "job-card";

  const details = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = job.title;
  const company = document.createElement("p");
  company.textContent = `${job.company} · ${job.location}`;
  const stipend = document.createElement("p");
  stipend.className = "stipend";
  stipend.textContent = `₹${job.stipend.toLocaleString("en-IN")} a month`;
  details.append(title, company, stipend);

  const button = document.createElement("button");
  button.type = "button";
  if (action === "save") {
    button.dataset.jobId = job.id;
    button.dataset.jobTitle = job.title;
  } else {
    button.className = "remove";
    button.textContent = "Remove";
    button.setAttribute("aria-label", `Remove ${job.title}`);
  }
  const errorMessage = document.createElement("p");
  errorMessage.className = "action-error";
  button.addEventListener("click", () => changeSaved(job, action, button, errorMessage));

  card.append(details, button, errorMessage);
  return card;
}

function addSavedJob(job) {
  savedIds.add(job.id);
  savedList.append(jobCard(job, "remove"));
}

async function showJobs() {
  const version = ++searchVersion;
  searchStatus.textContent = "Loading jobs…";
  try {
    const response = await fetch(`/api/jobs?q=${encodeURIComponent(search.value)}`);
    if (!response.ok) throw new Error("Could not load jobs");
    const jobs = await response.json();
    if (version !== searchVersion) return;

    jobsList.replaceChildren(...jobs.map((job) => jobCard(job, "save")));
    searchStatus.textContent = jobs.length ? "" : "No jobs match your search.";
    updateActions();
  } catch {
    if (version === searchVersion) {
      searchStatus.textContent = "Could not load jobs. Change the search to retry.";
    }
  }
}

async function loadSavedJobs() {
  retrySaved.hidden = true;
  savedStatus.textContent = "Loading saved jobs…";
  try {
    const response = await fetch("/api/saved");
    if (!response.ok) throw new Error("Could not load saved jobs");
    const jobs = await response.json();
    for (const job of jobs) addSavedJob(job);
    savedReady = true;
    savedStatus.textContent = "";
  } catch {
    savedStatus.textContent = "Could not load saved jobs.";
    retrySaved.hidden = false;
  }
  updateActions();
}

async function changeSaved(job, action, button, errorMessage) {
  if (button.getAttribute("aria-disabled") === "true") return;

  pending = true;
  errorMessage.textContent = "";
  const saving = action === "save";
  savedStatus.textContent = saving ? "Saving job…" : "Removing job…";
  updateActions();

  let nextFocus;
  try {
    const response = saving
      ? await fetch("/api/saved", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jobId: job.id }),
        })
      : await fetch(`/api/saved/${encodeURIComponent(job.id)}`, { method: "DELETE" });
    if (!response.ok) throw new Error("Could not update saved jobs");

    if (saving) {
      addSavedJob(await response.json());
    } else {
      const card = button.closest("li");
      if (document.activeElement === button) {
        const neighbor = card.nextElementSibling ?? card.previousElementSibling;
        nextFocus = neighbor?.querySelector("button") ?? savedHeading;
      }
      savedIds.delete(job.id);
      card.remove();
    }
    savedStatus.textContent = `${saving ? "Saved" : "Removed"} ${job.title}.`;
  } catch {
    const message = `Could not ${action} this job. Try again.`;
    errorMessage.textContent = message;
    savedStatus.textContent = message;
  } finally {
    pending = false;
    updateActions();
    nextFocus?.focus();
  }
}

search.addEventListener("input", showJobs);
retrySaved.addEventListener("click", () => {
  savedHeading.focus();
  loadSavedJobs();
});
showJobs();
loadSavedJobs();
