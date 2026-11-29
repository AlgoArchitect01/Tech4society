import { SupportedLanguage } from '../i18n/LanguageContext';
import { hospitalAudio } from './soundEffects';

export interface SpokenInstructionParams {
  token: string;
  waitMinutes?: number;
  patientsAhead?: number;
  departmentName?: string;
  departmentCode?: string;
  roomOrCounter?: string;
  floor?: string;
  doctorName?: string;
  status?: string;
  confirmedNextAction?: string;
  isLabResultsReady?: boolean;
  isDiagnosticProcessing?: boolean;
  isDiagnosticInProgress?: boolean;
  isProceedToLab?: boolean;
  isProceedToPharmacy?: boolean;
  isPharmacyDispensed?: boolean;
  isFinalReview?: boolean;
  isVisitComplete?: boolean;
}

// Language-aware phonetic formatting for alphanumeric hospital tokens (e.g., GM-024)
export const formatTokenForSpeech = (token: string, lang: SupportedLanguage): string => {
  if (!token) return '';
  const clean = token.toUpperCase().trim();

  // Spoken character maps
  const hindiLetters: Record<string, string> = {
    G: 'जी', M: 'एम', L: 'एल', A: 'ए', B: 'बी', P: 'पी', H: 'एच', R: 'आर',
    '0': 'शून्य', '1': 'एक', '2': 'दो', '3': 'तीन', '4': 'चार', '5': 'पांच',
    '6': 'छह', '7': 'सात', '8': 'आठ', '9': 'नौ', '-': ' '
  };

  const punjabiLetters: Record<string, string> = {
    G: 'ਜੀ', M: 'ਐਮ', L: 'ਐਲ', A: 'ਏ', B: 'ਬੀ', P: 'ਪੀ', H: 'ਐਚ', R: 'ਆਰ',
    '0': 'ਸਿਫ਼ਰ', '1': 'ਇੱਕ', '2': 'ਦੋ', '3': 'ਤਿੰਨ', '4': 'ਚਾਰ', '5': 'ਪੰਜ',
    '6': 'ਛੇ', '7': 'ਸੱਤ', '8': 'ਅੱਠ', '9': 'ਨੌਂ', '-': ' '
  };

  const marathiLetters: Record<string, string> = {
    G: 'जी', M: 'एम', L: 'एल', A: 'ए', B: 'बी', P: 'पी', H: 'एच', R: 'आर',
    '0': 'शून्य', '1': 'एक', '2': 'दोन', '3': 'तीन', '4': 'चार', '5': 'पाच',
    '6': 'सहा', '7': 'सात', '8': 'आठ', '9': 'नऊ', '-': ' '
  };

  const odiaLetters: Record<string, string> = {
    G: 'ଜି', M: 'ଏମ୍', L: 'ଏଲ୍', A: 'ଏ', B: 'ବି', P: 'ପି', H: 'ଏଚ୍', R: 'ଆର୍',
    '0': 'ଶୂନ', '1': 'ଏକ', '2': 'ଦୁଇ', '3': 'ତିନି', '4': 'ଚାରି', '5': 'ପାଞ୍ଚ',
    '6': 'ଛଅ', '7': 'ସାତ', '8': 'ଆଠ', '9': 'ନଅ', '-': ' '
  };

  const teluguLetters: Record<string, string> = {
    G: 'జి', M: 'ఎమ్', L: 'ఎల్', A: 'ఎ', B: 'బి', P: 'పి', H: 'హెచ్', R: 'ఆర్',
    '0': 'సున్నా', '1': 'ఒకటి', '2': 'రెండు', '3': 'మూడు', '4': 'నాలుగు', '5': 'ఐదు',
    '6': 'ఆరు', '7': 'ఏడు', '8': 'ఎనిమిది', '9': 'తొమ్మిది', '-': ' '
  };

  const bengaliLetters: Record<string, string> = {
    G: 'জি', M: 'এম', L: 'এল', A: 'এ', B: 'বি', P: 'পি', H: 'এইচ', R: 'আর',
    '0': 'শূন্য', '1': 'এক', '2': 'দুই', '3': 'তিন', '4': 'চার', '5': 'পাঁচ',
    '6': 'ছয়', '7': 'সাত', '8': 'আট', '9': 'নয়', '-': ' '
  };

  let map: Record<string, string> | null = null;
  if (lang === 'hi') map = hindiLetters;
  else if (lang === 'pa') map = punjabiLetters;
  else if (lang === 'mr') map = marathiLetters;
  else if (lang === 'or') map = odiaLetters;
  else if (lang === 'te') map = teluguLetters;
  else if (lang === 'bn') map = bengaliLetters;

  if (!map) {
    // English spacing for clear letter-by-letter reading
    return clean.split('').join(' ');
  }

  return clean
    .split('')
    .map((ch) => map![ch] || ch)
    .join(' ');
};

export const buildSpokenInstructions = (
  lang: SupportedLanguage,
  params: SpokenInstructionParams
): string => {
  const {
    token,
    waitMinutes = 15,
    patientsAhead = 0,
    roomOrCounter = 'Counter 1',
    departmentName = 'General Medicine',
    floor = 'Ground Floor',
    status = 'WAITING',
    isLabResultsReady = false,
    isDiagnosticProcessing = false,
    isDiagnosticInProgress = false,
    isProceedToLab = false,
    isProceedToPharmacy = false,
    isPharmacyDispensed = false,
    isFinalReview = false,
    isVisitComplete = false,
  } = params;

  const spokenToken = formatTokenForSpeech(token, lang);
  const isCalled = status === 'CALLED';

  const pickLang = (m: Record<SupportedLanguage, string>) => m[lang] || m.en;

  // 1. Visit Complete Announcement
  if (isVisitComplete || status === 'COMPLETED') {
    return pickLang({
      en: 'Your hospital visit is complete. Thank you, wishing you good health.',
      hi: 'आपकी अस्पताल यात्रा पूरी हो गई है। धन्यवाद और आपके अच्छे स्वास्थ्य की कामना करते हैं।',
      pa: 'ਤੁਹਾਡੀ ਹਸਪਤਾਲ ਯਾਤਰਾ ਪੂਰੀ ਹੋ ਗਈ ਹੈ। ਧੰਨਵਾਦ।',
      mr: 'तुमची रुग्णालय भेट पूर्ण झाली आहे. धन्यवाद आणि उत्तम आरोग्यासाठी शुभेच्छा.',
      or: 'ଆପଣଙ୍କ ହସ୍ପିଟାଲ୍ ଯାତ୍ରା ସମ୍ପୂର୍ଣ୍ଣ ହୋଇଛି। ଧନ୍ୟବାଦ।',
      te: 'మీ ఆసుపత్రి సందర్శన పూర్తయింది. ధన్యవాదాలు.',
      bn: 'আপনার হাসপাতাল পরিদর্শন সম্পন্ন হয়েছে। ধন্যবাদ।',
    });
  }

  // 2. Turn Called (Priority immediate instruction)
  if (isCalled) {
    return pickLang({
      en: `Token number ${spokenToken}, it is now your turn. Please proceed immediately to ${roomOrCounter}.`,
      hi: `टोकन नंबर ${spokenToken}, अब आपकी बारी आ गई है। कृपया तुरंत ${roomOrCounter} में प्रवेश करें।`,
      pa: `ਟੋਕਨ ਨੰਬਰ ${spokenToken}, ਹੁਣ ਤੁਹਾਡੀ ਵਾਰੀ ਆ ਗਈ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਤੁਰੰਤ ${roomOrCounter} ਵਿੱਚ ਜਾਓ।`,
      mr: `टोकन क्रमांक ${spokenToken}, आता तुमची पाळी आली आहे. कृपया लगेच ${roomOrCounter} मध्ये जा.`,
      or: `ବର୍ତ୍ତମାନ ଆପଣଙ୍କ ପାଳି। ଟୋକନ୍ ନମ୍ବର ${spokenToken}, ଦୟାକରି ତୁରନ୍ତ ${roomOrCounter} କୁ ଯାଆନ୍ତୁ।`,
      te: `ఇప్పుడు మీ వంతు వచ్చింది. టోకెన్ సంఖ్య ${spokenToken}, దయచేసి వెంటనే ${roomOrCounter} కి వెళ్లండి.`,
      bn: `এখন আপনার পালা। টোকেন নম্বর ${spokenToken}, অনুগ্রহ করে অবিলম্বে ${roomOrCounter} এ যান।`,
    });
  }

  // 3. Return for Final Doctor Review after Pharmacy
  if (isFinalReview) {
    return pickLang({
      en: `Your medicines have been dispensed. Please return for final doctor review at ${roomOrCounter}. Token ${spokenToken}.`,
      hi: `आपकी दवाइयाँ मिल गई हैं। कृपया अंतिम डॉक्टर समीक्षा के लिए ${roomOrCounter} में लौटें।`,
      pa: `ਤੁਹਾਡੀਆਂ ਦਵਾਈਆਂ ਮਿਲ ਗਈਆਂ ਹਨ। ਕਿਰਪਾ ਕਰਕੇ ਅੰਤਿਮ ਡਾਕਟਰ ਜਾਂਚ ਲਈ ${roomOrCounter} ਵਿੱਚ ਜਾਓ।`,
      mr: `तुमची औषधे मिळाली आहेत. कृपया अंतिम डॉक्टर तपासणीसाठी ${roomOrCounter} मध्ये या.`,
      or: `ଆପଣଙ୍କ ଔଷଧ ମିଳିଯାଇଛି। ଦୟାକରି ଅନ୍ତିମ ଡାକ୍ତରୀ ସମୀକ୍ଷା ପାଇଁ ${roomOrCounter} କୁ ଯାଆନ୍ତୁ।`,
      te: `మీ మందులు అందజేయబడ్డాయి. దయచేసి తుది డాక్టర్ సమీక్ష కోసం ${roomOrCounter} వద్దకు వెళ్ళండి.`,
      bn: `আপনার ওষুধ সংগ্রহ করা হয়েছে। অনুগ্রহ করে চূড়ান্ত ডাক্তারের পর্যালোচনার জন্য ${roomOrCounter} এ যান।`,
    });
  }

  // 4. Medicines Dispensed
  if (isPharmacyDispensed) {
    return pickLang({
      en: 'Your medicines have been dispensed. Please follow your doctor instructions.',
      hi: 'आपकी दवाइयाँ दे दी गई हैं। कृपया अपने डॉक्टर के निर्देशों का पालन करें।',
      pa: 'ਤੁਹਾਡੀਆਂ ਦਵਾਈਆਂ ਦੇ ਦਿੱਤੀਆਂ ਗਈਆਂ ਹਨ। ਕਿਰਪਾ ਕਰਕੇ ਡਾਕਟਰ ਦੀਆਂ ਹਦਾਇਤਾਂ ਦੀ ਪਾਲਣਾ ਕਰੋ।',
      mr: 'तुमची औषधे देण्यात आली आहेत. कृपया डॉक्टरांच्या सूचनांचे पालन करा.',
      or: 'ଆପଣଙ୍କ ଔଷଧ ଦିଆଯାଇଛି। ଦୟାକରି ଡାକ୍ତରଙ୍କ ନିର୍ଦ୍ଦେଶ ପାଳନ କରନ୍ତୁ।',
      te: 'మీ మందులు అందజేయబడ్డాయి. దయచేసి డాక్టర్ సూచనలను పాటించండి.',
      bn: 'আপনার ওষুধ দেওয়া হয়েছে। অনুগ্রহ করে ডাক্তারের নির্দেশ মেনে চলুন।',
    });
  }

  // 5. Proceed to Pharmacy
  if (isProceedToPharmacy) {
    return pickLang({
      en: `Doctor consultation completed. Please proceed to Central Pharmacy with token ${spokenToken}.`,
      hi: `डॉक्टर परामर्श पूरा हो गया है। कृपया टोकन ${spokenToken} के साथ फार्मेसी जाएँ।`,
      pa: `ਡਾਕਟਰ ਸਲਾਹ ਪੂਰੀ ਹੋ ਗਈ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਟੋਕਨ ${spokenToken} ਨਾਲ ਫਾਰਮੇਸੀ ਜਾਓ।`,
      mr: `डॉक्टरांचा सल्ला पूर्ण झाला आहे. कृपया टोकन ${spokenToken} घेऊन फार्मसीमध्ये जा.`,
      or: `ଡାକ୍ତରଙ୍କ ପରାମର୍ଶ ସମ୍ପୂର୍ଣ୍ଣ ହୋଇଛି। ଦୟାକରି ଟୋକନ୍ ${spokenToken} ସହ ଫାର୍ମାସିକୁ ଯାଆନ୍ତୁ।`,
      te: `డాక్టర్ సంప్రదింపు పూర్తయింది. దయచేసి టోకెన్ ${spokenToken} తో ఫార్మసీకి వెళ్ళండి.`,
      bn: `ডাক্তারের পরামর্শ সম্পন্ন হয়েছে। অনুগ্রহ করে টোকেন ${spokenToken} নিয়ে ফার্মেসিতে যান।`,
    });
  }

  // 6. Diagnostic Reports Ready -> Return to Doctor
  if (isLabResultsReady) {
    return pickLang({
      en: `Your diagnostic reports are ready. Please return to your doctor at ${roomOrCounter}.`,
      hi: `आपकी प्रयोगशाला रिपोर्ट तैयार है। कृपया दोबारा डॉक्टर के पास ${roomOrCounter} में जाएँ।`,
      pa: `ਤੁਹਾਡੀਆਂ ਲੈਬ ਰਿਪੋਰਟਾਂ ਤਿਆਰ ਹਨ। ਕਿਰਪਾ ਕਰਕੇ ਡਾਕਟਰ ਕੋਲ ${roomOrCounter} ਵਿੱਚ ਵਾਪਸ ਜਾਓ।`,
      mr: `तुमचे तपासणी अहवाल तयार आहेत. कृपया पुन्हा डॉक्टरांकडे ${roomOrCounter} मध्ये जा.`,
      or: `ଆପଣଙ୍କ ରିପୋର୍ଟ ପ୍ରସ୍ତୁତ ଅଛି। ଦୟାକରି ଡାକ୍ତରଙ୍କ ପାଖକୁ ${roomOrCounter} କୁ ଫେରନ୍ତୁ।`,
      te: `మీ పరీక్ష నివేదికలు సిద్ధంగా ఉన్నాయి. దయచేసి ${roomOrCounter} లోని డాక్టర్ వద్దకు తిరిగి వెళ్ళండి.`,
      bn: `আপনার পরীক্ষার রিপোর্ট প্রস্তুত। অনুগ্রহ করে ${roomOrCounter} এ ডাক্তারের কাছে ফিরে যান।`,
    });
  }

  // 7. Diagnostic Reports Processing
  if (isDiagnosticProcessing) {
    return pickLang({
      en: 'Your diagnostic reports are being processed. Please wait in the waiting area for updates.',
      hi: 'आपकी जाँच रिपोर्ट तैयार की जा रही है। कृपया प्रतीक्षा क्षेत्र में प्रतीक्षा करें।',
      pa: 'ਤੁਹਾਡੀਆਂ ਰਿਪੋਰਟਾਂ ਤਿਆਰ ਕੀਤੀਆਂ ਜਾ ਰਹੀਆਂ ਹਨ। ਕਿਰਪਾ ਕਰਕੇ ਉਡੀਕ ਕਰੋ।',
      mr: 'तुमचा तपासणी अहवाल तयार केला जात आहे. कृपया प्रतीक्षा करा.',
      or: `ଆପଣଙ୍କ ରିପୋର୍ଟ ପ୍ରକ୍ରିୟାଧୀନ ଅଛି। ଦୟାକରି ଅପେକ୍ଷା କରନ୍ତୁ।`,
      te: 'మీ పరీక్ష నివేదికలు ప్రాసెస్ చేయబడుతున్నాయి. దయచేసి వేచి ఉండండి.',
      bn: 'আপনার রিপোর্ট প্রক্রিয়াধীন রয়েছে। অনুগ্রহ করে অপেক্ষা করুন।',
    });
  }

  // 8. Diagnostic Procedure In Progress
  if (isDiagnosticInProgress) {
    return pickLang({
      en: 'Your diagnostic procedure is in progress.',
      hi: 'आपकी प्रयोगशाला जाँच प्रक्रिया चल रही है।',
      pa: 'ਤੁਹਾਡੀ ਲੈਬ ਜਾਂਚ ਪ੍ਰਕਿਰਿਆ ਚੱਲ ਰਹੀ ਹੈ।',
      mr: 'तुमची तपासणी प्रक्रिया सुरू आहे.',
      or: 'ଆପଣଙ୍କ ପରୀକ୍ଷା ପ୍ରକ୍ରିୟା ଚାଲିଛି।',
      te: 'మీ పరీక్ష ప్రక్రియ జరుగుతోంది.',
      bn: 'আপনার পরীক্ষার প্রক্রিয়া চলছে।',
    });
  }

  // 9. Proceed to Diagnostic Laboratory
  if (isProceedToLab) {
    return pickLang({
      en: `Doctor consultation completed. Please proceed to Diagnostic Laboratory on ${floor} with token ${spokenToken}.`,
      hi: `डॉक्टर परामर्श पूरा हुआ। कृपया टोकन ${spokenToken} के साथ ${floor} पर प्रयोगशाला जाएँ।`,
      pa: `ਡਾਕਟਰ ਸਲਾਹ ਪੂਰੀ ਹੋਈ। ਕਿਰਪਾ ਕਰਕੇ ਟੋਕਨ ${spokenToken} ਨਾਲ ${floor} ਲੈਬ ਵਿੱਚ ਜਾਓ।`,
      mr: `डॉक्टरांचा सल्ला पूर्ण झाला. कृपया टोकन ${spokenToken} घेऊन ${floor} वरील प्रयोगशाळेत जा.`,
      or: `ଡାକ୍ତରଙ୍କ ପରାମର୍ଶ ସମ୍ପୂର୍ଣ୍ଣ ହେଲା। ଦୟାକରି ଟୋକନ୍ ${spokenToken} ସହ ଲ୍ୟାବକୁ ଯାଆନ୍ତୁ।`,
      te: `డాక్టర్ సంప్రదింపు పూర్తయింది. దయచేసి టోకెన్ ${spokenToken} తో ల్యాబ్‌కు వెళ్ళండి.`,
      bn: `ডাক্তারের পরামর্শ সম্পন্ন। অনুগ্রহ করে টোকেন ${spokenToken} নিয়ে ল্যাবে যান।`,
    });
  }

  // 4. Standard Waiting State (with patients ahead and wait time)
  switch (lang) {
    case 'hi':
      return `आपका टोकन नंबर ${spokenToken} है। आपसे पहले ${patientsAhead} मरीज हैं। आपकी बारी लगभग ${waitMinutes} मिनट में आएगी। कृपया ${departmentName}, ${floor}, ${roomOrCounter} के पास प्रतीक्षा करें।`;
    case 'pa':
      return `ਤੁਹਾਡਾ ਟੋਕਨ ਨੰਬਰ ${spokenToken} ਹੈ। ਤੁਹਾਡੇ ਤੋਂ ਅੱਗੇ ${patientsAhead} ਮਰੀਜ਼ ਹਨ। ਤੁਹਾਡੀ ਵਾਰੀ ਲਗਭਗ ${waitMinutes} ਮਿੰਟਾਂ ਵਿੱਚ ਆਵੇਗੀ। ਕਿਰਪਾ ਕਰਕੇ ${floor}, ${roomOrCounter} ਦੇ ਕੋਲ ਉਡੀਕ ਕਰੋ।`;
    case 'mr':
      return `तुमचा टोकन क्रमांक ${spokenToken} आहे. तुमच्या आधी ${patientsAhead} रुग्ण आहेत. तुमची पाळी अंदाजे ${waitMinutes} मिनिटांत येईल. कृपया ${floor}, ${roomOrCounter} जवळ प्रतीक्षा करा.`;
    case 'or':
      return `ଆପଣଙ୍କ ଟୋକନ୍ ନମ୍ବର ${spokenToken}। ଆପଣଙ୍କ ଆଗରେ ${patientsAhead} ଜଣ ରୋଗୀ ଅଛନ୍ତି। ଆପଣଙ୍କ ପାଳି ଆସିବାକୁ ପ୍ରାୟ ${waitMinutes} ମିନିଟ୍ ଲାଗିପାରେ। ଦୟାକରି ${floor}, ${roomOrCounter} ପାଖରେ ଅପେକ୍ଷା କରନ୍ତୁ।`;
    case 'te':
      return `మీ టోకెన్ సంఖ్య ${spokenToken}. మీ కంటే ముందు ${patientsAhead} మంది రోగులు ఉన్నారు. మీ వంతు రావడానికి సుమారు ${waitMinutes} నిమిషాలు పట్టవచ్చు. దయచేసి ${floor}, ${roomOrCounter} వద్ద వేచి ఉండండి.`;
    case 'bn':
      return `আপনার টোকেন নম্বর ${spokenToken}। আপনার আগে ${patientsAhead} জন রোগী আছেন। আপনার পালা আসতে প্রায় ${waitMinutes} মিনিট সময় লাগতে পারে। অনুগ্রহ করে ${floor}, ${roomOrCounter} এর কাছে অপেক্ষা করুন।`;
    case 'en':
    default:
      return `Your token is ${spokenToken}. There are ${patientsAhead} patients ahead of you. Your estimated wait time is approximately ${waitMinutes} minutes. Please wait near ${roomOrCounter} on ${floor}.`;
  }
};

// Section-specific spoken descriptions
export const getSectionNarration = (
  sectionId: string,
  lang: SupportedLanguage,
  params: SpokenInstructionParams
): string => {
  const spokenToken = formatTokenForSpeech(params.token, lang);

  switch (sectionId) {
    case 'welcome':
      switch (lang) {
        case 'hi':
          return 'फ्लोकेयर अस्पताल सेवा में आपका स्वागत है। यह प्रणाली आपकी बारी, प्रतीक्षा समय और अस्पताल के कमरों की जानकारी बोलकर देती है।';
        case 'pa':
          return 'ਫਲੋਕੇਅਰ ਹਸਪਤਾਲ ਸੇਵਾ ਵਿੱਚ ਤੁਹਾਡਾ ਸਵਾਗਤ ਹੈ। ਇਹ ਸਿਸਟਮ ਤੁਹਾਡੀ ਵਾਰੀ ਅਤੇ ਉਡੀਕ ਸਮੇਂ ਦੀ ਜਾਣਕਾਰੀ ਆਵਾਜ਼ ਰਾਹੀਂ ਦਿੰਦਾ ਹੈ।';
        case 'mr':
          return 'फ्लोकेअर रुग्णालय सेवेत आपले स्वागत आहे. ही प्रणाली आपली पाळी आणि प्रतीक्षा वेळेची माहिती आवाजाद्वारे देते.';
        case 'or':
          return 'ଫ୍ଲୋକେୟାର ହସ୍ପିଟାଲ୍ ସେବାକୁ ସ୍ୱାଗତ। ଏଠାରେ ଆପଣ ନିଜର ଟୋକନ୍ ନମ୍ବର, ଅପେକ୍ଷା ସମୟ ଏବଂ ପରବର୍ତ୍ତୀ ବିଭାଗର ସୂଚନା ପାଇପାରିବେ।';
        case 'te':
          return 'ఫ్లోకేర్ ఆసుపత్రి సేవలకు స్వాగతం. ఇక్కడ మీరు మీ టోకెన్ నంబర్, వేచి ఉండే సమయం మరియు తదుపరి విభాగం వివరాలు వినవచ్చు.';
        case 'bn':
          return 'ফ্লোকেয়ার হাসপাতাল সেবায় আপনাকে স্বাগত। এই ব্যবস্থাটি আপনার পালা, অপেক্ষার সময় এবং পরবর্তী বিভাগের তথ্য শোনায়।';
        case 'en':
        default:
          return 'Welcome to FlowCare Hospital Services. This system provides spoken guidance for your queue token, estimated wait time, and room locations.';
      }

    case 'token':
      switch (lang) {
        case 'hi':
          return `यह आपका सक्रिय टोकन नंबर है: ${spokenToken}। अस्पताल के कर्मचारी और सार्वजनिक स्क्रीन इसी नंबर से आपको बुलाएँगे।`;
        case 'pa':
          return `ਇਹ ਤੁਹਾਡਾ ਸਰਗਰਮ ਟੋਕਨ ਨੰਬਰ ਹੈ: ${spokenToken}। ਆਪਣੀ ਵਾਰੀ ਲਈ ਇਸ ਨੰਬਰ ਨੂੰ ਯਾਦ ਰੱਖੋ।`;
        case 'mr':
          return `हा आपला सक्रिय टोकन क्रमांक आहे: ${spokenToken}. आपली पाळी आल्यावर याच क्रमांकाने पुकारले जाईल.`;
        case 'or':
          return `ଏହା ଆପଣଙ୍କର ସକ୍ରିୟ ଟୋକନ୍ ନମ୍ବର: ${spokenToken}। ଡାକରା ଆସିଲେ ଏହି ନମ୍ବର କୁହାଯିବ।`;
        case 'te':
          return `ఇది మీ ప్రస్తుత టోకెన్ సంఖ్య: ${spokenToken}. మీ వంతు వచ్చినప్పుడు ఈ నంబర్ ద్వారానే పిలుస్తారు.`;
        case 'bn':
          return `এটি আপনার বর্তমান টোকেন নম্বর: ${spokenToken}। আপনার পালা এলে এই নম্বরটি ঘোষণা করা হবে।`;
        case 'en':
        default:
          return `This is your active queue token: ${spokenToken}. Hospital staff and public displays will call you using this identifier.`;
      }

    case 'wait':
      switch (lang) {
        case 'hi':
          return `प्रतीक्षा समय: आपसे पहले ${params.patientsAhead || 0} मरीज हैं। आपकी बारी आने में लगभग ${params.waitMinutes || 15} मिनट का समय लगेगा।`;
        case 'pa':
          return `ਉਡੀਕ ਸਮਾਂ: ਤੁਹਾਡੇ ਤੋਂ ਅੱਗੇ ${params.patientsAhead || 0} ਮਰੀਜ਼ ਹਨ। ਅੰਦਾਜ਼ਨ ਉਡੀਕ ਸਮਾਂ ${params.waitMinutes || 15} ਮਿੰਟ ਹੈ।`;
        case 'mr':
          return `प्रतीक्षा वेळ: आपल्या आधी ${params.patientsAhead || 0} रुग्ण आहेत. अंदाजे वेळ ${params.waitMinutes || 15} मिनिटे आहे.`;
        case 'or':
          return `ଅପେକ୍ଷା ସମୟ: ଆପଣଙ୍କ ଆଗରେ ${params.patientsAhead || 0} ଜଣ ଅଛନ୍ତି। ପ୍ରାୟ ${params.waitMinutes || 15} ମିନିଟ୍ ସମୟ ଲାଗିବ।`;
        case 'te':
          return `వేచి ఉండే సమయం: మీ కంటే ముందు ${params.patientsAhead || 0} మంది ఉన్నారు. సుమారు ${params.waitMinutes || 15} నిమిషాలు పడుతుంది.`;
        case 'bn':
          return `অপেক্ষার সময়: আপনার আগে ${params.patientsAhead || 0} জন রোগী আছেন। আনুমানিক অপেক্ষার সময় ${params.waitMinutes || 15} মিনিট।`;
        case 'en':
        default:
          return `Wait time status: There are ${params.patientsAhead || 0} patients ahead. Your estimated waiting time is approximately ${params.waitMinutes || 15} minutes.`;
      }

    case 'department':
      switch (lang) {
        case 'hi':
          return `वर्तमान विभाग: ${params.departmentName || 'सामान्य चिकित्सा'}। यह ${params.floor || 'भूतल'} पर स्थित है, कक्ष: ${params.roomOrCounter || 'कमरा 103'}।`;
        case 'pa':
          return `ਮੌਜੂਦਾ ਵਿਭਾਗ: ${params.departmentName || 'ਜਨਰਲ ਮੈਡੀਸਨ'}, ${params.floor || 'ਗਰਾਊਂਡ ਫਲੋਰ'}, ${params.roomOrCounter || 'ਕਮਰਾ 103'}।`;
        case 'mr':
          return `सध्याचा विभाग: ${params.departmentName || 'जनरल मेडिसिन'}, मजला: ${params.floor || 'तळमजला'}, खोली: ${params.roomOrCounter || 'खोली 103'}.`;
        case 'or':
          return `ବର୍ତ୍ତମାନର ବିଭାଗ: ${params.departmentName || 'ଜେନେରାଲ୍ ମେଡିସିନ୍'}, ${params.floor || 'ତଳ ମହଲା'}, ${params.roomOrCounter || 'କୋଠରୀ ୧୦୩'}।`;
        case 'te':
          return `ప్రస్తుత విభాగం: ${params.departmentName || 'జనరల్ మెడిసిన్'}, ${params.floor || 'గ్రౌండ్ ఫ్లోర్'}, ${params.roomOrCounter || 'గది 103'}.`;
        case 'bn':
          return `বর্তমান বিভাগ: ${params.departmentName || 'জেনারেল মেডিসিন'}, ${params.floor || 'নিচতলা'}, ${params.roomOrCounter || 'কক্ষ ১০৩'}।`;
        case 'en':
        default:
          return `Current department: ${params.departmentName || 'General Medicine'}, located on ${params.floor || 'Ground Floor'}, assigned to ${params.roomOrCounter || 'Room 103'}.`;
      }

    case 'destination':
      switch (lang) {
        case 'hi':
          return `अगला गंतव्य: ${params.departmentName || 'परामर्श कक्ष'}। कृपया निर्धारित स्थान पर पहुँचकर कर्मचारी को सूचित करें।`;
        case 'pa':
          return `ਅਗਲਾ ਸਥਾਨ: ${params.departmentName || 'ਜਾਂਚ ਕਮਰਾ'}। ਕਿਰਪਾ ਕਰਕੇ ਪਹੁੰਚ ਕੇ ਸਟਾਫ ਨਾਲ ਸੰਪਰਕ ਕਰੋ।`;
        case 'mr':
          return `पुढील ठिकाण: ${params.departmentName || 'तपासणी कक्ष'}. कृपया तेथे पोहोचून कर्मचाऱ्यांना सांगा.`;
        case 'or':
          return `ପରବର୍ତ୍ତୀ ସ୍ଥାନ: ${params.departmentName || 'ପରୀକ୍ଷାଗାର'}। ଦୟାକରି ସେଠାରେ ପହଞ୍ଚି ନିଜର ଟୋକନ୍ ଦେଖାନ୍ତୁ।`;
        case 'te':
          return `తదుపరి గమ్యం: ${params.departmentName || 'క్లినిక్'}. దయచేసి అక్కడికి వెళ్లి మీ టోకెన్ చూపించండి.`;
        case 'bn':
          return `পরবর্তী গন্তব্য: ${params.departmentName || 'ক্লিনিক'}। অনুগ্রহ করে সেখানে পৌঁছে আপনার টোকেন দেখান।`;
        case 'en':
        default:
          return `Next destination: ${params.departmentName || 'Next Station'}. Please proceed to the indicated station and notify clinical staff.`;
      }

    case 'timeline':
      switch (lang) {
        case 'hi':
          return 'अस्पताल यात्रा के चरण: पंजीकरण पूरा हुआ, डॉक्टर परामर्श, आवश्यकतानुसार प्रयोगशाला जाँच, और फार्मेसी से दवा वितरण।';
        case 'pa':
          return 'ਯਾਤਰਾ ਦੇ ਪੜਾਅ: ਰਜਿਸਟ੍ਰੇਸ਼ਨ, ਡਾਕਟਰ ਜਾਂਚ, ਲੈਬਾਰਟਰੀ ਟੈਸਟ, ਅਤੇ ਫਾਰਮੇਸੀ ਤੋਂ ਦਵਾਈਆਂ।';
        case 'mr':
          return 'उपचार टप्पे: नोंदणी पूर्ण, डॉक्टर तपासणी, प्रयोगशाळा तपासणी, आणि फार्मसीमधून औषधे.';
        case 'or':
          return 'ଚିକିତ୍ସା ଯାତ୍ରା: ପଞ୍ଜୀକରଣ ସମ୍ପୂର୍ଣ୍ଣ, ଡାକ୍ତର ପରାମର୍ଶ, ପରୀକ୍ଷାଗାର ନମୁନା ଏବଂ ଫାର୍ମାସୀରୁ ଔଷଧ ସଂଗ୍ରହ।';
        case 'te':
          return 'చికిత్స దశలు: రిజిస్ట్రేషన్ పూర్తయింది, డాక్టర్ కన్సల్టేషన్, ల్యాబ్ పరీక్షలు మరియు ఫార్మసీ మందులు.';
        case 'bn':
          return 'চিকিৎসা পর্যায়: নিবন্ধন সম্পন্ন, ডাক্তারের পরামর্শ, ল্যাবরেটরি পরীক্ষা, এবং ফার্মেসি থেকে ওষুধ।';
        case 'en':
        default:
          return 'Patient journey timeline: registration complete, clinical consultation, diagnostic testing if ordered, followed by pharmacy dispensing.';
      }

    case 'assistance':
      switch (lang) {
        case 'hi':
          return 'यदि आपको अस्पताल में चलने-फिरने या कमरा ढूँढने में सहायता चाहिए, तो सहायक का बटन दबाएँ। अस्पताल स्वयंसेवक आपके पास आएँगे।';
        case 'pa':
          return 'ਜੇ ਤੁਹਾਨੂੰ ਹਸਪਤਾਲ ਵਿੱਚ ਰਸਤਾ ਲੱਭਣ ਲਈ ਮਦਦ ਚਾਹੀਦੀ ਹੈ, ਤਾਂ ਸਹਾਇਕ ਮੰਗੋ ਬਟਨ ਦਬਾਓ।';
        case 'mr':
          return 'आपल्याला मदतनीस हवा असल्यास साहाय्यक बोलवा बटन दाबा. रुग्णालय स्वयंसेवक आपल्या मदतीला येतील.';
        case 'or':
          return 'ଯଦି ଆପଣଙ୍କୁ ସାହାଯ୍ୟ ଦରକାର, ଦୟାକରି ସହାୟକ ଡାକନ୍ତୁ ବଟନ୍ ଦବାନ୍ତୁ। ହସ୍ପିଟାଲ୍ କର୍ମଚାରୀ ଆପଣଙ୍କୁ ନେଇଯିବେ।';
        case 'te':
          return 'మీకు సహాయం అవసరమైతే సహాయకుడిని పిలవండి బటన్ నొక్కండి. సిబ్బంది మీకు సహాయం చేస్తారు.';
        case 'bn':
          return 'যদি আপনার হাসপাতালে পথনির্দেশনায় সাহায্যের প্রয়োজন হয়, তবে সহায়তাকারী ডাকুন বোতামটি চাপুন।';
        case 'en':
        default:
          return 'Navigation assistance: If you need help finding rooms or require an escort, tap the Request Staff Guide button.';
      }

    case 'diagnostic_confirmed':
      switch (lang) {
        case 'hi': return 'डॉक्टर द्वारा नैदानिक परीक्षण की पुष्टि कर दी गई है।';
        case 'pa': return 'ਡਾਕਟਰ ਵੱਲੋਂ ਲੈਬ ਟੈਸਟ ਦੀ ਪੁਸ਼ਟੀ ਕੀਤੀ ਗਈ ਹੈ।';
        case 'mr': return 'डॉक्टरांनी निदान चाचणी मंजूर केली आहे.';
        case 'or': return 'ଡାକ୍ତର ଡାଇଗ୍ନୋଷ୍ଟିକ୍ ପରୀକ୍ଷା ନିଶ୍ଚିତ କରିଛନ୍ତି।';
        case 'te': return 'వైద్యులు నిర్ధారణ పరీక్షను ధృవీకరించారు.';
        case 'bn': return 'ডাক্তার ডায়াগনস্টিক পরীক্ষা নিশ্চিত করেছেন।';
        default: return 'Diagnostic referral confirmed by consulting doctor.';
      }

    case 'diagnostic_assigned':
      switch (lang) {
        case 'hi': return `नैदानिक विभाग सौंपा गया: ${params.departmentName || 'डायग्नोस्टिक लैब'}।`;
        case 'pa': return `ਨਿਦਾਨ ਵਿਭਾਗ ਦਿੱਤਾ ਗਿਆ: ${params.departmentName || 'ਲੈਬਾਰਟਰੀ'}।`;
        case 'mr': return `निदान विभाग नेमला: ${params.departmentName || 'लॅब'}।`;
        case 'or': return `ଡାଇଗ୍ନୋଷ୍ଟିକ୍ ବିଭାଗ ନିର୍ଦ୍ଧାରିତ: ${params.departmentName || 'ଲାବୋରେଟୋରୀ'}।`;
        case 'te': return `నిర్ధారణ విభాగం కేటాయించబడింది: ${params.departmentName || 'ప్రయోగశాల'}।`;
        case 'bn': return `ডায়াগনস্টিক বিভাগ নির্ধারিত: ${params.departmentName || 'ল্যাবরেটরি'}।`;
        default: return `Diagnostic department assigned: ${params.departmentName || 'Diagnostic Laboratory'}.`;
      }

    case 'wait_for_assistance':
      switch (lang) {
        case 'hi': return 'कृपया यहीं प्रतीक्षा करें। अस्पताल के अधिकृत कर्मचारी आपको ले जाने आ रहे हैं।';
        case 'pa': return 'ਕਿਰਪਾ ਕਰਕੇ ਇੱਥੇ ਹੀ ਉਡੀਕ ਕਰੋ। ਹਸਪਤਾਲ ਦੇ ਸਹਾਇਕ ਤੁਹਾਨੂੰ ਲੈਣ ਆ ਰਹੇ ਹਨ।';
        case 'mr': return 'कृपया येथेच प्रतीक्षा करा. रुग्णालय साहाय्यक आपल्याला नेण्यासाठी येत आहेत.';
        case 'or': return 'ଦୟାକରି ଏଠାରେ ଅପେକ୍ଷା କରନ୍ତୁ। ହସ୍ପିଟାଲ୍ କର୍ମଚାରୀ ଆପଣଙ୍କୁ ନେବା ପାଇଁ ଆସୁଛନ୍ତି।';
        case 'te': return 'దయచేసి ఇక్కడే వేచి ఉండండి. ఆసుపత్రి సహాయక సిబ్బంది మిమ్మల్ని తీసుకెళ్లడానికి వస్తున్నారు.';
        case 'bn': return 'দয়া করে এখানেই অপেক্ষা করুন। হাসপাতালের অনুমোদিত কর্মীরা আপনাকে নিতে আসছেন।';
        default: return 'Please remain seated and wait for hospital staff assistance to transport you.';
      }

    case 'diagnostic_ready':
      switch (lang) {
        case 'hi': return 'आपकी नैदानिक सेवा तैयार है। कृपया नमूना संग्रह केंद्र पर आगे बढ़ें।';
        case 'pa': return 'ਤੁਹਾਡੀ ਲੈਬ ਸੇਵਾ ਤਿਆਰ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਕਾਊਂਟਰ ਤੇ ਆਓ।';
        case 'mr': return 'आपली निदान सेवा सज्ज आहे. कृपया नमुना तपासणी केंद्रात जा.';
        case 'or': return 'ଆପଣଙ୍କ ଡାଇଗ୍ନୋଷ୍ଟିକ୍ ସେବା ପ୍ରସ୍ତୁତ। ଦୟାକରି କାଉଣ୍ଟରକୁ ଯାଆନ୍ତୁ।';
        case 'te': return 'మీ నిర్ధారణ సేవ సిద్ధంగా ఉంది. దయచేసి శాంపిల్ సేకరణ డెస్క్‌కు వెళ్లండి.';
        case 'bn': return 'আপনার ডায়াগনস্টিক পরিষেবা প্রস্তুত। অনুগ্রহ করে স্যাম্পল সংগ্রহ কেন্দ্রে যান।';
        default: return 'Your diagnostic testing station is ready. Please proceed to the service counter.';
      }

    case 'results_ready':
      switch (lang) {
        case 'hi': return 'आपकी परीक्षण रिपोर्ट तैयार है। कृपया अपने डॉक्टर के पास जाएँ।';
        case 'pa': return 'ਤੁਹਾਡੀ ਲੈਬ ਰਿਪੋਰਟ ਤਿਆਰ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੇ ਡਾਕਟਰ ਕੋਲ ਜਾਓ।';
        case 'mr': return 'आपला चाचणी अहवाल तयार आहे. कृपया आपल्या डॉक्टरांकडे जा.';
        case 'or': return 'ଆପଣଙ୍କ ଟେଷ୍ଟ ରିପୋର୍ଟ ପ୍ରସ୍ତୁତ। ଦୟାକରି ଡାକ୍ତରଙ୍କ ପାଖକୁ ଯାଆନ୍ତୁ।';
        case 'te': return 'మీ పరీక్ష ఫలితాలు సిద్ధంగా ఉన్నాయి. దయచేసి మీ వైద్యుడిని సంప్రదించండి.';
        case 'bn': return 'আপনার পরীক্ষার রিপোর্ট প্রস্তুত। অনুগ্রহ করে আপনার ডাক্তারের কাছে যান।';
        default: return 'Your diagnostic results are verified and ready. Please return to your doctor.';
      }

    case 'wait_for_doctor':
      switch (lang) {
        case 'hi': return 'कृपया अपने डॉक्टर के निर्देशों की प्रतीक्षा करें।';
        case 'pa': return 'ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੇ ਡਾਕਟਰ ਦੀਆਂ ਹਦਾਇਤਾਂ ਦੀ ਉਡੀਕ ਕਰੋ।';
        case 'mr': return 'कृपया आपल्या डॉक्टरांच्या सूचनांची वाट पहा.';
        case 'or': return 'ଦୟାକରି ଆପଣଙ୍କ ଡାକ୍ତରଙ୍କ ନିର୍ଦ୍ଦେଶ ପାଇଁ ଅପେକ୍ଷା କରନ୍ତୁ।';
        case 'te': return 'దయచేసి మీ వైద్యుడి తదుపరి సూచనల కోసం వేచి ఉండండి.';
        case 'bn': return 'অনুগ্রহ করে আপনার ডাক্তারের পরবর্তী নির্দেশের জন্য অপেক্ষা করুন।';
        default: return "Please wait for your consulting doctor's clinical review and instructions.";
      }

    default:
      return buildSpokenInstructions(lang, params);
  }
};

class SpeechAssistantService {
  private isSpeakingState: boolean = false;
  private isPausedState: boolean = false;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private queue: { text: string; lang: SupportedLanguage; speed: number; onEnd?: () => void }[] = [];

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return [];
    return window.speechSynthesis.getVoices();
  }

  public hasVoiceForLanguage(lang: SupportedLanguage): boolean {
    if (!this.isSupported()) return false;
    const voices = this.getAvailableVoices();
    const prefix = lang === 'en' ? 'en' :
                   lang === 'hi' ? 'hi' :
                   lang === 'pa' ? 'pa' :
                   lang === 'mr' ? 'mr' :
                   lang === 'or' ? 'or' :
                   lang === 'te' ? 'te' : 'bn';
    return voices.some((v) => v.lang.toLowerCase().startsWith(prefix));
  }

  public speak(
    text: string,
    lang: SupportedLanguage,
    speed: number = 0.85,
    onEnd?: () => void,
    onError?: (err: any) => void
  ): boolean {
    if (!this.isSupported()) {
      if (onError) onError('Speech synthesis is not supported on this browser.');
      return false;
    }

    // Cancel ongoing speech to prevent overlap
    this.stop();

    const utterance = new SpeechSynthesisUtterance(text);
    this.currentUtterance = utterance;

    // Supported BCP 47 language tags for all 7 languages
    const langTags: Record<SupportedLanguage, string> = {
      en: 'en-IN',
      hi: 'hi-IN',
      pa: 'pa-IN',
      mr: 'mr-IN',
      or: 'or-IN',
      te: 'te-IN',
      bn: 'bn-IN',
    };

    utterance.lang = langTags[lang] || 'en-IN';
    utterance.rate = speed;
    utterance.pitch = 1.0;

    // Resolve best voice
    const voices = this.getAvailableVoices();
    const prefix = lang;
    const matchingVoice = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onstart = () => {
      this.isSpeakingState = true;
      this.isPausedState = false;
    };

    utterance.onend = () => {
      this.isSpeakingState = false;
      this.isPausedState = false;
      this.currentUtterance = null;
      if (onEnd) onEnd();
    };

    utterance.onerror = (e) => {
      this.isSpeakingState = false;
      this.isPausedState = false;
      this.currentUtterance = null;
      if (onError) onError(e);
    };

    window.speechSynthesis.speak(utterance);
    return true;
  }

  public pause(): void {
    if (this.isSupported() && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      this.isPausedState = true;
    }
  }

  public resume(): void {
    if (this.isSupported() && this.isPausedState) {
      window.speechSynthesis.resume();
      this.isPausedState = false;
    }
  }

  public stop(): void {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
      this.isSpeakingState = false;
      this.isPausedState = false;
      this.currentUtterance = null;
      this.queue = [];
    }
  }

  public isCurrentlySpeaking(): boolean {
    return this.isSpeakingState || (this.isSupported() && window.speechSynthesis.speaking);
  }

  public isPaused(): boolean {
    return this.isPausedState || (this.isSupported() && window.speechSynthesis.paused);
  }
}

export const speechAssistant = new SpeechAssistantService();
