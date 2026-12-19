import i18n from "i18next";
import { initReactI18next } from "react-i18next";

const resources = {
  en: {
    translation: {
      brand: "CareSetu",
      tagline: "Your History. Every Hospital. Better Care.",
      syntheticBanner:
        "Synthetic Demonstration Only — All patient records are fictional. AI-assisted summaries are decision-support notes, not verified medical diagnoses.",
      nav: {
        dashboard: "Dashboard",
        visitNew: "Record Visit",
        timeline: "Timeline",
        briefing: "30s Briefing",
        safety: "Safety Shield",
        medications: "Medications",
        passport: "CarePassport",
        privacy: "Privacy & Memory",
        logout: "Logout",
      },
      auth: {
        heroTitle: "Continuity of Care Across Every Hospital",
        heroSubtitle:
          "Patients carry their verified allergies, prescriptions, and lab history safely between SSKM, NRS, Medical College Kolkata, and beyond — powered by Geniffy persistent memory.",
        tryDemo: "Try Demo Patient",
        patientCode: "Patient Code",
        pin: "4-Digit PIN",
        signIn: "Sign In",
        signingIn: "Signing in...",
        problemTitle: "Why CareSetu?",
        problem1: "Paper files get lost between hospital referrals, risking severe allergy clashes.",
        problem2: "Duplicate blood tests waste time and money when prior reports aren't visible.",
        problem3: "Patients own their memory: consent, QR sharing, and 1-click deletion.",
      },
      common: {
        loading: "Loading...",
        retry: "Retry Sync",
        save: "Save",
        cancel: "Cancel",
        synced: "Geniffy Synced",
        pending: "Sync Pending",
        failed: "Sync Failed",
        untrustedNote: "Untrusted Factual Note (Verify Clinically)",
        clinicalDisclaimer:
          "Clinical decision-support demonstration only — not a medical diagnosis or prescription approval. Clinician review is required.",
      },
      dashboard: {
        title: "Patient Overview",
        latestVisit: "Latest Hospital Visit",
        noVisits: "No hospital visits recorded yet.",
        activeMeds: "Active Medications",
        allergies: "Documented Allergies",
        recentTests: "Recent Medical Tests",
        quickActions: "Quick Actions",
        syncStatus: "Geniffy Memory Status",
      },
      briefing: {
        title: "30-Second Doctor Briefing",
        subtitle: "Recalls patient context from Geniffy before generating the cross-hospital summary.",
        hospitalLabel: "Current Hospital",
        reasonLabel: "Reason for Consultation",
        generateBtn: "Generate 30s Briefing",
        criticalAllergies: "Critical Allergies",
        activeMeds: "Active Medications",
        recentTests: "Recent Tests",
        geniffyMemory: "Geniffy Recalled Memory",
        contradictions: "Cross-Hospital Contradictions",
        moreDetails: "View Full Visit & Provenance Details",
      },
      safety: {
        title: "CareSetu Safety Shield",
        subtitle: "Deterministic checks for potential allergy clashes and recently repeated tests.",
        proposedMeds: "Proposed Medicines (comma-separated)",
        proposedTests: "Proposed Tests (comma-separated)",
        runCheck: "Run Safety Check",
        noAlerts:
          "No allergy clashes or recent duplicate tests flagged in our demonstration rule set. Note: Absence of an alert does NOT guarantee a prescription is medically safe.",
      },
      privacy: {
        title: "Privacy & Memory Control",
        consentTitle: "Patient Consent Controls",
        rememberTitle: "What does CareSetu remember? (Geniffy context)",
        deleteTitle: "Forget Me / Delete All History",
        deleteWarning:
          "This permanently deletes your Geniffy memory space, cancels pending syncs, revokes CarePassport tokens, and purges clinical records.",
        deleteConfirm: "Type DELETE to confirm permanent deletion",
        deleteBtn: "Delete My History",
      },
    },
  },
  bn: {
    translation: {
      brand: "CareSetu (কেয়ারসেতু)",
      tagline: "আপনার চিকিৎসার ইতিহাস। প্রতিটি হাসপাতালে। আরও নিরাপদ চিকিৎসা।",
      syntheticBanner:
        "শুধুমাত্র সিন্থেটিক ডেমো — সমস্ত রোগীর তথ্য কাল্পনিক। AI সারাংশ শুধুমাত্র সহায়ক তথ্য, চিকিৎসকের সিদ্ধান্তের বিকল্প নয়।",
      nav: {
        dashboard: "ড্যাশবোর্ড",
        visitNew: "ভিজিট লিখুন",
        timeline: "টাইমলাইন",
        briefing: "৩০ সেকেন্ড ব্রিফিং",
        safety: "সেফটি শিল্ড",
        medications: "ওষুধের তালিকা",
        passport: "কেয়ারপাসপোর্ট",
        privacy: "গোপনীয়তা ও মেমরি",
        logout: "লগআউট",
      },
      auth: {
        heroTitle: "প্রতিটি হাসপাতালে চিকিৎসার ধারাবাহিকতা",
        heroSubtitle:
          "SSKM, NRS বা মেডিকেল কলেজ কলকাতা — যেকোনো হাসপাতালে আপনার অ্যালার্জি, ওষুধ ও পরীক্ষার ইতিহাস নিরাপদে সঙ্গে রাখুন।",
        tryDemo: "ডেমো রোগী ব্যবহার করুন",
        patientCode: "রোগীর কোড",
        pin: "৪-অঙ্কের পিন",
        signIn: "সাইন ইন করুন",
        signingIn: "লগইন হচ্ছে...",
        problemTitle: "কেন CareSetu?",
        problem1: "হাসপাতাল রেফারেলের সময় কাগজপত্র হারিয়ে গিয়ে অ্যালার্জির ঝুঁকি তৈরি হয়।",
        problem2: "আগের রিপোর্ট না থাকায় একই রক্ত পরীক্ষা বারবার করতে হয়।",
        problem3: "আপনার তথ্যের সম্পূর্ণ নিয়ন্ত্রণ: সম্মতি, QR শেয়ারিং এবং সম্পূর্ণ মুছে ফেলা।",
      },
      common: {
        loading: "লোড হচ্ছে...",
        retry: "পুনরায় সিঙ্ক করুন",
        save: "সংরক্ষণ করুন",
        cancel: "বাতিল",
        synced: "Geniffy সিঙ্ক সম্পন্ন",
        pending: "সিঙ্ক অপেক্ষমাণ",
        failed: "সিঙ্ক ব্যর্থ",
        untrustedNote: "সহায়ক নোট (চিকিৎসক দ্বারা যাচাই আবশ্যক)",
        clinicalDisclaimer:
          "শুধুমাত্র ক্লিনিক্যাল ডিসিশন-সাপোর্ট ডেমো — এটি চিকিৎসা পরামর্শ বা প্রেসক্রিপশন অনুমোদন নয়। চিকিৎসকের পর্যালোচনা আবশ্যক।",
      },
      dashboard: {
        title: "রোগীর সারসংক্ষেপ",
        latestVisit: "সর্বশেষ হাসপাতাল ভিজিট",
        noVisits: "এখনো কোনো হাসপাতাল ভিজিট সংরক্ষিত হয়নি।",
        activeMeds: "চলমান ওষুধ",
        allergies: "নথিভুক্ত অ্যালার্জি",
        recentTests: "সাম্প্রতিক পরীক্ষা",
        quickActions: "দ্রুত পদক্ষেপ",
        syncStatus: "Geniffy মেমরি অবস্থা",
      },
      briefing: {
        title: "৩০-সেকেন্ড ডক্টর ব্রিফিং",
        subtitle: "সারাংশ তৈরির আগে Geniffy থেকে পূর্ববর্তী ইতিহাস পুনরুদ্ধার করা হয়।",
        hospitalLabel: "বর্তমান হাসপাতাল",
        reasonLabel: "পরামর্শের কারণ",
        generateBtn: "ব্রিফিং তৈরি করুন",
        criticalAllergies: "গুরুত্বপূর্ণ অ্যালার্জি",
        activeMeds: "চলমান ওষুধ",
        recentTests: "সাম্প্রতিক পরীক্ষা",
        geniffyMemory: "Geniffy থেকে প্রাপ্ত মেমরি",
        contradictions: "হাসপাতাল-ভিত্তিক তথ্যে অসঙ্গতি",
        moreDetails: "সম্পূর্ণ ভিজিট ও উৎস দেখুন",
      },
      safety: {
        title: "CareSetu সেফটি শিল্ড",
        subtitle: "অ্যালার্জি সংঘর্ষ এবং সাম্প্রতিক পুনরাবৃত্তি পরীক্ষার সতর্কতা।",
        proposedMeds: "প্রস্তাবিত ওষুধ (কমা দিয়ে লিখুন)",
        proposedTests: "প্রস্তাবিত পরীক্ষা (কমা দিয়ে লিখুন)",
        runCheck: "সেফটি চেক চালান",
        noAlerts:
          "ডেমো নিয়মে কোনো অ্যালার্জি সংঘর্ষ বা পুনরাবৃত্তি পরীক্ষা পাওয়া যায়নি। সতর্কতা না থাকার অর্থ এই নয় যে ওষুধটি সম্পূর্ণ নিরাপদ।",
      },
      privacy: {
        title: "গোপনীয়তা ও মেমরি নিয়ন্ত্রণ",
        consentTitle: "রোগীর সম্মতি নিয়ন্ত্রণ",
        rememberTitle: "CareSetu কী মনে রেখেছে? (Geniffy context)",
        deleteTitle: "আমার সমস্ত ইতিহাস মুছে ফেলুন",
        deleteWarning:
          "এটি স্থায়ীভাবে আপনার Geniffy মেমরি, পেন্ডিং সিঙ্ক, কেয়ারপাসপোর্ট টোকেন এবং সমস্ত ক্লিনিক্যাল তথ্য মুছে ফেলবে।",
        deleteConfirm: "স্থায়ীভাবে মুছতে DELETE লিখুন",
        deleteBtn: "ইতিহাস মুছে ফেলুন",
      },
    },
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export default i18n;
