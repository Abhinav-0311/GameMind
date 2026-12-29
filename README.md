<p align="center">
  <img src="frontend/public/brand/gamemind-logo.svg" width="260" alt="GameMind">
</p>

<h1 align="center">From game design document to playable quest</h1>

<p align="center">
  <a href="https://gamemind-studio.vercel.app/"><strong>▶ Watch the demo</strong></a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="docs/demo/frostpeak-approved.md">Read an approved brief</a>
</p>

GameMind helps indie developers turn a game design document (GDD) into quests and NPC dialogue they can implement. The dashboard shows which details come from the source, which ideas the AI proposed, and which decisions still need a designer.

[![CyberRakshak dashboard and Unity walkthrough](frontend/public/demo/cyberrakshak-preview.jpg)](https://gamemind-studio.vercel.app/)

## What you can build

| Example | Design constraint | Project files |
| --- | --- | --- |
| **Frostpeak** | Clear the guards and raise the Northern flag in either order. Eldrin’s dialogue must fit every unfinished state. | [Source GDD](docs/demo/sample_gdd_frostpeak.md) · [Approved brief](docs/demo/frostpeak-approved.md) |
| **CyberRakshak** | Talk to PATCH, accept the quest, and ask for progressively clearer hints. Reaching the safe exit completes the quest. | [Source GDD](docs/demo/cyberrakshak_gdd.md) · [Approved brief](frontend/public/demo/cyberrakshak-approved.md) · [Unity scene](Unity/Assets/Scenes/GameMindVerticalSlice.unity) |

## How it works

- **📖 Ground the draft.** FastAPI indexes the uploaded document in Chroma. Each review uses a fixed set of source passages so a designer can check the citations.
- **✦ Generate and critique.** LangGraph coordinates Gemini generation and a separate critique. GameMind also checks quest conditions, rewards, and dialogue triggers.
- **✓ Review and export.** In the Next.js dashboard, request a targeted rewrite or confirm a proposal. PostgreSQL preserves the approved version for Markdown export.
- **🎮 Play the Unity slice.** The CyberRakshak walkthrough follows a separately approved runtime bundle into a Windows player. Quest completion persists across restarts.

The public demo is a recording with a downloadable brief. Run the full dashboard locally to upload a document and generate a new draft.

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

## Project layout

| Folder | Contents |
| --- | --- |
| [backend](backend/) | FastAPI, retrieval, model providers, workflow, migrations, and tests |
| [frontend](frontend/) | Next.js dashboard, public demo, and browser checks |
| [Unity](Unity/) | C# runtime client and playable proof scene |
| [docs/demo](docs/demo/) | Sample inputs and approved Frostpeak output |

Frostpeak is a synthetic sample. CyberRakshak is the author's own game project. Both sample documents are included under the [MIT license](LICENSE).
