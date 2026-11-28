import React, { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { FlowCareLogo } from '../components/common/FlowCareLogo';
import { ConnectionBanner } from '../components/common/ConnectionBanner';
import { FloatingVoiceController } from '../components/common/FloatingVoiceController';
import { 
  ArrowLeft, 
  PhoneCall, 
  Languages, 
  Sparkles, 
  Volume2, 
  Check 
} from 'lucide-react';
import { LanguageProvider, useLanguage, LANGUAGE_OPTIONS, SupportedLanguage } from '../i18n/LanguageContext';
import { VoiceProvider, useVoice } from '../context/VoiceContext';
import { speechAssistant } from '../utils/speechAssistant';

const PatientHeaderControls: React.FC = () => {
  const navigate = useNavigate();
  const { language, setLanguage, isEasyMode, setIsEasyMode, isLargeText, setIsLargeText, t } = useLanguage();
  const { stop } = useVoice();
  const [showLangMenu, setShowLangMenu] = useState(false);

  const previewLanguageVoice = (code: SupportedLanguage, e: React.MouseEvent) => {
    e.stopPropagation();
    stop();
    const previews: Record<SupportedLanguage, string> = {
      en: 'English language selected.',
      hi: 'हिन्दी भाषा चुनी गई है।',
      pa: 'ਪੰਜਾਬੀ ਭਾਸ਼ਾ ਚੁਣੀ ਗਈ ਹੈ।',
      mr: 'मराठी भाषा निवडली आहे.',
      or: 'ଓଡ଼ିଆ ଭାଷା ଚୟନ କରାଯାଇଛି।',
      te: 'తెలుగు భాష ఎంచుకోబడింది.',
      bn: 'বাংলা ভাষা নির্বাচন করা হয়েছে।',
    };
    speechAssistant.speak(previews[code], code, 0.9);
  };

  return (
    <header className="bg-clinical-white border-b border-clinical-border px-3 py-2.5 shadow-subtle sticky top-0 z-30">
      <div className="max-w-md mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlowCareLogo size="sm" />
        </div>

        {/* Accessibility Toolbar */}
        <div className="flex items-center gap-1.5">
          {/* Easy Mode Toggle Button */}
          <button
            onClick={() => setIsEasyMode(!isEasyMode)}
            className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all flex items-center gap-1 border ${
              isEasyMode
                ? 'bg-amber-100 border-amber-300 text-amber-900 shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
            title="Toggle Simplified Easy Mode"
            aria-label="Toggle Easy Mode"
          >
            <Sparkles className={`w-3 h-3 ${isEasyMode ? 'text-amber-700' : 'text-slate-500'}`} />
            <span>{isEasyMode ? 'Easy Mode' : 'Easy Mode'}</span>
          </button>

          {/* Large Text Size Toggle */}
          <button
            onClick={() => setIsLargeText(!isLargeText)}
            className={`p-1 rounded-md text-xs font-bold transition-colors border ${
              isLargeText
                ? 'bg-clinical-blue text-white border-clinical-blue'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
            title="Toggle Larger Text For Elderly / Low Vision"
            aria-label="Toggle Large Text"
          >
            <span className="px-1 text-[11px] font-black">{isLargeText ? 'A+' : 'A'}</span>
          </button>

          {/* 7-Language Selector Dropdown with Spoken Audio Previews */}
          <div className="relative">
            <button
              onClick={() => setShowLangMenu(!showLangMenu)}
              className="px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 border border-blue-200 text-clinical-blue hover:bg-blue-100 flex items-center gap-1 transition-colors"
              title="Select Language / भाषा चुनें / ଭାଷା / భాష / ভাষা"
              aria-label="Select Language"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{LANGUAGE_OPTIONS.find((o) => o.code === language)?.nativeLabel}</span>
            </button>

            {showLangMenu && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setShowLangMenu(false)} 
                />
                <div className="absolute right-0 mt-1.5 w-48 bg-white border border-clinical-border rounded-xl shadow-modal py-1.5 z-50 text-xs max-h-80 overflow-y-auto">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-clinical-secondary uppercase tracking-wider border-b border-slate-100 flex items-center justify-between">
                    <span>Language / भाषा</span>
                    <span className="text-[9px] text-teal-600 font-normal">7 Languages</span>
                  </div>
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <div
                      key={opt.code}
                      onClick={() => {
                        setLanguage(opt.code);
                        setShowLangMenu(false);
                      }}
                      className={`w-full px-3 py-2 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors ${
                        language === opt.code ? 'font-bold text-clinical-blue bg-blue-50/50' : 'text-slate-700'
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className="text-xs">{opt.nativeLabel}</span>
                        <span className="text-[10px] text-slate-400">({opt.label})</span>
                      </div>
                      
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => previewLanguageVoice(opt.code, e)}
                          className="p-1 rounded bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-clinical-blue"
                          title={`Listen in ${opt.label}`}
                          aria-label={`Listen in ${opt.label}`}
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                        {language === opt.code && <Check className="w-3.5 h-3.5 text-clinical-blue" />}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Home / Back */}
          <button
            onClick={() => navigate('/')}
            className="p-1 text-slate-500 hover:text-clinical-navy hover:bg-slate-100 rounded border border-transparent transition-colors"
            title="Exit Portal"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};

const PatientLayoutInner: React.FC = () => {
  const { isLargeText } = useLanguage();

  return (
    <div className={`min-h-screen bg-clinical-ice flex flex-col font-sans ${isLargeText ? 'text-base' : 'text-sm'}`}>
      <ConnectionBanner />
      <PatientHeaderControls />

      {/* Mobile-First Patient Container */}
      <main className="flex-1 max-w-md w-full mx-auto p-4 pb-20">
        <Outlet />
      </main>

      {/* Floating Section-Wise Audio Navigation Controller */}
      <FloatingVoiceController />

      {/* Emergency / Hospital Help Footer */}
      <footer className="bg-clinical-white border-t border-clinical-border py-4 px-4 text-center text-xs text-clinical-secondary">
        <div className="max-w-md mx-auto flex items-center justify-center gap-2">
          <PhoneCall className="w-3.5 h-3.5 text-clinical-teal" />
          <span>Patient Help Desk: Ext 100 • General Hospital Helpdesk</span>
        </div>
      </footer>
    </div>
  );
};

export const PatientLayout: React.FC = () => {
  return (
    <LanguageProvider>
      <VoiceProvider>
        <PatientLayoutInner />
      </VoiceProvider>
    </LanguageProvider>
  );
};
