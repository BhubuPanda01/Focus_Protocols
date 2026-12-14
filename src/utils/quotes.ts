export interface DailyQuote {
  text: string;
  author: string;
  lang: 'EN' | 'HI';
}

export const DAILY_QUOTES: DailyQuote[] = [
  {
    text: 'कोशिश करने वालों की कभी हार नहीं होती; हर घंटा जो आज तुम पढ़ते हो, कल तुम्हारी पहचान बनेगा।',
    author: 'हरिवंश राय बच्चन (प्रेरित)',
    lang: 'HI',
  },
  {
    text: 'Discipline is choosing between what you want now and what you want most on 23 May 2027.',
    author: 'Kairo',
    lang: 'EN',
  },
  {
    text: 'सपने वो नहीं जो हम नींद में देखते हैं, सपने वो हैं जो हमें सोने नहीं देते।',
    author: 'डॉ. ए.पी.जे. अब्दुल कलाम',
    lang: 'HI',
  },
  {
    text: 'Small hours stacked silently every day build an unbreakable rank.',
    author: 'UPSC Focus Principle',
    lang: 'EN',
  },
  {
    text: 'मंज़िल उन्हीं को मिलती है, जिनके सपनों में जान होती है; पंख से कुछ नहीं होता, हौसलों से उड़ान होती है।',
    author: 'हिंदी सुविचार',
    lang: 'HI',
  },
  {
    text: 'You do not rise to the level of your goals; you fall to the level of your daily hours.',
    author: 'James Clear (Adapted)',
    lang: 'EN',
  },
  {
    text: 'जब तक न सफल हो, नींद चैन को त्यागो तुम; संघर्ष का मैदान छोड़ मत भागो तुम।',
    author: 'सोहन लाल द्विवेदी',
    lang: 'HI',
  },
  {
    text: 'One focused hour today is worth ten anxious hours tomorrow.',
    author: 'Kairo',
    lang: 'EN',
  },
  {
    text: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन — अपना पूरा ध्यान आज के अध्ययन और कर्म पर रखो।',
    author: 'श्रीमद्भगवद्गीता',
    lang: 'HI',
  },
  {
    text: 'Consistency beats intensity when the race is months long.',
    author: 'Kairo',
    lang: 'EN',
  },
  {
    text: 'वक्त सबको मिलता है ज़िन्दगी बदलने के लिए, पर ज़िन्दगी दोबारा नहीं मिलती वक्त बदलने के लिए।',
    author: 'हिंदी प्रेरणा',
    lang: 'HI',
  },
  {
    text: 'Protect your quiet mornings and your evening revisions—that is where officers are forged.',
    author: 'Kairo',
    lang: 'EN',
  },
  {
    text: 'कठिन परिश्रम का कोई विकल्प नहीं है; आज की मेहनत कल का आत्मविश्वास है।',
    author: 'हिंदी सुविचार',
    lang: 'HI',
  },
  {
    text: 'Do not count the days; make every hour on the clock count.',
    author: 'Kairo',
    lang: 'EN',
  },
  {
    text: 'जो अपने कदमों की काबिलियत पर विश्वास रखते हैं, वही अक्सर मंज़िल पर पहुँचते हैं।',
    author: 'हिंदी प्रेरणा',
    lang: 'HI',
  },
  {
    text: 'When you feel tired, remember why you started this journey to LBSNAA.',
    author: 'Kairo',
    lang: 'EN',
  },
  {
    text: 'रख हौसला वो मंज़र भी आएगा, प्यासे के पास चलकर समंदर भी आएगा।',
    author: 'हिंदी सुविचार',
    lang: 'HI',
  },
  {
    text: 'Stay patient, stay humble, and keep stacking the hours.',
    author: 'Kairo',
    lang: 'EN',
  },
  {
    text: 'असफलता एक चुनौती है, इसे स्वीकार करो; क्या कमी रह गई, देखो और सुधार करो।',
    author: 'सोहन लाल द्विवेदी',
    lang: 'HI',
  },
  {
    text: 'Greatness is a lot of small things done well, day after day.',
    author: 'Ray Lewis',
    lang: 'EN',
  },
  {
    text: 'खुद को इतना मजबूत बनाओ कि कोई भी कठिनाई तुम्हारे संकल्प को डिगा न सके।',
    author: 'हिंदी प्रेरणा',
    lang: 'HI',
  },
  {
    text: 'Focus on the next 60 minutes. The marathon takes care of itself.',
    author: 'Kairo',
    lang: 'EN',
  },
  {
    text: 'निरंतर अभ्यास से ही साधारण व्यक्ति असाधारण परिणाम प्राप्त करता है।',
    author: 'हिंदी सुविचार',
    lang: 'HI',
  },
  {
    text: 'Calm mind, steady clock, relentless execution.',
    author: 'Kairo',
    lang: 'EN',
  },
];

/**
 * Deterministically picks one quote per local calendar day (YYYY-MM-DD).
 */
export function getDailyQuote(nowMs: number = Date.now()): DailyQuote {
  const d = new Date(nowMs);
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  return DAILY_QUOTES[seed % DAILY_QUOTES.length];
}
