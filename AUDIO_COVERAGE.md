# FlowCare — Complete Section-Wise Audio Coverage Report

**Platform:** FlowCare Hospital Operations & Accessible Patient Flow  
**Engine:** Centralized Web Speech API + Web Audio API (Chimes)  
**Supported Languages:** 7 Languages (English, Hindi, Punjabi, Marathi, Odia, Telugu, Bengali)  

---

## 1. Section-Wise Audio Implementation Audit

| Section ID | Section Title / Purpose | Spoken Description Implemented | Supported Languages | Data Source | Manual Playback | Guided Walkthrough | Deduplicated? | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | **Landing Page Introduction** | Explains hospital flow, portal tracking, waiting room TV screen | 7 Languages | Client Config | Yes (Speaker button) | No (Landing CTA) | N/A | **VERIFIED** |
| **SEC-02** | **Language Selection Preview** | Spoken pronunciation preview when clicking any language | 7 Languages | `previewLanguageVoice` | Yes (Per language) | No | N/A | **VERIFIED** |
| **SEC-03** | **Registration Confirmation** | Summarizes issued token, doctor, floor, est. wait time | 7 Languages | Reception API | Yes (Printed ticket) | No | Yes | **VERIFIED** |
| **SEC-04** | **Patient Dashboard Welcome** | Explains patient companion screen & live features | 7 Languages | `portalData.patientName` | Yes (Header speaker) | Yes (Step 1) | N/A | **VERIFIED** |
| **SEC-05** | **Queue Token Section** | Alphanumeric phonetic spelling (e.g. GM-024) | 7 Languages | `portalData.token` | Yes (`SectionAudioButton`) | Yes (Step 2) | N/A | **VERIFIED** |
| **SEC-06** | **Estimated Wait Time** | Speaks patients ahead and calculated wait time | 7 Languages | `portalData.estimatedWaitMinutes` | Yes (`SectionAudioButton`) | Yes (Step 3) | N/A | **VERIFIED** |
| **SEC-07** | **Current Department** | Department name, floor, and assigned station | 7 Languages | `portalData.currentDepartment` | Yes (`SectionAudioButton`) | Yes (Step 4) | N/A | **VERIFIED** |
| **SEC-08** | **Next Destination** | Explicit instruction on next room / counter | 7 Languages | `portalData.nextDestination` | Yes (`SectionAudioButton`) | Yes (Step 5) | N/A | **VERIFIED** |
| **SEC-09** | **Patient Journey Timeline** | Overview of clinical stages from triage to discharge | 7 Languages | `portalData.journeyTimeline` | Yes (`SectionAudioButton`) | Yes (Step 6) | N/A | **VERIFIED** |
| **SEC-10** | **Doctor Consultation Status** | State transitions: Waiting, Called, In-Service, Done | 7 Languages | Queue status API | Yes (Voice card) | Contextual | Yes (Event ID) | **VERIFIED** |
| **SEC-11** | **Diagnostic Laboratory** | Sample collection and report status | 7 Languages | Journey stage 3 | Yes (Voice card) | Contextual | Yes | **VERIFIED** |
| **SEC-12** | **Follow-Up Consultation** | Return to doctor for lab review & prescription | 7 Languages | Journey stage 4 | Yes (Voice card) | Contextual | Yes | **VERIFIED** |
| **SEC-13** | **Central Pharmacy** | Medicine dispensing counter notification | 7 Languages | Journey stage 5 | Yes (Voice card) | Contextual | Yes | **VERIFIED** |
| **SEC-14** | **Live Notifications** | Reads prioritized clinical announcements | 7 Languages | `portalData.notifications` | Yes (`SectionAudioButton`) | Contextual | Yes | **VERIFIED** |
| **SEC-15** | **Request Navigation Help** | Explains volunteer escort and confirms request | 7 Languages | Assistance preference | Yes (`SectionAudioButton`) | Yes (Step 7) | Yes | **VERIFIED** |
| **SEC-16** | **Discharge Summary Slip** | Clinical instructions & prescription confirmation | 7 Languages | Modal summary | Yes | No | N/A | **VERIFIED** |
| **SEC-17** | **Visit Completion** | Discharge blessing and medication collected notice | 7 Languages | `status === 'COMPLETED'` | Yes (Auto spoken) | Contextual | Yes | **VERIFIED** |

---

## 2. Public Waiting-Area Announcement System (`/display/queue`)

- **Screen Audience:** Patients waiting in lobbies without smartphones or digital devices.
- **Audio Announcements:** Automatically triggered upon backend `call_patient` (`POST /api/v1/queues/:id/call/`).
- **Supported Announcement Languages:** 7 Languages with quick on-screen toggles (हिन्दी, English, ਪੰਜਾਬੀ, मराठी, ଓଡ଼ିଆ, తెలుగు, বাংলা).
- **Audio Chimes:** Includes two-tone gentle hospital chime before spoken announcement.
- **Deduplication:** Uses unique `callEventId` Set cache so ordinary React Query 3s polling never triggers repeated audio.
- **Privacy Enforcement:** Transmits ONLY token, department, and room destination. Zero names or medical details announced.
