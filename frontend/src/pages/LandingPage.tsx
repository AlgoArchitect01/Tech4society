import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlowCareLogo } from '../components/common/FlowCareLogo';
import { ConnectionBanner } from '../components/common/ConnectionBanner';
import { 
  Activity, 
  Clock, 
  AlertTriangle, 
  Sliders, 
  ArrowRight, 
  ShieldCheck, 
  UserPlus, 
  Smartphone,
  Tv,
  Layers,
  Volume2,
  VolumeX,
  Languages,
  Sparkles
} from 'lucide-react';
import { speechAssistant } from '../utils/speechAssistant';
import { SupportedLanguage } from '../i18n/LanguageContext';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>('hi');

  const speakIntro = (lang: SupportedLanguage) => {
    setSelectedLang(lang);
    if (isPlayingAudio) {
      speechAssistant.stop();
      setIsPlayingAudio(false);
      return;
    }

    const scripts: Record<SupportedLanguage, string> = {
      hi: 'फ्लोकेयर में आपका स्वागत है। यह सेवा अस्पताल में आपकी बारी, प्रतीक्षा समय और अगले विभाग की जानकारी देती है। यदि आपके पास अस्पताल का टोकन है, तो मरीज के पोर्टल का विकल्प चुनें।',
      en: 'Welcome to FlowCare. This service provides information on your queue turn, estimated wait time, and next hospital department. Select Patient Portal to track your live visit.',
      pa: 'ਫਲੋਕੇਅਰ ਵਿੱਚ ਤੁਹਾਡਾ ਸਵਾਗਤ ਹੈ। ਇਹ ਸੇਵਾ ਹਸਪਤਾਲ ਵਿੱਚ ਤੁਹਾਡੀ ਵਾਰੀ ਅਤੇ ਉਡੀਕ ਸਮੇਂ ਦੀ ਜਾਣਕਾਰੀ ਦਿੰਦੀ ਹੈ। ਮਰੀਜ਼ ਪੋਰਟਲ ਚੁਣੋ।',
      mr: 'फ्लोकेअरमध्ये आपले स्वागत आहे. ही सेवा रुग्णालयातील आपली पाळी, प्रतीक्षा वेळ आणि पुढील विभागाची माहिती देते. रुग्ण पोर्टल निवडा.',
      or: 'ଫ୍ଲୋକେୟାରକୁ ସ୍ୱାଗତ। ଏହି ସେବା ହସ୍ପିଟାଲରେ ଆପଣଙ୍କ ପାଳି ଏବଂ ଅପେକ୍ଷା ସମୟର ସୂଚନା ଦେଇଥାଏ। ରୋଗୀ ପୋର୍ଟାଲ୍ ଚୟନ କରନ୍ତୁ।',
      te: 'ఫ్లోకేర్‌కు స్వాగతం. ఈ సేవ ఆసుపత్రిలో మీ వంతు, వేచి ఉండే సమయం మరియు తదుపరి విభాగం వివరాలు తెలియజేస్తుంది. రోగి పోర్టల్ ఎంచుకోండి.',
      bn: 'ফ্লোকেয়ারে আপনাকে স্বাগত। এই পরিষেবাটি হাসপাতালে আপনার পালা এবং অপেক্ষার সময় জানায়। রোগী পোর্টাল নির্বাচন করুন।',
    };

    setIsPlayingAudio(true);
    speechAssistant.speak(
      scripts[lang] || scripts.en,
      lang,
      0.85,
      () => setIsPlayingAudio(false),
      () => setIsPlayingAudio(false)
    );
  };

  const capabilities = [
    {
      title: 'TRACK',
      subtitle: 'Complete Patient Movement',
      description: 'End-to-end digital tracking from reception registration to doctor consultation, diagnostic tests and pharmacy dispensing.',
      icon: Activity,
      color: 'text-clinical-blue',
      bgColor: 'bg-blue-50',
    },
    {
      title: 'ESTIMATE',
      subtitle: 'Dynamic Waiting Times',
      description: 'Real-time queue positions and waiting time predictions calculated from active counters and departmental service duration.',
      icon: Clock,
      color: 'text-clinical-teal',
      bgColor: 'bg-teal-50',
    },
    {
      title: 'DETECT',
      subtitle: 'Bottleneck Identification',
      description: 'Automated congestion alerts detecting when waiting queues exceed counter throughput before overcrowding escalates.',
      icon: AlertTriangle,
      color: 'text-clinical-warning',
      bgColor: 'bg-amber-50',
    },
    {
      title: 'OPTIMIZE',
      subtitle: 'What-If Simulation Twin',
      description: 'SimPy discrete-event simulation engine testing resource and counter reallocations with feasible staffing recommendations.',
      icon: Sliders,
      color: 'text-clinical-normal',
      bgColor: 'bg-emerald-50',
    },
  ];

  return (
    <div className="min-h-screen bg-clinical-ice flex flex-col font-sans">
      <ConnectionBanner />

      {/* Top Header */}
      <header className="bg-clinical-white border-b border-clinical-border px-6 py-4 shadow-subtle">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <FlowCareLogo size="md" showTagline />
          
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/display/queue')}
              className="text-xs font-semibold text-clinical-navy hover:text-clinical-blue px-3 py-2 rounded-md hover:bg-slate-50 border border-slate-200 transition-colors flex items-center gap-1.5"
            >
              <Tv className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Waiting Room TV</span>
            </button>
            <button
              onClick={() => navigate('/patient/visit/demo-access-token')}
              className="text-xs font-semibold text-clinical-navy hover:text-clinical-blue px-3 py-2 rounded-md hover:bg-slate-50 border border-slate-200 transition-colors flex items-center gap-1.5"
            >
              <Smartphone className="w-3.5 h-3.5 text-clinical-teal" />
              <span>Patient Portal</span>
            </button>
            <button
              onClick={() => navigate('/login')}
              className="text-xs font-semibold bg-clinical-blue text-clinical-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors shadow-subtle flex items-center gap-1.5"
            >
              <span>Staff Login</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="flex-1 max-w-7xl mx-auto px-6 py-12 md:py-16 flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-clinical-highlight border border-blue-200 rounded-full text-xs font-semibold text-clinical-blue mb-6">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>TECH4SOCIETY 2026 • Problem Statement HD-04 • Hospital Development</span>
        </div>

        <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-clinical-navy max-w-3xl leading-tight">
          Smarter Hospital Operations. <br />
          <span className="text-clinical-blue">Better Patient Journeys.</span>
        </h1>

        <p className="mt-4 text-base md:text-lg text-clinical-secondary max-w-2xl">
          A connected healthcare platform that guides patients through their hospital visit and empowers administration with real-time congestion tracking and discrete-event capacity simulations.
        </p>

        {/* Spoken Introduction & 7-Language Audio Selector */}
        <div className="mt-6 max-w-xl w-full bg-clinical-white border-2 border-clinical-blue/30 rounded-2xl p-4 shadow-card text-left space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-clinical-navy uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-clinical-blue" />
              <span>Intelligent Voice Assistance • बोलकर सुनें</span>
            </span>
            <button
              onClick={() => speakIntro(selectedLang)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
                isPlayingAudio
                  ? 'bg-amber-500 text-white animate-pulse'
                  : 'bg-clinical-blue text-white hover:bg-blue-700'
              }`}
            >
              {isPlayingAudio ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isPlayingAudio ? 'Stop Audio' : 'Play Introduction'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
            {[
              { code: 'hi', label: 'हिन्दी' },
              { code: 'en', label: 'English' },
              { code: 'pa', label: 'ਪੰਜਾਬੀ' },
              { code: 'mr', label: 'मराठी' },
              { code: 'or', label: 'ଓଡ଼ିଆ' },
              { code: 'te', label: 'తెలుగు' },
              { code: 'bn', label: 'বাংলা' },
            ].map((lang) => (
              <button
                key={lang.code}
                onClick={() => speakIntro(lang.code as SupportedLanguage)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                  selectedLang === lang.code
                    ? 'bg-blue-50 border-clinical-blue text-clinical-blue font-bold shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        {/* Action Pathways: Patient Access vs Hospital Staff Login */}
        <div className="mt-8 w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
          {/* Pathway 1: Patient Access */}
          <div className="bg-clinical-white border-2 border-teal-200 rounded-2xl p-6 shadow-card hover:border-clinical-teal transition-all flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-teal-500 text-white text-[10px] font-extrabold uppercase px-3 py-1 rounded-bl-xl tracking-wider">
              No Password Needed
            </div>
            <div>
              <div className="w-12 h-12 rounded-xl bg-teal-50 flex items-center justify-center text-clinical-teal mb-4">
                <Smartphone className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-clinical-navy">
                Patient & Caregiver Access
              </h2>
              <p className="text-xs text-clinical-secondary mt-2 leading-relaxed">
                Patients receive a personal QR code from reception. Scanning it instantly opens their live journey, queue tokens, department directions, and multilingual voice assistant without needing accounts or passwords.
              </p>
              <div className="mt-3 p-3 bg-teal-50/70 rounded-xl border border-teal-100 flex items-center gap-2 text-[11px] text-teal-800 font-medium">
                <Sparkles className="w-4 h-4 text-clinical-teal shrink-0" />
                <span>Register at reception and scan your personal QR code to track your visit.</span>
              </div>
            </div>

            <div className="mt-5 space-y-2 pt-4 border-t border-slate-100">
              <button
                onClick={() => navigate('/patient/visit/demo-access-token')}
                className="w-full flex items-center justify-center gap-2 py-3 bg-clinical-teal hover:bg-teal-700 text-white font-bold rounded-xl shadow-subtle transition-all text-xs"
              >
                <Smartphone className="w-4 h-4" />
                <span>Open Patient Portal (Demo QR Scan)</span>
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
              <button
                onClick={() => navigate('/book-appointment')}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-clinical-white border border-teal-300 hover:bg-teal-50 text-teal-800 font-bold rounded-xl transition-all text-xs"
              >
                <Clock className="w-3.5 h-3.5 text-clinical-teal" />
                <span>Book Doctor Appointment Online</span>
              </button>
            </div>
          </div>

          {/* Pathway 2: Hospital Staff Login */}
          <div className="bg-clinical-white border-2 border-blue-200 rounded-2xl p-6 shadow-card hover:border-clinical-blue transition-all flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-clinical-blue text-white text-[10px] font-extrabold uppercase px-3 py-1 rounded-bl-xl tracking-wider">
              Authorized Staff
            </div>
            <div>
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-clinical-blue mb-4">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-clinical-navy">
                Hospital Staff Portal
              </h2>
              <p className="text-xs text-clinical-secondary mt-2 leading-relaxed">
                Dedicated workstations for clinical and operational teams. Access Reception registration, Doctor consultations & specialist referrals, Laboratory phlebotomy, Pharmacy dispensing, and Hospital Administration.
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-700">
                <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="w-2 h-2 rounded-full bg-clinical-blue"></span>
                  <span>Receptionist</span>
                </div>
                <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="w-2 h-2 rounded-full bg-clinical-teal"></span>
                  <span>Doctor / Specialist</span>
                </div>
                <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  <span>Diagnostic Lab</span>
                </div>
                <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                  <span>Central Pharmacy</span>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2 pt-4 border-t border-slate-100">
              <button
                onClick={() => navigate('/login')}
                className="w-full flex items-center justify-center gap-2 py-3 bg-clinical-blue hover:bg-blue-700 text-white font-bold rounded-xl shadow-subtle transition-all text-xs"
              >
                <Layers className="w-4 h-4" />
                <span>Authorized Staff Login</span>
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => navigate('/reception')}
                  className="flex-1 py-2 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-800 font-semibold rounded-xl text-[11px] text-center"
                >
                  Reception Desk
                </button>
                <button
                  onClick={() => navigate('/display/queue')}
                  className="flex-1 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-[11px] flex items-center justify-center gap-1"
                >
                  <Tv className="w-3 h-3 text-amber-400" />
                  <span>Public TV</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Core Pillars */}
        <div className="mt-16 w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-left">
          {capabilities.map((cap, idx) => {
            const Icon = cap.icon;
            return (
              <div 
                key={idx}
                className="bg-clinical-white border border-clinical-border rounded-lg p-6 shadow-subtle hover:shadow-card transition-shadow flex flex-col justify-between"
              >
                <div>
                  <div className={`w-10 h-10 rounded-lg ${cap.bgColor} flex items-center justify-center ${cap.color} mb-4`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="text-[11px] font-bold text-clinical-secondary uppercase tracking-wider mb-1">
                    {cap.title}
                  </div>
                  <h3 className="text-sm font-bold text-clinical-navy mb-2">
                    {cap.subtitle}
                  </h3>
                  <p className="text-xs text-clinical-secondary leading-relaxed">
                    {cap.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-clinical-white border-t border-clinical-border py-6 px-6 text-center text-xs text-clinical-secondary">
        <p>FlowCare Digital Patient Flow & Capacity Optimization Platform • TECH4SOCIETY 2026</p>
      </footer>
    </div>
  );
};
