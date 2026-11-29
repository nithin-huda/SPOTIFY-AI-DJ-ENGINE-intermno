# Spotify AI DJ Engine

An interactive DJ workspace for discovering tracks, building smoother queues, and collaborating in live DJ lounges. It combines a React interface with a Node.js real-time gateway, persistent SQLite storage, and optional Java and Python intelligence services.

## Features

- Acoustic-aware queue generation and track recommendations
- BPM, energy, and harmonic transition analysis
- Live DJ lounge playback state and WebSocket updates
- Demo roles for hosts, admins, co-DJs, and listeners
- Persistent local state backed by SQLite
- Optional Gemini-powered DJ features

## Technology

- React, TypeScript, and Vite
- Express and WebSocket on Node.js
- SQLite for local persistence
- Python FastAPI and Java Spring Boot service integrations
- Gemini API for AI-powered DJ features

## Run locally

**Prerequisite:** Node.js 24.12+ recommended.

1. Install dependencies:

   ```sh
   npm install --legacy-peer-deps
