import { SupportedLanguage } from '../types/ingredient';

export interface OfflineAskQaEntry {
  match: RegExp;
  answers: Record<SupportedLanguage, string>;
}

export const OFFLINE_ASK_QAS: OfflineAskQaEntry[] = [
  {
    match: /protein|प्रोटीन|प्रथिने/i,
    answers: {
      en: `### High-Protein Indian Snack Options

| Snack | Protein (per 30 g) | Why it works |
| --- | --- | --- |
| **Roasted Chana (Bengal Gram)** | ~6.5 g | High fibre, slow-digesting, zero palm oil |
| **Dry-Roasted Peanuts** | ~7.5 g | Healthy monounsaturated fats and satiety |
| **Moong Dal Chilla / Roasted Soy Nuts** | ~8–11 g | Clean plant protein without synthetic INS enhancers |
| **Sprouted Moong Chaat** | ~6 g | Low calorie, naturally hydrating |

**Tip:** Check packaged snacks for *less than 5 g sugar* and *no palmolein oil* in the first 3 ingredients. *Informational guidance only, not medical advice.*`,
      hi: `### उच्च प्रोटीन वाले भारतीय स्नैक्स

| स्नैक | प्रोटीन (प्रति 30 ग्राम) | मुख्य लाभ |
| --- | --- | --- |
| **भुना चना** | ~6.5 g | उच्च फाइबर और पाम ऑयल रहित |
| **सूखी भुनी मूंगफली** | ~7.5 g | स्वस्थ फैट और लंबे समय तक पेट भरा रखता है |
| **भुने सोया नट्स / मूंग दाल चीला** | ~8–11 g | बिना सिंथेटिक एडिटिव्स के शुद्ध प्रोटीन |

*यह केवल सामान्य पोषण जानकारी है, चिकित्सीय सलाह नहीं।*`,
      mr: `### जास्त प्रथिने असलेले भारतीय स्नॅक्स

| स्नॅक | प्रथिने (प्रति 30 ग्रॅम) | फायदे |
| --- | --- | --- |
| **भाजलेले चणे (फुटाणे)** | ~6.5 g | भरपूर फायबर आणि पाम ऑइल विरहित |
| **भाजलेले शेंगदाणे** | ~7.5 g | आरोग्यदायी स्निग्धांश आणि ऊर्जा |
| **मूग डाळ चिला / रोस्टेड सोया नट्स** | ~8–11 g | कृत्रिम घटकांशिवाय उत्तम प्रथिने |

*ही केवळ माहितीसाठी आहे, वैद्यकीय सल्ला नाही.*`,
    },
  },
  {
    match: /palm oil|पाम ऑयल|पाम ऑइल/i,
    answers: {
      en: `### Why Palm Oil Is Flagged on Packaged Labels
- **High Saturated Fat (~50%):** Frequent intake of refined palmolein oil can raise LDL ("bad") cholesterol over time.
- **Repeated Heating & Processing:** Ultra-processed snacks fried in palm oil often pair it with synthetic antioxidants like **TBHQ (INS 319)** to extend shelf life.
- **Better Swaps:** Look for **cold-pressed groundnut, mustard, rice bran, or sunflower oil** or air-roasted / baked snacks.

*Informational guidance only, not medical advice; consult a doctor for heart or cholesterol concerns.*`,
      hi: `### पैकेज्ड स्नैक्स में पाम ऑयल की चिंता क्यों?
- **अधिक सैचुरेटेड फैट (~50%):** नियमित रूप से रिफाइंड पामोलीन ऑयल खाने से LDL कोलेस्ट्रॉल बढ़ सकता है।
- **अत्यधिक प्रोसेसिंग:** तले हुए स्नैक्स में इसे अक्सर **TBHQ (INS 319)** जैसे प्रिजर्वेटिव के साथ उपयोग किया जाता है।
- **बेहतर विकल्प:** कोल्ड-प्रेस्ड मूंगफली, सरसों या सूरजमुखी तेल और भुने हुए स्नैक्स चुनें।

*यह केवल जानकारी है, चिकित्सीय सलाह नहीं। हृदय या कोलेस्ट्रॉल के लिए डॉक्टर से सलाह लें।*`,
      mr: `### पाम ऑइल आरोग्यासाठी का टाळावे?
- **जास्त सॅचुरेटेड फॅट (~50%):** रिफाइंड पामोलिन तेलाचे नियमित सेवन LDL कोलेस्ट्रॉल वाढवू शकते.
- **अतिप्रक्रिया आणि प्रिझर्व्हेटिव्ह्ज:** यासोबत अनेकदा **TBHQ (INS 319)** सारखे कृत्रिम घटक वापरले जातात.
- **चांगले पर्याय:** कोल्ड-प्रेस्ड शेंगदाणा, मोहरी किंवा सूर्यफूल तेल व भाजलेले पदार्थ निवडा.

*ही केवळ सामान्य माहिती आहे; वैद्यकीय समस्यांसाठी डॉक्टरांचा सल्ला घ्या.*`,
    },
  },
  {
    match: /maida|मैदा/i,
    answers: {
      en: `### Is Maida (Refined Wheat Flour) Bad for Kids?
Maida is stripped of bran and germ during milling, leaving fast-digesting starch with **very low dietary fibre (~2.7 g vs 12 g in whole wheat)**.
- **Occasional treat vs daily staple:** Occasional biscuits or noodles are generally fine for active kids, but daily consumption causes quick blood-sugar spikes and displaces protein, iron, and fibre.
- **What to look for instead:** Whole wheat atta, rolled oats, ragi (finger millet), or jowar snacks.

*Informational guidance only, not medical advice; consult a pediatrician for child nutrition plans.*`,
      hi: `### क्या बच्चों के लिए मैदा नुकसानदायक है?
मैदा रिफाइन करते समय गेहूं का चोकर और फाइबर निकल जाता है, जिससे यह बहुत जल्दी पचने वाले स्टार्च में बदल जाता है।
- **कभी-कभार बनाम रोज़ाना:** कभी-कभार खाना ठीक है, लेकिन रोज़ाना मैदे वाले स्नैक्स देने से शुगर तेजी से बढ़ती है और फाइबर व आयरन की कमी हो सकती है।
- **बेहतर विकल्प:** साबुत आटा, ओट्स, रागी या ज्वार से बने स्नैक्स चुनें।

*यह केवल जानकारी है; बच्चों के आहार के लिए बाल रोग विशेषज्ञ से सलाह लें।*`,
      mr: `### लहान मुलांसाठी मैदा वाईट आहे का?
मैदा तयार करताना गव्हातील फायबर आणि कोंडा काढला जातो, त्यामुळे तो लवकर पचून रक्तातील साखर वेगाने वाढवतो.
- **कधीतरी विरुद्ध दररोज:** कधीतरी खाणे ठीक आहे, पण रोज मैद्याचे पदार्थ दिल्यास पोषकतत्त्वांची कमतरता भासू शकते.
- **चांगले पर्याय:** संपूर्ण गव्हाचे पीठ, ओट्स, नाचणी (रागी) किंवा ज्वारीचे पदार्थ निवडा.

*ही केवळ माहिती आहे; मुलांच्या आहारासाठी डॉक्टरांचा सल्ला घ्या.*`,
    },
  },
  {
    match: /621|msg|glutamate/i,
    answers: {
      en: `### What Does INS 621 Mean?
**INS 621** is **Monosodium Glutamate (MSG)**, an FSSAI-permitted flavour enhancer that boosts savoury *umami* taste in instant noodles, soup mixes, and chips.
- **Safety rating:** Classified as **Caution** — regulatory bodies allow it within limits, though sensitive individuals may notice headaches, flushing, or excess thirst, and it adds hidden sodium.
- **Tip:** Watch also for related enhancers like **INS 635** (*Disodium 5'-Ribonucleotides*) and **hydrolysed vegetable/soy protein** used in "No Added MSG" products.

*Informational guidance only, not medical advice.*`,
      hi: `### INS 621 का क्या मतलब है?
**INS 621** **मोनोसोडियम ग्लूटामेट (MSG)** है — यह एक FSSAI अनुमत फ्लेवर एन्हांसर है जो नूडल्स, सूप और चिप्स का स्वाद बढ़ाता है।
- **सावधानी:** सीमित मात्रा में अनुमति है, लेकिन संवेदनशील लोगों को सिरदर्द या अधिक सोडियम की समस्या हो सकती है।
- **टिप:** "No Added MSG" वाले पैकेट में भी **INS 635** या **हाइड्रोलाइज्ड सोया प्रोटीन** की जांच करें।

*यह केवल सामान्य जानकारी है, चिकित्सीय सलाह नहीं।*`,
      mr: `### INS 621 चा अर्थ काय आहे?
**INS 621** म्हणजे **मोनोसोडियम ग्लुटामेट (MSG)**. हा नूडल्स, सूप आणि चिप्सची चव वाढवणारा FSSAI-मान्यताप्राप्त घटक आहे.
- **सावधगिरी:** मर्यादित प्रमाणात परवानगी असली तरी संवेदनशील व्यक्तींना डोकेदुखी किंवा अतिरिक्त सोडियमचा त्रास होऊ शकतो.
- **टीप:** "No Added MSG" लिहिलेल्या उत्पादनांमध्येही **INS 635** तपासा.

*ही केवळ माहितीसाठी आहे, वैद्यकीय सल्ला नाही.*`,
    },
  },
  {
    match: /diabetic|diabetes|डायबिटीज|मधुमेह/i,
    answers: {
      en: `### Diabetes-Friendly Indian Breakfast Ideas

| Meal Idea | Why it helps |
| --- | --- |
| **Moong Dal Chilla + Mint Chutney** | High plant protein, low glycemic load |
| **Vegetable Oats / Dalia Upma** | Soluble fibre slows glucose absorption |
| **Besan Chilla with Spinach & Paneer** | Steady energy with minimal refined carbs |
| **2 Boiled Eggs / Paneer Bhurji + Multigrain Toast** | Balanced protein + fat buffer |

**Label rule:** Avoid hidden sugars like *invert sugar syrup, maltodextrin, liquid glucose,* and *dextrose*. *Informational only — always consult your doctor or dietitian for diabetes meal planning.*`,
      hi: `### डायबिटीज के लिए स्वस्थ भारतीय नाश्ता

| नाश्ता | लाभ |
| --- | --- |
| **मूंग दाल चीला + हरी चटनी** | उच्च प्रोटीन, कम ग्लाइसेमिक लोड |
| **सब्ज़ी ओट्स या दलिया उपमा** | घुलनशील फाइबर शुगर धीरे बढ़ाता है |
| **पालक और पनीर के साथ बेसन चीला** | कम रिफाइंड कार्ब्स और संतुलित ऊर्जा |

*यह केवल सामान्य जानकारी है; डायबिटीज प्रबंधन के लिए अपने डॉक्टर से अवश्य सलाह लें।*`,
      mr: `### मधुमेहींसाठी आरोग्यदायी भारतीय नाश्ता

| पर्याय | फायदा |
| --- | --- |
| **मूग डाळ चिला + पुदिना चटणी** | भरपूर प्रथिने आणि कमी ग्लायसेमिक लोड |
| **भाज्यांचा ओट्स किंवा दलिया उपमा** | विद्राव्य फायबरमुळे साखर हळू वाढते |
| **पालक-पनीर बेसन चिला** | कमी रिफाइंड कार्ब्स आणि स्थिर ऊर्जा |

*ही केवळ सामान्य माहिती आहे; मधुमेहासाठी कृपया डॉक्टरांचा सल्ला घ्या.*`,
    },
  },
  {
    match: /nutrition label|read.*label|न्यूट्रिशन लेबल|पोषण लेबल/i,
    answers: {
      en: `### How to Read a Packaged Nutrition Label in 4 Steps
1. **Check Serving Size first:** Many packets list nutrition per *20 g or 30 g*, even when a whole pack is 75–100 g.
2. **Read the first 3 ingredients:** Ingredients are listed by weight from highest to lowest — avoid products starting with **sugar, maida, or palm oil**.
3. **Compare Sugar & Sodium vs Daily Limits:** WHO recommends under **25 g added sugar** and **2,000 mg sodium** per day for adults.
4. **Spot INS / E-numbers:** Look out for synthetic colours (**INS 102, 110, 129**) and preservatives (**INS 211, 319**).

*Informational guidance only, not medical advice.*`,
      hi: `### न्यूट्रिशन लेबल पढ़ने के 4 आसान चरण
1. **सर्विंग साइज जांचें:** अक्सर पैकेट पर पोषण पूरे पैकेट के बजाय *20–30 ग्राम* प्रति सर्विंग दिया होता है।
2. **शुरुआती 3 सामग्री देखें:** जो सबसे पहले लिखा है उसकी मात्रा सबसे ज्यादा होती है (चीनी, मैदा या पाम ऑयल से बचें)।
3. **चीनी और सोडियम देखें:** प्रतिदिन **25 ग्राम से कम अतिरिक्त चीनी** और **2,000 mg से कम सोडियम** बेहतर है।
4. **INS नंबर पहचानें:** **INS 110, 211, 319** जैसे एडिटिव्स पर ध्यान दें।

*यह केवल सामान्य जानकारी है, चिकित्सीय सलाह नहीं।*`,
      mr: `### पोषण लेबल वाचण्याच्या 4 सोप्या पायऱ्या
1. **सर्व्हिंग साइज पहा:** बऱ्याचदा माहिती संपूर्ण पॅकेटऐवजी *20–30 ग्रॅम* साठी दिलेली असते.
2. **पहिले 3 घटक तपासा:** यादीतील पहिले घटक सर्वाधिक प्रमाणात असतात — **साखर, मैदा किंवा पाम ऑइल** टाळा.
3. **साखर व सोडियम मर्यादा:** दिवसातून **25 ग्रॅमपेक्षा कमी साखर** आणि **2,000 mg पेक्षा कमी सोडियम** उत्तम.
4. **INS कोड्स तपासा:** **INS 110, 211, 319** यांसारखे कृत्रिम घटक ओळखा.

*ही केवळ माहितीसाठी आहे, वैद्यकीय सल्ला नाही.*`,
    },
  },
  {
    match: /further checking|needs checking|unverified|अतिरिक्त जांच|अधिक तपासणी/i,
    answers: {
      en: `### Ingredients That Require Further Checking
- Any item without a confident match in our **FSSAI / WHO / EFSA** database or standard culinary list is labelled **Unverified / needs checking** in **grey**—it is **never** marked harmful automatically.
- **Common reasons:** an unrecognized or unlisted **INS / E-number**, blurry or truncated OCR text on a curved wrapper, or generic wording like *"Permitted Class II Preservative"* without a code.
- **What to do:** Check the **"Ingredients that need further checking"** card on the Result page and compare that entry against the physical packet print.`,
      hi: `### किन सामग्रियों की अतिरिक्त जांच आवश्यक है?
- जिन सामग्रियों का हमारे **FSSAI / WHO / EFSA** डेटाबेस से पक्का मिलान नहीं हो पाता, उन्हें **ग्रे (Unverified / needs checking)** दिखाया जाता है—उन्हें अपने आप नुकसानदायक नहीं माना जाता।
- **मुख्य कारण:** अज्ञात **INS / E-कोड**, पैकेट पर धुंधला या कटा हुआ प्रिंट, या बिना कोड के सामान्य घोषणा।
- **सुझाव:** परिणाम पृष्ठ पर **"अतिरिक्त जांच आवश्यक सामग्री"** अनुभाग देखें और पैकेट के प्रिंट से मिलान करें।`,
      mr: `### कोणत्या घटकांची अधिक तपासणी करणे आवश्यक आहे?
- **FSSAI / WHO / EFSA** डेटाबेसशी खात्रीशीर जुळणी न होणाऱ्या घटकांना **राखाडी (Unverified / needs checking)** लेबल दिले जाते—ते आपोआप हानिकारक मानले जात नाहीत.
- **सामान्य कारणे:** अनोळखी **INS / E-कोड**, पॅकेटवरील अस्पष्ट किंवा कापलेला मजकूर, किंवा कोडशिवाय सामान्य नोंद.
- **उपाय:** निकाल पृष्ठावरील **"पुढील तपासणी आवश्यक घटक"** विभाग तपासा आणि पॅकेटवरील मूळ मजकूर पहा.`,
    },
  },
];

export function matchOfflineAskResponse(
  query: string,
  lang: SupportedLanguage
): string | null {
  for (const item of OFFLINE_ASK_QAS) {
    if (item.match.test(query)) {
      return item.answers[lang] || item.answers.en;
    }
  }
  return null;
}
