# FlowCare — Seven-Language Complete Support Specification

| Language | Native Name | Script | Locale Tag | Translation Coverage | Phonetic Token Pronunciation | Web Speech API Support | Public TV Announcements |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **English** | English | Latin | `en-IN` | 100% Complete | Yes (`G M, zero two four`) | Universal Native Support | Supported |
| **Hindi** | हिन्दी | Devanagari | `hi-IN` | 100% Complete | Yes (`जी एम, शून्य दो चार`) | Universal Native Support (Google/Android/Edge) | Supported (Default) |
| **Punjabi** | ਪੰਜਾਬੀ | Gurmukhi | `pa-IN` | 100% Complete | Yes (`ਜੀ ਐਮ, ਸਿਫ਼ਰ ਦੋ ਚਾਰ`) | Supported (Android / Chrome) | Supported |
| **Marathi** | मराठी | Devanagari | `mr-IN` | 100% Complete | Yes (`जी एम, शून्य दोन चार`) | Universal Native Support | Supported |
| **Odia** | ଓଡ଼ିଆ | Odia Script | `or-IN` | 100% Complete | Yes (`ଜି ଏମ୍, ଶୂନ ଦୁଇ ଚାରି`) | Supported / Text Fallback | Supported |
| **Telugu** | తెలుగు | Telugu Script| `te-IN` | 100% Complete | Yes (`జి ఎమ్, సున్నా రెండు నాలుగు`) | Supported (Android / Windows) | Supported |
| **Bengali** | বাংলা | Bengali Script| `bn-IN` | 100% Complete | Yes (`জি এম, শূন্য দুই চার`) | Universal Native Support | Supported |

---

## 1. Native-Language Selection with Audio Previews
Patients who cannot read can click the speaker icon next to each language in the header dropdown to hear that language spoken:
- English: *"English language selected."*
- Hindi: *"हिन्दी भाषा चुनी गई है।"*
- Punjabi: *"ਪੰਜਾਬੀ ਭਾਸ਼ਾ ਚੁਣੀ ਗਈ ਹੈ।"*
- Marathi: *"मराठी भाषा निवडली आहे."*
- Odia: *"ଓଡ଼ିଆ ଭାଷା ଚୟନ କରାଯାଇଛି।"*
- Telugu: *"తెలుగు భాష ఎంచుకోబడింది."*
- Bengali: *"বাংলা ভাষা নির্বাচন করা হয়েছে।"*

---

## 2. Speech Engine Voice Fallback Hierarchy
1. Exact regional locale match (e.g. `hi-IN`, `bn-IN`, `te-IN`, `or-IN`).
2. Language prefix match (e.g. any voice starting with `hi`, `te`, `bn`, etc.).
3. If no synthesizer is installed on the specific client device for that regional language, the UI displays a gentle localized warning banner (*"Speech voice not available on this device. Displaying text instructions."*) while maintaining full visual, Easy Mode, and staff-assisted navigation.
4. Spoken audio never silently mispronounces text using an incompatible English voice.
