// Candidate list is managed dynamically by the Administrator (zero hardcoded candidates).
const candidateDataMultilingual = { en: [], te: [], hi: [], ta: [] };

// Dictionary with VVPAT completely removed
const dict = {
  en: {
    gov: "Government of India | भारत सरकार",
    langLabel: "Language / भाषा:",
    brandHi: "BLOCKCHAIN BASED DIGITAL VOTING SYSTEM",
    brandEn: "ELECTION COMMISSION OF INDIA",
    brandSub: "National Portal for Blockchain Based Digital Voting System",
    navHome: "Home",
    navDashboard: "Voter Dashboard",
    navDates: "Important Dates",
    navCandidates: "Candidate List",
    navHow: "How It Works",
    navTerminal: "EVM Voting Terminal",
    navRegister: "Register",
    navAdmin: "Admin Portal",
    navLogin: "Voter Login",
    navLogout: "Logout",
    heroHead: "Blockchain Based Digital Voting System",
    heroSub: "Empowering democratic integrity through cryptographic consensus, zero-tamper ledgers, and voter-verifiable digital confirmations.",
    btnHeroVote: "Verify & Cast Vote Now",
    btnHeroRegister: "Register as Voter",
    btnHeroCandidates: "Candidate Nominations",
    btnHeroSchedule: "View Election Schedule",
    homePillarsTitle: "Key Pillars of Electoral Integrity",
    pillar1Title: "Cryptographic Whitelisting",
    pillar1Desc: "Separates personal identity from public ledger addresses to guarantee secrecy while verifying authentic eligibility.",
    pillar2Title: "Digital Receipt & Audit Trail",
    pillar2Desc: "Displays a 7-second digital confirmation showing candidate selection along with the immutable blockchain transaction hash.",
    pillar3Title: "Zero Double-Voting Guard",
    pillar3Desc: "Smart contract consensus automatically rejects any duplicate ballot attempt from a registered address.",
    dashHeading: "Welcome to Your Voter Dashboard",
    dashSub: "Your identity is verified and whitelisted on the smart contract. Review your elector status and proceed to the EVM terminal to cast your ballot.",
    btnDashTerminal: "Open EVM Voting Terminal",
    btnDashCandidates: "View Candidates",
    btnDashDates: "Election Schedule",
    dashSectionTitle: "Elector Account & Smart Contract Status",
    dashCard1Title: "Elector Profile",
    dashCard2Title: "Blockchain Whitelist",
    dashCard3Title: "Ballot & Audit Status",
    dashPendingText: "Pending — Ready to Vote",
    dashCastText: "Ballot Cast & Sealed",
    datesSectionTitle: "General Parliamentary Election Important Dates 2026",
    datesSectionSub: "Official notifications, scrutiny windows, polling hours, and on-chain vote tabulation dates.",
    thPhase: "Electoral Phase",
    thGazette: "Gazette Notification",
    thLastDate: "Last Date for Nominations",
    thScrutiny: "Scrutiny & Withdrawal",
    thPollDate: "Polling Date & Hours",
    thCountDate: "Vote Counting",
    phase1: "Phase I", phase2: "Phase II", phase3: "Phase III", phase4: "Phase IV",
    candSectionTitle: "Constituency & City-Wise Contesting Candidates",
    candSectionSub: "Filter by city/constituency to view candidate affidavits, nominated party names, and electoral symbols.",
    filterLabel: "Select Parliamentary Constituency / City:",
    optAll: "All Constituencies",
    optHyd: "Hyderabad (Telangana)",
    optDel: "New Delhi (NCT of Delhi)",
    optMum: "Mumbai South (Maharashtra)",
    optBlr: "Bengaluru Central (Karnataka)",
    lblConstituency: "Constituency:",
    lblEducation: "Education:",
    lblAffidavit: "Affidavit:",
    lblCertified: "Certified by Returning Officer",
    howSectionTitle: "How Blockchain Based Digital Voting System Works",
    howSectionSub: "Four simple stages guaranteeing verified eligibility, anonymous ballot submission, and immutable ledger recording.",
    step1Title: "Voter Identity Verification",
    step1Desc: "The elector verifies their National EPIC ID and authenticates with an Aadhaar-linked OTP.",
    step2Title: "Blockchain Whitelisting",
    step2Desc: "The smart contract issues eligibility to the voter's public address without storing personal credentials.",
    step3Title: "EVM Digital Ballot & Confirmation",
    step3Desc: "Voter presses the blue button; the digital confirmation window presents a 7-second audit slip with candidate and transaction hash.",
    step4Title: "Block Consensus",
    step4Desc: "The smart contract increments candidate vote count and permanently marks the voter address as completed.",
    loginTitle: "Elector Identification Portal",
    loginSub: "Authenticate EPIC ID to unlock the EVM Terminal.",
    lblEpic: "Enter National Voter ID (EPIC Number)",
    lblAadhaar: "Registered Mobile / Aadhaar Last 4 Digits",
    btnSendOtp: "Send 6-Digit OTP",
    lblOtp: "Enter SMS OTP (For Demo: 123456)",
    btnVerifyOtp: "Verify & Launch EVM Terminal",
    loginNoAccount: "New voter?",
    loginGoRegister: "Register here",
    regTitle: "New Elector Registration Portal",
    regSub: "Register your EPIC ID to receive an anonymous blockchain voting address.",
    lblRegName: "Full Name (As per Electoral Roll)",
    lblRegEpic: "National Voter ID (EPIC Number)",
    lblRegAadhaar: "Registered Mobile / Aadhaar Last 4 Digits",
    lblRegConstituency: "Parliamentary Constituency / City",
    btnRegisterSubmit: "Register & Whitelist Voter",
    regSuccessHeading: "Registration & Whitelisting Confirmed",
    regSuccessEpicLbl: "EPIC ID:",
    regSuccessAddrLbl: "Blockchain Address:",
    btnProceedLogin: "Proceed to Voter Login",
    regHaveAccount: "Already registered?",
    regGoLogin: "Login here",
    termActiveTitle: "POLLING TERMINAL ACTIVE",
    termActiveSub: "Elector Whitelist Confirmed on Smart Contract. You are authorized to cast 1 ballot.",
    termEligibleBadge: "ELIGIBLE",
    buHeader: "BALLOT UNIT (BU-01)",
    readyText: "READY",
    btnVote: "VOTE",
    receiptHeader: "DIGITAL RECEIPT UNIT (DRU-09)",
    receiptSec: "7-SEC WINDOW",
    receiptAuditWin: "DIGITAL AUDIT RECEIPT WINDOW",
    slipGovHeader: "ELECTION COMMISSION OF INDIA<br/><span style='font-size: 0.65rem;'>DIGITAL AUDIT RECEIPT</span>",
    slipLblSl: "SL NO:",
    slipLblCand: "CANDIDATE:",
    slipLblSym: "SYMBOL:",
    slipLblTx: "BLOCKCHAIN TX:",
    receiptCountdownText: "Verification Time:",
    receiptNote: "🔒 <strong>Audit Record:</strong> This digital receipt confirms your vote. Once the 7-second timer expires, the ballot is permanently recorded on the blockchain ledger.",
    footerMain: "© 2026 Blockchain Based Digital Voting System | Election Commission of India",
    footerSub: "Final Year Major Project Demonstration • Cryptographic Security & Tamper-Resistant Architecture"
  },
  te: {
    gov: "భారత ప్రభుత్వం | Government of India",
    langLabel: "భాష / Language:",
    brandHi: "బ్లాక్‌చెయిన్ ఆధారిత డిజిటల్ ఓటింగ్ విధానం",
    brandEn: "ELECTION COMMISSION OF INDIA",
    brandSub: "బ్లాక్‌చెయిన్ ఆధారిత డిజిటల్ ఓటింగ్ విధానం జాతీయ పోర్టల్",
    navHome: "హోమ్",
    navDashboard: "ఓటరు డ్యాష్‌బోర్డ్",
    navDates: "ముఖ్యమైన తేదీలు",
    navCandidates: "అభ్యర్థుల జాబితా",
    navHow: "ఇది ఎలా పనిచేస్తుంది",
    navTerminal: "ఈవీఎం ఓటింగ్ టెర్మినల్",
    navRegister: "నమోదు",
    navAdmin: "అడ్మిన్ పోర్టల్",
    navLogin: "ఓటరు లాగిన్",
    navLogout: "లాగౌట్",
    heroHead: "బ్లాక్‌చెయిన్ ఆధారిత డిజిటల్ ఓటింగ్ విధానం",
    heroSub: "ఈవీఎం బ్లాక్‌చెయిన్ సాంకేతికత ద్వారా సురక్షితమైన, పారదర్శకమైన మరియు ధృవీకరించదగిన డిజిటల్ ప్రజాస్వామ్య వ్యవస్థ.",
    btnHeroVote: "ధృవీకరించి ఓటు వేయండి",
    btnHeroRegister: "ఓటరుగా నమోదు చేసుకోండి",
    btnHeroCandidates: "అభ్యర్థుల నామినేషన్లు",
    btnHeroSchedule: "ఎన్నికల షెడ్యూల్ చూడండి",
    homePillarsTitle: "ఎన్నికల సమగ్రత యొక్క ముఖ్య స్తంభాలు",
    pillar1Title: "క్రిప్టోగ్రాఫిక్ వైట్‌లిస్టింగ్",
    pillar1Desc: "ఓటరు గుర్తింపును పబ్లిక్ చిరునామా నుండి వేరుచేసి, ఓటరు గోప్యతను కాపాడుతూ అర్హతను ధృవీకరిస్తుంది.",
    pillar2Title: "డిజిటల్ రసీదు & ఆడిట్ రికార్డు",
    pillar2Desc: "ఓటు వేసిన తర్వాత 7 సెకన్ల పాటు అభ్యర్థి వివరాలు మరియు బ్లాక్‌చెయిన్ లావాదేవీ హ్యాష్‌తో కూడిన రసీదు కనిపిస్తుంది.",
    pillar3Title: "డబుల్ ఓటింగ్ నిరోధం",
    pillar3Desc: "ఒకసారి ఓటు వేసిన చిరునామా నుండి వచ్చే రెండవ లావాదేవీని స్మార్ట్ కాంట్రాక్ట్ ప్రోటోకాల్ వెంటనే తిరస్కరిస్తుంది.",
    dashHeading: "మీ ఓటరు డ్యాష్‌బోర్డ్‌కు స్వాగతం",
    dashSub: "మీ గుర్తింపు స్మార్ట్ కాంట్రాక్ట్‌లో ధృవీకరించబడింది. మీ వివరాలను పరిశీలించి ఓటు వేయడానికి ఈవీఎం టెర్మినల్‌కు వెళ్లండి.",
    btnDashTerminal: "ఈవీఎం ఓటింగ్ టెర్మినల్ తెరవండి",
    btnDashCandidates: "అభ్యర్థులను చూడండి",
    btnDashDates: "ఎన్నికల షెడ్యూల్",
    dashSectionTitle: "ఓటరు ఖాతా & స్మార్ట్ కాంట్రాక్ట్ స్థితి",
    dashCard1Title: "ఓటరు ప్రొఫైల్",
    dashCard2Title: "బ్లాక్‌చెయిన్ వైట్‌లిస్ట్",
    dashCard3Title: "బ్యాలెట్ & ఆడిట్ స్థితి",
    dashPendingText: "పెండింగ్ — ఓటు వేయడానికి సిద్ధం",
    dashCastText: "ఓటు నమోదు చేయబడింది",
    datesSectionTitle: "సార్వత్రిక ఎన్నికల ముఖ్యమైన తేదీలు 2026",
    datesSectionSub: "గెజిట్ నోటిఫికేషన్లు, నామినేషన్ల పరిశీలన, పోలింగ్ సమయాలు మరియు ఫలితాల తేదీల వివరాలు.",
    thPhase: "ఎన్నికల దశ",
    thGazette: "గెజిట్ నోటిఫికేషన్",
    thLastDate: "నామినేషన్లకు చివరి తేదీ",
    thScrutiny: "పరిశీలన & ఉపసంహరణ",
    thPollDate: "పోలింగ్ తేదీ & సమయం",
    thCountDate: "ఫలితాల లెక్కింపు",
    phase1: "దశ I", phase2: "దశ II", phase3: "దశ III", phase4: "దశ IV",
    candSectionTitle: "నియోజకవర్గ & నగరాల వారీగా పోటీ చేసే అభ్యర్థులు",
    candSectionSub: "అభ్యర్థుల ప్రమాణపత్రాలు, పార్టీ పేర్లు మరియు ఎన్నికల చిహ్నాలను వీక్షించడానికి నియోజకవర్గం వారీగా ఫిల్టర్ చేయండి.",
    filterLabel: "పార్లమెంటరీ నియోజకవర్గం / నగరాన్ని ఎంచుకోండి:",
    optAll: "అన్ని నియోజకవర్గాలు",
    optHyd: "హైదరాబాద్ (తెలంగాణ)",
    optDel: "న్యూఢిల్లీ (ఢిల్లీ)",
    optMum: "ముంబై సౌత్ (మహారాష్ట్ర)",
    optBlr: "బెంగళూరు సెంట్రల్ (కర్ణాటక)",
    lblConstituency: "నియోజకవర్గం:",
    lblEducation: "విద్యార్హత:",
    lblAffidavit: "ప్రమాణపత్రం:",
    lblCertified: "రిటర్నింగ్ అధికారిచే ధృవీకరించబడింది",
    howSectionTitle: "బ్లాక్‌చెయిన్ ఆధారిత డిజిటల్ ఓటింగ్ విధానం ఎలా పనిచేస్తుంది",
    howSectionSub: "పూర్తి ఓటరు ధృవీకరణ, అనామక ఓటు సమర్పణ మరియు మార్పుచేయలేని శాశ్వత రికార్డింగ్ విధానం.",
    step1Title: "ఓటరు గుర్తింపు ధృవీకరణ",
    step1Desc: "ఓటరు తన జాతీయ EPIC గుర్తింపు కార్డుతో లాగిన్ అయ్యి, ఆధార్ అనుసంధాన OTP ద్వారా అర్హతను నిర్ధారిస్తారు.",
    step2Title: "బ్లాక్‌చెయిన్ వైట్‌లిస్టింగ్",
    step2Desc: "స్మార్ట్ కాంట్రాక్ట్‌లో ఓటరు వాలెట్ చిరునామాకు మాత్రమే అనుమతి లభిస్తుంది; వ్యక్తిగత వివరాలు బ్లాక్‌చెయిన్‌లో నమోదు కావు.",
    step3Title: "ఈవీఎం డిజిటల్ బ్యాలెట్ & రసీదు",
    step3Desc: "ఈవీఎం పై నీలి బటన్ నొక్కగానే ఎంపిక చేసిన అభ్యర్థి వివరాలు మరియు లావాదేవీ హ్యాష్‌తో కూడిన రసీదు 7 సెకన్ల పాటు కనిపిస్తుంది.",
    step4Title: "శాశ్వత ఏకాభిప్రాయం",
    step4Desc: "స్మార్ట్ కాంట్రాక్ట్ అభ్యర్థి ఓట్ల సంఖ్యను పెంచి, ఓటరు చిరునామాను ఇప్పటికే ఓటు వేసినట్లుగా బ్లాక్‌లో సీలు చేస్తుంది.",
    loginTitle: "ఓటరు గుర్తింపు పోర్టల్",
    loginSub: "ఈవీఎం టెర్మినల్ తెరవడానికి EPIC ఐడీని నమోదు చేయండి.",
    lblEpic: "జాతీయ ఓటరు ఐడీ (EPIC నంబర్) నమోదు చేయండి",
    lblAadhaar: "రిజిస్టర్డ్ మొబైల్ / ఆధార్ చివరి 4 అంకెలు",
    btnSendOtp: "6-అంకెల OTP పంపండి",
    lblOtp: "SMS OTP నమోదు చేయండి (పరీక్షకు: 123456)",
    btnVerifyOtp: "ధృవీకరించి ఈవీఎం తెరవండి",
    loginNoAccount: "కొత్త ఓటరా?",
    loginGoRegister: "ఇక్కడ నమోదు చేయండి",
    regTitle: "కొత్త ఓటరు నమోదు పోర్టల్",
    regSub: "అనామక బ్లాక్‌చెయిన్ ఓటింగ్ చిరునామాను పొందడానికి మీ EPIC ఐడీని నమోదు చేయండి.",
    lblRegName: "పూర్తి పేరు (ఓటరు జాబితా ప్రకారం)",
    lblRegEpic: "జాతీయ ఓటరు ఐడీ (EPIC నంబర్)",
    lblRegAadhaar: "రిజిస్టర్డ్ మొబైల్ / ఆధార్ చివరి 4 అంకెలు",
    lblRegConstituency: "పార్లమెంటరీ నియోజకవర్గం / నగరం",
    btnRegisterSubmit: "నమోదు చేసి వైట్‌లిస్ట్ చేయండి",
    regSuccessHeading: "నమోదు & వైట్‌లిస్టింగ్ నిర్ధారించబడింది",
    regSuccessEpicLbl: "EPIC ఐడీ:",
    regSuccessAddrLbl: "బ్లాక్‌చెయిన్ చిరునామా:",
    btnProceedLogin: "ఓటరు లాగిన్‌కు వెళ్లండి",
    regHaveAccount: "ఇప్పటికే నమోదు చేసుకున్నారా?",
    regGoLogin: "ఇక్కడ లాగిన్ అవ్వండి",
    termActiveTitle: "పోలింగ్ టెర్మినల్ సక్రియంగా ఉంది",
    termActiveSub: "స్మార్ట్ కాంట్రాక్ట్‌లో మీ ఓటరు అనుమతి ధృవీకరించబడింది. మీరు 1 ఓటు వేయడానికి అర్హులు.",
    termEligibleBadge: "అర్హత ఉంది",
    buHeader: "బ్యాలెట్ యూనిట్ (BU-01)",
    readyText: "సిద్ధం",
    btnVote: "ఓటు",
    receiptHeader: "డిజిటల్ రసీదు యూనిట్ (DRU-09)",
    receiptSec: "7-సెకన్ల విండో",
    receiptAuditWin: "డిజిటల్ ఆడిట్ రసీదు విండో",
    slipGovHeader: "భారత ఎన్నికల సంఘం<br/><span style='font-size: 0.65rem;'>డిజిటల్ ఆడిట్ రసీదు</span>",
    slipLblSl: "క్రమ సంఖ్య:",
    slipLblCand: "అభ్యర్థి:",
    slipLblSym: "గుర్తు:",
    slipLblTx: "బ్లాక్‌చెయిన్ లావాదేవీ:",
    receiptCountdownText: "పరిశీలన సమయం:",
    receiptNote: "🔒 <strong>ఆడిట్ రికార్డు:</strong> ఈ డిజిటల్ రసీదు మీ ఓటును ధృవీకరిస్తుంది. 7 సెకన్ల సమయం ముగిసిన తర్వాత, మీ ఓటు బ్లాక్‌చెయిన్‌లో శాశ్వతంగా నిక్షిప్తమవుతుంది.",
    footerMain: "© 2026 బ్లాక్‌చెయిన్ ఆధారిత డిజిటల్ ఓటింగ్ విధానం | భారత ఎన్నికల సంఘం",
    footerSub: "తుది సంవత్సర ప్రధాన ప్రాజెక్ట్ ప్రదర్శన • క్రిప్టోగ్రాఫిక్ భద్రత & మార్పుచేయలేని నిర్మాణం"
  },
  hi: {
    gov: "भारत सरकार | Government of India",
    langLabel: "भाषा / Language:",
    brandHi: "ब्लॉकचेन आधारित डिजिटल वोटिंग सिस्टम",
    brandEn: "ELECTION COMMISSION OF INDIA",
    brandSub: "ब्लॉकचेन आधारित डिजिटल वोटिंग सिस्टम राष्ट्रीय पोर्टल",
    navHome: "मुख्य पृष्ठ",
    navDashboard: "मतदाता डैशबोर्ड",
    navDates: "महत्वपूर्ण तिथियां",
    navCandidates: "उम्मीदवार सूची",
    navHow: "यह कैसे कार्य करता है",
    navTerminal: "ईवीएम मतदान टर्मिनल",
    navRegister: "पंजीकरण",
    navAdmin: "एडमिन पोर्टल",
    navLogin: "मतदाता लॉगिन",
    navLogout: "लॉग आउट",
    heroHead: "ब्लॉकचेन आधारित डिजिटल वोटिंग सिस्टम",
    heroSub: "ईवीएम ब्लॉकचेन तकनीक के माध्यम से सुरक्षित, पारदर्शी और सत्यापित डिजिटल मतदान प्रणाली।",
    btnHeroVote: "सत्यापित करें और वोट दें",
    btnHeroRegister: "मतदाता के रूप में पंजीकरण करें",
    btnHeroCandidates: "उम्मीदवार नामांकन",
    btnHeroSchedule: "चुनाव कार्यक्रम देखें",
    homePillarsTitle: "चुनावी निष्पक्षता के मुख्य स्तंभ",
    pillar1Title: "क्रिप्टोग्राफ़िक श्वेतसूचीकरण",
    pillar1Desc: "मतदाता पहचान को सार्वजनिक पते से अलग रखता है ताकि गोपनीयता की रक्षा हो सके।",
    pillar2Title: "डिजिटल रसीद एवं ऑडिट ट्रेल",
    pillar2Desc: "वोट डालने के बाद 7 सेकंड तक उम्मीदवार और ब्लॉकचेन ट्रांजेक्शन हैश वाली रसीद दिखती है।",
    pillar3Title: "दोहरे मतदान पर रोक",
    pillar3Desc: "एक बार वोट डालने के बाद उसी पते से दोबारा वोट डालने का प्रयास तुरंत खारिज हो जाता है।",
    dashHeading: "आपके मतदाता डैशबोर्ड में स्वागत है",
    dashSub: "आपकी पहचान सत्यापित और स्मार्ट अनुबंध पर श्वेतसूचीबद्ध है। अपनी पात्रता देखें और मतदान के लिए ईवीएम टर्मिनल खोलें।",
    btnDashTerminal: "ईवीएम मतदान टर्मिनल खोलें",
    btnDashCandidates: "उम्मीदवार देखें",
    btnDashDates: "चुनाव कार्यक्रम",
    dashSectionTitle: "मतदाता खाता एवं स्मार्ट अनुबंध स्थिति",
    dashCard1Title: "मतदाता प्रोफ़ाइल",
    dashCard2Title: "ब्लॉकचेन श्वेतसूची",
    dashCard3Title: "मतपत्र एवं ऑडिट स्थिति",
    dashPendingText: "लंबित — मतदान के लिए तैयार",
    dashCastText: "मतदान दर्ज एवं सील हो गया",
    datesSectionTitle: "संसदीय आम चुनाव 2026 की महत्वपूर्ण तिथियां",
    datesSectionSub: "आधिकारिक अधिसूचना, नामांकन जांच, मतदान समय और परिणाम गणना का विवरण।",
    thPhase: "चुनाव चरण",
    thGazette: "राजपत्र अधिसूचना",
    thLastDate: "नामांकन की अंतिम तिथि",
    thScrutiny: "जांच एवं नाम वापसी",
    thPollDate: "मतदान की तिथि एवं समय",
    thCountDate: "मतगणना",
    phase1: "चरण I", phase2: "चरण II", phase3: "चरण III", phase4: "चरण IV",
    candSectionTitle: "निर्वाचन क्षेत्र एवं शहरवार चुनाव लड़ने वाले उम्मीदवार",
    candSectionSub: "उम्मीदवारों के हलफनामे, पार्टी का नाम और चुनाव चिन्ह देखने के लिए शहर चुनें।",
    filterLabel: "संसदीय निर्वाचन क्षेत्र / शहर चुनें:",
    optAll: "सभी निर्वाचन क्षेत्र",
    optHyd: "हैदराबाद (तेलंगाना)",
    optDel: "नई दिल्ली (दिल्ली)",
    optMum: "मुंबई दक्षिण (महाराष्ट्र)",
    optBlr: "बेंगलुरु सेंट्रल (कर्नाटक)",
    lblConstituency: "निर्वाचन क्षेत्र:",
    lblEducation: "शिक्षा:",
    lblAffidavit: "हलफनामा:",
    lblCertified: "निर्वाचन अधिकारी द्वारा प्रमाणित",
    howSectionTitle: "ब्लॉकचेन आधारित डिजिटल वोटिंग सिस्टम कैसे काम करता है",
    howSectionSub: "मतदाता सत्यापन, गोपनीय मतदान और अपरिवर्तनीय ब्लॉकचेन रिकॉर्डिंग की सरल प्रक्रिया।",
    step1Title: "मतदाता पहचान सत्यापन",
    step1Desc: "मतदाता अपने राष्ट्रीय ईपीआईसी कार्ड और आधार-लिंक्ड ओटीपी से पात्रता सत्यापित करते हैं।",
    step2Title: "ब्लॉकचेन श्वेतसूची",
    step2Desc: "स्मार्ट अनुबंध में केवल अधिकृत वॉलेट पते को वोट की अनुमति मिलती है।",
    step3Title: "ईवीएम डिजिटल मतपत्र और पुष्टि",
    step3Desc: "नीला बटन दबाने पर 7 सेकंड के लिए डिजिटल पुष्टि पर्ची प्रदर्शित होती है।",
    step4Title: "अपरिवर्तनीय सील",
    step4Desc: "स्मार्ट अनुबंध में वोट हमेशा के लिए ब्लॉकचेन लेज़र पर दर्ज हो जाता है।",
    loginTitle: "मतदाता पहचान पोर्टल",
    loginSub: "ईवीएम टर्मिनल खोलने के लिए ईपीआईसी नंबर दर्ज करें।",
    lblEpic: "राष्ट्रीय मतदाता पहचान पत्र (EPIC) नंबर दर्ज करें",
    lblAadhaar: "पंजीकृत मोबाइल / आधार के अंतिम 4 अंक",
    btnSendOtp: "6-अंकों का ओटीपी भेजें",
    lblOtp: "एसएमएस ओटीपी दर्ज करें (परीक्षण के लिए: 123456)",
    btnVerifyOtp: "सत्यापित करें और ईवीएम खोलें",
    loginNoAccount: "नए मतदाता?",
    loginGoRegister: "यहाँ पंजीकरण करें",
    regTitle: "नया मतदाता पंजीकरण पोर्टल",
    regSub: "गुमनाम ब्लॉकचेन मतदान पता प्राप्त करने के लिए अपना ईपीआईसी नंबर पंजीकृत करें।",
    lblRegName: "पूरा नाम (मतदाता सूची के अनुसार)",
    lblRegEpic: "राष्ट्रीय मतदाता पहचान पत्र (EPIC) नंबर",
    lblRegAadhaar: "पंजीकृत मोबाइल / आधार के अंतिम 4 अंक",
    lblRegConstituency: "संसदीय निर्वाचन क्षेत्र / शहर",
    btnRegisterSubmit: "पंजीकरण और श्वेतसूची करें",
    regSuccessHeading: "पंजीकरण और श्वेतसूचीकरण की पुष्टि हुई",
    regSuccessEpicLbl: "EPIC आईडी:",
    regSuccessAddrLbl: "ब्लॉकचेन पता:",
    btnProceedLogin: "मतदाता लॉगिन पर जाएं",
    regHaveAccount: "पहले से पंजीकृत हैं?",
    regGoLogin: "यहाँ लॉगिन करें",
    termActiveTitle: "मतदान टर्मिनल सक्रिय है",
    termActiveSub: "स्मार्ट अनुबंध पर मतदाता पात्रता सत्यापित। आप 1 वोट डालने के पात्र हैं।",
    termEligibleBadge: "पात्र",
    buHeader: "बैलेट यूनिट (BU-01)",
    readyText: "तैयार",
    btnVote: "वोट",
    receiptHeader: "डिजिटल रसीद यूनिट (DRU-09)",
    receiptSec: "7-सेकंड विंडो",
    receiptAuditWin: "डिजिटल ऑडिट रसीद विंडो",
    slipGovHeader: "भारत निर्वाचन आयोग<br/><span style='font-size: 0.65rem;'>डिजिटल ऑडिट रसीद</span>",
    slipLblSl: "क्रम संख्या:",
    slipLblCand: "उम्मीदवार:",
    slipLblSym: "प्रतीक:",
    slipLblTx: "ब्लॉकचेन ट्रांजेक्शन:",
    receiptCountdownText: "सत्यापन समय:",
    receiptNote: "🔒 <strong>ऑडिट रिकॉर्ड:</strong> यह डिजिटल रसीद आपके वोट की पुष्टि करती है। 7 सेकंड बाद वोट ब्लॉकचेन में दर्ज हो जाता है।",
    footerMain: "© 2026 ब्लॉकचेन आधारित डिजिटल वोटिंग सिस्टम | भारत निर्वाचन आयोग",
    footerSub: "अंतिम वर्ष प्रमुख परियोजना प्रदर्शन • क्रिप्टोग्राफिक सुरक्षा और छेड़छाड़-रहित वास्तुकला"
  },
  ta: {
    gov: "இந்திய அரசு | Government of India",
    langLabel: "மொழி / Language:",
    brandHi: "பிளாக்செயின் அடிப்படையிலான டிஜிட்டல் வாக்குப்பதிவு முறை",
    brandEn: "ELECTION COMMISSION OF INDIA",
    brandSub: "பிளாக்செயின் அடிப்படையிலான டிஜிட்டல் வாக்குப்பதிவு முறை தேசிய தளம்",
    navHome: "முகப்பு",
    navDashboard: "வாக்காளர் முகப்பு",
    navDates: "முக்கிய தேதிகள்",
    navCandidates: "வேட்பாளர் பட்டியல்",
    navHow: "இது எவ்வாறு இயங்குகிறது",
    navTerminal: "ஈவிஎம் வாக்குப்பதிவு மையம்",
    navRegister: "பதிவு",
    navAdmin: "நிர்வாக போர்டல்",
    navLogin: "வாக்காளர் உள்நுழைவு",
    navLogout: "வெளியேறு",
    heroHead: "பிளாக்செயின் அடிப்படையிலான டிஜிட்டல் வாக்குப்பதிவு முறை",
    heroSub: "பாதுகாப்பான மற்றும் வெளிப்படையான முறையில் பிளாக்செயின் தொழில்நுட்பத்தில் ஜனநாயக வாக்குப்பதிவு.",
    btnHeroVote: "சரிபார்த்து வாக்களிக்கவும்",
    btnHeroRegister: "வாக்காளராக பதிவு செய்யவும்",
    btnHeroCandidates: "வேட்பாளர் விவரங்கள்",
    btnHeroSchedule: "தேர்தல் அட்டவணை",
    homePillarsTitle: "தேர்தல் நேர்மையின் முக்கிய தூண்கள்",
    pillar1Title: "கிரிப்டோகிராஃபிக் அனுமதி",
    pillar1Desc: "வாக்காளரின் தனிப்பட்ட அடையாளத்தை பிளாக்செயின் முகவரியிலிருந்து பாதுகாப்பாக பிரிக்கிறது.",
    pillar2Title: "டிஜிட்டல் ரசீது & தணிக்கை பதிவு",
    pillar2Desc: "வாக்களித்தவுடன் வேட்பாளர் மற்றும் பிளாக்செயின் கையொப்பத்துடன் 7 வினாடிகள் டிஜிட்டல் ரசீது தோன்றும்.",
    pillar3Title: "இரட்டை வாக்கு தடுப்பு",
    pillar3Desc: "ஒரு முறை வாக்களித்த முகவரியிலிருந்து மீண்டும் வாக்களிக்க முடியாது.",
    dashHeading: "உங்கள் வாக்காளர் முகப்பிற்கு நல்வரவு",
    dashSub: "உங்கள் அடையாளம் சரிபார்க்கப்பட்டு ஸ்மார்ட் ஒப்பந்தத்தில் அனுமதிக்கப்பட்டுள்ளது. வாக்களிக்க ஈவிஎம் மையத்தைத் திறக்கவும்.",
    btnDashTerminal: "ஈவிஎம் வாக்குப்பதிவு மையத்தைத் திறக்கவும்",
    btnDashCandidates: "வேட்பாளர்களைக் காண்க",
    btnDashDates: "தேர்தல் அட்டவணை",
    dashSectionTitle: "வாக்காளர் கணக்கு & ஸ்மார்ட் ஒப்பந்த நிலை",
    dashCard1Title: "வாக்காளர் சுயவிவரம்",
    dashCard2Title: "பிளாக்செயின் அனுமதி",
    dashCard3Title: "வாக்குச்சீட்டு & தணிக்கை நிலை",
    dashPendingText: "நிலுவையில் — வாக்களிக்க தயார்",
    dashCastText: "வாக்கு பதிவு செய்யப்பட்டது",
    datesSectionTitle: "பொதுத் தேர்தல் முக்கிய தேதிகள் 2026",
    datesSectionSub: "அரசிதழ் அறிவிப்பு, வேட்புமனு பரிசீலனை, வாக்குப்பதிவு நேரம் மற்றும் முடிவுகள் அறிவிப்பு.",
    thPhase: "தேர்தல் கட்டம்",
    thGazette: "அரசிதழ் அறிவிப்பு",
    thLastDate: "வேட்புமனு தாக்கல் கடைசி நாள்",
    thScrutiny: "பரிசீலனை & திரும்பப் பெறுதல்",
    thPollDate: "வாக்குப்பதிவு நாள் & நேரம்",
    thCountDate: "வாக்கு எண்ணிக்கை",
    phase1: "கட்டம் I", phase2: "கட்டம் II", phase3: "கட்டம் III", phase4: "கட்டம் IV",
    candSectionTitle: "தொகுதி & நகர வாரியாக போட்டியிடும் வேட்பாளர்கள்",
    candSectionSub: "வேட்பாளர் பிரமாணப் பத்திரங்கள், கட்சி மற்றும் சின்னங்களைப் பார்க்க நகரத்தைத் தேர்ந்தெடுக்கவும்.",
    filterLabel: "நாடாளுமன்றத் தொகுதி / நகரத்தைத் தேர்ந்தெடுக்கவும்:",
    optAll: "அனைத்து தொகுதிகள்",
    optHyd: "ஹைதராபாத் (தெலுங்கானா)",
    optDel: "புது டெல்லி (டெல்லி)",
    optMum: "மும்பை தெற்கு (மகாராஷ்டிரா)",
    optBlr: "பெங்களூரு மத்திய (கர்நாடகா)",
    lblConstituency: "தொகுதி:",
    lblEducation: "கல்வித் தகுதி:",
    lblAffidavit: "பிரமாணப் பத்திரம்:",
    lblCertified: "தேர்தல் நடத்தும் அதிகாரியால் சான்றளிக்கப்பட்டது",
    howSectionTitle: "பிளாக்செயின் அடிப்படையிலான டிஜிட்டல் வாக்குப்பதிவு முறை எவ்வாறு செயல்படுகிறது",
    howSectionSub: "வாக்காளர் சரிபார்ப்பு, ரகசிய வாக்குப்பதிவு மற்றும் பாதுகாப்பான பிளாக்செயின் பதிவு முறை.",
    step1Title: "வாக்காளர் சரிபார்ப்பு",
    step1Desc: "தேசிய EPIC அட்டை மற்றும் ஆதார் ஓடிபி மூலம் வாக்காளர் தகுதி சரிபார்க்கப்படுகிறது.",
    step2Title: "பிளாக்செயின் அனுமதி",
    step2Desc: "வாக்காளரின் முகவரிக்கு மட்டுமே பிளாக்செயினில் வாக்களிக்கும் அனுமதி வழங்கப்படுகிறது.",
    step3Title: "ஈவிஎம் டிஜிட்டல் வாக்கு & உறுதிப்படுத்தல்",
    step3Desc: "நீல பொத்தானை அழுத்தியவுடன் டிஜிட்டல் உறுதிப்படுத்தல் சாளரத்தில் 7 வினாடிகள் ஒப்புதல் சீட்டு தோன்றும்.",
    step4Title: "நிரந்தர பதிவு",
    step4Desc: "வாக்கு மாற்ற முடியாத வகையில் பிளாக்செயின் லெட்ஜரில் பதிவு செய்யப்படுகிறது.",
    loginTitle: "வாக்காளர் அடையாள தளம்",
    loginSub: "ஈவிஎம் மையத்தை அணுக EPIC எண்ணை உள்ளிடவும்.",
    lblEpic: "வாக்காளர் அடையாள அட்டை (EPIC) எண்ணை உள்ளிடவும்",
    lblAadhaar: "பதிவு செய்யப்பட்ட மொபைல் / ஆதார் கடைசி 4 இலக்கங்கள்",
    btnSendOtp: "6-இலக்க OTP அனுப்பவும்",
    lblOtp: "SMS OTP உள்ளிடவும் (பரிசோதனைக்கு: 123456)",
    btnVerifyOtp: "சரிபார்த்து ஈவிஎம் திறக்கவும்",
    loginNoAccount: "புதிய வாக்காளரா?",
    loginGoRegister: "இங்கே பதிவு செய்யவும்",
    regTitle: "புதிய வாக்காளர் பதிவு தளம்",
    regSub: "மறைமுக பிளாக்செயின் வாக்குப்பதிவு முகவரியைப் பெற உங்கள் EPIC எண்ணைப் பதிவு செய்யவும்.",
    lblRegName: "முழுப் பெயர் (வாக்காளர் பட்டியலின்படி)",
    lblRegEpic: "தேசிய வாக்காளர் அடையாள அட்டை (EPIC) எண்",
    lblRegAadhaar: "பதிவு செய்யப்பட்ட மொபைல் / ஆதார் கடைசி 4 இலக்கங்கள்",
    lblRegConstituency: "நாடாளுமன்றத் தொகுதி / நகரம்",
    btnRegisterSubmit: "பதிவு செய்து அனுமதி பெறவும்",
    regSuccessHeading: "பதிவு மற்றும் அனுமதி உறுதி செய்யப்பட்டது",
    regSuccessEpicLbl: "EPIC ஐடி:",
    regSuccessAddrLbl: "பிளாக்செயின் முகவரி:",
    btnProceedLogin: "வாக்காளர் உள்நுழைவுக்குச் செல்லவும்",
    regHaveAccount: "ஏற்கனவே பதிவு செய்துள்ளீர்களா?",
    regGoLogin: "இங்கே உள்நுழையவும்",
    termActiveTitle: "வாக்குப்பதிவு மையம் செயல்படுகிறது",
    termActiveSub: "நீங்கள் 1 வாக்கு செலுத்த தகுதியுடையவர் என சரிபார்க்கப்பட்டது.",
    termEligibleBadge: "தகுதியுடையவர்",
    buHeader: "வாக்குப்பதிவு அலகு (BU-01)",
    readyText: "தயார்",
    btnVote: "வாக்களி",
    receiptHeader: "டிஜிட்டல் ரசீது அலகு (DRU-09)",
    receiptSec: "7-விநாடி சாளரம்",
    receiptAuditWin: "டிஜிட்டல் தணிக்கை ரசீது சாளரம்",
    slipGovHeader: "இந்திய தேர்தல் ஆணையம்<br/><span style='font-size: 0.65rem;'>டிஜிட்டல் தணிக்கை ரசீது</span>",
    slipLblSl: "வரிசை எண்:",
    slipLblCand: "வேட்பாளர்:",
    slipLblSym: "சின்னம்:",
    slipLblTx: "பிளாக்செயின் பரிவர்த்தனை:",
    receiptCountdownText: "சரிபார்ப்பு நேரம்:",
    receiptNote: "🔒 <strong>தணிக்கை பதிவு:</strong> இந்த டிஜிட்டல் ரசீது உங்கள் தேர்வை உறுதிப்படுத்துகிறது. 7 விநாடிகளுக்குப் பிறகு வாக்கு பிளாக்செயினில் பதியப்படும்.",
    footerMain: "© 2026 பிளாக்செயின் அடிப்படையிலான டிஜிட்டல் வாக்குப்பதிவு முறை | இந்திய தேர்தல் ஆணையம்",
    footerSub: "இறுதி ஆண்டு திட்ட செயல்விளக்கம் • கிரிப்டோகிராஃபிக் பாதுகாப்பு கட்டமைப்பு"
  }
};

// Language Change Function
function changeLanguage() {
  currentLang = document.getElementById("langSelect").value;
  const t = dict[currentLang] || dict.en;

  // Header & Navigation (safely guarded)
  if (document.getElementById("govIndiaText")) document.getElementById("govIndiaText").innerText = t.gov;
  document.getElementById("langLabel").innerText = t.langLabel;
  document.getElementById("brandTitleHi").innerText = t.brandHi;
  if (document.getElementById("brandTitleEn")) document.getElementById("brandTitleEn").innerText = t.brandEn;
  document.getElementById("brandSubtitle").innerText = t.brandSub;
  document.getElementById("navHome").innerText = t.navHome;
  if (document.getElementById("navDashboard")) document.getElementById("navDashboard").innerText = t.navDashboard;
  document.getElementById("navDates").innerText = t.navDates;
  document.getElementById("navCandidates").innerText = t.navCandidates;
  document.getElementById("navHow").innerText = t.navHow;
  document.getElementById("navTerminal").innerText = t.navTerminal;
  if (document.getElementById("navAdminBtn")) document.getElementById("navAdminBtn").innerText = t.navAdmin;
  if (document.getElementById("navRegisterBtn")) document.getElementById("navRegisterBtn").innerText = t.navRegister;
  document.getElementById("navLoginBtn").innerText = t.navLogin;
  document.getElementById("btnLogout").innerText = t.navLogout;

  // Home Hero
  document.getElementById("heroHeading").innerText = t.heroHead;
  document.getElementById("heroSub").innerText = t.heroSub;
  document.getElementById("btnHeroVote").innerText = t.btnHeroVote;
  if (document.getElementById("btnHeroRegister")) document.getElementById("btnHeroRegister").innerText = t.btnHeroRegister;
  document.getElementById("btnHeroCandidates").innerText = t.btnHeroCandidates;
  document.getElementById("btnHeroSchedule").innerText = t.btnHeroSchedule;

  // Home Pillars
  document.getElementById("homePillarsTitle").innerText = t.homePillarsTitle;
  document.getElementById("pillar1Title").innerText = t.pillar1Title;
  document.getElementById("pillar1Desc").innerText = t.pillar1Desc;
  document.getElementById("pillar2Title").innerText = t.pillar2Title;
  document.getElementById("pillar2Desc").innerText = t.pillar2Desc;
  document.getElementById("pillar3Title").innerText = t.pillar3Title;
  document.getElementById("pillar3Desc").innerText = t.pillar3Desc;

  // Voter Dashboard
  if (document.getElementById("dashHeading")) document.getElementById("dashHeading").innerText = t.dashHeading;
  if (document.getElementById("dashSub")) document.getElementById("dashSub").innerText = t.dashSub;
  if (document.getElementById("btnDashTerminal")) document.getElementById("btnDashTerminal").innerText = t.btnDashTerminal;
  if (document.getElementById("btnDashCandidates")) document.getElementById("btnDashCandidates").innerText = t.btnDashCandidates;
  if (document.getElementById("btnDashDates")) document.getElementById("btnDashDates").innerText = t.btnDashDates;
  if (document.getElementById("dashSectionTitle")) document.getElementById("dashSectionTitle").innerText = t.dashSectionTitle;
  if (document.getElementById("dashCard1Title")) document.getElementById("dashCard1Title").innerText = t.dashCard1Title;
  if (document.getElementById("dashCard2Title")) document.getElementById("dashCard2Title").innerText = t.dashCard2Title;
  if (document.getElementById("dashCard3Title")) document.getElementById("dashCard3Title").innerText = t.dashCard3Title;
  if (document.getElementById("dashBallotStatus")) {
    document.getElementById("dashBallotStatus").innerText = hasCastVote ? t.dashCastText : t.dashPendingText;
  }

  // Important Dates
  document.getElementById("datesSectionTitle").innerText = t.datesSectionTitle;
  document.getElementById("datesSectionSub").innerText = t.datesSectionSub;
  document.getElementById("thPhase").innerText = t.thPhase;
  document.getElementById("thGazette").innerText = t.thGazette;
  document.getElementById("thLastDate").innerText = t.thLastDate;
  document.getElementById("thScrutiny").innerText = t.thScrutiny;
  document.getElementById("thPollDate").innerText = t.thPollDate;
  document.getElementById("thCountDate").innerText = t.thCountDate;
  document.getElementById("phase1").innerText = t.phase1;
  document.getElementById("phase2").innerText = t.phase2;
  document.getElementById("phase3").innerText = t.phase3;
  document.getElementById("phase4").innerText = t.phase4;

  // Candidates Section
  document.getElementById("candSectionTitle").innerText = t.candSectionTitle;
  document.getElementById("candSectionSub").innerText = t.candSectionSub;
  document.getElementById("filterLabel").innerText = t.filterLabel;
  if (document.getElementById("optAll")) document.getElementById("optAll").innerText = t.optAll;

  // How It Works
  document.getElementById("howSectionTitle").innerText = t.howSectionTitle;
  document.getElementById("howSectionSub").innerText = t.howSectionSub;
  document.getElementById("step1Title").innerText = t.step1Title;
  document.getElementById("step1Desc").innerText = t.step1Desc;
  document.getElementById("step2Title").innerText = t.step2Title;
  document.getElementById("step2Desc").innerText = t.step2Desc;
  document.getElementById("step3Title").innerText = t.step3Title;
  document.getElementById("step3Desc").innerText = t.step3Desc;
  document.getElementById("step4Title").innerText = t.step4Title;
  document.getElementById("step4Desc").innerText = t.step4Desc;

  // Login
  document.getElementById("loginTitle").innerText = t.loginTitle;
  document.getElementById("loginSub").innerText = t.loginSub;
  document.getElementById("lblEpic").innerText = t.lblEpic;
  document.getElementById("lblAadhaar").innerText = t.lblAadhaar;
  document.getElementById("btnSendOtp").innerText = t.btnSendOtp;
  document.getElementById("lblOtp").innerText = t.lblOtp;
  document.getElementById("btnVerifyOtp").innerText = t.btnVerifyOtp;
  if (document.getElementById("loginNoAccount")) document.getElementById("loginNoAccount").innerText = t.loginNoAccount;
  if (document.getElementById("loginGoRegister")) document.getElementById("loginGoRegister").innerText = t.loginGoRegister;

  // Register
  if (document.getElementById("regTitle")) document.getElementById("regTitle").innerText = t.regTitle;
  if (document.getElementById("regSub")) document.getElementById("regSub").innerText = t.regSub;
  if (document.getElementById("lblRegName")) document.getElementById("lblRegName").innerText = t.lblRegName;
  if (document.getElementById("lblRegEpic")) document.getElementById("lblRegEpic").innerText = t.lblRegEpic;
  if (document.getElementById("lblRegAadhaar")) document.getElementById("lblRegAadhaar").innerText = t.lblRegAadhaar;
  if (document.getElementById("lblRegConstituency")) document.getElementById("lblRegConstituency").innerText = t.lblRegConstituency;
  if (document.getElementById("btnRegisterSubmit")) document.getElementById("btnRegisterSubmit").innerText = t.btnRegisterSubmit;
  if (document.getElementById("regSuccessHeading")) document.getElementById("regSuccessHeading").innerText = t.regSuccessHeading;
  if (document.getElementById("regSuccessEpicLbl")) document.getElementById("regSuccessEpicLbl").innerText = t.regSuccessEpicLbl;
  if (document.getElementById("regSuccessAddrLbl")) document.getElementById("regSuccessAddrLbl").innerText = t.regSuccessAddrLbl;
  if (document.getElementById("btnProceedLogin")) document.getElementById("btnProceedLogin").innerText = t.btnProceedLogin;
  if (document.getElementById("regHaveAccount")) document.getElementById("regHaveAccount").innerText = t.regHaveAccount;
  if (document.getElementById("regGoLogin")) document.getElementById("regGoLogin").innerText = t.regGoLogin;

  // Terminal
  document.getElementById("termActiveTitle").innerText = t.termActiveTitle;
  document.getElementById("termActiveSub").innerText = t.termActiveSub;
  document.getElementById("termEligibleBadge").innerText = t.termEligibleBadge;
  document.getElementById("buHeader").innerText = t.buHeader;
  document.getElementById("readyText").innerText = t.readyText;
  ["btnVote1", "btnVote2", "btnVote3", "btnVote4"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.innerText = t.btnVote;
  });
  document.getElementById("receiptHeader").innerText = t.receiptHeader;
  document.getElementById("receiptSec").innerText = t.receiptSec;
  document.getElementById("receiptAuditWin").innerText = t.receiptAuditWin;
  document.getElementById("slipGovHeader").innerHTML = t.slipGovHeader;
  document.getElementById("slipLblSl").innerText = t.slipLblSl;
  document.getElementById("slipLblCand").innerText = t.slipLblCand;
  document.getElementById("slipLblSym").innerText = t.slipLblSym;
  document.getElementById("slipLblTx").innerText = t.slipLblTx;
  document.getElementById("receiptCountdownText").innerText = t.receiptCountdownText;
  document.getElementById("receiptNote").innerHTML = t.receiptNote;

  // Footer
  document.getElementById("footerMain").innerText = t.footerMain;
  document.getElementById("footerSub").innerText = t.footerSub;

  // Re-render candidates in new language
  filterCandidates();
}

// Live Candidate Filter & Render (loaded from backend — added by Admin)
async function filterCandidates() {
  const selectEl = document.getElementById("constituencyFilter");
  const grid = document.getElementById("candidateGrid");
  if (!grid) return;

  const selectedCity = selectEl ? selectEl.value : "all";
  const t = dict[currentLang] || dict.en;

  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  let list = [];
  try {
    const res = await fetch(`${API_BASE_URL}/candidates`);
    const json = await res.json();
    if (res.ok && json.success && Array.isArray(json.data)) {
      list = json.data;
    }
  } catch {
    list = [];
  }

  // Keep constituency/group dropdown options synced with actual admin-added candidates
  if (selectEl) {
    const cities = [...new Set(list.map((c) => c.city).filter(Boolean))].sort();
    const prev = selectEl.value || "all";
    selectEl.innerHTML = `<option value="all">${esc(t.optAll || "All Constituencies / Groups")}</option>` +
      cities.map((city) => `<option value="${esc(city)}">${esc(city)}</option>`).join("");
    selectEl.value = cities.includes(prev) ? prev : "all";
  }

  const activeCity = selectEl ? selectEl.value : selectedCity;
  const filtered = activeCity === "all"
    ? list
    : list.filter((c) => (c.city || "").toLowerCase() === activeCity.toLowerCase());

  grid.innerHTML = "";

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="card" style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: var(--text-muted);">
        <div style="font-size: 2rem; margin-bottom: 8px;">📋</div>
        <h4 style="color: var(--eci-navy); margin-bottom: 6px;">No Candidates Added Yet</h4>
        <p style="font-size: 0.88rem;">The candidate list is currently empty. Administrators can add new candidates from the <strong>Admin Portal → Elections &amp; Candidates</strong> tab.</p>
      </div>
    `;
    return;
  }

  filtered.forEach((c) => {
    const card = document.createElement("div");
    card.className = "candidate-profile-card";
    card.innerHTML = `
      <div>
        <div class="candidate-top">
          <div class="party-avatar">${esc(c.symbol)}</div>
          <div>
            <h4 style="font-size: 1.05rem; color: var(--eci-navy); font-weight: 700;">${esc(c.name)}</h4>
            <p style="font-size: 0.78rem; color: var(--text-muted);">${esc(c.party)}</p>
          </div>
        </div>
        <div style="font-size: 0.85rem; margin-top: 8px; line-height: 1.6;">
          <div><strong>${esc(t.lblConstituency || "Group:")}</strong> ${esc(c.city || "General")}</div>
          <div><strong>${esc(t.lblEducation || "Education:")}</strong> ${esc(c.education || "—")}</div>
          <div><strong>${esc(t.lblAffidavit || "Affidavit:")}</strong> <span style="color: #16a34a; font-weight: bold;">${esc(c.affidavit || "Verified")}</span></div>
        </div>
      </div>
      <div style="margin-top: 14px; padding-top: 8px; border-top: 1px solid var(--border); font-size: 0.75rem; color: var(--text-muted);">
        Election #${esc(c.electionId || 1)} • Candidate #${esc(c.id)}
      </div>
    `;
    grid.appendChild(card);
  });
}

