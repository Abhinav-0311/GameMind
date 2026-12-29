# GameMind

<img src="assets/brand/gamemind-logo.svg" alt="GameMind" width="260" />

GameMind helps indie developers turn a game design document (GDD) into a cited quest and NPC dialogue handoff. The dashboard shows the source evidence, lets you revise the draft and approve specific proposals, and exports the approved brief as Markdown.

[Watch the public CyberRakshak demo](https://gamemind-studio.vercel.app/) · [Download its approved brief](frontend/public/demo/cyberrakshak-approved.md)

The dashboard MVP was accepted after operator walkthroughs on Frostpeak, CyberRakshak, and Last Seed Ferry. The Windows Unity slice used a separately approved runtime bundle to play PATCH dialogue, reveal quest hints, and complete the CyberRakshak quest at the safe exit. See the [acceptance record](MVP.md#6-dashboard-mvp-release-checklist) and [Unity evidence](MVP.md#8-evidence-ledger).

## Run locally

You need Git, Docker with Compose, and Node.js 20.9 or later.

1. Clone the repository and create the local environment file.

   ```sh
   git clone https://github.com/Abhinav-0311/GameMind.git
   cd GameMind
   ```

   On PowerShell:

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   ```

   On macOS or Linux:

   ```sh
   test -e .env || cp .env.example .env
   ```

2. Keep `LLM_PROFILE=test` and leave provider keys blank for a key-free tour. Start PostgreSQL, Chroma and the API. The API container applies database migrations on startup.

   ```sh
   docker compose up -d --build db chromadb backend
   ```

   Check [API health](http://localhost:8000/health) before opening the dashboard.

3. In a second terminal, start the dashboard.

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

4. Open [localhost:3000](http://localhost:3000). Create a workspace, open **Sources**, and choose **Load Frostpeak demo** or upload a Markdown, TXT, or searchable PDF GDD. Review the indexed source and its unanswered decisions. The key-free profile supports this inspection without a hosted generation request.

5. For hosted generation in your own local installation, set `LLM_PROFILE=dev` and `GEMINI_API_KEY` in the root `.env`. Check that `GEMINI_DEV_MODEL` is available to your account, then run `docker compose up -d backend`. Keep the key on the backend. Startup may use a budgeted model verification request.

6. Open **Design Agent**, choose the indexed GDD, and request one concrete quest and NPC handoff. Read the hosted data-sharing consent before starting. Review the GDD citations and quest logic, revise issues, approve the reviewed draft when the checks allow it, and download the brief. Automated critique can miss source discrepancies. Use a synthetic sample or a GDD you're authorized to send to the provider.

Stop the dashboard with Ctrl+C and run `docker compose stop` from the repository root. That keeps your local workspaces.

## Run the Unity proof scene

1. Run the local API and prepare a project with a reviewed blueprint and explicit runtime bindings.
2. In **Blueprints**, approve the runtime-ready blueprint, select **Materialize**, and check its **Runtime bundle**. A design-only handoff with deferred runtime needs a separately reviewed binding. See the [runtime integration guide](docs/integrations/runtime_api.md).
3. Open `Unity/` in Unity **6000.2.7f2** and load `Assets/Scenes/GameMindVerticalSlice.unity`. Set the `GameMindApiClient` project ID to the API workspace slug. The example uses `cyberrakshak` and the API at `http://localhost:8000`.
4. For the CyberRakshak scene, bind a single `reach` objective to `phishing-office-safe-exit` with quantity 1. Press Play or build for **Windows Standalone**. Press **T** for dialogue, **A** to accept, **H** to reveal hints, and tap the arrow keys to move the blue marker onto the green gate. Reopening the same player restores the saved quest state.

## Deploy a hosted dashboard

The Next.js app lives in `frontend/`. Set that as the Vercel project's root directory and use the **Next.js** preset. The full application also needs a hosted HTTPS FastAPI service, PostgreSQL, Chroma, and the continuously running Design Agent worker.

A Vercel deployment without `NEXT_PUBLIC_API_URL` displays the recorded public demo.

1. Follow the [production deployment guide](docs/deployment.md) to configure the backend, queued jobs, authentication, and email.
2. Set `NEXT_PUBLIC_API_URL` in Vercel to the public API origin, and include the dashboard origin in the backend's `CORS_ORIGINS`. Use same-site HTTPS origins or a same-origin proxy so the browser can send the session cookie.
3. Verify API readiness and a disposable account's sign-in, workspace isolation, upload, and an approved export before sharing the full dashboard.

A provider key in the current app belongs to the server installation. The dashboard does not yet accept individual visitors' API keys. Gemini is the verified hosted Design Agent path. NVIDIA is a separate server-configured adapter. Groq needs a provider adapter and contract verification.

## Project references

- [Runtime API](docs/integrations/runtime_api.md)
- [Architecture](ARCHITECTURE.md) and [domain model](DOMAIN_MODEL.md)
- [Acceptance criteria and test evidence](MVP.md)
- [Sample GDD provenance](docs/demo/PROVENANCE.md)
- [MIT license](LICENSE)
