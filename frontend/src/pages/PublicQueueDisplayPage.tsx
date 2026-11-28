import React, { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { FlowCareLogo } from '../components/common/FlowCareLogo';
import { DepartmentSymbol } from '../components/common/DepartmentSymbol';
import { 
  Volume2, 
  VolumeX, 
  Clock, 
  Wifi, 
  Building2, 
  Sparkles, 
  Languages, 
  RefreshCw,
  Bell,
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import { speechAssistant, formatTokenForSpeech } from '../utils/speechAssistant';
import { SupportedLanguage } from '../i18n/LanguageContext';
import { hospitalAudio } from '../utils/soundEffects';

interface PublicQueueItem {
  id: string;
  token: string;
  departmentName: string;
  departmentCode: string;
  destination: string;
  floor: string;
  status: string;
  callEventId: string;
  calledAt: string;
}

export const PublicQueueDisplayPage: React.FC = () => {
  const [activeDept, setActiveDept] = useState<string>('ALL');
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [announcementLanguage, setAnnouncementLanguage] = useState<SupportedLanguage>('hi');
  const [lastAnnouncement, setLastAnnouncement] = useState<string | null>(null);
  
  // Track played callEventIds to guarantee no duplicate audio announcements during polling
  const playedCallEventIds = useRef<Set<string>>(new Set());

  // Polling public queue display endpoint every 3 seconds
  const { data: displayData, isLoading, isError, dataUpdatedAt } = useQuery({
    queryKey: ['publicQueueDisplay', activeDept],
    queryFn: () => api.getPublicQueueDisplay(activeDept === 'ALL' ? undefined : activeDept),
    refetchInterval: 3000,
  });

  // Polling public call announcements queue
  const { data: announcementsData } = useQuery({
    queryKey: ['publicAnnouncements'],
    queryFn: () => api.getPublicAnnouncements(),
    refetchInterval: 3000,
  });

  // Automatic Audio Announcement Trigger on New Call Events
  useEffect(() => {
    if (!audioEnabled || !announcementsData || announcementsData.length === 0) return;

    // Check newest announcements
    for (const ann of announcementsData) {
      if (ann.id && !playedCallEventIds.current.has(ann.id)) {
        playedCallEventIds.current.add(ann.id);

        const spokenToken = formatTokenForSpeech(ann.token, announcementLanguage);
        let spokenPhrase = '';
        if (announcementLanguage === 'hi') {
          spokenPhrase = `टोकन नंबर ${spokenToken}, कृपया ${ann.departmentName}, ${ann.destination} में आएँ।`;
        } else if (announcementLanguage === 'pa') {
          spokenPhrase = `ਟੋਕਨ ਨੰਬਰ ${spokenToken}, ਕਿਰਪਾ ਕਰਕੇ ${ann.destination} ਵਿੱਚ ਆਓ।`;
        } else if (announcementLanguage === 'mr') {
          spokenPhrase = `टोकन क्रमांक ${spokenToken}, कृपया ${ann.destination} मध्ये या.`;
        } else if (announcementLanguage === 'or') {
          spokenPhrase = `ବର୍ତ୍ତମାନ ଆପଣଙ୍କ ପାଳି। ଟୋକନ୍ ନମ୍ବର ${spokenToken}, ଦୟାକରି ${ann.destination} କୁ ଯାଆନ୍ତୁ।`;
        } else if (announcementLanguage === 'te') {
          spokenPhrase = `ఇప్పుడు మీ వంతు వచ్చింది. టోకెన్ సంఖ్య ${spokenToken}, దయచేసి ${ann.destination} కి వెళ్లండి.`;
        } else if (announcementLanguage === 'bn') {
          spokenPhrase = `এখন আপনার পালা। টোকেন নম্বর ${spokenToken}, অনুগ্রহ করে ${ann.destination} এ যান।`;
        } else {
          spokenPhrase = `Token number ${spokenToken}, please proceed to ${ann.departmentName}, ${ann.destination}.`;
        }

        setLastAnnouncement(`${ann.token} ➔ ${ann.destination}`);
        hospitalAudio.playTurnCalledChime();
        speechAssistant.speak(spokenPhrase, announcementLanguage, 0.85);
        break; // Play one announcement per poll cycle
      }
    }
  }, [announcementsData, audioEnabled, announcementLanguage]);

  const nowServing: PublicQueueItem[] = displayData?.nowServing || [];
  const recentlyCalled = displayData?.recentlyCalled || [];
  const deptSummary = displayData?.departmentSummary || [];

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col font-sans select-none overflow-x-hidden">
      {/* Top Header Bar (1080p Public Hospital Monitor) */}
      <header className="bg-slate-950 border-b border-slate-800 px-6 py-4 flex items-center justify-between shadow-2xl">
        <div className="flex items-center gap-4">
          <FlowCareLogo size="lg" />
          <div className="hidden sm:block border-l border-slate-800 pl-4">
            <h1 className="text-base font-extrabold text-white tracking-wide">
              {displayData?.hospitalName || 'FlowCare Multi-Specialty Hospital'}
            </h1>
            <p className="text-xs text-clinical-teal font-semibold">
              Public OPD & Diagnostics Patient Queue Information Display
            </p>
          </div>
        </div>

        {/* Audio Toggle, Department Filter & Clock */}
        <div className="flex items-center gap-3">
          {/* Audio Announcement Enable Button (Browsers require user click for speech synthesis) */}
          <button
            onClick={() => {
              setAudioEnabled(!audioEnabled);
              if (!audioEnabled) {
                speechAssistant.speak('Voice announcements activated', announcementLanguage, 1.0);
              } else {
                speechAssistant.stop();
              }
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border ${
              audioEnabled
                ? 'bg-emerald-600 border-emerald-400 text-white shadow-lg animate-pulse ring-2 ring-emerald-400/40'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
            title="Enable Automatic Spoken Announcements When Tokens Are Called"
            aria-label="Toggle Public Audio Announcements"
          >
            {audioEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-white" />
                <span>Audio Announcements ON</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-slate-400" />
                <span>Click to Enable Audio</span>
              </>
            )}
          </button>

          {/* Announcement Language Selector (7 Languages) */}
          <div className="flex items-center bg-slate-800 border border-slate-700 rounded-xl p-1 text-xs overflow-x-auto max-w-[280px] sm:max-w-none">
            {[
              { code: 'hi', label: 'हिन्दी' },
              { code: 'en', label: 'EN' },
              { code: 'pa', label: 'ਪੰਜਾਬੀ' },
              { code: 'mr', label: 'मराठी' },
              { code: 'or', label: 'ଓଡ଼ିଆ' },
              { code: 'te', label: 'తెలుగు' },
              { code: 'bn', label: 'বাংলা' },
            ].map((item) => (
              <button
                key={item.code}
                onClick={() => setAnnouncementLanguage(item.code as SupportedLanguage)}
                className={`px-2 py-1 rounded-lg font-bold transition-colors ${
                  announcementLanguage === item.code
                    ? 'bg-clinical-blue text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Live Clock */}
          <div className="bg-slate-800/80 border border-slate-700 px-3.5 py-2 rounded-xl text-center">
            <span className="text-sm font-mono font-black text-amber-400 block tracking-wider">
              {displayData?.serverTime || new Date().toLocaleTimeString()}
            </span>
            <span className="text-[10px] text-slate-400 block">Live Sync</span>
          </div>
        </div>
      </header>

      {/* Department Filter Navigation Pills */}
      <div className="bg-slate-950/60 border-b border-slate-800 px-6 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-2 hidden sm:inline">
            Display Filter:
          </span>
          {[
            { id: 'ALL', label: 'All Waiting Areas (केंद्रीय)' },
            { id: 'GM', label: 'Doctor OPD (कमरा 103/104)' },
            { id: 'LAB', label: 'Diagnostic Lab (जाँच लैब)' },
            { id: 'PHARM', label: 'Pharmacy (दवाई वितरण)' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveDept(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                activeDept === tab.id
                  ? 'bg-clinical-blue text-white shadow-md'
                  : 'bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {lastAnnouncement && (
          <div className="hidden lg:flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-lg text-xs text-amber-300 animate-pulse">
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Latest Call: <strong>{lastAnnouncement}</strong></span>
          </div>
        )}
      </div>

      {/* Main Waiting Area Canvas */}
      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols): NOW SERVING TOKENS */}
        <section className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-3.5 w-3.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
              </span>
              <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wider text-emerald-400">
                NOW SERVING • अब आपकी बारी है
              </h2>
            </div>
            <span className="text-xs text-slate-400">
              Updated: {new Date(dataUpdatedAt).toLocaleTimeString()}
            </span>
          </div>

          {nowServing.length === 0 ? (
            <div className="bg-slate-800/40 border border-slate-700/60 rounded-3xl p-12 text-center text-slate-400 space-y-3">
              <Clock className="w-12 h-12 text-slate-500 mx-auto animate-spin" />
              <h3 className="text-lg font-bold text-white">All Waiting Rooms Clear</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Next patient tokens will appear here automatically when called by clinical staff.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {nowServing.map((item, idx) => (
                <div
                  key={item.id}
                  className={`relative overflow-hidden rounded-3xl p-6 border-2 transition-all transform hover:scale-[1.01] shadow-2xl ${
                    idx === 0
                      ? 'bg-gradient-to-br from-emerald-950/80 via-slate-900 to-slate-950 border-emerald-500 ring-2 ring-emerald-500/30'
                      : 'bg-slate-800/80 border-slate-700'
                  }`}
                >
                  {/* Top Status Strip */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black uppercase tracking-wider px-2.5 py-1 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {item.status === 'CALLED' ? '🔔 CALLED / अंदर जाएँ' : 'IN SERVICE'}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      {item.calledAt}
                    </span>
                  </div>

                  {/* Gigantic Token Display */}
                  <div className="my-2">
                    <span className="text-6xl sm:text-7xl font-black font-mono tracking-tight text-white block drop-shadow-md">
                      {item.token}
                    </span>
                  </div>

                  {/* Destination Details & Department Symbol */}
                  <div className="mt-4 pt-4 border-t border-slate-700/80 flex items-center justify-between">
                    <div className="space-y-0.5">
                      <span className="text-xs uppercase font-extrabold text-slate-400 block">
                        Proceed To / स्थान:
                      </span>
                      <span className="text-2xl font-black text-amber-300 block">
                        {item.destination}
                      </span>
                      <span className="text-xs text-slate-400 block">
                        {item.departmentName} • {item.floor}
                      </span>
                    </div>

                    <DepartmentSymbol code={item.departmentCode} size="xl" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Column (1 Col): RECENTLY CALLED & DEPARTMENT LOAD */}
        <aside className="space-y-6">
          {/* Recently Called Ticker */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2 border-b border-slate-800 pb-3">
              <Clock className="w-4 h-4 text-clinical-blue" />
              <span>Recently Called / हाल ही में बुलाए गए</span>
            </h3>

            {recentlyCalled.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">No recent calls</p>
            ) : (
              <div className="space-y-2.5">
                {recentlyCalled.map((rc: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3 rounded-2xl bg-slate-900 border border-slate-800/80 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xl font-mono font-black text-white">
                        {rc.token}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-sm font-bold text-amber-300">
                        {rc.destination}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {rc.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Department Queue Summary */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2 border-b border-slate-800 pb-3">
              <Building2 className="w-4 h-4 text-clinical-teal" />
              <span>Department Queues / प्रतीक्षा सारांश</span>
            </h3>

            <div className="space-y-2">
              {deptSummary.map((d: any) => (
                <div
                  key={d.code}
                  className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <DepartmentSymbol code={d.code} size="sm" />
                    <div>
                      <span className="text-xs font-bold text-white block">{d.name}</span>
                      <span className="text-[10px] text-slate-400 block">{d.activeCounters} Counters Active</span>
                    </div>
                  </div>
                  <span className="px-3 py-1 bg-slate-800 text-amber-400 font-mono font-black rounded-lg text-sm">
                    {d.waitingCount} Waiting
                  </span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {/* Privacy Notice Footer */}
      <footer className="bg-slate-950 border-t border-slate-800 px-6 py-2.5 flex items-center justify-between text-[11px] text-slate-500">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>Patient Privacy Compliant: Public display shows only anonymous tokens and room destinations. Zero medical records or names exposed.</span>
        </div>
        <span>FlowCare Inclusive Healthcare Display</span>
      </footer>
    </div>
  );
};
