# 🏥 VaaniTriage — Regional Language Voice-First Clinical Intake & Triage Assistant

> **Built Out Loud** for the **Scaler × Wispr Flow Hackathon (India Runs on Voice)** — *Healthcare Access Track*  
> **Author:** Sudip Sikdar

VaaniTriage is an offline-first, voice-driven mobile application built with **React Native CLI (TypeScript)** and **Node.js**. It empowers frontline rural health workers (such as ASHA workers) and Primary Health Center (PHC) doctors in India to register patients, extract prioritized clinical triage cards, verify fields inline, and generate structured digital prescriptions hands-free in regional Indian languages.

---

## 🎯 The Problem & Solution

- **The Problem:** Rural Primary Health Centers handle 100–200+ outpatients daily under severe staffing shortages. Manual paper registers and English-only digital forms take 4+ minutes per patient, leading to hurried medical histories, dialect translation gaps, and delayed care for urgent cases.
- **The Solution:** A **zero-typing, two-way voice workflow**:
  1. **20-Second Regional Voice Intake:** The health worker taps one large microphone button and speaks (or lets the patient speak) naturally in Hindi, Bengali, Tamil, Telugu, or code-mixed dialects.
  2. **AI Triage & Priority Queue:** OpenAI Whisper translates regional speech into English, and **Groq (`openai/gpt-oss-120b`)** extracts patient demographics, prior self-medication, duration, red-flag warnings, and smart follow-up questions—automatically sorting `CRITICAL` patients to the top of the clinic queue.
  3. **Human-in-the-Loop Verification & Voice Rx:** Health workers can inline-edit any card field (`Edit Card`) for clinical safety, and doctors can tap a single button (`Dictate Prescription`) to generate a structured digital Rx card by voice.
  4. **Offline-First Rural Resilience:** Using `react-native-fs` and `@react-native-community/netinfo`, voice intakes recorded during rural internet outages are cached safely in the app's sandbox and automatically synced when connectivity returns.

---

## 🏗️ System Architecture

```text
[React Native CLI Mobile App (TypeScript)]
   │  • Captures regional audio in private app sandbox (RNFS.CachesDirectoryPath)
   │  • Offline-first disk queue with auto-sync on network restoration (NetInfo)
   ▼
[Node.js + Express Backend (/api/triage-voice & /api/prescribe-voice)]
   │
   ├─► Step 1: OpenAI Whisper (whisper-1 translation bridge: Regional Speech → English)
   │
   └─► Step 2: Groq LPU Inference (openai/gpt-oss-120b, with gpt-4o-mini fallback)
               • Enforces strict structured JSON clinical schema
               • Returns Triage Priority, Red Flags, Follow-Up Questions & Digital Rx
```

---

## 📂 Repository Structure

```text
bharat-voice-triage/
├── .gitignore                  # Excludes .env secrets, node_modules, and temp uploads
├── README.md                   # Project documentation & setup instructions
├── backend/                    # Node.js + Express Voice-to-LLM API server
│   ├── .env.example            # Template environment variables (No secret keys committed)
│   ├── package.json
│   └── server.js               # Whisper translation + Groq structured clinical extraction
└── mobile-app/                 # Pure React Native CLI (TypeScript) Android/iOS app
    ├── App.tsx                 # Splash loader, SafeAreaProvider, network banner & router
    └── src/
        ├── types/
        │   └── triage.ts               # Strict TypeScript interfaces for Triage & Rx data
        ├── services/
        │   └── AudioService.ts         # Native audio capture & multipart upload helpers
        ├── context/
        │   └── TriageContext.tsx       # Global state, sorted priority queue & offline sync
        └── screens/
            ├── SplashScreen.tsx        # Branded voice-wave launch screen
            ├── TriageScreen.tsx        # Screen 1: One-tap voice intake & priority queue
            └── PatientCardScreen.tsx   # Screen 2: AI Triage Card, inline edit & Voice Rx
```

---

## 🚀 Local Setup & Running Instructions

### Prerequisites
- **Node.js** (v18 or v20 LTS)
- **Android Studio / JDK 17** (for React Native CLI Android build)
- API Keys for **OpenAI** (Whisper translation) and **Groq** (`openai/gpt-oss-120b` inference)

### 1. Start the Node.js Backend
```bash
cd backend
npm install

# Create your local environment file from the example template
cp .env.example .env
```
Open `backend/.env` and add your keys:
```env
OPENAI_API_KEY=your_openai_api_key_here
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-120b
PORT=13051
```
Run the server:
```bash
npm start
```

### 2. Run the React Native Mobile App (Android)
```bash
cd mobile-app
npm install

# Tunnel local backend port 13051 to your connected Android device/emulator
adb reverse tcp:13051 tcp:13051

# Launch the app
npx react-native run-android
```

---

## 🎙️ Built Out Loud with Wispr Flow

This project was engineered hands-free using **Wispr Flow** across the development lifecycle—dictating system prompts, TypeScript interfaces, clinical JSON schemas, gender-neutral summary guardrails, and project documentation by voice rather than keyboard typing.

---

## ⚠️ Clinical Safety Disclaimer
VaaniTriage is built as an **administrative triage scribe and workflow assistant** for hackathon demonstration purposes. It does not replace licensed medical judgment and includes inline human-in-the-loop editing so health workers verify all extracted fields prior to consultation.
