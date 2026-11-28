import React, { useState } from 'react';
import { 
  Volume2, 
  VolumeX, 
  Play, 
  Pause, 
  SkipForward, 
  SkipBack, 
  RotateCcw, 
  X, 
  ChevronDown, 
  ChevronUp, 
  Sparkles,
  Gauge
} from 'lucide-react';
import { useVoice } from '../../context/VoiceContext';
import { useLanguage } from '../../i18n/LanguageContext';

export const FloatingVoiceController: React.FC = () => {
  const {
    isSpeaking,
    isPaused,
    currentSectionTitle,
    isGuidedMode,
    speed,
    setSpeed,
    nextSection,
    prevSection,
    repeatSection,
    pause,
    resume,
    stop,
    stopGuidedTour,
  } = useVoice();
  const { t, currentOption } = useLanguage();
  const [isCollapsed, setIsCollapsed] = useState(false);

  // If nothing is playing and guided mode is not active, remain invisible
  if (!isSpeaking && !isPaused && !isGuidedMode && !currentSectionTitle) {
    return null;
  }

  return (
    <aside
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-40 bg-clinical-white border-2 border-clinical-blue/40 rounded-2xl shadow-modal backdrop-blur-md overflow-hidden transition-all duration-200 animate-in slide-in-from-bottom-5"
      role="region"
      aria-label="Audio Navigation Controls"
    >
      {/* Top Header Bar */}
      <div className="bg-slate-900 text-white px-3.5 py-2 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 truncate">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="font-bold truncate">
            {isGuidedMode ? t('guidedModeActive') : 'Audio Navigation'}
          </span>
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-teal-300 font-mono">
            {currentOption.nativeLabel}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1 text-slate-300 hover:text-white rounded"
            title={isCollapsed ? 'Expand audio controller' : 'Collapse audio controller'}
          >
            {isCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => {
              if (isGuidedMode) stopGuidedTour();
              else stop();
            }}
            className="p-1 text-slate-300 hover:text-red-400 rounded"
            title="Close audio"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="p-3 bg-clinical-white space-y-2.5">
          {/* Active Speaking Section Title */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 truncate">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isSpeaking ? 'bg-amber-500 animate-ping' : 'bg-slate-300'}`} />
              <span className="text-xs font-bold text-clinical-navy truncate">
                {currentSectionTitle || t('voiceAssistant')}
              </span>
            </div>

            {/* Speed Toggle */}
            <button
              onClick={() => setSpeed(speed === 0.85 ? 1.0 : 0.85)}
              className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1"
              title="Toggle speech rate"
            >
              <Gauge className="w-3 h-3 text-slate-500" />
              <span>{speed === 0.85 ? '0.8x Slow' : '1.0x Normal'}</span>
            </button>
          </div>

          {/* Navigation & Control Buttons */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
            {/* Previous */}
            <button
              onClick={prevSection}
              disabled={!isGuidedMode}
              className={`p-2 rounded-xl border text-xs font-bold transition-colors ${
                isGuidedMode
                  ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-300 cursor-not-allowed'
              }`}
              title={t('prevSection')}
              aria-label={t('prevSection')}
            >
              <SkipBack className="w-4 h-4" />
            </button>

            {/* Play / Pause Toggle */}
            {isPaused ? (
              <button
                onClick={resume}
                className="px-4 py-2 bg-clinical-blue hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Play className="w-4 h-4" />
                <span>{t('resumeVoice')}</span>
              </button>
            ) : (
              <button
                onClick={pause}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Pause className="w-4 h-4" />
                <span>{t('pauseVoice')}</span>
              </button>
            )}

            {/* Replay */}
            <button
              onClick={repeatSection}
              className="p-2 bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-xl"
              title={t('replay')}
              aria-label={t('replay')}
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {/* Next */}
            <button
              onClick={nextSection}
              disabled={!isGuidedMode}
              className={`p-2 rounded-xl border text-xs font-bold transition-colors ${
                isGuidedMode
                  ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-300 cursor-not-allowed'
              }`}
              title={t('nextSection')}
              aria-label={t('nextSection')}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
