import { createContext, useContext, useEffect, useMemo, useState } from 'react'

export const LANGUAGE_OPTIONS = [
  { code: 'en', name: 'English', nativeName: 'English', htmlLang: 'en' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', htmlLang: 'te-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', htmlLang: 'hi-IN' },
]

const LANGUAGE_KEY = 'pirnav-language'
const DEFAULT_LANGUAGE = 'en'
const translations = {
  te: {
    'Dashboard': 'డ్యాష్‌బోర్డ్', 'Overview': 'అవలోకనం', 'Students': 'విద్యార్థులు', 'Student Management': 'విద్యార్థుల నిర్వహణ', 'Student Attendance': 'విద్యార్థుల హాజరు', 'Student Admissions': 'విద్యార్థుల ప్రవేశాలు', 'Student Profiles': 'విద్యార్థుల ప్రొఫైళ్లు', 'Student Promotions': 'విద్యార్థుల తరగతి పెంపు', 'Faculty': 'బోధకులు', 'Faculty Management': 'బోధకుల నిర్వహణ', 'Faculty Attendance': 'బోధకుల హాజరు', 'Settings': 'సెట్టింగ్‌లు', 'Global Settings': 'సాధారణ సెట్టింగ్‌లు', 'Profile': 'ప్రొఫైల్', 'My Profile': 'నా ప్రొఫైల్', 'View Profile': 'ప్రొఫైల్ చూడండి', 'Edit My Profile': 'నా ప్రొఫైల్ సవరించండి', 'Account Settings': 'ఖాతా సెట్టింగ్‌లు', 'Language': 'భాష', 'Search': 'వెతకండి', 'Search modules': 'మాడ్యూల్‌లను వెతకండి', 'Save': 'సేవ్ చేయండి', 'Cancel': 'రద్దు చేయండి', 'Delete': 'తొలగించండి', 'Edit': 'సవరించండి', 'Add': 'జోడించండి', 'Close': 'మూసివేయండి', 'Loading': 'లోడ్ అవుతోంది', 'Loading…': 'లోడ్ అవుతోంది…', 'Retry': 'మళ్లీ ప్రయత్నించండి', 'Notifications': 'నోటిఫికేషన్‌లు', 'Results': 'ఫలితాలు', 'Exams & Results': 'పరీక్షలు మరియు ఫలితాలు', 'Timetable': 'సమయ పట్టిక', 'Attendance': 'హాజరు', 'Courses': 'కోర్సులు', 'Branches': 'విభాగాలు', 'Departments': 'డిపార్ట్‌మెంట్‌లు', 'Semesters': 'సెమిస్టర్‌లు', 'Sections': 'సెక్షన్‌లు', 'Sign out': 'సైన్ అవుట్', 'Logout': 'లాగ్ అవుట్', 'Home': 'హోమ్', 'Platform': 'ప్లాట్‌ఫారమ్', 'Academic Configuration': 'విద్యా కాన్ఫిగరేషన్', 'Campus Services': 'క్యాంపస్ సేవలు', 'Digital Campus': 'డిజిటల్ క్యాంపస్', 'My workspace': 'నా కార్యస్థలం', 'Permissions': 'అనుమతులు', 'Organizations': 'సంస్థలు', 'College Profile': 'కళాశాల ప్రొఫైల్', 'Campus Management': 'క్యాంపస్ నిర్వహణ', 'Academic Years': 'విద్యా సంవత్సరాలు', 'Placements': 'ఉద్యోగ నియామకాలు', 'Library Management': 'గ్రంథాలయ నిర్వహణ', 'Meetings & Events': 'సమావేశాలు మరియు కార్యక్రమాలు', 'User Access Management': 'వినియోగదారు యాక్సెస్ నిర్వహణ', 'My Subjects': 'నా సబ్జెక్టులు', 'Dashboard language': 'డ్యాష్‌బోర్డ్ భాష', 'Choose the language for the application interface.': 'అప్లికేషన్ ఇంటర్‌ఫేస్ కోసం భాషను ఎంచుకోండి.',
  },
  hi: {
    'Dashboard': 'डैशबोर्ड', 'Overview': 'अवलोकन', 'Students': 'छात्र', 'Student Management': 'छात्र प्रबंधन', 'Student Attendance': 'छात्र उपस्थिति', 'Student Admissions': 'छात्र प्रवेश', 'Student Profiles': 'छात्र प्रोफ़ाइल', 'Student Promotions': 'छात्र पदोन्नति', 'Faculty': 'शिक्षक', 'Faculty Management': 'शिक्षक प्रबंधन', 'Faculty Attendance': 'शिक्षक उपस्थिति', 'Settings': 'सेटिंग्स', 'Global Settings': 'सामान्य सेटिंग्स', 'Profile': 'प्रोफ़ाइल', 'My Profile': 'मेरी प्रोफ़ाइल', 'View Profile': 'प्रोफ़ाइल देखें', 'Edit My Profile': 'मेरी प्रोफ़ाइल संपादित करें', 'Account Settings': 'खाता सेटिंग्स', 'Language': 'भाषा', 'Search': 'खोजें', 'Search modules': 'मॉड्यूल खोजें', 'Save': 'सहेजें', 'Cancel': 'रद्द करें', 'Delete': 'हटाएं', 'Edit': 'संपादित करें', 'Add': 'जोड़ें', 'Close': 'बंद करें', 'Loading': 'लोड हो रहा है', 'Loading…': 'लोड हो रहा है…', 'Retry': 'फिर से प्रयास करें', 'Notifications': 'सूचनाएं', 'Results': 'परिणाम', 'Exams & Results': 'परीक्षाएं और परिणाम', 'Timetable': 'समय सारणी', 'Attendance': 'उपस्थिति', 'Courses': 'पाठ्यक्रम', 'Branches': 'शाखाएं', 'Departments': 'विभाग', 'Semesters': 'सेमेस्टर', 'Sections': 'अनुभाग', 'Sign out': 'साइन आउट', 'Logout': 'लॉग आउट', 'Home': 'होम', 'Platform': 'प्लेटफ़ॉर्म', 'Academic Configuration': 'शैक्षणिक कॉन्फ़िगरेशन', 'Campus Services': 'कैंपस सेवाएं', 'Digital Campus': 'डिजिटल कैंपस', 'My workspace': 'मेरा कार्यक्षेत्र', 'Permissions': 'अनुमतियां', 'Organizations': 'संस्थाएं', 'College Profile': 'कॉलेज प्रोफ़ाइल', 'Campus Management': 'कैंपस प्रबंधन', 'Academic Years': 'शैक्षणिक वर्ष', 'Placements': 'प्लेसमेंट', 'Library Management': 'पुस्तकालय प्रबंधन', 'Meetings & Events': 'बैठकें और कार्यक्रम', 'User Access Management': 'उपयोगकर्ता पहुंच प्रबंधन', 'My Subjects': 'मेरे विषय', 'Dashboard language': 'डैशबोर्ड भाषा', 'Choose the language for the application interface.': 'एप्लिकेशन इंटरफ़ेस के लिए भाषा चुनें।',
  },
  ta: {
    'Dashboard': 'டாஷ்போர்டு', 'Overview': 'மேலோட்டம்', 'Students': 'மாணவர்கள்', 'Student Management': 'மாணவர் மேலாண்மை', 'Student Attendance': 'மாணவர் வருகை', 'Student Admissions': 'மாணவர் சேர்க்கை', 'Student Profiles': 'மாணவர் சுயவிவரங்கள்', 'Student Promotions': 'மாணவர் வகுப்பு உயர்வு', 'Faculty': 'ஆசிரியர்கள்', 'Faculty Management': 'ஆசிரியர் மேலாண்மை', 'Faculty Attendance': 'ஆசிரியர் வருகை', 'Settings': 'அமைப்புகள்', 'Global Settings': 'பொது அமைப்புகள்', 'Profile': 'சுயவிவரம்', 'My Profile': 'எனது சுயவிவரம்', 'View Profile': 'சுயவிவரத்தைக் காண்க', 'Edit My Profile': 'எனது சுயவிவரத்தைத் திருத்து', 'Account Settings': 'கணக்கு அமைப்புகள்', 'Language': 'மொழி', 'Search': 'தேடல்', 'Search modules': 'தொகுதிகளைத் தேடுங்கள்', 'Save': 'சேமி', 'Cancel': 'ரத்து செய்', 'Delete': 'நீக்கு', 'Edit': 'திருத்து', 'Add': 'சேர்', 'Close': 'மூடு', 'Loading': 'ஏற்றுகிறது', 'Loading…': 'ஏற்றுகிறது…', 'Retry': 'மீண்டும் முயற்சிக்கவும்', 'Notifications': 'அறிவிப்புகள்', 'Results': 'முடிவுகள்', 'Exams & Results': 'தேர்வுகள் மற்றும் முடிவுகள்', 'Timetable': 'கால அட்டவணை', 'Attendance': 'வருகை', 'Courses': 'பாடநெறிகள்', 'Branches': 'கிளைகள்', 'Departments': 'துறைகள்', 'Semesters': 'பருவங்கள்', 'Sections': 'பிரிவுகள்', 'Sign out': 'வெளியேறு', 'Logout': 'வெளியேறு', 'Home': 'முகப்பு', 'Platform': 'தளம்', 'Academic Configuration': 'கல்வி அமைப்பு', 'Campus Services': 'வளாகச் சேவைகள்', 'Digital Campus': 'டிஜிட்டல் வளாகம்', 'My workspace': 'எனது பணியிடம்', 'Permissions': 'அனுமதிகள்', 'Organizations': 'நிறுவனங்கள்', 'College Profile': 'கல்லூரி சுயவிவரம்', 'Campus Management': 'வளாக மேலாண்மை', 'Academic Years': 'கல்வியாண்டுகள்', 'Placements': 'வேலைவாய்ப்புகள்', 'Library Management': 'நூலக மேலாண்மை', 'Meetings & Events': 'கூட்டங்கள் மற்றும் நிகழ்வுகள்', 'User Access Management': 'பயனர் அணுகல் மேலாண்மை', 'My Subjects': 'எனது பாடங்கள்', 'Dashboard language': 'டாஷ்போர்டு மொழி', 'Choose the language for the application interface.': 'பயன்பாட்டு இடைமுகத்திற்கான மொழியைத் தேர்ந்தெடுக்கவும்.',
  },
  kn: {
    'Dashboard': 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್', 'Overview': 'ಅವಲೋಕನ', 'Students': 'ವಿದ್ಯಾರ್ಥಿಗಳು', 'Student Management': 'ವಿದ್ಯಾರ್ಥಿ ನಿರ್ವಹಣೆ', 'Student Attendance': 'ವಿದ್ಯಾರ್ಥಿ ಹಾಜರಾತಿ', 'Student Admissions': 'ವಿದ್ಯಾರ್ಥಿ ಪ್ರವೇಶಗಳು', 'Student Profiles': 'ವಿದ್ಯಾರ್ಥಿ ಪ್ರೊಫೈಲ್‌ಗಳು', 'Student Promotions': 'ವಿದ್ಯಾರ್ಥಿ ಉನ್ನತೀಕರಣ', 'Faculty': 'ಬೋಧಕವರ್ಗ', 'Faculty Management': 'ಬೋಧಕವರ್ಗ ನಿರ್ವಹಣೆ', 'Faculty Attendance': 'ಬೋಧಕವರ್ಗ ಹಾಜರಾತಿ', 'Settings': 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು', 'Global Settings': 'ಸಾಮಾನ್ಯ ಸೆಟ್ಟಿಂಗ್‌ಗಳು', 'Profile': 'ಪ್ರೊಫೈಲ್', 'My Profile': 'ನನ್ನ ಪ್ರೊಫೈಲ್', 'View Profile': 'ಪ್ರೊಫೈಲ್ ವೀಕ್ಷಿಸಿ', 'Edit My Profile': 'ನನ್ನ ಪ್ರೊಫೈಲ್ ಸಂಪಾದಿಸಿ', 'Account Settings': 'ಖಾತೆ ಸೆಟ್ಟಿಂಗ್‌ಗಳು', 'Language': 'ಭಾಷೆ', 'Search': 'ಹುಡುಕಿ', 'Search modules': 'ಮಾಡ್ಯೂಲ್‌ಗಳನ್ನು ಹುಡುಕಿ', 'Save': 'ಉಳಿಸಿ', 'Cancel': 'ರದ್ದುಮಾಡಿ', 'Delete': 'ಅಳಿಸಿ', 'Edit': 'ಸಂಪಾದಿಸಿ', 'Add': 'ಸೇರಿಸಿ', 'Close': 'ಮುಚ್ಚಿ', 'Loading': 'ಲೋಡ್ ಆಗುತ್ತಿದೆ', 'Loading…': 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…', 'Retry': 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ', 'Notifications': 'ಅಧಿಸೂಚನೆಗಳು', 'Results': 'ಫಲಿತಾಂಶಗಳು', 'Exams & Results': 'ಪರೀಕ್ಷೆಗಳು ಮತ್ತು ಫಲಿತಾಂಶಗಳು', 'Timetable': 'ಸಮಯಪಟ್ಟಿ', 'Attendance': 'ಹಾಜರಾತಿ', 'Courses': 'ಕೋರ್ಸ್‌ಗಳು', 'Branches': 'ಶಾಖೆಗಳು', 'Departments': 'ವಿಭಾಗಗಳು', 'Semesters': 'ಸೆಮಿಸ್ಟರ್‌ಗಳು', 'Sections': 'ವಿಭಾಗಗಳು', 'Sign out': 'ಸೈನ್ ಔಟ್', 'Logout': 'ಲಾಗ್ ಔಟ್', 'Home': 'ಮುಖಪುಟ', 'Platform': 'ವೇದಿಕೆ', 'Academic Configuration': 'ಶೈಕ್ಷಣಿಕ ಸಂರಚನೆ', 'Campus Services': 'ಕ್ಯಾಂಪಸ್ ಸೇವೆಗಳು', 'Digital Campus': 'ಡಿಜಿಟಲ್ ಕ್ಯಾಂಪಸ್', 'My workspace': 'ನನ್ನ ಕಾರ್ಯಸ್ಥಳ', 'Permissions': 'ಅನುಮತಿಗಳು', 'Organizations': 'ಸಂಸ್ಥೆಗಳು', 'College Profile': 'ಕಾಲೇಜು ಪ್ರೊಫೈಲ್', 'Campus Management': 'ಕ್ಯಾಂಪಸ್ ನಿರ್ವಹಣೆ', 'Academic Years': 'ಶೈಕ್ಷಣಿಕ ವರ್ಷಗಳು', 'Placements': 'ಉದ್ಯೋಗ ನಿಯೋಜನೆಗಳು', 'Library Management': 'ಗ್ರಂಥಾಲಯ ನಿರ್ವಹಣೆ', 'Meetings & Events': 'ಸಭೆಗಳು ಮತ್ತು ಕಾರ್ಯಕ್ರಮಗಳು', 'User Access Management': 'ಬಳಕೆದಾರ ಪ್ರವೇಶ ನಿರ್ವಹಣೆ', 'My Subjects': 'ನನ್ನ ವಿಷಯಗಳು', 'Dashboard language': 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಭಾಷೆ', 'Choose the language for the application interface.': 'ಅಪ್ಲಿಕೇಶನ್ ಇಂಟರ್ಫೇಸ್‌ಗಾಗಿ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
  },
}

const extraTranslations = {
  te: {
    Student: 'విద్యార్థి', 'Student Portal': 'విద్యార్థి పోర్టల్', 'Faculty Portal': 'బోధకుల పోర్టల్', 'Staff Portal': 'సిబ్బంది పోర్టల్', 'My Attendance': 'నా హాజరు', 'My Academics': 'నా విద్యా వివరాలు', 'My Fees': 'నా ఫీజులు', 'My Assignments': 'నా అసైన్‌మెంట్‌లు', 'My Examinations': 'నా పరీక్షలు', 'My Results': 'నా ఫలితాలు', 'My Timetable': 'నా సమయ పట్టిక', 'My Library': 'నా గ్రంథాలయం', 'My Events': 'నా కార్యక్రమాలు', 'Account Preferences': 'ఖాతా ప్రాధాన్యతలు', 'Language changes are saved on this device and applied throughout the interface.': 'భాషా మార్పులు ఈ పరికరంలో సేవ్ చేయబడి ఇంటర్‌ఫేస్ అంతటా వర్తిస్తాయి.', 'Change Password': 'పాస్‌వర్డ్ మార్చండి', 'Sign Out': 'సైన్ అవుట్', 'Search workspace': 'కార్యస్థలాన్ని వెతకండి', 'No matching modules': 'సరిపోలే మాడ్యూల్‌లు లేవు', 'Breadcrumb': 'నావిగేషన్ మార్గం', Messages: 'సందేశాలు', 'Open account menu': 'ఖాతా మెనూను తెరవండి', 'College Administration': 'కళాశాల పరిపాలన', 'Group of Institutions': 'విద్యాసంస్థల సమూహం',
  },
  hi: {
    Student: 'छात्र', 'Student Portal': 'छात्र पोर्टल', 'Faculty Portal': 'शिक्षक पोर्टल', 'Staff Portal': 'कर्मचारी पोर्टल', 'My Attendance': 'मेरी उपस्थिति', 'My Academics': 'मेरी पढ़ाई', 'My Fees': 'मेरी फीस', 'My Assignments': 'मेरे असाइनमेंट', 'My Examinations': 'मेरी परीक्षाएं', 'My Results': 'मेरे परिणाम', 'My Timetable': 'मेरी समय सारणी', 'My Library': 'मेरा पुस्तकालय', 'My Events': 'मेरे कार्यक्रम', 'Account Preferences': 'खाता प्राथमिकताएं', 'Language changes are saved on this device and applied throughout the interface.': 'भाषा परिवर्तन इस डिवाइस पर सहेजे जाते हैं और पूरे इंटरफ़ेस पर लागू होते हैं।', 'Change Password': 'पासवर्ड बदलें', 'Sign Out': 'साइन आउट', 'Search workspace': 'कार्यस्थल खोजें', 'No matching modules': 'कोई मेल खाता मॉड्यूल नहीं', 'Breadcrumb': 'नेविगेशन पथ', Messages: 'संदेश', 'Open account menu': 'खाता मेनू खोलें', 'College Administration': 'कॉलेज प्रशासन', 'Group of Institutions': 'शिक्षण संस्थानों का समूह',
  },
  ta: {
    Student: 'மாணவர்', 'Student Portal': 'மாணவர் தளம்', 'Faculty Portal': 'ஆசிரியர் தளம்', 'Staff Portal': 'பணியாளர் தளம்', 'My Attendance': 'எனது வருகை', 'My Academics': 'எனது கல்வி', 'My Fees': 'எனது கட்டணம்', 'My Assignments': 'எனது பணிகள்', 'My Examinations': 'எனது தேர்வுகள்', 'My Results': 'எனது முடிவுகள்', 'My Timetable': 'எனது கால அட்டவணை', 'My Library': 'எனது நூலகம்', 'My Events': 'எனது நிகழ்வுகள்', 'Account Preferences': 'கணக்கு விருப்பங்கள்', 'Language changes are saved on this device and applied throughout the interface.': 'மொழி மாற்றங்கள் இந்தச் சாதனத்தில் சேமிக்கப்பட்டு இடைமுகம் முழுவதும் பயன்படுத்தப்படும்.', 'Change Password': 'கடவுச்சொல்லை மாற்று', 'Sign Out': 'வெளியேறு', 'Search workspace': 'பணியிடத்தைத் தேடு', 'No matching modules': 'பொருந்தும் தொகுதிகள் இல்லை', 'Breadcrumb': 'வழிசெலுத்தல் பாதை', Messages: 'செய்திகள்', 'Open account menu': 'கணக்கு மெனுவைத் திற', 'College Administration': 'கல்லூரி நிர்வாகம்', 'Group of Institutions': 'கல்வி நிறுவனங்களின் குழு',
  },
  kn: {
    Student: 'ವಿದ್ಯಾರ್ಥಿ', 'Student Portal': 'ವಿದ್ಯಾರ್ಥಿ ಪೋರ್ಟಲ್', 'Faculty Portal': 'ಬೋಧಕವರ್ಗ ಪೋರ್ಟಲ್', 'Staff Portal': 'ಸಿಬ್ಬಂದಿ ಪೋರ್ಟಲ್', 'My Attendance': 'ನನ್ನ ಹಾಜರಾತಿ', 'My Academics': 'ನನ್ನ ಶಿಕ್ಷಣ', 'My Fees': 'ನನ್ನ ಶುಲ್ಕಗಳು', 'My Assignments': 'ನನ್ನ ಕಾರ್ಯಗಳು', 'My Examinations': 'ನನ್ನ ಪರೀಕ್ಷೆಗಳು', 'My Results': 'ನನ್ನ ಫಲಿತಾಂಶಗಳು', 'My Timetable': 'ನನ್ನ ವೇಳಾಪಟ್ಟಿ', 'My Library': 'ನನ್ನ ಗ್ರಂಥಾಲಯ', 'My Events': 'ನನ್ನ ಕಾರ್ಯಕ್ರಮಗಳು', 'Account Preferences': 'ಖಾತೆ ಆದ್ಯತೆಗಳು', 'Language changes are saved on this device and applied throughout the interface.': 'ಭಾಷಾ ಬದಲಾವಣೆಗಳನ್ನು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಿ ಇಂಟರ್ಫೇಸ್‌ನಾದ್ಯಂತ ಅನ್ವಯಿಸಲಾಗುತ್ತದೆ.', 'Change Password': 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಿಸಿ', 'Sign Out': 'ಸೈನ್ ಔಟ್', 'Search workspace': 'ಕಾರ್ಯಸ್ಥಳವನ್ನು ಹುಡುಕಿ', 'No matching modules': 'ಹೊಂದಾಣಿಕೆಯ ಮಾಡ್ಯೂಲ್‌ಗಳಿಲ್ಲ', 'Breadcrumb': 'ನ್ಯಾವಿಗೇಶನ್ ಮಾರ್ಗ', Messages: 'ಸಂದೇಶಗಳು', 'Open account menu': 'ಖಾತೆ ಮೆನು ತೆರೆಯಿರಿ', 'College Administration': 'ಕಾಲೇಜು ಆಡಳಿತ', 'Group of Institutions': 'ಶಿಕ್ಷಣ ಸಂಸ್ಥೆಗಳ ಗುಂಪು',
  },
}

const studentTranslations = {
  te: {
    'Syllabus': 'సిలబస్', 'Assignments': 'అసైన్‌మెంట్లు', 'Examinations': 'పరీక్షలు', 'Study Materials': 'అధ్యయన సామగ్రి',
    'Grades & Reports': 'గ్రేడ్‌లు మరియు నివేదికలు', 'Fee Management': 'ఫీజు నిర్వహణ', 'Library': 'గ్రంథాలయం', 'Messages': 'సందేశాలు',
    'Manage your account preferences and portal settings.': 'మీ ఖాతా ప్రాధాన్యతలు మరియు పోర్టల్ సెట్టింగ్‌లను నిర్వహించండి.',
    'Theme': 'థీమ్', 'Applied across the portal': 'పోర్టల్ అంతటా వర్తిస్తుంది', 'Light Mode': 'లైట్ మోడ్', 'Dark Mode': 'డార్క్ మోడ్', 'System Default': 'సిస్టమ్ డిఫాల్ట్',
    'Display Settings': 'ప్రదర్శన సెట్టింగ్‌లు', 'Items per page': 'ప్రతి పేజీకి అంశాలు', 'Saved locally in this browser': 'ఈ బ్రౌజర్‌లో సేవ్ చేయబడింది',
    'Date format': 'తేదీ ఫార్మాట్', 'Compact view': 'సంక్షిప్త వీక్షణ', 'Tighten spacing on this Settings page': 'ఈ సెట్టింగ్‌ల పేజీలో అంతరాన్ని తగ్గించండి',
    'These display choices are stored in this browser. Other portal modules do not currently read them.': 'ఈ ప్రదర్శన ఎంపికలు ఈ బ్రౌజర్‌లో నిల్వ చేయబడతాయి. ఇతర పోర్టల్ మాడ్యూల్‌లు ప్రస్తుతం వీటిని ఉపయోగించవు.',
    'Notification Settings': 'నోటిఫికేషన్ సెట్టింగ్‌లు', 'Email notifications': 'ఈమెయిల్ నోటిఫికేషన్‌లు', 'Portal notifications': 'పోర్టల్ నోటిఫికేషన్‌లు',
    'Examination reminders': 'పరీక్షల రిమైండర్‌లు', 'Assignment reminders': 'అసైన్‌మెంట్ రిమైండర్‌లు', 'Announcement alerts': 'ప్రకటన హెచ్చరికలు',
    'Attendance alerts': 'హాజరు హెచ్చరికలు', 'Fee due reminders': 'ఫీజు గడువు రిమైండర్‌లు', 'Library due date reminders': 'గ్రంథాలయ గడువు రిమైండర్‌లు',
    'Message notifications': 'సందేశ నోటిఫికేషన్‌లు', 'Not configured': 'కాన్ఫిగర్ చేయలేదు',
    'The current student portal has no notification preference service. No notification settings have been changed.': 'ప్రస్తుత విద్యార్థి పోర్టల్‌లో నోటిఫికేషన్ ప్రాధాన్యతల సేవ లేదు. నోటిఫికేషన్ సెట్టింగ్‌లు మార్చబడలేదు.',
    'This portal currently has no message or conversation API, so messages, recipients and message counts can’t be loaded or sent.': 'ఈ పోర్టల్‌లో ప్రస్తుతం సందేశాలు లేదా సంభాషణల API లేదు. అందువల్ల సందేశాలు, గ్రహీతలు మరియు సందేశాల సంఖ్యను లోడ్ చేయడం లేదా పంపడం సాధ్యం కాదు.',
    'Total Messages': 'మొత్తం సందేశాలు', 'Unread Messages': 'చదవని సందేశాలు', 'Conversations': 'సంభాషణలు', 'Last Message': 'చివరి సందేశం',
    'Unavailable': 'అందుబాటులో లేదు', 'Messages': 'సందేశాలు', 'Communicate with faculty, staff and fellow students.': 'అధ్యాపకులు, సిబ్బంది మరియు తోటి విద్యార్థులతో సంభాషించండి.',
    'Message summary': 'సందేశాల సారాంశం', 'Messaging unavailable': 'సందేశ సేవ అందుబాటులో లేదు', 'Messaging is not configured': 'సందేశ సేవ కాన్ఫిగర్ చేయలేదు',
    'New message': 'కొత్త సందేశం', 'Search conversations': 'సంభాషణలను వెతకండి', 'No conversations to show': 'చూపించడానికి సంభాషణలు లేవు',
    'Conversation history will appear here when messaging is available.': 'సందేశ సేవ అందుబాటులోకి వచ్చినప్పుడు సంభాషణ చరిత్ర ఇక్కడ కనిపిస్తుంది.',
    'Selected conversation': 'ఎంచుకున్న సంభాషణ', 'Your messages, in one place': 'మీ సందేశాలన్నీ ఒకేచోట', 'Select a conversation to view its history and reply.': 'చరిత్రను చూడటానికి మరియు ప్రత్యుత్తరం ఇవ్వడానికి సంభాషణను ఎంచుకోండి.',
    'Messaging isn’t connected yet.': 'సందేశ సేవ ఇంకా అనుసంధానించబడలేదు.', 'Write a message': 'సందేశం రాయండి', 'Message composer unavailable': 'సందేశ రచనా విభాగం అందుబాటులో లేదు', 'Send message': 'సందేశం పంపండి',
  },
  hi: {
    'Syllabus': 'पाठ्यक्रम', 'Assignments': 'असाइनमेंट', 'Examinations': 'परीक्षाएँ', 'Study Materials': 'अध्ययन सामग्री',
    'Grades & Reports': 'ग्रेड और रिपोर्ट', 'Fee Management': 'शुल्क प्रबंधन', 'Library': 'पुस्तकालय', 'Messages': 'संदेश',
    'Manage your account preferences and portal settings.': 'अपनी खाता प्राथमिकताएँ और पोर्टल सेटिंग प्रबंधित करें।',
    'Theme': 'थीम', 'Applied across the portal': 'पूरे पोर्टल पर लागू', 'Light Mode': 'लाइट मोड', 'Dark Mode': 'डार्क मोड', 'System Default': 'सिस्टम डिफ़ॉल्ट',
    'Display Settings': 'प्रदर्शन सेटिंग', 'Items per page': 'प्रति पृष्ठ आइटम', 'Saved locally in this browser': 'इस ब्राउज़र में सहेजा गया',
    'Date format': 'दिनांक प्रारूप', 'Compact view': 'संक्षिप्त दृश्य', 'Tighten spacing on this Settings page': 'इस सेटिंग पृष्ठ पर अंतर कम करें',
    'These display choices are stored in this browser. Other portal modules do not currently read them.': 'ये प्रदर्शन विकल्प इस ब्राउज़र में संग्रहीत हैं। अन्य पोर्टल मॉड्यूल अभी इन्हें उपयोग नहीं करते।',
    'Notification Settings': 'सूचना सेटिंग', 'Email notifications': 'ईमेल सूचनाएँ', 'Portal notifications': 'पोर्टल सूचनाएँ',
    'Examination reminders': 'परीक्षा अनुस्मारक', 'Assignment reminders': 'असाइनमेंट अनुस्मारक', 'Announcement alerts': 'घोषणा अलर्ट',
    'Attendance alerts': 'उपस्थिति अलर्ट', 'Fee due reminders': 'शुल्क देय अनुस्मारक', 'Library due date reminders': 'पुस्तकालय देय तिथि अनुस्मारक',
    'Message notifications': 'संदेश सूचनाएँ', 'Not configured': 'कॉन्फ़िगर नहीं किया गया',
    'The current student portal has no notification preference service. No notification settings have been changed.': 'वर्तमान छात्र पोर्टल में सूचना प्राथमिकता सेवा उपलब्ध नहीं है। सूचना सेटिंग में कोई बदलाव नहीं किया गया है।',
    'This portal currently has no message or conversation API, so messages, recipients and message counts can’t be loaded or sent.': 'इस पोर्टल में अभी संदेश या बातचीत की API उपलब्ध नहीं है, इसलिए संदेश, प्राप्तकर्ता और संदेशों की संख्या लोड या भेजी नहीं जा सकती।',
    'Total Messages': 'कुल संदेश', 'Unread Messages': 'अपठित संदेश', 'Conversations': 'बातचीत', 'Last Message': 'अंतिम संदेश',
    'Unavailable': 'उपलब्ध नहीं', 'Messages': 'संदेश', 'Communicate with faculty, staff and fellow students.': 'शिक्षकों, कर्मचारियों और सहपाठियों से संवाद करें।',
    'Message summary': 'संदेश सारांश', 'Messaging unavailable': 'संदेश सेवा उपलब्ध नहीं', 'Messaging is not configured': 'संदेश सेवा कॉन्फ़िगर नहीं है',
    'New message': 'नया संदेश', 'Search conversations': 'बातचीत खोजें', 'No conversations to show': 'दिखाने के लिए कोई बातचीत नहीं',
    'Conversation history will appear here when messaging is available.': 'संदेश सेवा उपलब्ध होने पर बातचीत का इतिहास यहाँ दिखाई देगा।',
    'Selected conversation': 'चयनित बातचीत', 'Your messages, in one place': 'आपके सभी संदेश एक ही जगह', 'Select a conversation to view its history and reply.': 'इतिहास देखने और जवाब देने के लिए बातचीत चुनें।',
    'Messaging isn’t connected yet.': 'संदेश सेवा अभी जुड़ी नहीं है।', 'Write a message': 'संदेश लिखें', 'Message composer unavailable': 'संदेश लिखने की सुविधा उपलब्ध नहीं', 'Send message': 'संदेश भेजें',
  },
}

const LanguageContext = createContext({ language: 'en', setLanguage: () => {}, t: value => value })

function readLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    return LANGUAGE_OPTIONS.some(option => option.code === saved) ? saved : DEFAULT_LANGUAGE
  } catch { return DEFAULT_LANGUAGE }
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readLanguage)
  const setLanguage = code => {
    const next = LANGUAGE_OPTIONS.some(option => option.code === code) ? code : DEFAULT_LANGUAGE
    setLanguageState(next)
    try { localStorage.setItem(LANGUAGE_KEY, next) } catch { /* Keep the current choice for this session. */ }
  }

  useEffect(() => {
    const option = LANGUAGE_OPTIONS.find(item => item.code === language)
    document.documentElement.lang = option?.htmlLang || 'en'
  }, [language])

  const value = useMemo(() => ({
    language,
    setLanguage,
    t: text => studentTranslations[language]?.[String(text)] || translations[language]?.[String(text)] || extraTranslations[language]?.[String(text)] || String(text),
  }), [language])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  return useContext(LanguageContext)
}
