import { createServer } from "node:http";
import { createCanvas, CanvasError, joinSession } from "@github/copilot-sdk/extension";

const issues = [
    {
        number: 8,
        title: "Update our repository coding standards",
        url: "https://github.com/pallaprolu/tailspin-toys/issues/8",
        summary:
            "Define a consistent comment philosophy, document exported data-layer APIs and Astro component props, enforce TypeScript formatting where possible, and update the README.",
        body: `Clear, documented coding standards keep the codebase consistent and make it easier for new contributors and Copilot to produce correct changes.

Acceptance criteria:
- Document a comment philosophy focused on intent and decisions rather than restating code.
- Document TSDoc/JSDoc expectations for exported functions in db/ and src/lib/, including parameters and return values.
- Document expectations for Astro component Props interfaces.
- Document and, where possible, enforce TypeScript formatting rules through ESLint.
- Link to or summarize the updated coding standards in the README.
- Ensure linting passes.`,
        priority: 1,
        reason:
            "This is the highest-leverage prerequisite: every implementation issue below will touch code, tests, or components governed by these standards. Resolving it first prevents inconsistent documentation and rework across the backlog.",
    },
    {
        number: 7,
        title: "Allow users to filter games by category and publisher",
        url: "https://github.com/pallaprolu/tailspin-toys/issues/7",
        summary:
            "Add combinable category and publisher filters, backed by testable data-access helpers and accessible controls.",
        body: `As the game catalog grows, players need a faster way to find relevant titles.

Acceptance criteria:
- Filter by one or more categories and by publisher.
- Allow category and publisher filters to be combined.
- Add filtering support to src/lib/ data-access helpers.
- Use accessible, keyboard-friendly controls with visible focus states and data-testid attributes.
- Cover helpers with Vitest and behavior with Playwright.`,
        priority: 2,
        reason:
            "Filtering is a core discoverability feature with broad data-layer, accessibility, and end-to-end impact. It also establishes interaction patterns that search and sorting can reuse, so addressing it early reduces duplicated design work.",
    },
    {
        number: 6,
        title: "Implement pagination on the game list page",
        url: "https://github.com/pallaprolu/tailspin-toys/issues/6",
        summary:
            "Add data-layer pagination and accessible page controls so the static catalog remains fast and manageable as it grows.",
        body: `Loading the entire catalog on one page hurts performance and makes browsing harder as the catalog grows.

Acceptance criteria:
- Add page/limit or cursor-based pagination to src/lib/ data-access helpers.
- Add accessible pagination controls with data-testid attributes.
- Cover helpers with Vitest and page behavior with Playwright.`,
        priority: 3,
        reason:
            "This is the clearest near-term scalability risk. Pagination also affects how filtering, sorting, and search results are queried and presented, so its contract should be settled before those experiences become tightly coupled to an unbounded list.",
    },
    {
        number: 1,
        title: "Add a search box to find games by title",
        url: "https://github.com/pallaprolu/tailspin-toys/issues/1",
        summary:
            "Provide case-insensitive title search, an empty state, accessible input behavior, and unit/e2e coverage.",
        body: `Players who know what they want should not have to scan the whole catalog.

Acceptance criteria:
- Add a title search input.
- Match case-insensitively and update on typing or submit.
- Show an empty state when nothing matches.
- Follow accessibility and data-testid requirements.
- Add unit and Playwright coverage.`,
    },
    {
        number: 2,
        title: "Allow users to sort the game list",
        url: "https://github.com/pallaprolu/tailspin-toys/issues/2",
        summary:
            "Sort by title in both directions and by rating, with documented handling for unrated games.",
        body: `Give players control over catalog ordering.

Acceptance criteria:
- Sort title A-Z and Z-A.
- Sort by highest star rating.
- Sensibly and explicitly order unrated games.
- Add an accessible sort control with a data-testid.
- Add unit and Playwright coverage.`,
    },
    {
        number: 3,
        title: "Show category and publisher descriptions on the game detail page",
        url: "https://github.com/pallaprolu/tailspin-toys/issues/3",
        summary:
            "Expose existing category and publisher descriptions on game details, hiding missing content cleanly.",
        body: `Use existing description fields to provide more context on game detail pages.

Acceptance criteria:
- Show category and publisher descriptions when available.
- Hide sections when descriptions are absent.
- Follow styling, accessibility, and data-testid requirements.
- Update the data helper and add unit and Playwright coverage.`,
    },
    {
        number: 4,
        title: "Add a publisher page listing that publisher's games",
        url: "https://github.com/pallaprolu/tailspin-toys/issues/4",
        summary:
            "Create prerendered publisher pages, reuse game cards, add publisher links, and cover the data helper and route.",
        body: `Let backers discover other games from the same publisher.

Acceptance criteria:
- Add prerendered publisher pages with getStaticPaths() and prerender = true.
- Show publisher name, description, and existing game cards.
- Link publisher names to the page.
- Follow styling, accessibility, and data-testid requirements.
- Add helper unit tests and route Playwright tests.`,
    },
    {
        number: 5,
        title: "Show a catalog summary on the home page",
        url: "https://github.com/pallaprolu/tailspin-toys/issues/5",
        summary:
            "Display total games and average rating with deterministic data helpers and graceful empty states.",
        body: `Add useful at-a-glance catalog context to the home page.

Acceptance criteria:
- Show total games and average rating for rated games.
- Handle no games and no rated games gracefully.
- Follow styling, accessibility, and data-testid requirements.
- Add a deterministic helper with unit coverage and Playwright rendering coverage.`,
    },
];

const issueByNumber = new Map(issues.map((issue) => [issue.number, issue]));
const servers = new Map();
let session;

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function contextPrompt(issue) {
    return `Use GitHub issue #${issue.number} as the current work context and begin working on it now.

Title: ${issue.title}
URL: ${issue.url}

${issue.body}

Follow all repository instructions, inspect the existing implementation before editing, and complete the issue end-to-end.`;
}

async function addIssueToContext(number) {
    const issue = issueByNumber.get(number);
    if (!issue) {
        throw new CanvasError("issue_not_found", `Issue #${number} is not on this triage board.`);
    }

    const messageId = await session.send({ prompt: contextPrompt(issue) });
    return { number: issue.number, title: issue.title, messageId };
}

function card(issue, featured) {
    const priority = featured
        ? `<span class="rank">Priority ${issue.priority}</span>`
        : `<span class="issue-number">#${issue.number}</span>`;
    const reason = featured
        ? `<div class="reason"><strong>Why now</strong><p>${escapeHtml(issue.reason)}</p></div>`
        : "";

    return `<article class="card${featured ? " featured" : ""}" data-issue="${issue.number}">
        <div class="card-heading">
            ${priority}
            <a href="${escapeHtml(issue.url)}" target="_blank" rel="noreferrer">#${issue.number}</a>
        </div>
        <h3>${escapeHtml(issue.title)}</h3>
        <p class="summary">${escapeHtml(issue.summary)}</p>
        ${reason}
        <button type="button" data-issue-number="${issue.number}" data-testid="add-issue-${issue.number}">Add to current context</button>
        <p class="status" role="status" aria-live="polite"></p>
    </article>`;
}

function renderHtml() {
    const featured = issues.filter((issue) => issue.priority);
    const backlog = issues.filter((issue) => !issue.priority);

    return `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Issue triage board</title>
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            background: var(--background-color-default, #0d1117);
            color: var(--text-color-default, #f0f6fc);
            font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
            font-size: var(--text-body-medium, 14px);
            line-height: var(--leading-body-medium, 20px);
        }
        main { max-width: 1180px; margin: 0 auto; padding: 28px; }
        header { margin-bottom: 24px; }
        h1 {
            margin: 0 0 6px;
            font-size: var(--text-title-large, 26px);
            line-height: var(--leading-title-large, 32px);
        }
        h2 { margin: 0; font-size: 18px; }
        h3 { margin: 14px 0 8px; font-size: 16px; line-height: 22px; }
        p { margin: 0; }
        .muted, .section-copy, .summary { color: var(--text-color-muted, #8b949e); }
        .section-heading {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 16px;
            margin-bottom: 12px;
        }
        .board {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 14px;
        }
        .backlog {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
        }
        section + section {
            border-top: 1px solid var(--border-color-default, #30363d);
            margin-top: 30px;
            padding-top: 26px;
        }
        .card {
            display: flex;
            flex-direction: column;
            min-width: 0;
            padding: 16px;
            border: 1px solid var(--border-color-default, #30363d);
            border-radius: 12px;
            background: color-mix(in srgb, var(--background-color-default, #0d1117) 92%, var(--text-color-default, #f0f6fc));
        }
        .featured { border-top: 3px solid var(--true-color-red, #f85149); }
        .card-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .rank, .issue-number {
            border-radius: 999px;
            padding: 2px 8px;
            background: var(--true-color-red-muted, #3d1518);
            color: var(--true-color-red, #ff7b72);
            font-size: 12px;
            font-weight: var(--font-weight-semibold, 600);
        }
        .issue-number {
            background: var(--true-color-blue-muted, #0c2d6b);
            color: var(--true-color-blue, #58a6ff);
        }
        a { color: var(--true-color-blue, #58a6ff); text-decoration: none; }
        a:hover { text-decoration: underline; }
        .summary { flex: 1; }
        .reason {
            margin: 14px 0;
            padding: 12px;
            border-radius: 8px;
            background: var(--true-color-red-muted, #3d1518);
        }
        .reason strong { display: block; margin-bottom: 4px; color: var(--true-color-red, #ff7b72); }
        button {
            width: 100%;
            margin-top: 16px;
            border: 1px solid var(--border-color-default, #30363d);
            border-radius: 8px;
            padding: 8px 12px;
            background: var(--true-color-blue, #1f6feb);
            color: var(--color-white, #fff);
            font: inherit;
            font-weight: var(--font-weight-semibold, 600);
            cursor: pointer;
        }
        button:hover { filter: brightness(1.1); }
        button:focus-visible { outline: 2px solid var(--color-focus-outline, #58a6ff); outline-offset: 2px; }
        button:disabled { cursor: default; opacity: .7; }
        .status { min-height: 20px; margin-top: 6px; color: var(--text-color-muted, #8b949e); font-size: 12px; }
        @media (max-width: 820px) {
            .board, .backlog { grid-template-columns: 1fr; }
            main { padding: 18px; }
        }
    </style>
</head>
<body>
    <main>
        <header>
            <h1>Issue triage</h1>
            <p class="muted">Open work ranked by leverage, dependency impact, and near-term catalog risk.</p>
        </header>
        <section aria-labelledby="attention-heading">
            <div class="section-heading">
                <h2 id="attention-heading">Needs attention now</h2>
                <p class="section-copy">Top 3 of ${issues.length} open issues</p>
            </div>
            <div class="board">${featured.map((issue) => card(issue, true)).join("")}</div>
        </section>
        <section aria-labelledby="backlog-heading">
            <div class="section-heading">
                <h2 id="backlog-heading">Next up</h2>
                <p class="section-copy">Remaining open issues</p>
            </div>
            <div class="backlog">${backlog.map((issue) => card(issue, false)).join("")}</div>
        </section>
    </main>
    <script>
        document.addEventListener("click", async (event) => {
            const button = event.target.closest("button[data-issue-number]");
            if (!button) return;

            const card = button.closest(".card");
            const status = card.querySelector(".status");
            const number = Number(button.dataset.issueNumber);
            button.disabled = true;
            button.textContent = "Adding...";
            status.textContent = "";

            try {
                const response = await fetch("/context", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ number }),
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result.error || "Unable to add issue");
                button.textContent = "Added to context";
                status.textContent = "Issue #" + number + " sent to this session.";
            } catch (error) {
                button.disabled = false;
                button.textContent = "Try again";
                status.textContent = error instanceof Error ? error.message : "Unable to add issue";
            }
        });
    </script>
</body>
</html>`;
}

function readJson(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on("data", (chunk) => {
            size += chunk.length;
            if (size > 4096) {
                reject(new Error("Request body is too large."));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => {
            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
            } catch {
                reject(new Error("Request body must be valid JSON."));
            }
        });
        req.on("error", reject);
    });
}

async function startServer() {
    const server = createServer(async (req, res) => {
        res.setHeader("Cache-Control", "no-store");

        if (req.method === "POST" && req.url === "/context") {
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            try {
                const input = await readJson(req);
                const result = await addIssueToContext(Number(input.number));
                res.statusCode = 200;
                res.end(JSON.stringify(result));
            } catch (error) {
                res.statusCode = error instanceof CanvasError && error.code === "issue_not_found" ? 404 : 400;
                res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Unable to add issue." }));
            }
            return;
        }

        if (req.method === "GET" && req.url === "/favicon.ico") {
            res.statusCode = 204;
            res.end();
            return;
        }

        if (req.method !== "GET" || req.url !== "/") {
            res.statusCode = 404;
            res.end("Not found");
            return;
        }

        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(renderHtml());
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    return { server, url: `http://127.0.0.1:${port}/` };
}

session = await joinSession({
    canvases: [
        createCanvas({
            id: "issue-triage-board",
            displayName: "Issue triage board",
            description: "A prioritized Kanban board for reviewing open GitHub issues and adding one to the current session context.",
            actions: [
                {
                    name: "add_issue_to_context",
                    description: "Add a board issue to this session and begin working on it.",
                    inputSchema: {
                        type: "object",
                        properties: { number: { type: "integer" } },
                        required: ["number"],
                        additionalProperties: false,
                    },
                    handler: async (ctx) => addIssueToContext(ctx.input.number),
                },
                {
                    name: "list_ranked_issues",
                    description: "Return the issue ranking displayed by the board.",
                    handler: async () =>
                        issues.map(({ number, title, priority, reason }) => ({
                            number,
                            title,
                            priority: priority ?? null,
                            reason: reason ?? null,
                        })),
                },
            ],
            open: async (ctx) => {
                let entry = servers.get(ctx.instanceId);
                if (!entry) {
                    entry = await startServer();
                    servers.set(ctx.instanceId, entry);
                }
                return {
                    title: "Issue triage board",
                    status: `${issues.length} open issues`,
                    url: entry.url,
                };
            },
            onClose: async (ctx) => {
                const entry = servers.get(ctx.instanceId);
                if (entry) {
                    servers.delete(ctx.instanceId);
                    await new Promise((resolve) => entry.server.close(resolve));
                }
            },
        }),
    ],
});
