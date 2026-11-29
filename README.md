# Spotify AI DJ Engine

A local music discovery and DJ-mixing demo. It combines a React interface, a Node.js API, a built-in music catalog, and acoustic queue-ranking logic to create a personalized listening session.

> This is an independent demo and is not affiliated with Spotify. It uses a bundled sample catalog; it does not connect to Spotify accounts or stream Spotify tracks.

## Features

- Browse a sample catalog, curated mixes, and recommendations.
- Create smart queues using BPM, Camelot key, energy, genre preferences, and listening history.
- Explore a DJ studio with queue controls, transition analysis, and audio visualizations.
- Save favorites, update listening preferences, and review listening history.
- Use a local demo listener, or create an account stored in the local SQLite database.
- Optionally use Gemini for AI DJ curation and voice scripts.
- Optionally connect Java and Python services for queue and acoustic-intelligence operations.

## Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS
- **API and local server:** Node.js, Express, TypeScript
- **Persistence:** SQLite via Node's built-in `node:sqlite`
- **AI features:** Google Gemini API (`@google/genai`)
- **Optional services:** Java 21 / Spring Boot and Python / FastAPI

## Run locally

### Prerequisites

- Node.js 22.14 or newer
- npm

From the project directory in PowerShell:

```powershell
npm install --legacy-peer-deps
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Choose **Continue as Demo Listener** to explore the app without creating an account.

The legacy peer-dependency option is needed with the current Vite and esbuild version ranges in the package manifest.

### Gemini-powered features (optional)

The core app can run without a Gemini key. To enable Gemini-backed DJ curation and related AI features, create a `.env.local` file in the project root based on `.env.example`, then set:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Keep real keys private; do not commit them.

## Commands

```powershell
npm run dev       # Start the app and API in development
npm run build     # Build the frontend for production
npm run preview   # Preview the Vite production build
npm run lint      # Run the TypeScript compiler check
npx tsx --test src/engine/acousticEngine.test.ts src/db/sqliteStore.test.ts src/utils/extensionErrorGuard.test.ts
```

The application stores its SQLite database at `data/spotify-dj.sqlite`. The database and its SQLite sidecar files are ignored by Git.

## Optional intelligence services

`docker-compose.yml` describes the Python FastAPI service, Java Spring Boot service, and Node gateway. The Node app can also use its built-in queue and acoustic logic when external services are unavailable. The compose configuration references Docker build contexts, but Dockerfiles are not included in this repository yet.

## Project layout

```text
server.ts                         Express API and Vite development server
src/App.tsx                       Main React application
src/components/                   Dashboard, DJ studio, catalog, and player UI
src/data/catalog.ts               Bundled sample tracks
src/db/sqliteStore.ts             Local users, sessions, favorites, and history
src/engine/acousticEngine.ts      Queue ranking and transition logic
src/services/polyglotBridge.ts    Optional Java/Python service integration
services/java-spring-boot/        Java queue and orchestration service
services/python-fastapi/          Python acoustic-intelligence service
```
