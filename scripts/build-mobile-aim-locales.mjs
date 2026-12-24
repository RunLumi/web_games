import { readFileSync, writeFileSync } from 'node:fs';
import { localeIds } from '../src/lib/i18n/locales.ts';

// Short machine-draft lines are intentionally visual-first. Existing reviewed-shape game packs
// provide the site's translated controls; these two fields carry this game's localized intent.
const lines = String.raw`
en|Aim Trainer|Tap 30 targets fast. Check your time and accuracy.
es-419|Entrenador de puntería|Toca 30 objetivos. Mide tu tiempo y precisión.
zh-hans|瞄准训练|快速点击 30 个目标，查看用时和准确率。
hi|निशाना अभ्यास|30 निशानों पर तेज़ी से टैप करें। समय और सटीकता देखें।
ar|مدرب التصويب|المس 30 هدفًا بسرعة، ثم راجع وقتك ودقتك.
fr|Entraînement à la visée|Touchez 30 cibles. Mesurez votre temps et votre précision.
ur|نشانہ بازی کی مشق|30 اہداف کو تیزی سے چھوئیں۔ وقت اور درستگی دیکھیں۔
bn|লক্ষ্যভেদ প্রশিক্ষণ|৩০টি লক্ষ্য দ্রুত ট্যাপ করুন। সময় ও নির্ভুলতা দেখুন।
pt-br|Treino de mira|Toque em 30 alvos. Veja seu tempo e precisão.
pa|ਨਿਸ਼ਾਨਾ ਅਭਿਆਸ|30 ਨਿਸ਼ਾਨਿਆਂ 'ਤੇ ਤੇਜ਼ੀ ਨਾਲ ਟੈਪ ਕਰੋ। ਸਮਾਂ ਤੇ ਸਹੀਪਣ ਵੇਖੋ।
ru|Тренажёр прицеливания|Попадите по 30 мишеням. Сравните время и точность.
sw|Mazoezi ya kulenga|Gusa shabaha 30 kwa haraka. Angalia muda na usahihi wako.
id|Latihan bidik|Ketuk 30 target secepat mungkin. Lihat waktu dan akurasi.
de|Zieltraining|Tippe 30 Ziele an. Prüfe deine Zeit und Trefferquote.
ja|エイムトレーナー|30個のターゲットをタップ。タイムと命中率をチェック。
te|గురి సాధన|30 లక్ష్యాలను వేగంగా తాకండి. సమయం, కచ్చితత్వం చూడండి.
mr|नेमबाजीचा सराव|३० लक्ष्यांवर पटकन टॅप करा. वेळ आणि अचूकता पाहा.
jv|Latihan mbidik|Tutul 30 target kanthi cepet. Delengen wektu lan akurasi.
fa|تمرین نشانه‌گیری|۳۰ هدف را سریع لمس کنید. زمان و دقت خود را ببینید.
ta|குறிபார்க்கும் பயிற்சி|30 இலக்குகளை வேகமாகத் தொடுங்கள். நேரம், துல்லியத்தைப் பாருங்கள்.
vi|Luyện ngắm bắn|Chạm nhanh 30 mục tiêu. Xem thời gian và độ chính xác.
tr|Nişan alma antrenmanı|30 hedefe dokun. Süreni ve isabet oranını gör.
wuu|瞄准练习|快速点击 30 个目标，查看用时和准确率。
yue|瞄準訓練|快速撳中 30 個目標，睇吓用時同準確度。
ko|에임 트레이너|표적 30개를 빠르게 누르고 시간과 정확도를 확인하세요.
arz|مدرب التصويب|المس 30 هدفًا بسرعة، ثم راجع وقتك ودقتك.
fil|Pagsasanay sa pagpuntirya|Pindutin ang 30 target. Tingnan ang oras at katumpakan.
gu|નિશાન સાધવાની કસરત|30 લક્ષ્યોને ઝડપથી ટૅપ કરો. સમય અને ચોકસાઈ જુઓ.
it|Allenamento di mira|Tocca 30 bersagli. Controlla tempo e precisione.
ps|د نښه ویشتلو تمرین|۳۰ موخې ژر ووهئ. خپل وخت او کره‌والی وګورئ.
th|ฝึกเล็งเป้า|แตะเป้าหมาย 30 จุดให้เร็ว แล้วดูเวลาและความแม่นยำ
kn|ಗುರಿ ಹಿಡಿಯುವ ಅಭ್ಯಾಸ|30 ಗುರಿಗಳನ್ನು ವೇಗವಾಗಿ ತಟ್ಟಿ. ಸಮಯ ಮತ್ತು ನಿಖರತೆಯನ್ನು ನೋಡಿ.
pcm|Aim trainer|Tap 30 target fast. Check your time and accuracy.
ml|ലക്ഷ്യം വെക്കൽ പരിശീലനം|30 ലക്ഷ്യങ്ങളിൽ വേഗത്തിൽ ടാപ്പ് ചെയ്യൂ. സമയവും കൃത്യതയും നോക്കൂ.
or|ଲକ୍ଷ୍ୟଭେଦ ଅଭ୍ୟାସ|30ଟି ଲକ୍ଷ୍ୟକୁ ଶୀଘ୍ର ଟ୍ୟାପ୍ କରନ୍ତୁ। ସମୟ ଓ ସଠିକତା ଦେଖନ୍ତୁ।
apc|مدرب التصويب|المس 30 هدف بسرعة، وشوف وقتك ودقتك.
am|የዒላማ ልምምድ|30 ዒላማዎችን በፍጥነት ይንኩ። ጊዜዎንና ትክክለኛነትዎን ይመልከቱ።
om|Leenjii kaayyoo|Galma 30 saffisaan tuqi. Yeroo fi sirrummaa kee ilaali.
ha|Horon niyya|Taɓa manufa 30 da sauri. Duba lokacinka da daidaito.
sd|نشاني بازي جي مشق|30 هدفن کي جلدي ڇهو. وقت ۽ درستي ڏسو.
hsn|瞄准练习|快速点中 30 个目标，查看用时和准确度。
pl|Trening celowania|Traf w 30 celów. Sprawdź czas i celność.
nan|瞄準訓練|快速點中 30 個目標，查看時間和準確度。
arq|مدرب التصويب|المس 30 هدف بسرعة، وراجع وقتك ودقتك.
ms|Latihan membidik|Sentuh 30 sasaran dengan pantas. Semak masa dan ketepatan.
bho|निशाना साधे के अभ्यास|30 निशाना जल्दी छुईं। समय आ सटीकता देखीं।
my|ပစ်မှတ်ချိန် လေ့ကျင့်ခန်း|ပစ်မှတ် ၃၀ ခုကို မြန်မြန်ထိပါ။ အချိန်နှင့် တိကျမှုကို ကြည့်ပါ။
hak|瞄準訓練|快速點中 30 個目標，查看時間和準確度。
uz|Nishonga olish mashqi|30 nishonga tez teging. Vaqt va aniqlikni ko‘ring.
su|Latihan ngarahkeun|Toél 30 udagan kalayan gancang. Tingali waktos jeung akurasi.
ary|مدرب التصويب|لمس 30 هدف بسرعة. شوف الوقت والدقة ديالك.
az|Nişanalma məşqi|30 hədəfə tez toxun. Vaxtını və dəqiqliyini yoxla.
nl|Richttraining|Tik 30 doelen aan. Bekijk je tijd en nauwkeurigheid.
yo|Ìdánilẹ́kọ̀ọ́ ìfojúsùn|Fọwọ́ kan ibi-afẹ́ 30 kíákíá. Wo àkókò àti ìpéye rẹ.
apd|مدرب التصويب|المس 30 هدف بسرعة، وشوف وقتك ودقتك.
ig|Ọzụzụ ịtụ ebe|Metụ ebe ebumnuche 30 ngwa ngwa. Lelee oge na izi ezi gị.
skr|نشانہ بازی دی مشق|30 نشانے جلدی چھوو۔ اپنا وقت تے درستی ویکھو۔
mg|Fanazarantena mikendry|Tsindrio haingana ireo tanjona 30. Jereo ny fotoana sy ny fahamarinan-toerana.
awa|निशाना लगाए का अभ्यास|30 निशाना जल्दी छुईं। समय आ सटीकता देखीं।
ceb|Ensayo sa pagpuntirya|Pislita ang 30 ka target. Tan-awa ang oras ug katukma.
uk|Тренування прицілювання|Влуч у 30 цілей. Перевір час і точність.
so|Tababarka beegsiga|Taabo 30 bartilmaameed si degdeg ah. Eeg waqtiga iyo saxnaanta.
gan|瞄准练习|快速点中 30 个目标，查看用时和准确度。
bar|Zieltraining|Tipp 30 Ziele o. Schau auf Zeit und Trefferquote.
ne|लक्ष्य साधना|३० लक्ष्यलाई छिटो ट्याप गर्नुहोस्। समय र सटीकता हेर्नुहोस्।
mai|निशाना लगाबै के अभ्यास|30 लक्ष्य पर जल्दी टैप करू। समय आ सटीकता देखू।
ro|Antrenament de ochire|Atinge 30 de ținte. Verifică timpul și precizia.
ny|Masewera olunjika|Dinani zigoli 30 mwachangu. Onani nthawi ndi kulondola.
as|লক্ষ্যভেদ অনুশীলন|৩০টা লক্ষ্যত সোনকালে টেপ কৰক। সময় আৰু সঠিকতা চাওক।
mad|Latihan ngincer|Sentuh 30 target dengan cepat. Lihat waktu dan akurasi.
rkt|লক্ষ্যভেদ প্রশিক্ষণ|৩০টা লক্ষ্যত সোনকালে টেপ কৰক। সময় আৰু সঠিকতা চাওক।
bgc|निशाना साधने का अभ्यास|30 निशानों पर जल्दी टैप करें। समय और सटीकता देखें।
mag|निशाना लगाए के अभ्यास|30 निशाना जल्दी छुईं। समय आ सटीकता देखीं।
mwr|निशाणा साधणो अभ्यास|30 निशाना जल्दी छुओ। समय अर सटीकता देखो।
tts|ฝึกเล็งเป้า|แตะเป้าหมาย 30 จุดให้เร็ว แล้วดูเวลาและความแม่นยำ
fuv|Janngude e anndugol|Dobo goal 30 e yaawde. Ƴeewtaa sahaa e hakkunde.
hne|निशाना साधे के अभ्यास|30 निशाना जल्दी छुईं। समय अउ सटीकता देखव।
zu|Ukuqeqeshwa kokukhomba|Thinta okuqondiwe okungu-30 ngokushesha. Hlola isikhathi nokunemba.
km|លំហាត់បាញ់គោលដៅ|ចុចគោលដៅ ៣០ ឲ្យលឿន។ ពិនិត្យពេលវេលា និងភាពត្រឹមត្រូវ។
si|ඉලක්කයට එල්ල කිරීමේ පුහුණුව|ඉලක්ක 30ක් ඉක්මනින් තට්ටු කරන්න. කාලය සහ නිරවද්‍යතාව බලන්න.
kk|Нысана көздеу жаттығуы|30 нысананы тез басыңыз. Уақыт пен дәлдікті көріңіз.
dcc|निशाना साधने की मश्क|30 निशानों पर जल्दी टैप करें। समय और सटीकता देखें।
sn|Kudzidzira kunanga|Bata zvinangwa 30 nekukasika. Tarisa nguva nekururama.
ak|Nkyerɛkyerɛ a ɛfa botae ho|Kɔ botae 30 so ntɛm. Hwɛ wo bere ne pɛpɛɛpɛyɛ.
wo|Jàngat ci jubluwaay|Tàppal ci 30 yëngu-yëngu. Xoolal sa waxtu ak jub.
sv|Siktträning|Tryck på 30 mål. Kolla din tid och träffsäkerhet.
es-es|Entrenador de puntería|Toca 30 objetivos. Mide tu tiempo y precisión.
pt-pt|Treino de pontaria|Toque em 30 alvos. Veja o seu tempo e precisão.
zh-hant|瞄準訓練|快速點中 30 個目標，查看用時和準確率。
nb|Siktrening|Trykk på 30 mål. Sjekk tiden og treffsikkerheten.
da|Sigteøvelse|Tryk på 30 mål. Se din tid og præcision.
fi|Tähtäysharjoitus|Napauta 30 kohdetta. Tarkista aikasi ja tarkkuutesi.
cs|Trénink míření|Zasáhni 30 cílů. Zkontroluj čas a přesnost.
he|אימון קליעה|הקישו על 30 מטרות. בדקו את הזמן והדיוק שלכם.
el|Προπόνηση στόχευσης|Πάτησε 30 στόχους. Δες τον χρόνο και την ακρίβειά σου.
hu|Célzási edzés|Találj el 30 célt. Nézd meg az időt és a pontosságot.
sk|Tréning mierenia|Zasiahni 30 cieľov. Pozri si čas a presnosť.
ca|Entrenament de punteria|Toca 30 objectius. Consulta el temps i la precisió.
bg|Тренировка по прицелване|Докосни 30 цели. Виж времето и точността си.
hr|Trening gađanja|Pogodi 30 meta. Provjeri vrijeme i preciznost.
sr-latn|Trening nišanjenja|Pogodi 30 meta. Proveri vreme i preciznost.
sl|Trening merjenja|Zadeni 30 tarč. Preveri čas in natančnost.
lt|Taikymo treniruoklis|Paliesk 30 taikinių. Patikrink laiką ir tikslumą.
lv|Mērķēšanas treniņš|Trāpi 30 mērķos. Pārbaudi laiku un precizitāti.
et|Sihtimise treening|Puuduta 30 sihtmärki. Vaata aega ja täpsust.
is|Markæfing|Snertu 30 skotmörk. Skoðaðu tímann og nákvæmnina.
sq|Stërvitje shënjimi|Qëllo 30 objektiva. Shiko kohën dhe saktësinë.
bs|Trening nišanjenja|Pogodi 30 meta. Provjeri vrijeme i preciznost.
mk|Тренинг за нишане|Погоди 30 цели. Провери го времето и прецизноста.
be|Трэніроўка прыцэльвання|Пападзі ў 30 мішэняў. Правер час і дакладнасць.
eu|Jaurtiketaren entrenamendua|Ukitu 30 helburu. Begiratu denbora eta zehaztasuna.
gl|Adestramento de puntería|Toca 30 obxectivos. Consulta o tempo e a precisión.
cy|Hyfforddiant anelu|Tapiwch 30 targed. Gwiriwch eich amser a'ch cywirdeb.
ga|Oiliúint dírithe|Tapáil 30 sprioc. Féach ar d’am agus ar do chruinneas.
mt|Taħriġ fil-mira|Tektek 30 mira. Iċċekkja l-ħin u l-preċiżjoni.
lb|Ziltraining|Tippt 30 Ziler un. Kuckt Är Zäit a Genauegkeet.
ku|ڕاهێنانی نیشانەگیری|٣٠ ئامانج بدە. کات و وردییەکەت ببینە.
mn|Бай онилох дасгал|30 байг хурдан товш. Хугацаа, оновчоо хар.
lo|ຝຶກເລັງເປົ້າ|ແຕະເປົ້າໝາຍ 30 ຈຸດໃຫ້ໄວ. ເບິ່ງເວລາແລະຄວາມແມ່ນຍຳ.
ka|დამიზნების ვარჯიში|30 სამიზნეს სწრაფად შეეხეთ. ნახეთ დრო და სიზუსტე.
hy|Նշանառության վարժանք|Արագ հպվեք 30 թիրախի։ Ստուգեք ժամանակն ու ճշգրտությունը։
af|Teikenoefening|Tik 30 teikens aan. Kyk na jou tyd en akkuraatheid.
`.trim();

const translations = new Map(
  lines.split(/\r?\n/).map((line) => {
    const [id, name, summary] = line.split('|');
    return [id, { name, summary }];
  }),
);

if (translations.size !== localeIds.length || localeIds.some((id) => !translations.has(id))) {
  throw new Error(
    `Expected one translation per registered locale (${localeIds.length}); got ${translations.size}. Missing: ${localeIds.filter((id) => !translations.has(id)).join(', ')}`,
  );
}

for (const lang of localeIds) {
  const { name, summary } = translations.get(lang);
  const memory = JSON.parse(readFileSync(`src/apps/sequence-memory/locales/${lang}.json`, 'utf8'));
  const timing = JSON.parse(readFileSync(`src/apps/schulte-table/locales/${lang}.json`, 'utf8'));
  const ui = {
    allGames: memory.ui.allGames,
    languageLabel: memory.ui.languageLabel,
    skipToContent: memory.ui.skipToContent,
    machineDraftNotice: memory.ui.machineDraftNotice,
    enableJs: memory.ui.enableJs,
    howToPlay: memory.ui.howToPlay,
    exampleLabel: memory.ui.exampleLabel,
    relatedGames: memory.ui.relatedGames,
    newGame: memory.ui.newGame,
    share: memory.ui.share,
    resultShared: memory.ui.resultShared,
    shareUnavailable: memory.ui.shareUnavailable,
    fullscreen: memory.ui.fullscreen,
    best: memory.ui.best,
    start: memory.ui.start,
    processedLocally: memory.ui.processedLocally,
    seconds: timing.ui.seconds,
    right: memory.ui.right,
    wrong: memory.ui.wrong,
    newBest: timing.ui.newBest,
    gameName: name,
    boardLabel: name,
  };
  const copy = {
    name,
    categoryName: memory.categoryName,
    title: `${name} · 30`,
    summary,
    description: summary,
    keywords: `${name}, ${summary}`,
    steps: [summary],
    example: '30 ✓ · 2 × · 94%',
    faqs: [{ q: `${memory.ui.howToPlay}?`, a: summary }],
    ui,
  };
  writeFileSync(
    `src/apps/mobile-aim-trainer/locales/${lang}.json`,
    JSON.stringify(copy, null, 2) + '\n',
  );
}

console.log(`Wrote concise machine-draft game copy for all ${localeIds.length} locale routes.`);
