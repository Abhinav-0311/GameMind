# GameMind

<img src="assets/brand/gamemind-logo.svg" alt="GameMind" width="260" />

GameMind helps indie developers turn a game design document (GDD) into a cited quest and NPC dialogue handoff. The dashboard shows the source evidence, lets you revise the draft and approve specific proposals, and exports the approved brief as Markdown.

[Watch the public CyberRakshak demo](https://gamemind-studio.vercel.app/) · [CyberRakshak approved brief](frontend/public/demo/cyberrakshak-approved.md) · [Frostpeak approved brief](docs/demo/frostpeak-approved.md)

The dashboard MVP was accepted after operator walkthroughs on Frostpeak, CyberRakshak, and Last Seed Ferry. The Windows Unity slice used a separately approved runtime bundle to play PATCH dialogue, reveal quest hints, and complete the CyberRakshak quest at the safe exit. See the [acceptance record](MVP.md#6-dashboard-mvp-release-checklist) and [Unity evidence](MVP.md#8-evidence-ledger).

## Run locally

You need Git, Docker with Compose, and Node.js 20.9 or later. The public demo works without a key. To generate your own handoff, use your key in a local installation.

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

Stop the dashboard with Ctrl+C and run `docker compose stop` from the repository root. That keeps your local workspaces.

## Use your own Gemini key locally

The verified flow uses your own Google AI Studio key to generate, critique, and download a design brief. The public Vercel demo runs separately and needs no key.

1. Complete the local setup above. From the repository root, generate an encryption key using the backend image.

   ```sh
   docker compose run --rm --no-deps backend python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```

2. Update these settings in the root `.env` and keep the generated encryption key private. Keep the same encryption key across restarts so the app can read saved credentials. Use a model available to your Gemini account.

   ```dotenv
   AUTH_REQUIRED=true
   DESIGN_AGENT_EXECUTION_MODE=queued
   DESIGN_AGENT_LOCAL_PLANNER_ENABLED=true
   GEMINI_API_KEY=
   GEMINI_BYOK_ENCRYPTION_KEY=<paste the generated encryption key here>
   GEMINI_DEV_MODEL=gemini-3.5-flash-lite
   ```

3. Apply the configuration. Wait for [API readiness](http://localhost:8000/ready) before starting the worker, so migrations have finished.

   ```sh
   docker compose up -d --build backend
   docker compose --profile agent up -d design-agent-worker
   ```

4. Open [localhost:3000](http://localhost:3000), create a local account, and sign in. Create a workspace. In **Workspace → Your Gemini API key**, paste the full key copied from [Google AI Studio](https://aistudio.google.com/apikey) and click **Save key**. Both standard keys and newer `AQ.` authorization keys are accepted. Refresh and confirm that the page says **Your account has a saved key**. GameMind stores it encrypted for your account. Saving it makes no Gemini requests.

5. In **Sources**, load the Frostpeak demo or upload your GDD. In **Design Agent**, select the indexed source, describe the quest and NPC handoff you want, and select **Design only — defer runtime integration** for a Markdown handoff. Click **Start design run** and review the consent prompt. Generation, revisions, and critique use the key and quota of the account that started the run.

6. In **Review and approval**, compare the quest conditions, rewards, and dialogue with the cited GDD. Request a correction if needed. If a critique fails after saving a draft and **Retry critique** is available, use it to review the saved version. Confirm the proposals you accept, choose **Approve run**, then **Download technical brief**. See the [verified Frostpeak download](docs/demo/frostpeak-approved.md).

Use a synthetic sample or a GDD you are authorized to send to Google. Google applies your account's quota and billing settings. You can replace or remove your key under **Workspace**. A job that already loaded a key can finish.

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

The public demo can be viewed without an account. The Gemini key workflow above is for the local installation.

## Project references

- [Runtime API](docs/integrations/runtime_api.md)
- [Architecture](ARCHITECTURE.md) and [domain model](DOMAIN_MODEL.md)
- [Acceptance criteria and test evidence](MVP.md)
- [Sample GDD provenance](docs/demo/PROVENANCE.md)
- [MIT license](LICENSE)
