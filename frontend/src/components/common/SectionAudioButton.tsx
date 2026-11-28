import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useVoice } from '../../context/VoiceContext';

interface SectionAudioButtonProps {
  sectionId: string;
  sectionTitle: string;
  narration: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const SectionAudioButton: React.FC<SectionAudioButtonProps> = ({
  sectionId,
  sectionTitle,
  narration,
  className = '',
  size = 'sm',
}) => {
  const { currentSectionId, isSpeaking, speakSection, stop } = useVoice();
  const isActive = currentSectionId === sectionId && isSpeaking;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isActive) {
      stop();
    } else {
      speakSection(sectionId, sectionTitle, narration);
    }
  };

  const sizeStyles = {
    sm: 'p-1.5 rounded-lg text-xs',
    md: 'p-2 rounded-xl text-xs',
    lg: 'px-3 py-2 rounded-xl text-xs font-bold gap-1.5',
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center justify-center transition-all shadow-subtle ${
        isActive
          ? 'bg-amber-500 text-white ring-2 ring-amber-300 animate-pulse'
          : 'bg-clinical-ice border border-blue-200 text-clinical-blue hover:bg-blue-100 hover:text-blue-800'
      } ${sizeStyles[size]} ${className}`}
      title={isActive ? 'Stop reading' : `Listen: ${sectionTitle}`}
      aria-label={isActive ? `Stop reading ${sectionTitle}` : `Listen to ${sectionTitle}`}
    >
      {isActive ? (
        <VolumeX className="w-3.5 h-3.5" />
      ) : (
        <Volume2 className="w-3.5 h-3.5" />
      )}
      {size === 'lg' && <span>{isActive ? 'Stop' : 'Listen'}</span>}
    </button>
  );
};
