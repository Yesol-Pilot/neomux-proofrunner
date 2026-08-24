import { createServer } from 'node:http'

const WINDOW_TITLE = 'NeoMux ProofRunner Demo'

export async function createDemoCaptureStage() {
  let state = { phase: 'overview' }
  const server = createServer((request, response) => {
    if (request.url === '/state') {
      response.writeHead(200, {
        'cache-control': 'no-store',
        'content-type': 'application/json; charset=utf-8'
      })
      response.end(JSON.stringify(state))
      return
    }
    response.writeHead(200, {
      'cache-control': 'no-store',
      'content-type': 'text/html; charset=utf-8'
    })
    response.end(stageHtml())
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Could not allocate the local demo stage')
  }
  return {
    title: WINDOW_TITLE,
    url: `http://127.0.0.1:${address.port}`,
    setState(nextState) {
      state = nextState
    },
    close() {
      return new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      )
    }
  }
}

function stageHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${WINDOW_TITLE}</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #09090b; color: #fafafa; }
    main { min-height: 100vh; padding: 54px 64px; background:
      radial-gradient(circle at 78% 8%, rgba(34,197,94,.14), transparent 30%),
      linear-gradient(145deg, #09090b, #111827); }
    header { display: flex; justify-content: space-between; align-items: flex-start; gap: 32px; }
    .eyebrow { color: #86efac; font-size: 13px; font-weight: 800; letter-spacing: .15em; }
    h1 { margin: 10px 0 8px; font-size: 50px; line-height: 1; }
    .subtitle { color: #a1a1aa; font-size: 18px; }
    .cloud { border: 1px solid #3f3f46; border-radius: 999px; padding: 10px 16px; color: #d4d4d8; }
    .flow { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin: 42px 0 30px; }
    .node, .card { border: 1px solid #3f3f46; border-radius: 16px; background: rgba(24,24,27,.88); }
    .node { padding: 18px 14px; text-align: center; font-weight: 700; }
    .arrow { color: #4ade80; }
    .panel { min-height: 310px; padding: 28px; }
    .live { display: inline-flex; align-items: center; gap: 9px; color: #86efac; font-weight: 800; }
    .pulse { width: 10px; height: 10px; border-radius: 50%; background: #22c55e;
      box-shadow: 0 0 0 8px rgba(34,197,94,.12); animation: pulse 1.2s infinite; }
    @keyframes pulse { 50% { opacity: .45; transform: scale(.8); } }
    .results { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 24px; }
    .result { padding: 24px; }
    .ready { border-color: #22c55e; } .blocked { border-color: #ef4444; }
    .verdict { font-size: 30px; font-weight: 900; }
    .ready .verdict { color: #4ade80; } .blocked .verdict { color: #f87171; }
    dl { display: grid; grid-template-columns: 118px 1fr; gap: 10px; color: #d4d4d8; }
    dt { color: #71717a; } dd { margin: 0; overflow-wrap: anywhere; }
    code { color: #e4e4e7; font-size: 12px; }
    .proof { margin-top: 22px; color: #a1a1aa; }
    .proof strong { color: #fafafa; }
  </style>
</head>
<body><main id="app"></main>
<script>
const app = document.querySelector('#app')
const escapeHtml = (value) => String(value ?? '').replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const header = \`<header><div><div class="eyebrow">ALL THINGS AGENTIC · TASKMASTER</div>
  <h1>NeoMux ProofRunner</h1><div class="subtitle">An autonomous release auditor that closes the provider loop.</div></div>
  <div class="cloud">GEMINI · CLOUD RUN · TASKS · FIRESTORE</div></header>
  <div class="flow"><div class="node">GitHub push</div><div class="node">Signed webhook</div>
  <div class="node">Gemini plan</div><div class="node">Host evidence</div>
  <div class="node">Commit status</div></div>\`
function resultCard(item) {
  const verdict = String(item.verdict).toUpperCase()
  return \`<section class="card result \${item.verdict}"><div class="verdict">\${verdict}</div>
    <dl><dt>Trigger</dt><dd>\${escapeHtml(item.trigger)}</dd>
    <dt>Commit</dt><dd><code>\${escapeHtml(item.commitSha)}</code></dd>
    <dt>GitHub status</dt><dd>\${escapeHtml(item.githubStatusId)}</dd>
    <dt>Mission</dt><dd><code>\${escapeHtml(item.id)}</code></dd>
    <dt>Writeback</dt><dd>\${escapeHtml(item.writeback?.state)}</dd></dl></section>\`
}
function render(state) {
  if (state.phase === 'results') {
    app.innerHTML = header + \`<section class="card panel"><div class="live"><span class="pulse"></span>
      REAL PROVIDER LOOP COMPLETED</div><div class="results">\${state.evidence.map(resultCard).join('')}</div>
      <div class="proof"><strong>Public receipts:</strong> \${state.serviceUrl} · Evidence rendered from this run's process output.</div></section>\`
    return
  }
  const running = state.phase === 'running'
  app.innerHTML = header + \`<section class="card panel"><div class="live"><span class="pulse"></span>
    \${running ? 'REAL GITHUB WEBHOOK PROOF RUNNING' : 'AUTONOMOUS RELEASE EVIDENCE'}</div>
    <h2>\${running ? 'Waiting for provider-originated READY and BLOCKED verdicts…' : 'One event. One exact commit. One durable verdict.'}</h2>
    <p class="subtitle">\${running
      ? 'The script is creating real GitHub branches while Cloud Run, Gemini, Firestore, and an unattended host execute off-session.'
      : 'ProofRunner rejects dirty worktrees, validates Gemini plans, leases execution, hashes command output, and writes the verdict back to the provider.'}</p>
    <div class="proof"><strong>No synthetic webhook.</strong> Final cards appear only after both GitHub status writebacks are confirmed.</div></section>\`
}
async function refresh() {
  try { render(await fetch('/state', { cache: 'no-store' }).then((response) => response.json())) } catch {}
}
refresh(); setInterval(refresh, 750)
</script></body></html>`
}
