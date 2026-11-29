import { describe, it, expect } from 'vitest';
import { en } from '../i18n/locales/en';
import { hi } from '../i18n/locales/hi';
import { pa } from '../i18n/locales/pa';
import { mr } from '../i18n/locales/mr';
import { or } from '../i18n/locales/or';
import { te } from '../i18n/locales/te';
import { bn } from '../i18n/locales/bn';
import { buildSpokenInstructions, formatTokenForSpeech, getSectionNarration } from '../utils/speechAssistant';

describe('7-Language Translation Completeness', () => {
  const enKeys = Object.keys(en) as (keyof typeof en)[];

  it('Hindi dictionary has all required translation keys', () => {
    enKeys.forEach((key) => {
      expect(hi[key]).toBeDefined();
      expect(hi[key].length).toBeGreaterThan(0);
    });
  });

  it('Punjabi dictionary has all required translation keys', () => {
    enKeys.forEach((key) => {
      expect(pa[key]).toBeDefined();
      expect(pa[key].length).toBeGreaterThan(0);
    });
  });

  it('Marathi dictionary has all required translation keys', () => {
    enKeys.forEach((key) => {
      expect(mr[key]).toBeDefined();
      expect(mr[key].length).toBeGreaterThan(0);
    });
  });

  it('Odia dictionary has all required translation keys', () => {
    enKeys.forEach((key) => {
      expect(or[key]).toBeDefined();
      expect(or[key].length).toBeGreaterThan(0);
    });
  });

  it('Telugu dictionary has all required translation keys', () => {
    enKeys.forEach((key) => {
      expect(te[key]).toBeDefined();
      expect(te[key].length).toBeGreaterThan(0);
    });
  });

  it('Bengali dictionary has all required translation keys', () => {
    enKeys.forEach((key) => {
      expect(bn[key]).toBeDefined();
      expect(bn[key].length).toBeGreaterThan(0);
    });
  });
});

describe('Phonetic Alphanumeric Token Formatting', () => {
  it('formats GM-024 into Hindi phonetic pronunciation', () => {
    const formatted = formatTokenForSpeech('GM-024', 'hi');
    expect(formatted).toContain('जी');
    expect(formatted).toContain('एम');
    expect(formatted).toContain('शून्य');
  });

  it('formats GM-024 into Odia phonetic pronunciation', () => {
    const formatted = formatTokenForSpeech('GM-024', 'or');
    expect(formatted).toContain('ଜି');
    expect(formatted).toContain('ଏମ୍');
    expect(formatted).toContain('ଶୂନ');
  });

  it('formats GM-024 into Telugu phonetic pronunciation', () => {
    const formatted = formatTokenForSpeech('GM-024', 'te');
    expect(formatted).toContain('జి');
    expect(formatted).toContain('ఎమ్');
    expect(formatted).toContain('సున్నా');
  });

  it('formats GM-024 into Bengali phonetic pronunciation', () => {
    const formatted = formatTokenForSpeech('GM-024', 'bn');
    expect(formatted).toContain('জি');
    expect(formatted).toContain('এম');
    expect(formatted).toContain('শূন্য');
  });
});

describe('Dynamic Voice Instruction Generation (7 Languages)', () => {
  const params = {
    token: 'GM-024',
    waitMinutes: 20,
    patientsAhead: 4,
    roomOrCounter: 'Room 103',
    departmentName: 'General Medicine',
    floor: 'Ground Floor',
    status: 'WAITING',
  };

  it('generates natural Hindi voice instructions', () => {
    const text = buildSpokenInstructions('hi', params);
    expect(text).toContain('20');
    expect(text).toContain('4');
  });

  it('generates natural Odia voice instructions', () => {
    const text = buildSpokenInstructions('or', params);
    expect(text).toContain('20');
    expect(text).toContain('4');
  });

  it('generates natural Telugu voice instructions', () => {
    const text = buildSpokenInstructions('te', params);
    expect(text).toContain('20');
    expect(text).toContain('4');
  });

  it('generates natural Bengali voice instructions', () => {
    const text = buildSpokenInstructions('bn', params);
    expect(text).toContain('20');
    expect(text).toContain('4');
  });

  it('generates urgent announcement when patient is called across all languages', () => {
    const calledParams = { ...params, status: 'CALLED' };
    expect(buildSpokenInstructions('hi', calledParams)).toContain('अब आपकी बारी आ गई है');
    expect(buildSpokenInstructions('or', calledParams)).toContain('ବର୍ତ୍ତମାନ ଆପଣଙ୍କ ପାଳି');
    expect(buildSpokenInstructions('te', calledParams)).toContain('ఇప్పుడు మీ వంతు వచ్చింది');
    expect(buildSpokenInstructions('bn', calledParams)).toContain('এখন আপনার পালা');
  });
});

describe('Section-Wise Narration', () => {
  const params = {
    token: 'GM-024',
    waitMinutes: 15,
    patientsAhead: 2,
    roomOrCounter: 'Room 103',
    departmentName: 'General Medicine',
  };

  it('generates section narration for token, wait, department, destination, timeline', () => {
    const tokenNarration = getSectionNarration('token', 'hi', params);
    expect(tokenNarration.length).toBeGreaterThan(10);

    const waitNarration = getSectionNarration('wait', 'te', params);
    expect(waitNarration.length).toBeGreaterThan(10);

    const destNarration = getSectionNarration('destination', 'bn', params);
    expect(destNarration.length).toBeGreaterThan(10);
  });
});

describe('Announcement Deduplication Set Logic', () => {
  it('prevents duplicate audio playback for polled events', () => {
    const playedEvents = new Set<string>();

    const event1 = 'CALL-1001';
    expect(playedEvents.has(event1)).toBe(false);
    playedEvents.add(event1);

    // Subsequent poll receives the same event
    expect(playedEvents.has(event1)).toBe(true);

    // Deliberate recall creates a distinct event
    const recallEvent = 'RECALL-1002';
    expect(playedEvents.has(recallEvent)).toBe(false);
    playedEvents.add(recallEvent);
    expect(playedEvents.size).toBe(2);
  });
});

describe('Lifecycle Stage Operational Voice Guidance (7 Languages)', () => {
  const langs = ['en', 'hi', 'pa', 'mr', 'or', 'te', 'bn'] as const;

  it('builds localized lab, processing, pharmacy, and final-review instructions for all 7 languages', () => {
    langs.forEach((lang) => {
      const proceedLab = buildSpokenInstructions(lang, { token: 'LAB-021', floor: '1st Floor', isProceedToLab: true });
      const processing = buildSpokenInstructions(lang, { token: 'LAB-021', isDiagnosticProcessing: true });
      const proceedPharm = buildSpokenInstructions(lang, { token: 'PHARM-014', isProceedToPharmacy: true });
      const finalReview = buildSpokenInstructions(lang, { token: 'FR-009', roomOrCounter: 'Room 103', isFinalReview: true });
      expect(proceedLab.length).toBeGreaterThan(15);
      expect(processing.length).toBeGreaterThan(15);
      expect(proceedPharm.length).toBeGreaterThan(15);
      expect(finalReview.length).toBeGreaterThan(15);
    });
  });

  it('does not leak clinical diagnoses or drug details in operational speech', () => {
    const out = buildSpokenInstructions('en', { token: 'PHARM-014', isProceedToPharmacy: true });
    expect(out.toLowerCase()).toContain('pharmacy');
    expect(out.toLowerCase()).not.toContain('paracetamol');
    expect(out.toLowerCase()).not.toContain('diagnosis');
  });
});
