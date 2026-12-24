import { readFileSync, writeFileSync } from 'node:fs';
import { localeIds } from '../src/lib/i18n/locales.ts';

const lines = String.raw`
en|Perfect Circle|Draw five circles. A smooth, round line earns a higher score.
es-419|Círculo perfecto|Dibuja cinco círculos. Una línea suave y redonda suma más puntos.
zh-hans|画圆挑战|连画五个圆。线条越平滑、越圆，得分越高。
hi|सही वृत्त|पाँच वृत्त बनाएं। रेखा जितनी गोल और सहज होगी, अंक उतने अधिक होंगे।
ar|دائرة مثالية|ارسم خمس دوائر. كلما كان الخط أنعم وأقرب للدائرة زادت نقاطك.
fr|Cercle parfait|Dessinez cinq cercles. Plus le trait est rond et fluide, plus le score monte.
ur|کامل دائرہ|پانچ دائرے بنائیں۔ لکیر جتنی ہموار اور گول ہوگی، اسکور اتنا بڑھے گا۔
bn|নিখুঁত বৃত্ত|পাঁচটি বৃত্ত আঁকুন। রেখা যত মসৃণ ও গোল হবে, স্কোর তত বাড়বে।
pt-br|Círculo perfeito|Desenhe cinco círculos. Quanto mais redondo e suave o traço, maior a pontuação.
pa|ਸਹੀ ਗੋਲ|ਪੰਜ ਗੋਲ ਬਣਾਓ। ਲਕੀਰ ਜਿੰਨੀ ਮੁਲਾਇਮ ਤੇ ਗੋਲ ਹੋਵੇਗੀ, ਅੰਕ ਉੱਨੇ ਵੱਧਣਗੇ।
ru|Идеальный круг|Нарисуй пять кругов. Чем ровнее линия, тем выше результат.
sw|Duara kamili|Chora duara tano. Mstari ukiwa laini na wa duara, alama huwa juu zaidi.
id|Lingkaran Sempurna|Gambar lima lingkaran. Garis yang mulus dan bulat memberi skor lebih tinggi.
de|Perfekter Kreis|Zeichne fünf Kreise. Je runder und gleichmäßiger die Linie, desto höher der Wert.
ja|まる描きチャレンジ|円を5つ描こう。線がなめらかで丸いほどスコアが上がる。
te|పరిపూర్ణ వృత్తం|ఐదు వృత్తాలు గీయండి. గీత గుండ్రంగా, సాఫీగా ఉంటే స్కోరు పెరుగుతుంది.
mr|परिपूर्ण वर्तुळ|पाच वर्तुळे काढा. रेषा जितकी गुळगुळीत आणि गोल, गुण तितके जास्त.
jv|Bunder Sampurna|Gambar limang bunder. Garis sing alus lan bunder oleh skor luwih dhuwur.
fa|دایرهٔ کامل|پنج دایره بکشید. هرچه خط نرم‌تر و گردتر باشد، امتیاز بالاتر می‌رود.
ta|சரியான வட்டம்|ஐந்து வட்டங்கள் வரையுங்கள். கோடு மென்மையாகவும் வட்டமாகவும் இருந்தால் மதிப்பெண் உயரும்.
vi|Vẽ vòng tròn|Vẽ năm vòng tròn. Nét càng tròn và đều, điểm càng cao.
tr|Mükemmel Çember|Beş çember çiz. Çizgin ne kadar düzgün ve yuvarlaksa puanın o kadar yükselir.
wuu|画圆挑战|连画五个圆。线条越顺越圆，分数越高。
yue|畫圓挑戰|畫五個圓。線條越順越圓，分數越高。
ko|완벽한 원 그리기|원을 다섯 번 그려 보세요. 선이 매끄럽고 둥글수록 점수가 높아요.
arz|دايرة مظبوطة|ارسم خمس دواير. كل ما الخط يبقى أنعم وأدور، نقطك تعلى.
fil|Perpektong Bilog|Gumuhit ng limang bilog. Mas mataas ang puntos kapag mas pantay at bilog ang guhit.
gu|સંપૂર્ણ વર્તુળ|પાંચ વર્તુળ દોરો. રેખા જેટલી સરળ અને ગોળ હશે, ગુણ એટલા વધશે.
it|Cerchio perfetto|Disegna cinque cerchi. Più la linea è liscia e rotonda, più sale il punteggio.
ps|بشپړ دایره|پنځه دایرې رسم کړئ. کرښه چې څومره نرمه او ګرده وي، نمرې هماغومره لوړېږي.
th|วาดวงกลมให้กลม|วาดวงกลมห้าวง ยิ่งเส้นลื่นและกลม คะแนนยิ่งสูง
kn|ಪರಿಪೂರ್ಣ ವೃತ್ತ|ಐದು ವೃತ್ತಗಳನ್ನು ಬಿಡಿಸಿ. ಗೆರೆ ನಯವಾಗಿ ದುಂಡಗಿದ್ದರೆ ಅಂಕ ಹೆಚ್ಚುತ್ತದೆ.
pcm|Correct Circle|Draw five circles. The rounder and smoother your line, the higher your score.
ml|തികഞ്ഞ വൃത്തം|അഞ്ച് വൃത്തങ്ങൾ വരയ്ക്കൂ. വര കൂടുതൽ മിനുസവും വൃത്താകൃതിയും ഉള്ളതാകുമ്പോൾ സ്കോർ കൂടും.
or|ସଠିକ୍ ବୃତ୍ତ|ପାଞ୍ଚଟି ବୃତ୍ତ ଆଙ୍କନ୍ତୁ। ରେଖା ଯେତେ ମସୃଣ ଓ ଗୋଲ, ସ୍କୋର ସେତେ ଅଧିକ।
apc|دائرة مظبوطة|ارسم خمس دواير. كل ما الخط أنعم وأدور، بتزيد نقاطك.
am|ፍጹም ክብ|አምስት ክቦችን ይሳሉ። መስመሩ የበለጠ ለስላሳና ክብ ሲሆን ነጥብዎ ይጨምራል።
om|Geengoo guutuu|Geengoo shan kaasi. Sararri kee yoo sirrii fi geengoo taʼe, qabxiin kee ni dabala.
ha|Cikakkiyar Da'ira|Zana da'ira biyar. Idan layin ya yi santsi da zagaye, maki zai ƙaru.
sd|مڪمل دائرو|پنج دائرا ٺاهيو. ليڪ جيتري هموار ۽ گول هوندي، اسڪور اوترو وڌندو.
hsn|画圆挑战|画五个圆。线越顺越圆，分数越高。
pl|Idealne koło|Narysuj pięć kół. Im gładsza i równiejsza linia, tym wyższy wynik.
nan|畫圓挑戰|畫五个圓。線愈順愈圓，分數愈高。
arq|دايرة كاملة|ارسم خمس دواير. كل ما الخط يجي ناعم ومدور، نقاطك تطلع.
ms|Bulatan Sempurna|Lukis lima bulatan. Garisan yang lebih licin dan bulat mendapat skor lebih tinggi.
bho|एकदम गोल|पाँच गोला बनाईं। रेखा जेतना चिकन आ गोल होई, अंक ओतने बढ़ी।
my|စက်ဝိုင်းပြည့်|စက်ဝိုင်းငါးခု ဆွဲပါ။ မျဉ်းက ပိုချောပြီး ပိုဝိုင်းလေလေ အမှတ်ပိုရလေလေပါ။
hak|畫圓挑戰|畫五隻圓。線條愈順愈圓，分數愈高。
uz|Mukammal doira|Beshta doira chizing. Chiziq qanchalik tekis va yumaloq bo‘lsa, ball shuncha yuqori.
su|Bunder Sampurna|Gambar lima bunder. Beuki mulus jeung buleud garisna, beuki luhur skorna.
ary|دايرة كاملة|رسم خمس دواير. كلما كان الخط ناعم ومدور، النقط كتطلع.
az|Mükəmməl dairə|Beş dairə çək. Xətt nə qədər hamar və yumru olsa, xalın bir o qədər yüksələr.
nl|Perfecte cirkel|Teken vijf cirkels. Hoe ronder en vloeiender de lijn, hoe hoger je score.
yo|Ìyíká Pípé|Ya ìyíká márùn-ún. Bí ìlà bá ṣe yíká tó sì rọrùn, àmì rẹ yóò ga sí i.
apd|دايرة مظبوطة|ارسم خمس دواير. كل ما الخط يبقى أنعم وأدور، نقاطك تعلى.
ig|Okirikiri zuru oke|See okirikiri ise. Ka ahịrị gị na-adị nro ma gbaa gburugburu, akara gị na-arị elu.
skr|پورا گول|پنج گول کھچو۔ لکیر جتنی ہموار تے گول ہووے، نمبر اوہنا ودھدا اے۔
mg|Faribolana tonga lafatra|Manaova faribolana dimy. Arakaraka ny maha-malama sy boribory ny tsipika no maha-avo ny isa.
awa|बिलकुल गोल|पाँच गोला बनाईं। रेखा जेतना चिक्कन अउ गोल होई, अंक ओतना बढ़ी।
ceb|Hingpit nga Lingin|Pagdrowing og lima ka lingin. Mas hapsay ug lingin ang guhit, mas taas ang puntos.
uk|Ідеальне коло|Намалюй п’ять кіл. Що плавніша й кругліша лінія, то вищий бал.
so|Goobo qumman|Sawir shan goobo. Xariiqda oo siman oo wareegsan waxay keentaa dhibco badan.
gan|畫圓挑戰|畫五個圓。線條越順越圓，分數越高。
bar|Perfekter Kreis|Zeichne fünf Kreise. Je runder und glatter die Linie, desto höher die Wertung.
ne|उत्तम वृत्त|पाँचवटा वृत्त बनाउनुहोस्। रेखा जति चिल्लो र गोलो हुन्छ, अङ्क त्यति बढ्छ।
mai|सुघर गोल|पाँच गोला बनाउ। रेखा जतेक चिक्कन आ गोल होयत, अंक ओतेक बढ़त।
ro|Cerc perfect|Desenează cinci cercuri. Cu cât linia e mai rotundă și mai fină, cu atât scorul crește.
ny|Bwalo Wangwiro|Jambulani mabwalo asanu. Mzere ukakhala wosalala ndi wozungulira, mfundo zimakwera.
as|সম্পূৰ্ণ বৃত্ত|পাঁচটা বৃত্ত আঁকক। ৰেখা যিমান মসৃণ আৰু ঘূৰণীয়া হ’ব, স্ক’ৰ সিমান বাঢ়িব।
mad|Bunder Samporna|Gambar lima bunder. Garis makin alus lan bunder, skor makin dhuwur.
rkt|সম্পূর্ণ বৃত্ত|পাঁচটা বৃত্ত আঁকক। রেখা যত মসৃণ আর গোল হইব, স্কোর তত বাড়িব।
bgc|एकदम गोल|पाँच गोले बनाओ। लकीर जितनी चिकनी और गोल होगी, नंबर उतने बढ़ेंगे।
mag|बिलकुल गोल|पाँच गोला बनाईं। रेखा जेतना चिक्कन आ गोल होई, अंक ओतना बढ़ी।
mwr|पूरो गोल|पांच गोला काढो। रेखा जती चिकणी अर गोल, अंक उता वधारे।
tts|วาดวงกลมให้กลม|วาดวงกลมห้าวง ยิ่งเส้นลื่นและกลม คะแนนยิ่งสูง
fuv|Soojo doggol|Ndo soojoo jeeɗi. Laawol maa ɓurɗo laaɓde e doggol, ɓe ɓeydani maa njuɓɓudi.
hne|पूरा गोल|पाँच गोला बनावव। रेखा जेतका चिक्कन अउ गोल होही, अंक ओतका बढ़ही।
zu|Indilinga Ophelele|Dweba imibuthano emihlanu. Ulayini obushelelezi futhi oyindilinga uthola amaphuzu amaningi.
km|រង្វង់ដ៏ល្អឥតខ្ចោះ|គូររង្វង់ប្រាំ។ បន្ទាត់កាន់តែរលូន និងមូល ពិន្ទុកាន់តែខ្ពស់។
si|නියම වෘත්තය|වෘත්ත පහක් අඳින්න. රේඛාව සුමට හා වටකුරු වන තරමට ලකුණු වැඩියි.
kk|Мінсіз шеңбер|Бес шеңбер сал. Сызығың неғұрлым тегіс әрі дөңгелек болса, ұпайың соғұрлым жоғары.
dcc|सुघर गोल|पाँच गोले बनाओ। लकीर जितनी चिकनी और गोल होगी, अंक उतने बढ़ेंगे।
sn|Denderedzwa rakakwana|Dhirowa madenderedzwa mashanu. Mutsetse ukatsetseka uye wakatenderera, mapoinzi anokwira.
ak|Kurukuru a ɛyɛ pɛ|Twɛntwɛn kurukuru anum. Ntrɛwmu no sɛ ɛyɛ fɛ na ɛyɛ kurukuru a, wo nkyerɛwde bɛkɔ soro.
wo|Wërngal mat sëkk|Tëggal juróom wërngal. Bu rëdd bi leer te wërngal, sa poñ yi gën a kaw.
sv|Perfekt cirkel|Rita fem cirklar. Ju rundare och jämnare linjen är, desto högre blir poängen.
es-es|Círculo perfecto|Dibuja cinco círculos. Una línea suave y redonda suma más puntos.
pt-pt|Círculo perfeito|Desenha cinco círculos. Quanto mais redondo e suave o traço, maior a pontuação.
zh-hant|畫圓挑戰|連畫五個圓。線條越平滑、越圓，得分越高。
nb|Perfekt sirkel|Tegn fem sirkler. Jo jevnere og rundere streken er, desto høyere blir poengsummen.
da|Perfekt cirkel|Tegn fem cirkler. Jo rundere og glattere stregen er, desto højere bliver din score.
fi|Täydellinen ympyrä|Piirrä viisi ympyrää. Mitä tasaisempi ja pyöreämpi viiva, sitä parempi tulos.
cs|Dokonalý kruh|Nakresli pět kruhů. Čím hladší a kulatější čára, tím vyšší skóre.
he|עיגול מושלם|ציירו חמישה עיגולים. ככל שהקו חלק ועגול יותר, הניקוד עולה.
el|Τέλειος κύκλος|Σχεδίασε πέντε κύκλους. Όσο πιο ομαλή και στρογγυλή η γραμμή, τόσο υψηλότερη η βαθμολογία.
hu|Tökéletes kör|Rajzolj öt kört. Minél simább és kerekebb a vonal, annál magasabb a pontszám.
sk|Dokonalý kruh|Nakresli päť kruhov. Čím hladšia a guľatejšia čiara, tým vyššie skóre.
ca|Cercle perfecte|Dibuixa cinc cercles. Com més suau i rodona sigui la línia, més punts obtindràs.
bg|Перфектен кръг|Нарисувай пет кръга. Колкото по-гладка и кръгла е линията, толкова повече точки.
hr|Savršen krug|Nacrtaj pet krugova. Što je crta glađa i zaobljenija, rezultat je veći.
sr-latn|Savršen krug|Nacrtaj pet krugova. Što je linija glađa i zaobljenija, to je rezultat veći.
sl|Popoln krog|Nariši pet krogov. Bolj kot je črta gladka in okrogla, višji je rezultat.
lt|Tobulas apskritimas|Nupiešk penkis apskritimus. Kuo linija lygesnė ir apvalesnė, tuo geresnis rezultatas.
lv|Ideāls aplis|Uzzīmē piecus apļus. Jo gludāka un apaļāka līnija, jo augstāks rezultāts.
et|Täiuslik ring|Joonista viis ringi. Mida sujuvam ja ümaram joon, seda kõrgem tulemus.
is|Fullkominn hringur|Teiknaðu fimm hringi. Því jafnari og kringlóttari sem línan er, því hærra stig.
sq|Rreth i përsosur|Vizato pesë rrathë. Sa më e lëmuar dhe e rrumbullakët vija, aq më i lartë rezultati.
bs|Savršen krug|Nacrtaj pet krugova. Što je linija glađa i zaobljenija, rezultat je veći.
mk|Совршен круг|Нацртај пет круга. Колку е линијата помазна и позаоблена, толку е поголем резултатот.
be|Ідэальнае кола|Намалюй пяць колаў. Чым раўнейшая і круглейшая лінія, тым вышэйшы бал.
eu|Zirkulu perfektua|Marraztu bost zirkulu. Lerroa zenbat eta leunagoa eta biribilagoa izan, orduan eta puntu gehiago.
gl|Círculo perfecto|Debuxa cinco círculos. Canto máis suave e redonda sexa a liña, máis puntuación.
cy|Cylch perffaith|Tynnwch bum cylch. Po fwyaf llyfn a chrwn yw’r llinell, uchaf fydd y sgôr.
ga|Ciorcal foirfe|Tarraing cúig chiorcal. Dá chothroime agus do chruinne an líne, is airde an scór.
mt|Ċirku perfett|Pinġi ħames ċrieki. Iktar ma tkun lixxa u tonda l-linja, iktar ikun għoli l-punteġġ.
lb|Perfekte Krees|Zeech fënnef Kreeser. Wat méi glat a ronn d’Linn ass, wat de Score méi héich gëtt.
ku|Bazneyek bêkêmasî|Pênc bazne çêke. Her çiqas xêz nerm û dorveger be, xala te ewqas bilind dibe.
mn|Төгс тойрог|Таван тойрог зур. Шугам жигд, дугуй байх тусам оноо өндөр.
lo|ວົງມົນທີ່ສົມບູນ|ແຕ້ມວົງມົນຫ້າວົງ. ເສັ້ນຍິ່ງລຽບແລະກົມ ຄະແນນຍິ່ງສູງ.
ka|სრულყოფილი წრე|დახატე ხუთი წრე. რაც უფრო გლუვი და მრგვალია ხაზი, მით მაღალია ქულა.
hy|Կատարյալ շրջան|Նկարիր հինգ շրջան։ Որքան հարթ ու կլոր է գիծը, այնքան բարձր է միավորը։
af|Volmaakte sirkel|Teken vyf sirkels. Hoe gladder en ronder die lyn, hoe hoër is jou telling.
`;

const translations = new Map(
  lines
    .trim()
    .split(/\r?\n/u)
    .map((line) => {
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
  const shared = JSON.parse(readFileSync(`src/apps/mobile-aim-trainer/locales/${lang}.json`, 'utf8'));
  const ui = {
    allGames: shared.ui.allGames,
    languageLabel: shared.ui.languageLabel,
    skipToContent: shared.ui.skipToContent,
    machineDraftNotice: shared.ui.machineDraftNotice,
    enableJs: shared.ui.enableJs,
    howToPlay: shared.ui.howToPlay,
    exampleLabel: shared.ui.exampleLabel,
    relatedGames: shared.ui.relatedGames,
    newGame: shared.ui.newGame,
    share: shared.ui.share,
    resultShared: shared.ui.resultShared,
    shareUnavailable: shared.ui.shareUnavailable,
    fullscreen: shared.ui.fullscreen,
    best: shared.ui.best,
    start: shared.ui.start,
    processedLocally: shared.ui.processedLocally,
    right: shared.ui.right,
    wrong: shared.ui.wrong,
    gameName: name,
    boardLabel: name,
    summary,
  };
  const copy = {
    name,
    categoryName: shared.categoryName,
    title: `${name} · ${summary}`,
    summary,
    description: summary,
    keywords: `${name}, ${summary}`,
    steps: [summary],
    example: '○ · ○ · ○ · ○ · ○',
    faqs: [{ q: shared.ui.howToPlay, a: summary }],
    ui,
  };
  writeFileSync(`src/apps/perfect-circle/locales/${lang}.json`, JSON.stringify(copy, null, 2) + '\n');
}

console.log(`Wrote concise machine-draft copy for all ${localeIds.length} circle game locale routes.`);
