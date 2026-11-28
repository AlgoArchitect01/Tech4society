import React, { useState } from 'react';
import { 
  MapPin, 
  Navigation, 
  Volume2, 
  VolumeX, 
  Compass, 
  Footprints, 
  Layers, 
  Building2, 
  CheckCircle2, 
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { speechAssistant } from '../../utils/speechAssistant';
import { SupportedLanguage } from '../../i18n/LanguageContext';

export interface HospitalNode {
  id: string;
  name: string;
  floor: string;
  x: number;
  y: number;
  type: 'ENTRANCE' | 'CLINIC' | 'DIAGNOSTIC' | 'PHARMACY' | 'ELEVATOR' | 'AMENITY';
}

export interface HospitalEdge {
  from: string;
  to: string;
  distanceMeters: number;
  instructions: Record<SupportedLanguage, string>;
}

// 2D Connected Hospital Graph Nodes
export const HOSPITAL_NODES: HospitalNode[] = [
  { id: 'REC', name: 'Main Reception & Triage Desk', floor: 'Ground Floor', x: 80, y: 320, type: 'ENTRANCE' },
  { id: 'CENTRAL_HALL', name: 'Central Lobby Junction', floor: 'Ground Floor', x: 220, y: 240, type: 'AMENITY' },
  { id: 'OPD_A_CORRIDOR', name: 'Wing A Corridor (General Medicine)', floor: 'Ground Floor', x: 380, y: 150, type: 'CLINIC' },
  { id: 'ROOM_101', name: 'Room 101 - Dr. Ramesh Mehta', floor: 'Ground Floor', x: 500, y: 120, type: 'CLINIC' },
  { id: 'ROOM_102', name: 'Room 102 - Dr. Anjali Sen', floor: 'Ground Floor', x: 500, y: 180, type: 'CLINIC' },
  { id: 'OPD_B_CORRIDOR', name: 'Wing B Corridor (Orthopedics)', floor: 'Ground Floor', x: 380, y: 320, type: 'CLINIC' },
  { id: 'ROOM_108', name: 'Room 108 - Orthopedics Clinic', floor: 'Ground Floor', x: 520, y: 320, type: 'CLINIC' },
  { id: 'ELEVATOR_GF', name: 'Central Elevators & Stairs', floor: 'Ground Floor', x: 240, y: 120, type: 'ELEVATOR' },
  { id: 'PHARMACY', name: 'Central Pharmacy & Exit Lobby', floor: 'Ground Floor', x: 120, y: 140, type: 'PHARMACY' },
  { id: 'LAB_1ST_FLOOR', name: 'Diagnostic Laboratory (Phlebotomy)', floor: '1st Floor', x: 420, y: 220, type: 'DIAGNOSTIC' },
  { id: 'CARDIO_1ST_FLOOR', name: 'Cardiology OPD (Rooms 201-204)', floor: '1st Floor', x: 520, y: 140, type: 'CLINIC' },
];

export const HOSPITAL_EDGES: HospitalEdge[] = [
  {
    from: 'REC',
    to: 'CENTRAL_HALL',
    distanceMeters: 18,
    instructions: {
      en: 'Walk straight ahead through the main entrance lobby for 18 meters to the Central Junction.',
      hi: 'मुख्य रिसेप्शन से सीधे 18 मीटर आगे सेंट्रल जंक्शन की ओर चलें।',
      pa: 'ਮੁੱਖ ਰਿਸੈਪਸ਼ਨ ਤੋਂ ਸਿੱਧਾ 18 ਮੀਟਰ ਕੇਂਦਰੀ ਹਾਲ ਵੱਲ ਚੱਲੋ।',
      mr: 'मुख्य रिसेप्शनवरून सरळ १८ मीटर सेंट्रल जंक्शनकडे जा.',
      or: 'ମୁଖ୍ୟ ରିସେପ୍ସନରୁ ସିଧା ୧୮ ମିଟର କେନ୍ଦ୍ରୀୟ ହଲ୍ ଆଡକୁ ଯାଆନ୍ତୁ।',
      te: 'ప్రధాన రిసెప్షన్ నుండి నేరుగా 18 మీటర్లు సెంట్రల్ జంక్షన్ వైపు వెళ్ళండి.',
      bn: 'প্রধান অভ্যর্থনা থেকে সোজা ১৮ মিটার কেন্দ্রীয় হলের দিকে হাঁটুন।',
    },
  },
  {
    from: 'CENTRAL_HALL',
    to: 'OPD_A_CORRIDOR',
    distanceMeters: 15,
    instructions: {
      en: 'Turn slight left toward Wing A: General Medicine corridor.',
      hi: 'हल्का बायां मुड़ें और विंग ए: जनरल मेडिसिन कॉरिडोर की ओर जाएं।',
      pa: 'ਖੱਬੇ ਪਾਸੇ ਮੁੜੋ ਅਤੇ ਵਿੰਗ ਏ ਜਨਰਲ ਮੈਡੀਸਨ ਵੱਲ ਜਾਓ।',
      mr: 'डावीकडे वळा आणि विंग ए कडे जा.',
      or: 'ବାମକୁ ବୁଲି ୱିଙ୍ଗ୍ ଏ ଜେନେରାଲ୍ ମେଡିସିନ୍ ଆଡକୁ ଯାଆନ୍ତୁ।',
      te: 'ఎడమ వైపునకు తిరిగి వింగ్ ఎ వైపు వెళ్ళండి.',
      bn: 'বাম দিকে ঘুরে উইং এ জেনারেল মেডিসিনের দিকে যান।',
    },
  },
  {
    from: 'OPD_A_CORRIDOR',
    to: 'ROOM_101',
    distanceMeters: 10,
    instructions: {
      en: 'Proceed 10 meters. Consultation Room 101 (Dr. Ramesh Mehta) is on your left.',
      hi: '10 मीटर आगे बढ़ें। परामर्श कक्ष 101 (डॉ. रमेश मेहता) आपकी बाईं ओर है।',
      pa: '10 ਮੀਟਰ ਅੱਗੇ ਚੱਲੋ। ਕਮਰਾ 101 (ਡਾ. ਰਮੇਸ਼ ਮਹਿਤਾ) ਤੁਹਾਡੇ ਖੱਬੇ ਪਾਸੇ ਹੈ।',
      mr: '१० मीटर पुढे जा. कन्सल्टेशन रूम १०१ आपल्या डाव्या बाजूला आहे.',
      or: '୧୦ ମିଟର ଆଗକୁ ଯାଆନ୍ତୁ। କୋଠରୀ ୧୦୧ ଆପଣଙ୍କ ବାମ ପାଖରେ ଅଛି।',
      te: '10 మీటర్లు ముందుకు సాగండి. రూమ్ 101 మీ ఎడమ వైపున ఉంది.',
      bn: '১০ মিটার এগিয়ে যান। রুম ১০১ আপনার বাম পাশে অবস্থিত।',
    },
  },
  {
    from: 'OPD_A_CORRIDOR',
    to: 'ROOM_102',
    distanceMeters: 12,
    instructions: {
      en: 'Proceed 12 meters. Consultation Room 102 (Dr. Anjali Sen) is on your right.',
      hi: '12 मीटर आगे बढ़ें। परामर्श कक्ष 102 आपकी दाईं ओर है।',
      pa: '12 ਮੀਟਰ ਅੱਗੇ ਚੱਲੋ। ਕਮਰਾ 102 ਤੁਹਾਡੇ ਸੱਜੇ ਪਾਸੇ ਹੈ।',
      mr: '१२ मीटर पुढे जा. कन्सल्टेशन रूम १०२ उजव्या बाजूला आहे.',
      or: '୧୨ ମିଟର ଆଗକୁ ଯାଆନ୍ତୁ। କୋଠରୀ ୧୦୨ ଡାହାଣ ପାଖରେ ଅଛି।',
      te: '12 మీటర్లు ముందుకు సాగండి. రూమ్ 102 మీ కుడి వైపున ఉంది.',
      bn: '১২ মিটার এগিয়ে যান। রুম ১০২ আপনার ডান পাশে অবস্থিত।',
    },
  },
  {
    from: 'CENTRAL_HALL',
    to: 'OPD_B_CORRIDOR',
    distanceMeters: 16,
    instructions: {
      en: 'Turn right at the junction into Wing B (Orthopedics).',
      hi: 'जंक्शन से दाईं ओर विंग बी (ऑर्थोपेडिक्स) में मुड़ें।',
      pa: 'ਜੰਕਸ਼ਨ ਤੋਂ ਸੱਜੇ ਮੁੜੋ ਵਿੰਗ ਬੀ ਵੱਲ।',
      mr: 'जंक्शनवरून उजवीकडे विंग बी कडे वळा.',
      or: 'ଜଂକ୍ସନରୁ ଡାହାଣକୁ ୱିଙ୍ଗ୍ ବି ଆଡକୁ ବୁଲନ୍ତୁ।',
      te: 'జంక్షన్ వద్ద కుడి వైపునకు తిరగండి.',
      bn: 'জংশন থেকে ডান দিকে উইং বি-তে যান।',
    },
  },
  {
    from: 'OPD_B_CORRIDOR',
    to: 'ROOM_108',
    distanceMeters: 14,
    instructions: {
      en: 'Continue 14 meters. Orthopedics Clinic Room 108 is straight ahead.',
      hi: '14 मीटर सीधे चलें। ऑर्थोपेडिक्स क्लिनिक रूम 108 ठीक सामने है।',
      pa: '14 ਮੀਟਰ ਸਿੱਧਾ ਚੱਲੋ। ਰੂਮ 108 ਸਾਮ੍ਹਣੇ ਹੈ।',
      mr: '१४ मीटर सरळ जा. रूम १०८ समोर आहे.',
      or: '୧୪ ମିଟର ସିଧା ଯାଆନ୍ତୁ। ରୁମ୍ ୧୦୮ ସମ୍ମୁଖରେ ଅଛି।',
      te: '14 మీటర్లు ముందుకు వెళ్ళండి. రూమ్ 108 ఎదురుగా ఉంది.',
      bn: '১৪ মিটার সোজা যান। রুম ১০৮ সামনেই আছে।',
    },
  },
  {
    from: 'CENTRAL_HALL',
    to: 'ELEVATOR_GF',
    distanceMeters: 12,
    instructions: {
      en: 'Proceed to Central Elevators directly ahead to reach 1st or 2nd floor.',
      hi: 'प्रथम अथवा द्वितीय तल पर जाने के लिए सामने लिफ्ट और सीढ़ियों की ओर बढ़ें।',
      pa: 'ਪਹਿਲੀ ਮੰਜ਼ਿਲ ਲਈ ਸਾਹਮਣੇ ਲਿਫਟ ਵੱਲ ਜਾਓ।',
      mr: 'पहिल्या मजल्यावर जाण्यासाठी समोर लिफ्टकडे जा.',
      or: 'ପ୍ରଥମ ମହଲାକୁ ଯିବା ପାଇଁ ଲିଫ୍ଟ ଆଡକୁ ଯାଆନ୍ତୁ।',
      te: 'మొదటి అంతస్తుకు వెళ్ళడానికి లిఫ్ట్ వద్దకు వెళ్ళండి.',
      bn: 'প্রথম তলায় যাওয়ার জন্য লিফটের দিকে যান।',
    },
  },
  {
    from: 'ELEVATOR_GF',
    to: 'LAB_1ST_FLOOR',
    distanceMeters: 20,
    instructions: {
      en: 'Take Elevator to 1st Floor. Turn right; Diagnostic Laboratory Core is 20 meters ahead.',
      hi: 'लिफ्ट से पहली मंजिल पर जाएं। दाईं ओर मुड़ें; 20 मीटर आगे डायग्नोस्टिक लैब है।',
      pa: 'ਲਿਫਟ ਰਾਹੀਂ ਪਹਿਲੀ ਮੰਜ਼ਿਲ ਤੇ ਜਾਓ। ਸੱਜੇ ਮੁੜੋ, ਲੈਬ 20 ਮੀਟਰ ਅੱਗੇ ਹੈ।',
      mr: 'लिफ्टने पहिल्या मजल्यावर जा. उजवीकडे वळा, लॅब २० मीटर पुढे आहे.',
      or: 'ପ୍ରଥମ ମହଲାକୁ ଯାଇ ଡାହାଣକୁ ବୁଲନ୍ତୁ; ୨୦ ମିଟର ଆଗରେ ଡାଇଗ୍ନୋଷ୍ଟିକ୍ ଲ୍ୟାବ୍ ଅଛି।',
      te: 'లిఫ్ట్ ద్వారా 1వ అంతస్తుకు వెళ్ళి కుడివైపునకు తిరగండి; ల్యాబ్ 20 మీటర్ల దూరంలో ఉంది.',
      bn: 'লিফটে প্রথম তলায় যান। ডান দিকে ঘুরুন, ল্যাব ২০ মিটার দূরে।',
    },
  },
  {
    from: 'ELEVATOR_GF',
    to: 'CARDIO_1ST_FLOOR',
    distanceMeters: 24,
    instructions: {
      en: 'Take Elevator to 1st Floor. Proceed to Wing C; Cardiology Rooms 201-204 are straight ahead.',
      hi: 'लिफ्ट से पहली मंजिल पर जाएं। विंग सी में जाएं; कार्डियोलॉजी रूम 201 ठीक सामने है।',
      pa: 'ਲਿਫਟ ਨਾਲ ਪਹਿਲੀ ਮੰਜ਼ਿਲ ਤੇ ਜਾਓ। ਕਾਰਡੀਓਲੋਜੀ ਰੂਮ 201 ਸਿੱਧਾ ਅੱਗੇ ਹੈ।',
      mr: 'पहिल्या मजल्यावर विंग सी कडे जा. कार्डिओलॉजी रूम २०१ समोर आहे.',
      or: 'ପ୍ରଥମ ମହଲାରେ ୱିଙ୍ଗ୍ ସି ଆଡକୁ ଯାଆନ୍ତୁ; କାର୍ଡିଓଲୋଜି ରୁମ୍ ୨୦୧ ସମ୍ମୁଖରେ ଅଛି।',
      te: '1వ అంతస్తుకు వెళ్ళి కార్డియాలజీ రూమ్ 201 వైపు వెళ్ళండి.',
      bn: 'প্রথম তলায় উইং সি-তে যান; কার্ডিওলজি রুম ২০১ সোজা সামনে।',
    },
  },
  {
    from: 'CENTRAL_HALL',
    to: 'PHARMACY',
    distanceMeters: 14,
    instructions: {
      en: 'Head toward the West Exit Lobby; Central Pharmacy Counter is adjacent to the exit.',
      hi: 'निकास लॉबी की ओर जाएं; सेंट्रल फार्मेसी काउंटर निकास द्वार के निकट स्थित है।',
      pa: 'ਬਾਹਰ ਜਾਣ ਵਾਲੇ ਲਾਬੀ ਵੱਲ ਜਾਓ; ਫਾਰਮੇਸੀ ਕਾਊਂਟਰ ਕੋਲ ਹੈ।',
      mr: 'एक्झिट लॉबीकडे जा; सेंट्रल फार्मसी काउंटर समोर आहे.',
      or: 'ପ୍ରସ୍ଥାନ ଦ୍ୱାର ଆଡକୁ ଯାଆନ୍ତୁ; ସେଣ୍ଟ୍ରାଲ୍ ଫାର୍ମାସି ସେଠାରେ ଅଛି।',
      te: 'నిష్క్రమణ లాబీ వైపు వెళ్ళండి; ఫార్మసీ కౌంటర్ అక్కడే ఉంది.',
      bn: 'প্রস্থান লবির দিকে যান; সেন্ট্রাল ফার্মেসি সামনেই পাবেন।',
    },
  },
];

// Dijkstra shortest-path route computation
export function calculateDijkstraRoute(startId: string, endId: string) {
  const distances: Record<string, number> = {};
  const previous: Record<string, { nodeId: string; edge: HospitalEdge } | null> = {};
  const unvisited = new Set<string>();

  HOSPITAL_NODES.forEach((node) => {
    distances[node.id] = Infinity;
    previous[node.id] = null;
    unvisited.add(node.id);
  });

  distances[startId] = 0;

  // Build adjacency
  const adj: Record<string, { to: string; distance: number; edge: HospitalEdge }[]> = {};
  HOSPITAL_NODES.forEach((n) => (adj[n.id] = []));

  HOSPITAL_EDGES.forEach((e) => {
    if (adj[e.from]) adj[e.from].push({ to: e.to, distance: e.distanceMeters, edge: e });
    if (adj[e.to]) adj[e.to].push({ to: e.from, distance: e.distanceMeters, edge: e }); // bidirectional corridors
  });

  while (unvisited.size > 0) {
    let currNode: string | null = null;
    let minDistance = Infinity;

    unvisited.forEach((id) => {
      if (distances[id] < minDistance) {
        minDistance = distances[id];
        currNode = id;
      }
    });

    if (!currNode || distances[currNode] === Infinity || currNode === endId) {
      break;
    }

    unvisited.delete(currNode);

    adj[currNode].forEach((neighbor) => {
      if (unvisited.has(neighbor.to)) {
        const alt = distances[currNode!] + neighbor.distance;
        if (alt < distances[neighbor.to]) {
          distances[neighbor.to] = alt;
          previous[neighbor.to] = { nodeId: currNode!, edge: neighbor.edge };
        }
      }
    });
  }

  // Backtrack path
  const path: string[] = [];
  const steps: HospitalEdge[] = [];
  let curr = endId;

  while (curr) {
    path.unshift(curr);
    const prev = previous[curr];
    if (prev) {
      steps.unshift(prev.edge);
      curr = prev.nodeId;
    } else {
      break;
    }
  }

  return {
    path,
    steps,
    totalDistanceMeters: distances[endId] === Infinity ? 0 : distances[endId],
  };
}

interface IndoorNavigationModalProps {
  isOpen: boolean;
  onClose: () => void;
  destinationName: string;
  destinationRoom: string;
  floor: string;
  language: SupportedLanguage;
}

export const IndoorNavigationModal: React.FC<IndoorNavigationModalProps> = ({
  isOpen,
  onClose,
  destinationName,
  destinationRoom,
  floor,
  language,
}) => {
  const [startNodeId, setStartNodeId] = useState('REC');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Target destination mapping
  let targetNodeId = 'ROOM_101';
  if (destinationRoom.includes('102')) targetNodeId = 'ROOM_102';
  else if (destinationRoom.includes('108') || destinationRoom.includes('109')) targetNodeId = 'ROOM_108';
  else if (destinationName.includes('Lab') || destinationRoom.includes('LAB')) targetNodeId = 'LAB_1ST_FLOOR';
  else if (destinationName.includes('Cardio') || destinationRoom.includes('201')) targetNodeId = 'CARDIO_1ST_FLOOR';
  else if (destinationName.includes('Pharm')) targetNodeId = 'PHARMACY';

  const route = calculateDijkstraRoute(startNodeId, targetNodeId);

  const playVoiceDirections = () => {
    if (isPlayingAudio) {
      speechAssistant.stop();
      setIsPlayingAudio(false);
      return;
    }

    const narration = route.steps
      .map((s, idx) => `Step ${idx + 1}: ${s.instructions[language] || s.instructions.en}`)
      .join('. ');

    const fullScript = `${
      language === 'hi'
        ? `नेविगेशन सहायता: ${destinationName} पहुंचने के लिए कुल दूरी ${route.totalDistanceMeters} मीटर है। `
        : `Navigation assistance: Total distance to ${destinationName} is ${route.totalDistanceMeters} meters. `
    }${narration}. ${language === 'hi' ? 'आप अपने गंतव्य पर पहुंच गए हैं।' : 'You have arrived at your destination.'}`;

    setIsPlayingAudio(true);
    speechAssistant.speak(
      fullScript,
      language,
      0.9,
      () => setIsPlayingAudio(false),
      () => setIsPlayingAudio(false)
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-clinical-teal">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                <span>Interactive Hospital Map & Route</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                  Dijkstra Shortest Path
                </span>
              </h3>
              <p className="text-xs text-clinical-secondary">
                To: <span className="font-bold text-slate-800">{destinationName}</span> ({destinationRoom}, {floor})
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              speechAssistant.stop();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
          >
            ×
          </button>
        </div>

        {/* Start Location Selector & Voice Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-600">Start Point:</span>
            <select
              value={startNodeId}
              onChange={(e) => setStartNodeId(e.target.value)}
              className="p-1.5 rounded-lg border border-slate-300 bg-white font-medium"
            >
              <option value="REC">Main Reception & Entrance</option>
              <option value="CENTRAL_HALL">Central Lobby Junction</option>
              <option value="ELEVATOR_GF">Central Elevators</option>
              <option value="ROOM_101">Room 101 (OPD Wing A)</option>
            </select>
          </div>

          <button
            onClick={playVoiceDirections}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
              isPlayingAudio ? 'bg-amber-500 text-white animate-pulse' : 'bg-clinical-teal text-white hover:bg-teal-700'
            }`}
          >
            {isPlayingAudio ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{isPlayingAudio ? 'Stop Voice Directions' : 'Speak Turn-by-Turn Route'}</span>
          </button>
        </div>

        {/* 2D Topological SVG Map View */}
        <div className="p-3 bg-slate-900 rounded-2xl border border-slate-700 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-300 font-mono mb-2 px-1">
            <span>FlowCare Indoor Coordinate Graph</span>
            <span>Total Walking Distance: {route.totalDistanceMeters}m (~{Math.round(route.totalDistanceMeters / 1.2)}s walk)</span>
          </div>

          <svg viewBox="0 0 600 380" className="w-full h-56 bg-slate-950 rounded-xl">
            {/* Corridors / Edges */}
            {HOSPITAL_EDGES.map((edge, idx) => {
              const fromNode = HOSPITAL_NODES.find((n) => n.id === edge.from);
              const toNode = HOSPITAL_NODES.find((n) => n.id === edge.to);
              if (!fromNode || !toNode) return null;
              const isPath = route.steps.some(
                (s) => (s.from === edge.from && s.to === edge.to) || (s.from === edge.to && s.to === edge.from)
              );
              return (
                <line
                  key={idx}
                  x1={fromNode.x}
                  y1={fromNode.y}
                  x2={toNode.x}
                  y2={toNode.y}
                  stroke={isPath ? '#0D9488' : '#334155'}
                  strokeWidth={isPath ? 4 : 2}
                  strokeDasharray={isPath ? '6 3' : 'none'}
                />
              );
            })}

            {/* Nodes */}
            {HOSPITAL_NODES.map((node) => {
              const isStart = node.id === startNodeId;
              const isEnd = node.id === targetNodeId;
              const isInPath = route.path.includes(node.id);

              return (
                <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                  <circle
                    r={isStart || isEnd ? 12 : isInPath ? 8 : 6}
                    fill={isStart ? '#3B82F6' : isEnd ? '#10B981' : isInPath ? '#0D9488' : '#475569'}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                  {(isStart || isEnd) && (
                    <circle
                      r={18}
                      fill="none"
                      stroke={isStart ? '#3B82F6' : '#10B981'}
                      strokeWidth={2}
                      className="animate-ping origin-center"
                      opacity={0.6}
                    />
                  )}
                  <text
                    y={-14}
                    textAnchor="middle"
                    fill={isStart || isEnd ? '#FFFFFF' : '#94A3B8'}
                    fontSize={10}
                    fontWeight={isStart || isEnd ? 'bold' : 'normal'}
                  >
                    {node.name.split(' ')[0]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Step-by-Step Directions */}
        <div className="space-y-2">
          <span className="text-xs font-bold text-clinical-navy uppercase tracking-wider block">
            Step-by-Step Route Directions
          </span>
          <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
            {route.steps.map((step, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-start gap-3"
              >
                <span className="w-5 h-5 rounded-full bg-clinical-teal text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <div className="flex-1">
                  <span className="font-semibold text-clinical-navy block">
                    {step.instructions[language] || step.instructions.en}
                  </span>
                  <span className="text-[10px] text-slate-500">Segment Distance: {step.distanceMeters} meters</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Close Button */}
        <button
          onClick={() => {
            speechAssistant.stop();
            onClose();
          }}
          className="w-full py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition-colors"
        >
          Close Navigation View
        </button>
      </div>
    </div>
  );
};
