import React, { useState, useEffect } from 'react';
import { Volume2, VolumeX, RotateCcw, Gauge, AlertCircle, Sparkles } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { speechAssistant, buildSpokenInstructions, SpokenInstructionParams } from '../../utils/speechAssistant';

interface VoiceAssistantCardProps {
  params: SpokenInstructionParams;
  className?: string;
  autoAnnounceIfCalled?: boolean;
}

export const VoiceAssistantCard: React.FC<VoiceAssistantCardProps> = ({
  params,
  className = '',
  autoAnnounceIfCalled = true,
}) => {
  const { language, t, currentOption } = useLanguage();
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSlow, setIsSlow] = useState(true);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [hasRegionalVoice, setHasRegionalVoice] = useState(true);
  const [spokenText, setSpokenText] = useState('');

  useEffect(() => {
    setVoiceSupported(speechAssistant.isSupported());
    if (speechAssistant.isSupported()) {
      // Voice detection
      const checkVoice = () => {
        setHasRegionalVoice(speechAssistant.hasVoiceForLanguage(language));
      };
      checkVoice();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = checkVoice;
      }
    }
  }, [language]);

  const instructionText = buildSpokenInstructions(language, params);

  // Auto-announce when status changes to CALLED (Turn Arrived)
  useEffect(() => {
    if (autoAnnounceIfCalled && params.status === 'CALLED') {
      handleSpeak();
    }
    return () => {
      speechAssistant.stop();
    };
  }, [params.status, params.token]);

  const handleSpeak = () => {
    if (isSpeaking) {
      speechAssistant.stop();
      setIsSpeaking(false);
      return;
    }

    setSpokenText(instructionText);
    const speed = isSlow ? 0.8 : 1.0;

    const started = speechAssistant.speak(
      instructionText,
      language,
      speed,
      () => setIsSpeaking(false),
      () => setIsSpeaking(false)
    );

    if (started) {
      setIsSpeaking(true);
    }
  };

  const handleStop = () => {
    speechAssistant.stop();
    setIsSpeaking(false);
  };

  return (
    <div
      className={`bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-clinical-blue/30 rounded-2xl p-5 shadow-card ${className}`}
      role="region"
      aria-label="Voice Navigation Assistant"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Left: Indicator & Spoken Text */}
        <div className="flex items-start gap-3.5 flex-1">
          <button
            onClick={handleSpeak}
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 transition-all transform active:scale-95 shadow-md ${
              isSpeaking
                ? 'bg-amber-500 text-white animate-pulse ring-4 ring-amber-200'
                : 'bg-clinical-blue text-white hover:bg-blue-700 ring-4 ring-blue-100'
            }`}
            title={isSpeaking ? t('stopVoice') : t('speakInstructions')}
            aria-label={isSpeaking ? t('stopVoice') : `${t('speakInstructions')} (${currentOption.nativeLabel})`}
          >
            {isSpeaking ? (
              <VolumeX className="w-7 h-7" />
            ) : (
              <Volume2 className="w-7 h-7" />
            )}
          </button>

          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-clinical-navy flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-clinical-blue" />
                {t('voiceAssistant')} • {currentOption.nativeLabel}
              </span>
              {isSpeaking && (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 animate-pulse">
                  Playing Audio...
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed bg-white/70 p-2.5 rounded-xl border border-blue-100/60 shadow-inner">
              "{instructionText}"
            </p>
          </div>
        </div>

        {/* Right: Controls */}
        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          <button
            onClick={handleSpeak}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm ${
              isSpeaking
                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                : 'bg-clinical-blue text-white hover:bg-blue-700'
            }`}
          >
            {isSpeaking ? (
              <>
                <VolumeX className="w-4 h-4" />
                <span>{t('stopVoice')}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>{t('speakInstructions')}</span>
              </>
            )}
          </button>

          <button
            onClick={() => {
              speechAssistant.stop();
              setIsSpeaking(false);
              setTimeout(handleSpeak, 100);
            }}
            className="p-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
            title={t('replay')}
            aria-label={t('replay')}
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsSlow(!isSlow)}
            className={`px-2.5 py-2 border rounded-xl text-[11px] font-semibold transition-colors flex items-center gap-1 ${
              isSlow
                ? 'bg-teal-50 border-teal-200 text-teal-800'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
            title="Toggle speech pace for elderly clarity"
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>{isSlow ? '0.8x' : '1.0x'}</span>
          </button>
        </div>
      </div>

      {/* Unsupported regional voice fallback warning */}
      {!hasRegionalVoice && language !== 'en' && (
        <div className="mt-3 p-2 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2 text-[11px] text-amber-800">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            {t('speechUnavailable')}
          </span>
        </div>
      )}
    </div>
  );
};
