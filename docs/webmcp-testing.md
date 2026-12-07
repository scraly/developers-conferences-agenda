# Testing the WebMCP tools

developers.events exposes two read-only [WebMCP](https://github.com/WICG/webmcp) tools
so browser-embedded AI agents can query the conference dataset:

| Tool | What it does |
|---|---|
| `search_conferences` | Filter conferences by topic, country, date range |
| `search_open_cfps` | Find open CFPs, sorted by soonest deadline |

## Status as of late 2026

WebMCP is still an **origin trial**, not a shipped web platform API.

- Chrome: origin trial active from Chrome 149 through 156, extension requested to 162
- Edge: origin trial active from Edge 150
- Firefox, Safari: no support

An **origin trial token** is required for the tools to be reachable by a real browser AI agent
on the production domain. See the Origin Trial section below.

The API entry point moved in July 2026: `navigator.modelContext` was deprecated in Chrome 150
in favour of `document.modelContext`. The `webmcp-tools` library used here prefers
`document.modelContext` automatically.

## Option 1: devtools panel (no Chrome AI required)

The fastest path. Works on any browser, no origin trial token needed.

1. Run the dev server:

   ```sh
   cd page
   npm ci
   # generate all-events.json first
   cd ../tools && npm ci && node mdParser.js && cd ../page
   npm run dev
   ```

2. Open `http://localhost:5173` in any browser.

3. A floating panel labelled **WebMCP** appears in the bottom-left corner (injected
   by `webmcp-tools/devtools` in DEV mode only).

4. Click a tool name to expand it, fill in the JSON Schema form, and click
   **Execute** to call the tool and see the JSON response.

## Option 2: Chrome 149+ with origin trial token (real AI agent path)

This tests the actual `document.modelContext` API that a browser AI agent uses.

### Step 1: register for the origin trial

1. Go to `https://developer.chrome.com/origintrials/#/trials/active`
2. Find "WebMCP" and click "Register".
3. Enter `https://developers.events` as the origin (or `http://localhost:5173`
   for local testing with a localhost token).
4. Copy the token.

### Step 2: add the token

In `page/index.html`, find the WebMCP comment block and uncomment the meta tag,
replacing `TOKEN_HERE`:

```html
<meta http-equiv="origin-trial" content="<your-token>" />
```

For local testing use a **localhost token** (available on the same registration page).
Localhost tokens bypass the HTTPS requirement.

### Step 3: enable WebMCP flag in Chrome

As of Chrome 149-156 the flag may also need to be enabled manually:

```
chrome://flags/#enable-experimental-web-platform-features
```

Set it to **Enabled** and relaunch.

### Step 4: verify the API is present

Open DevTools > Console and run:

```js
console.log(typeof document.modelContext)  // "object" if the OT is active
```

If this logs `"undefined"`, the token is wrong or the flag is off.

### Step 5: list and call tools from the console

```js
// List registered tools
const tools = await document.modelContext.getTools()
console.table(tools.map(t => ({ name: t.name, description: t.description })))

// Call search_conferences
const result = await document.modelContext.executeTool('search_conferences', {
  topic: 'kubernetes',
  country: 'France',
})
console.log(result)

// Call search_open_cfps
const cfps = await document.modelContext.executeTool('search_open_cfps', {
  min_days_before_deadline: 14,
})
console.log(cfps)
```

### Step 6: test with an actual AI agent

With Claude in Chrome (or another WebMCP-capable agent) active:

1. Navigate to `https://developers.events` (or localhost with the token).
2. Ask the agent: *"Which Kubernetes conferences are coming up in France?"*
3. The agent calls `search_conferences({ topic: "kubernetes", country: "France" })`
   automatically and returns structured results.

## Security notes

The tools apply the following mitigations before returning data to the AI:

- URLs validated to `https?://` (strips `javascript:` and `data:` schemes)
- String fields truncated to 200 characters (limits indirect prompt injection surface)
- Results capped at 100 per call (prevents context window flooding)
- `search_conferences` defaults `date_from` to January 1 of the current year
  (avoids returning archived 2017-2025 events as upcoming)
