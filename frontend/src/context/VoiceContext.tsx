import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useLanguage, SupportedLanguage } from '../i18n/LanguageContext';
import { speechAssistant } from '../utils/speechAssistant';
import { hospitalAudio } from '../utils/soundEffects';

export interface GuidedSectionItem {
  id: string;
  title: string;
  getNarration: (lang: SupportedLanguage) => string;
}

interface VoiceContextType {
  isSpeaking: boolean;
  isPaused: boolean;
  currentSectionId: string | null;
  currentSectionTitle: string | null;
  isGuidedMode: boolean;
  speed: number;
  setSpeed: (speed: number) => void;
  speakText: (text: string, sectionId?: string, sectionTitle?: string, onEnd?: () => void) => void;
  speakSection: (sectionId: string, sectionTitle: string, narration: string) => void;
  startGuidedTour: (sections: GuidedSectionItem[]) => void;
  stopGuidedTour: () => void;
  nextSection: () => void;
  prevSection: () => void;
  repeatSection: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

const VoiceContext = createContext<VoiceContextType | undefined>(undefined);

export const VoiceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { language } = useLanguage();
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentSectionId, setCurrentSectionId] = useState<string | null>(null);
  const [currentSectionTitle, setCurrentSectionTitle] = useState<string | null>(null);
  const [isGuidedMode, setIsGuidedMode] = useState(false);
  const [speed, setSpeed] = useState<number>(0.85);

  const guidedSectionsRef = useRef<GuidedSectionItem[]>([]);
  const guidedIndexRef = useRef<number>(0);
  const lastSpokenTextRef = useRef<string>('');

  // Cancel any ongoing speech when language changes or on unmount
  useEffect(() => {
    speechAssistant.stop();
    setIsSpeaking(false);
    setIsPaused(false);
    setCurrentSectionId(null);
    setCurrentSectionTitle(null);
  }, [language]);

  const speakText = (
    text: string,
    sectionId?: string,
    sectionTitle?: string,
    onEnd?: () => void
  ) => {
    speechAssistant.stop();
    setCurrentSectionId(sectionId || null);
    setCurrentSectionTitle(sectionTitle || null);
    lastSpokenTextRef.current = text;
    setIsSpeaking(true);
    setIsPaused(false);

    speechAssistant.speak(
      text,
      language,
      speed,
      () => {
        setIsSpeaking(false);
        setIsPaused(false);
        if (onEnd) onEnd();
      },
      () => {
        setIsSpeaking(false);
        setIsPaused(false);
      }
    );
  };

  const speakSection = (sectionId: string, sectionTitle: string, narration: string) => {
    // If clicking the currently speaking section, toggle stop
    if (isSpeaking && currentSectionId === sectionId) {
      stop();
      return;
    }

    // Gentle ping tone before reading section
    hospitalAudio.playNotificationPing();
    speakText(narration, sectionId, sectionTitle);
  };

  const playGuidedIndex = (idx: number) => {
    const list = guidedSectionsRef.current;
    if (idx < 0 || idx >= list.length) {
      stopGuidedTour();
      return;
    }

    guidedIndexRef.current = idx;
    const item = list[idx];
    const text = item.getNarration(language);

    // Scroll active section smoothly into view
    try {
      const el = document.getElementById(`section-${item.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } catch {}

    speakText(text, item.id, item.title, () => {
      // If still in guided mode, proceed automatically to next section with a 1s breathing pause
      if (isGuidedMode) {
        setTimeout(() => {
          if (isGuidedMode) {
            playGuidedIndex(idx + 1);
          }
        }, 1200);
      }
    });
  };

  const startGuidedTour = (sections: GuidedSectionItem[]) => {
    if (!sections || sections.length === 0) return;
    guidedSectionsRef.current = sections;
    setIsGuidedMode(true);
    hospitalAudio.playSuccessTone();
    playGuidedIndex(0);
  };

  const stopGuidedTour = () => {
    setIsGuidedMode(false);
    guidedIndexRef.current = 0;
    stop();
  };

  const nextSection = () => {
    if (!isGuidedMode || guidedSectionsRef.current.length === 0) return;
    playGuidedIndex(guidedIndexRef.current + 1);
  };

  const prevSection = () => {
    if (!isGuidedMode || guidedSectionsRef.current.length === 0) return;
    playGuidedIndex(Math.max(0, guidedIndexRef.current - 1));
  };

  const repeatSection = () => {
    if (lastSpokenTextRef.current) {
      speakText(lastSpokenTextRef.current, currentSectionId || undefined, currentSectionTitle || undefined);
    }
  };

  const pause = () => {
    speechAssistant.pause();
    setIsPaused(true);
    setIsSpeaking(false);
  };

  const resume = () => {
    speechAssistant.resume();
    setIsPaused(false);
    setIsSpeaking(true);
  };

  const stop = () => {
    speechAssistant.stop();
    setIsSpeaking(false);
    setIsPaused(false);
    setCurrentSectionId(null);
    setCurrentSectionTitle(null);
  };

  return (
    <VoiceContext.Provider
      value={{
        isSpeaking,
        isPaused,
        currentSectionId,
        currentSectionTitle,
        isGuidedMode,
        speed,
        setSpeed,
        speakText,
        speakSection,
        startGuidedTour,
        stopGuidedTour,
        nextSection,
        prevSection,
        repeatSection,
        pause,
        resume,
        stop,
      }}
    >
      {children}
    </VoiceContext.Provider>
  );
};

export const useVoice = (): VoiceContextType => {
  const context = useContext(VoiceContext);
  if (!context) {
    throw new Error('useVoice must be used within a VoiceProvider');
  }
  return context;
};
