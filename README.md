# Spotify AI DJ Engine

A real-time DJ workspace for discovering music, generating acoustically compatible queues, and collaborating in shared DJ lounges. It includes a React interface, a Node.js API and WebSocket gateway, SQLite persistence, and optional Python and Java services.

## What the project does

- Displays a bundled demo music catalog and DJ workspace.
- Builds and ranks queues using track attributes such as BPM, energy, danceability, and Camelot key.
- Analyzes transitions and recommendations with the Python acoustic engine.
- Provides optional Java smart-queue generation and optimization.
- Supports real-time lounge state through a WebSocket endpoint.
- Saves local application data in SQLite.
- Offers demo roles for hosts, admins, co-DJs, and listeners.
- Supports Gemini-powered DJ features when a Gemini API key is configured.

You can explore the demo without connecting a Spotify account or configuring Gemini. Gemini-powered features need a Gemini API key.

## Architecture

- **Frontend:** React, TypeScript, Vite
- **Main server:** Express API and WebSocket gateway in `server.ts`
- **Local storage:** SQLite
- **Acoustic intelligence:** Python FastAPI service in `services/python-fastapi/`
- **Smart queues:** Java Spring Boot service in `services/java-spring-boot/`
- **Queue engine and service integration:** `src/engine/` and `src/services/`

The Python and Java services are optional to start the main interface. Python-backed analysis needs either the Python service running or a working local `python3` command. The Node application can use its TypeScript queue engine when the Java service is unavailable.

## Prerequisites

### Required for the main application

- Git
- Node.js **24.12 or newer recommended**
- npm

Some Firebase dependencies currently declare Node.js 24.12 or newer. Node.js 22 may run the app but can produce unsupported-engine warnings.

### Optional services

- Python 3 and pip, for Python acoustic analysis
- Java 21 and Maven, for the Java smart-queue service
- A Gemini API key, for Gemini-powered features

## Get the project

```sh
git clone https://github.com/nithin-huda/SPOTIFY-AI-DJ-ENGINE-intermno.git
cd SPOTIFY-AI-DJ-ENGINE-intermno
```

## Install and run the main application

Install the Node.js dependencies:

```sh
npm install --legacy-peer-deps
```

The `--legacy-peer-deps` option is needed to work around the current Vite/esbuild peer-dependency version conflict.

Create a `.env` file in the project root. You can copy `.env.example` and edit it, or create the file yourself.

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
notepad .env
```

**macOS/Linux:**

```sh
cp .env.example .env
```

Set the Gemini key if you want to use Gemini-powered features:

```env
GEMINI_API_KEY=your_gemini_api_key
```

The key is optional for demo mode. Keep your real `.env` file private and do not commit API keys.

Start the development server from the project root:

```sh
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The live lounge WebSocket endpoint is `/ws/lounge`.

## Demo access

Use **Instant Demo Session** on the sign-in screen, or select one of the demo roles. The default demo login is:

- Email: `demo@aidj.studio`
- Password: `spotify-dj-2026`

## Run the Python acoustic service (optional)

The Node server can call the Python service over HTTP. This is especially useful on Windows, where the local Python bridge may not be available as a `python3` command.

Create and activate a virtual environment.

**Windows PowerShell:**

```powershell
cd services/python-fastapi
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

**macOS/Linux:**

```sh
cd services/python-fastapi
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The Python service health endpoint is [http://localhost:8000/health](http://localhost:8000/health), and its interactive API documentation is at [http://localhost:8000/docs](http://localhost:8000/docs).

To connect the Node application to it, add this to the root `.env` file:

```env
PYTHON_INTELLIGENCE_URL=http://localhost:8000
```

Restart `npm run dev` after changing `.env`.

Python service endpoints include:

- `GET /health`
- `POST /api/python/similarity`
- `POST /api/python/transition`
- `POST /api/python/recommendations`

## Run the Java smart-queue service (optional)

Install Java 21 and Maven, then start the Python service if you want Java to use Python intelligence too.

In a second terminal:

**Windows PowerShell:**

```powershell
cd services/java-spring-boot
$env:PYTHON_INTELLIGENCE_URL = "http://localhost:8000"
mvn spring-boot:run
```

**macOS/Linux:**

```sh
cd services/java-spring-boot
PYTHON_INTELLIGENCE_URL=http://localhost:8000 mvn spring-boot:run
```

The Java service listens on port `8080`. To enable Node-to-Java queue integration, add this to the root `.env` file:

```env
SPRING_BOOT_URL=http://localhost:8080
```

Restart the Node development server after editing `.env`.

Java service endpoints include:

- `GET /api/java/health`
- `POST /api/java/queue/generate`
- `POST /api/java/queue/optimize`
- `POST /api/java/transitions/analyze`

## Start all local services

For the full local setup, use separate terminals and start services in this order:

1. Python FastAPI service on port `8000`
2. Java Spring Boot service on port `8080` (optional)
3. Node application with `npm run dev` on port `3000`

Configure `PYTHON_INTELLIGENCE_URL` and `SPRING_BOOT_URL` in the root `.env` file as needed, then restart the Node server.

## Available npm scripts

```sh
npm run dev      # Start the full Node/Express app with the Vite development UI
npm run build    # Build the frontend into dist/
npm run preview  # Preview the built frontend
npm run lint     # Run the TypeScript check
```

`npm run preview` previews the built frontend. Use `npm run dev` when you need the Node API and WebSocket server as well.

## Tests

Python service tests:

```sh
cd services/python-fastapi
python -m pip install -r requirements.txt
python -m pytest
```

Java service tests:

```sh
cd services/java-spring-boot
mvn test
```

## Docker note

A `docker-compose.yml` file is present, but Dockerfiles are not currently included in the repository’s service directories. The compose setup therefore needs Dockerfiles before it can build and run the full stack. Use the manual local service instructions above in the meantime.
