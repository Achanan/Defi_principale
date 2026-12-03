// Le cerveau local du guide. Sans Internet, sans modèle de langue : des règles pour comprendre ce que veut
// le visiteur, et une recherche BM25 dans les 96 fiches du musée, traduites d'avance en anglais et en arabe.
// Il répond en quelques millisecondes, dit d'où vient chaque réponse, et dit quand il n'est pas sûr.
// Module pur (aucun accès à la page) : il tourne aussi sous Node pour les mesures (scripts/mesurer-ia.mjs).

// ---------- Texte ----------
const MARQUES = /[̀-ًͯ-ٰٟـ]/g;
export function plier(s) {
  return String(s).normalize('NFD').replace(MARQUES, '').toLowerCase()
    .replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x6f0)
    .replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ڭگﮔ]/g, 'ق').replace(/[’'`]/g, ' ');
}
const ARABE = /[ء-ي]/;
// Seuls les préfixes sûrs : un « ل » ou un « ف » isolé est trop souvent la première lettre du mot.
const PREFIXES = ['وبال', 'وال', 'بال', 'كال', 'فال', 'لل', 'ال'];
const SUFFIXES = ['ات', 'ون', 'ين', 'ها', 'هم', 'كم', 'نا', 'ه', 'ي'];
function racine(m) {
  if (ARABE.test(m)) {
    let r = m; for (const p of PREFIXES) if (r.startsWith(p) && r.length - p.length >= 3) { r = r.slice(p.length); break; }
    if (r === m && r.startsWith('و') && r.length >= 5) r = r.slice(1);
    for (const s of SUFFIXES) if (r.endsWith(s) && r.length - s.length >= 3) { r = r.slice(0, -s.length); break; }
    return r;
  }
  if (/^\d+$/.test(m)) return m;
  return (m.length > 4 ? m.replace(/(es|s|x)$/, '') : m).slice(0, 6);
}
const brut = (s) => plier(s).match(/[a-z0-9]+|[ء-ي]+/g) ?? [];

// Mots qui ne disent rien du sujet : outils de la langue et façons de demander.
const VIDES = new Set(brut(`le la les l un une des de du d au aux a à et ou en dans sur pour par avec sans ce cet cette ces ca cela ceci je j tu il elle on nous vous ils elles me m te t se s moi toi lui leur y est sont etait ete etre suis es sera fait faire peux peut pouvez veux voudrais voulez aimerais
  qui que qu quoi quel quelle quels quelles comment pourquoi quand combien ou est-ce passe passee arrive arrivee produit eu lieu happened happen happening حدث صار وقع ne pas plus tres bien aussi alors donc mais si oui non merci svp stp s'il plait
  parle parler parlez dis dire dites raconte raconter racontez explique expliquer expliquez montre montrer montrez ouvre ouvrir voir vois sais savoir connais connaitre chose choses truc histoire info infos information informations
  emmene emmener amene conduis aller allons va vas annee annees musee oeuvre oeuvres objet objets salle salles guide
  the a an of to in on at for by with without and or is are was were be been it its this that these those i me my you your we us he she they them do does did can could would will please
  what which who whom how why when where tell show open see let know about more talk speak explain take bring go visit year years museum work room thing things
  في من على الى إلى عن مع هذا هذه ذلك تلك هو هي هم انا أنا انت أنت نحن ما ماذا لماذا كيف متى اين أين هل كم اي أي لي لك ثم او أو و يا قد كان كانت
  عن حدثني اخبرني أخبرني قل اشرح اعرض ارني أرني افتح خذني اذهب سنه سنة عام متحف قاعه قاعة عمل شيء شي
  شنهو اشنهو شنهي اشنهي ابغيت نبغي بغيت وريني ورني نمشي لاهي قاع منين كيفاش ماني ذاك الا قول اعطيني`));

export const tokens = (s) => brut(s).filter((m) => m.length > 1 && !VIDES.has(m)).map(racine).filter((m) => m.length > 1 && !VIDES.has(m));

// Quelques mots du hassaniya (arabe de Mauritanie), pour reconnaître la façon de demander.
// Liste courte, à faire relire par des locuteurs : la réponse est donnée en arabe simple.
const HASSANIYA = /(^|\s)(شحالك|اشحالك|شطاري|اشطاري|شنهو|اشنهو|شنهي|اشنهي|ابغيت|بغيت|وريني|نمشي|لاهي|منين|كيفاش|ماني|اعطيني|قاع)(\s|$)/;

// ---------- Langue ----------
const MOTS_EN = /\b(the|what|whats|who|how|why|when|where|is|are|was|show|tell|me|please|about|take|go|open|this|room|year|can|you|hello|hi|thanks|more|yes|help)\b/g;
const MOTS_FR = /\b(le|la|les|un|une|des|du|est|quoi|qui|que|quel|quelle|comment|pourquoi|quand|montre|parle|dis|moi|ici|salle|annee|bonjour|merci|oui|emmene|aller|plus|aide|c'est|ca|je|tu|vous)\b|[éèêàçùœ]/g;
export function langueDe(q, defaut = 'fr') {
  const s = String(q), ar = (s.match(/[؀-ۿ]/g) ?? []).length, la = (s.match(/[a-zA-Z]/g) ?? []).length;
  if (ar > la) return 'ar';
  const p = s.toLowerCase(), en = (p.match(MOTS_EN) ?? []).length, fr = (p.match(MOTS_FR) ?? []).length;
  return en > fr ? 'en' : fr > en ? 'fr' : defaut === 'ar' ? 'fr' : defaut;
}

// ---------- Ce que veut le visiteur ----------
const R = (s) => new RegExp(s);
const INTENTIONS = {
  salut: R('^(bonjour|bonsoir|salut|coucou|hello|hi|hey|good (morning|evening|afternoon)|السلام|سلام|مرحبا|اهلا|صباح|مساء|شحالك|اشحالك|اشطاري|شطاري)'),
  merci: R('(^|\\s)(merci|thanks?|thank you|cheers|شكرا|بارك الله|جزاك)(\\s|$)'),
  oui: R('^(oui|ouais|d accord|dac|ok|okay|vas y|allez|yes|yeah|yep|sure|go ahead|نعم|اجل|ايه|اهيه|واخا|طيب|موافق)(\\s|$)'),
  non: R('^(non|nan|no|nope|لا|ابدا)(\\s|$)'),
  qui: R('(qui es tu|t es qui|tu es qui|qui etes vous|c est qui|who are you|what are you|من انت|من تكون|شكون انت|انت منهو|منهو انت|من أنت)'),
  aide: R('(que (peux|sais) tu|tu (peux|sais) faire|aide moi|^aide|comment (ca marche|utiliser|visiter|on fait|faire)|what can you do|help|how (does|do) (it|this|i)|ماذا تستطيع|ساعدني|كيف (استعمل|استخدم|ازور)|كيفاش|مساعده)'),
  donnees: R('(donnees|vie privee|enregistr|tu m ecoutes|privacy|personal data|recording|my data|خصوصي|بيانات|تسجيل|معلوماتي)'),
  reseau: R('(hors ligne|sans internet|sans connexion|offline|internet|connexion|connected|online|بدون انترنت|انترنت|اتصال|الشبكه)'),
  combien: R('(combien|how many|^كم|عدد)'),
  plan: R('(^|\\s)(plan|carte|map|خريطه|خارطه)(\\s|$)'),
  accueil: R('(^|\\s)(accueil|retour|revenir|home|go back|start over|main menu|الرئيسيه|ارجع|رجوع|البدايه)(\\s|$)'),
  visite: R('(^|\\s)(visite guidee|visite|parcours|guided tour|tour|جوله|زياره)(\\s|$)'),
  ici: R('(^|\\s)(ici|cette salle|cette annee|autour de moi|devant moi|here|this room|this year|around me|هنا|هذه القاعه|هذه السنه|هذا العام|اهنا)(\\s|$)'),
  ca: R('(^|\\s)(ca|cela|celle ci|celui ci|cette oeuvre|cet objet|this one|this|it|هذا|هذه|هاذ|هذي)(\\s|$)'),
  plus: R('(dis m en plus|en savoir plus|plus de details|encore|continue|la suite|autre chose|tell me more|more|go on|keep going|المزيد|اكثر|كمل|زيد|اخبرني اكثر)'),
  pourquoi: R('(pourquoi|important|impact|a quoi (ca )?sert|why|matter|useful|لماذا|علاش|اهميه|فائده)'),
  quand: R('(quand|quelle annee|what year|^when|متي|امتي|في اي سنه|في اي عام)'),
  quiFait: R('(^qui |qui a |who (invented|discovered|made|did|built)|^who |من (اخترع|اكتشف|صنع|قام)|منهو|شكون)'),
  ou: R('(^ou |ou (est|a|se) |dans quel pays|^where|which country|اين|وين|فين|في اي بلد)'),
  aller: R('(^|\\s)(va|vas|aller|allons|allez|emmene|emmenez|amene|conduis|go|take me|bring me|travel|voyage|اذهب|خذني|وديني|روح|نمشي|امش|انتقل|سافر|لاهي)(\\s|$)'),
  montrer: R('(^|\\s)(montre|montrez|ouvre|ouvrez|fais voir|voir|show|open|let me see|see|اعرض|افتح|ارني|وريني|ورني|نشوف|اشوف)(\\s|$)'),
  grand: R('(plus grand|agrandi|grossi|texte gros|ecris plus gros|bigger|larger|enlarge|zoom|كبر|تكبير|اكبر الخط)'),
  petit: R('(plus petit|reduis le texte|texte normal|smaller|normal size|صغر|اصغر)'),
  contraste: R('(contraste|contrast|تباين)'),
  calme: R('(moins de mouvement|arrete les animations|animations|mal au coeur|nausee|reduce motion|less motion|stop animation|حركه اقل|اوقف الحركه|بدون حركه)'),
  dys: R('(dyslex|عسر القراءه)'),
  silence: R('(coupe le son|tais toi|silence|mute|stop talking|be quiet|اسكت|اصمت)'),
  fiction: R('(fiction|c est vrai|vraiment|reel|real|true|fake|imaginaire|حقيقي|خيال)'),
};
const THEMES = {
  sante: 'sante medecine maladie maladies vaccin vaccins virus soin soigner guerir hopital health medicine medical disease vaccine doctor cure صحه طب مرض امراض لقاح فيروس دواء علاج',
  espace: 'espace astronomie planete planetes lune mars etoile etoiles fusee satellite telescope cosmos space astronomy planet moon star rocket فضاء فلك كوكب قمر نجوم نجم صاروخ مريخ',
  physique: 'physique particule particules atome origine origines univers physics particle atom universe فيزياء ذره جسيم كون',
  numerique: 'numerique informatique ordinateur ordinateurs internet intelligence artificielle robot logiciel digital computer computing software ai رقمي حاسوب انترنت ذكاء اصطناعي برمجه',
  climat: 'climat energie energies solaire eolien carbone rechauffement climate energy solar wind carbon renewable مناخ طاقه شمسيه رياح كربون',
  biodiversite: 'biodiversite ocean oceans animal animaux nature espece especes mer foret biodiversity animals species sea forest wildlife تنوع محيط حيوان حيوانات طبيعه بحر غابه',
  societe: 'societe education inclusion handicap droits ecole femmes accessibilite society disability rights school women accessibility مجتمع تعليم اعاقه حقوق مدرسه نساء',
  inventeurs: 'inventeur inventeurs invention inventions enfant enfants jeune jeunes lepine inventor inventors kids children young مخترع اختراع طفل اطفال شباب',
  hasards: 'hasard hasards accident accidents insolite serendipite chance luck serendipity صدفه حظ',
  futur: 'futur avenir fiction fictions anticipation demain future tomorrow مستقبل خيال',
};

// ---------- Phrases, dans les trois langues ----------
const GUILL = { fr: ['« ', ' »'], en: ['“', '”'], ar: ['«', '»'] };
const liste = (l, x) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(l === 'ar' ? '، ' : ', ')}${{ fr: ' et ', en: ' and ', ar: ' و' }[l]}${x.at(-1)}`);
const P = {
  fr: {
    salut: 'Bonjour ! Je suis le guide du musée. Dites-moi une année, un sujet comme l’espace ou la santé, ou « emmène-moi en 2019 ».',
    merci: 'Avec plaisir. Une autre question ?',
    qui: 'Je suis le guide du musée. Je marche même sans Internet : je réponds avec les 96 fiches du musée, et je vous emmène où vous voulez.',
    aide: 'Je peux vous emmener à une année, ouvrir une œuvre, lancer une visite ou agrandir le texte. Essayez « emmène-moi en 2012 », « parle-moi des vaccins » ou « texte plus grand ».',
    donnees: 'Je ne garde rien. Hors ligne, rien ne quitte votre appareil. En ligne, seule une question que je ne sais pas traiter est envoyée au service d’IA, sans votre nom.',
    reseau: (en) => (en ? 'Je suis connecté, mais je réponds d’abord avec les fiches du musée, sur votre appareil. L’IA en ligne ne sert que si je ne trouve pas.' : 'Je suis hors ligne. Je réponds avec les fiches du musée, sans rien envoyer.'),
    combien: 'Le musée compte 96 œuvres : 76 réussites réelles, de 2006 à 2026, et 20 fictions, de 2027 à 2046.',
    hors: 'Le musée va de 2006 à 2046. Choisissez une année entre les deux.',
    vide: (y) => `Il n’y a pas d’œuvre en ${y}. Essayez une année voisine.`,
    aller: (y, t) => `En route pour ${y}. Vous y verrez ${t}.`,
    futur: (y) => `${y} est une année imaginée : tout y est fiction. `,
    annee: (y, t) => `En ${y}, le musée expose ${t}. Voulez-vous y aller ?`,
    ici: (y, n, t) => `Ici, en ${y}, il y a ${n} œuvre${n > 1 ? 's' : ''} : ${t}. Laquelle voulez-vous ouvrir ?`,
    roue: 'Vous êtes devant la grande roue. Choisissez une année, ou dites par exemple « emmène-moi en 2019 ».',
    theme: (s, th, t) => `${s} : ${th}. Par exemple : ${t}.`,
    ouvrir: (t, y) => `J’ouvre « ${t} », en ${y}.`,
    fiche: (t, y, r) => `${t}, en ${y}. ${r}`,
    fictionDe: (y) => `C’est une fiction du musée, imaginée pour ${y}. `,
    quand: (t, y) => `C’était en ${y} : ${t}.`,
    quiFait: (t, q) => `${t} : on le doit à ${q}.`,
    ou: (t, o) => `${t} : ${o}.`,
    pourquoi: (t, x) => `Pourquoi « ${t} » compte : ${x}`,
    racine: (x) => `Ce qui existe déjà en 2026 : ${x}`,
    anecdote: (x) => `Le saviez-vous ? ${x}`,
    finFiche: 'J’ai tout dit sur cette œuvre. Une autre question ?',
    plusQuoi: 'De quelle œuvre voulez-vous en savoir plus ?',
    fiction: 'Les œuvres de 2006 à 2026 sont réelles. Celles de 2027 à 2046 sont des fictions, inspirées de travaux réels.',
    visite: (n) => `C’est parti pour la ${n}.`,
    plan: 'Voici le plan du musée.', accueil: 'Retour à la grande roue.',
    grand: 'J’agrandis le texte.', petit: 'Je remets le texte à sa taille normale.', contraste: 'Je renforce le contraste.', calme: 'J’arrête les grands mouvements.', dys: 'J’active la police pour la dyslexie.', silence: 'D’accord, je réponds sans voix. Activez-la dans « Accessibilité ».',
    non: 'D’accord. Que voulez-vous voir ?',
    aussi: (t) => `Voir aussi ${t}.`,
    doute: (t) => `Je ne suis pas sûr. Pensiez-vous à ${t} ?`,
    inconnu: (en) => `Je ne sais pas répondre à cela${en ? '' : ' sans Internet'}. Je connais les 96 œuvres du musée : demandez une année, un sujet comme l’espace, ou le nom d’une découverte.`,
  },
  en: {
    salut: 'Hello! I am the museum guide. Tell me a year, a subject like space or health, or say “take me to 2019”.',
    merci: 'You are welcome. Another question?',
    qui: 'I am the museum guide. I work even without the Internet: I answer from the 96 cards of the museum, and I take you wherever you want.',
    aide: 'I can take you to a year, open a work, start a tour or make the text bigger. Try “take me to 2012”, “tell me about vaccines” or “bigger text”.',
    donnees: 'I keep nothing. Offline, nothing leaves your device. Online, only a question I cannot handle is sent to the AI service, without your name.',
    reseau: (en) => (en ? 'I am connected, but I first answer from the museum cards, on your device. The online AI is used only when I find nothing.' : 'I am offline. I answer from the museum cards and send nothing.'),
    combien: 'The museum holds 96 works: 76 real achievements from 2006 to 2026, and 20 fictions from 2027 to 2046.',
    hors: 'The museum goes from 2006 to 2046. Pick a year in between.',
    vide: (y) => `There is no work in ${y}. Try a nearby year.`,
    aller: (y, t) => `On our way to ${y}. You will see ${t}.`,
    futur: (y) => `${y} is an imagined year: everything there is fiction. `,
    annee: (y, t) => `In ${y}, the museum shows ${t}. Shall we go there?`,
    ici: (y, n, t) => `Here, in ${y}, there ${n > 1 ? 'are' : 'is'} ${n} work${n > 1 ? 's' : ''}: ${t}. Which one shall I open?`,
    roue: 'You are in front of the great wheel. Pick a year, or say for example “take me to 2019”.',
    theme: (s, th, t) => `${s}: ${th}. For example: ${t}.`,
    ouvrir: (t, y) => `Opening “${t}”, from ${y}.`,
    fiche: (t, y, r) => `${t}, in ${y}. ${r}`,
    fictionDe: (y) => `This is a museum fiction, imagined for ${y}. `,
    quand: (t, y) => `It was in ${y}: ${t}.`,
    quiFait: (t, q) => `${t}: we owe it to ${q}.`,
    ou: (t, o) => `${t}: ${o}.`,
    pourquoi: (t, x) => `Why “${t}” matters: ${x}`,
    racine: (x) => `What already exists in 2026: ${x}`,
    anecdote: (x) => `Did you know? ${x}`,
    finFiche: 'That is all about this work. Another question?',
    plusQuoi: 'Which work would you like to know more about?',
    fiction: 'Works from 2006 to 2026 are real. Those from 2027 to 2046 are fictions, inspired by real research.',
    visite: (n) => `Let’s start the ${n}.`,
    plan: 'Here is the museum map.', accueil: 'Back to the great wheel.',
    grand: 'Making the text bigger.', petit: 'Text back to normal size.', contraste: 'Raising the contrast.', calme: 'Stopping the big movements.', dys: 'Turning on the dyslexia-friendly font.', silence: 'All right, I will answer without voice. Turn it back on in “Accessibilité”.',
    non: 'All right. What would you like to see?',
    aussi: (t) => `See also ${t}.`,
    doute: (t) => `I am not sure. Did you mean ${t}?`,
    inconnu: (en) => `I cannot answer that${en ? '' : ' without the Internet'}. I know the 96 works of the museum: ask for a year, a subject like space, or the name of a discovery.`,
  },
  ar: {
    salut: 'أهلاً وسهلاً! أنا مرشد المتحف. قل لي سنة، أو موضوعاً مثل الفضاء أو الصحة، أو قل «خذني إلى 2019».',
    merci: 'على الرحب والسعة. هل لديك سؤال آخر؟',
    qui: 'أنا مرشد المتحف. أعمل حتى بدون إنترنت: أجيب من بطاقات المتحف الـ96، وآخذك إلى حيث تريد.',
    aide: 'أستطيع أن آخذك إلى سنة، أو أفتح عملاً، أو أبدأ جولة، أو أكبّر النص. جرّب «خذني إلى 2012» أو «حدثني عن اللقاحات» أو «كبّر الخط».',
    donnees: 'لا أحتفظ بشيء. بدون إنترنت لا يخرج شيء من جهازك. مع الإنترنت، لا يُرسل إلى خدمة الذكاء الاصطناعي إلا سؤال لا أعرف جوابه، ومن دون اسمك.',
    reseau: (en) => (en ? 'أنا متصل، لكنني أجيب أولاً من بطاقات المتحف على جهازك، ولا أستعمل الذكاء الاصطناعي عبر الإنترنت إلا إذا لم أجد الجواب.' : 'أنا الآن بدون إنترنت. أجيب من بطاقات المتحف ولا أرسل شيئاً.'),
    combien: 'في المتحف 96 عملاً: 76 إنجازاً حقيقياً من 2006 إلى 2026، و20 عملاً خيالياً من 2027 إلى 2046.',
    hors: 'المتحف يمتد من 2006 إلى 2046. اختر سنة بينهما.',
    vide: (y) => `لا يوجد عمل في ${y}. جرّب سنة قريبة.`,
    aller: (y, t) => `هيا بنا إلى ${y}. سترى ${t}.`,
    futur: (y) => `${y} سنة متخيَّلة: كل ما فيها خيال. `,
    annee: (y, t) => `في ${y} يعرض المتحف ${t}. هل نذهب إلى هناك؟`,
    ici: (y, n, t) => `هنا، في ${y}، يوجد ${n} ${n > 2 && n < 11 ? 'أعمال' : 'عملاً'}: ${t}. أيّها أفتح لك؟`,
    roue: 'أنت أمام العجلة الكبرى. اختر سنة، أو قل مثلاً «خذني إلى 2019».',
    theme: (s, th, t) => `${s}: ${th}. مثلاً: ${t}.`,
    ouvrir: (t, y) => `أفتح لك «${t}»، سنة ${y}.`,
    fiche: (t, y, r) => `${t}، سنة ${y}. ${r}`,
    fictionDe: (y) => `هذا عمل خيالي من المتحف، متخيَّل لسنة ${y}. `,
    quand: (t, y) => `كان ذلك سنة ${y}: ${t}.`,
    quiFait: (t, q) => `${t}: يعود الفضل فيه إلى ${q}.`,
    ou: (t, o) => `${t}: ${o}.`,
    pourquoi: (t, x) => `لماذا «${t}» مهم: ${x}`,
    racine: (x) => `ما هو موجود فعلاً في 2026: ${x}`,
    anecdote: (x) => `هل تعلم؟ ${x}`,
    finFiche: 'قلت كل شيء عن هذا العمل. هل لديك سؤال آخر؟',
    plusQuoi: 'عن أي عمل تريد أن تعرف أكثر؟',
    fiction: 'أعمال 2006 إلى 2026 حقيقية. أما أعمال 2027 إلى 2046 فهي خيالية، مستوحاة من أبحاث حقيقية.',
    visite: (n) => `لنبدأ ${n}.`,
    plan: 'هذه خريطة المتحف.', accueil: 'عودة إلى العجلة الكبرى.',
    grand: 'أكبّر النص.', petit: 'أعيد النص إلى حجمه العادي.', contraste: 'أزيد التباين.', calme: 'أوقف الحركات الكبيرة.', dys: 'أشغّل الخط المناسب لعسر القراءة.', silence: 'حسناً، سأجيب بدون صوت. يمكنك إعادة تشغيله من «Accessibilité».',
    non: 'حسناً. ماذا تريد أن ترى؟',
    aussi: (t) => `انظر أيضاً ${t}.`,
    doute: (t) => `لست متأكداً. هل تقصد ${t}؟`,
    inconnu: (en) => `لا أستطيع الإجابة عن هذا${en ? '' : ' بدون إنترنت'}. أعرف أعمال المتحف الـ96: اسأل عن سنة، أو موضوع مثل الفضاء، أو اسم اكتشاف.`,
  },
};

// ---------- Le cerveau ----------
export function creerCerveau({ data, trad = {} }) {
  const items = data.items, N = items.length;
  const tr = (cle, champ, l) => (l !== 'fr' && trad[cle]?.[l]?.[champ]) || null;
  const champ = (it, c, l) => tr(`item:${it.id}`, c, l) ?? it[c] ?? '';
  const nomSalle = (id, l) => tr(`salle:${id}`, 'nom', l) ?? data.salles.find((s) => s.id === id)?.nom ?? '';
  const themeSalle = (id, l) => tr(`salle:${id}`, 'theme', l) ?? data.salles.find((s) => s.id === id)?.theme ?? '';
  const titre = (it, l) => champ(it, 'titre', l);

  // Index BM25 : chaque fiche, en trois langues, avec plus de poids pour le titre et les personnes.
  const POIDS = { titre: 3, qui: 2, resume: 1, impact: .6, anecdote: .5, ou: .6, racine_reelle: .6 };
  const docs = items.map((it) => {
    const tf = new Map(), titreT = new Set(); let n = 0;
    const ajouter = (texte, w, estTitre) => { for (const t of tokens(texte)) { tf.set(t, (tf.get(t) ?? 0) + w); n += w; if (estTitre) titreT.add(t); } };
    for (const l of ['fr', 'en', 'ar']) for (const [c, w] of Object.entries(POIDS)) ajouter(champ(it, c, l), w, c === 'titre');
    ajouter(`${themeSalle(it.salle, 'fr')} ${themeSalle(it.salle, 'en')} ${themeSalle(it.salle, 'ar')}`, .5);
    return { it, tf, n, titreT };
  });
  const moy = docs.reduce((a, d) => a + d.n, 0) / N, df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t) => Math.log(1 + (N - (df.get(t) ?? 0) + .5) / ((df.get(t) ?? 0) + .5));
  // Vocabulaire des fiches, mot entier -> racine : pour rattraper une faute de frappe ou un mot mal entendu.
  const vocab = new Map(); for (const it of items) for (const l of ['fr', 'en', 'ar']) for (const c of Object.keys(POIDS)) for (const m of brut(champ(it, c, l))) if (m.length > 3 && !VIDES.has(m)) vocab.set(m, racine(m));
  // Forme « sonore » d'un mot : une faute qui s'entend pareil (grafène, ondes gravitationelles) n'en est plus une.
  const son = (m) => (ARABE.test(m) ? m : m.replace(/ph/g, 'f').replace(/th/g, 't').replace(/qu/g, 'k').replace(/c(?=[aou])/g, 'k').replace(/ck/g, 'k').replace(/y/g, 'i').replace(/(.)\1/g, '$1').replace(/e?s$/, ''));
  const mots = [...vocab.keys()], sons = new Map(mots.map((m) => [m, son(m)]));
  function ecart(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let p = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const c = [i]; let m = i; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (c[j] < m) m = c[j]; } if (m > max) return max + 1; p = c; }
    return p[b.length];
  }
  function corriger(m) {
    // En arabe les mots sont courts et serrés : une lettre change souvent tout. On y corrige moins.
    const ar = ARABE.test(m), max = ar ? (m.length >= 6 ? 1 : 0) : m.length >= 7 ? 2 : m.length >= 4 ? 1 : 0; if (!max) return null;
    let mieux = null, d = max + 1, rang = -1;
    for (const v of mots) {
      const e = ecart(son(m), sons.get(v), max); if (e > max) continue;
      const k = (v[0] === m[0] ? 2 : 0) + (v[1] === m[1] ? 1 : 0) + Math.min(.9, (df.get(vocab.get(v)) ?? 0) / 100);
      if (e < d || (e === d && k > rang)) { d = e; mieux = v; rang = k; }
    }
    return mieux ? vocab.get(mieux) : null;
  }
  const themes = Object.fromEntries(Object.entries(THEMES).map(([k, v]) => [k, new Set(tokens(v))]));

  function chercher(q, annee = null) {
    // Un mot corrigé compte moins qu'un mot exact, et ne vaut jamais pour le titre.
    const vu = new Map();
    for (const m of brut(q)) {
      if (m.length < 2 || VIDES.has(m) || /^\d+$/.test(m)) continue; const t = racine(m); if (VIDES.has(t)) continue;
      if (df.has(t)) vu.set(t, 1); else { const c = corriger(m); if (c && !vu.has(c)) vu.set(c, .6); else if (!c) vu.set(t, 1); }
    }
    const Q = [...vu.keys()], tot = [...vu.values()].reduce((a, b) => a + b, 0);
    if (!Q.length) return { Q, res: [] };
    const res = docs.map((d) => {
      let s = 0, vus = 0, titreVu = false;
      for (const t of Q) {
        const f = d.tf.get(t), w = vu.get(t); if (!f) continue; vus += w; if (w === 1 && d.titreT.has(t)) titreVu = true;
        s += w * idf(t) * (f * 2.2) / (f + 1.2 * (.25 + .75 * d.n / moy));
      }
      if (annee && d.it.annee === annee) s *= 1.6;
      return { it: d.it, s, vus, couverture: vus / tot, titreVu };
    }).filter((r) => r.s > 0).sort((a, b) => b.s - a.s);
    return { Q, res };
  }
  const confiance = (r, second) => (!r ? 'incertain'
    : r.s >= 3.2 && (r.titreVu || r.couverture >= .6) && (!second || second.s < r.s * .85 || r.couverture === 1) ? 'sure'
      : r.s >= 2 && r.couverture >= .4 && (r.titreVu || r.vus >= 2) ? 'probable' : 'incertain');

  // Réponse : { texte, actions, sources, confiance, intention, langue }
  function repondre(question, ctx = {}, mem = {}) {
    const t0 = (globalThis.performance ?? Date).now(), q = plier(question).replace(/[?!.,;:«»"()\-–—؟،؛“”]/g, ' ').replace(/\s+/g, ' ').trim();
    const l = langueDe(question, mem.langue ?? 'fr'), L = P[l], hassaniya = l === 'ar' && HASSANIYA.test(q), enLigne = !!ctx.enLigne;
    const fini = (o) => { mem.langue = l; return { langue: l, hassaniya, actions: [], sources: [], confiance: 'sure', ...o, ms: +((globalThis.performance ?? Date).now() - t0).toFixed(2) }; };
    const a = (k) => INTENTIONS[k].test(q);
    const ans = [...q.matchAll(/(^|\D)(\d{4})(?!\d)/g)].map((m) => +m[2]), y = ans[0] ?? null;
    const ici = ctx.annee ?? null, ouverte = ctx.oeuvre ? items.find((i) => i.id === ctx.oeuvre) : null;
    const nomme = (x) => x.slice(0, 3).map((i) => titre(i, l)), source = (x) => x.map((i) => i.id);
    const reste = tokens(q).filter((t) => !/^\d+$/.test(t)), etiquettes = (x) => liste(l, nomme(x));

    // Réponses à une proposition (« voulez-vous y aller ? »).
    if (mem.proposition && reste.length <= 2 && a('oui')) { const p = mem.proposition; mem.proposition = null; return fini({ intention: 'oui', ...allerA(p) }); }
    if (mem.proposition && reste.length <= 2 && a('non')) { mem.proposition = null; return fini({ intention: 'non', texte: L.non }); }
    mem.proposition = null;

    // Réglages d'accessibilité, à la voix.
    for (const [k, act] of [['grand', 'taille+'], ['petit', 'taille0'], ['contraste', 'contraste'], ['calme', 'calme'], ['dys', 'dys'], ['silence', 'voix0']]) if (a(k)) return fini({ intention: k, texte: L[k], actions: [`reglage:${act}`] });

    if (a('salut') && reste.length <= 3 && !y) return fini({ intention: 'salut', texte: L.salut });
    if (a('merci') && reste.length <= 3) return fini({ intention: 'merci', texte: L.merci });
    if (a('qui')) return fini({ intention: 'qui', texte: L.qui });
    if (a('donnees')) return fini({ intention: 'donnees', texte: L.donnees });
    if (a('reseau') && reste.length <= 4) return fini({ intention: 'reseau', texte: L.reseau(enLigne) });
    if (a('aide') && reste.length <= 3) return fini({ intention: 'aide', texte: L.aide });
    if (a('combien') && !y && reste.length <= 3) return fini({ intention: 'combien', texte: L.combien });
    if (a('plan') && reste.length <= 2) return fini({ intention: 'plan', texte: L.plan, actions: ['plan'] });
    if (a('accueil') && reste.length <= 2) return fini({ intention: 'accueil', texte: L.accueil, actions: ['retour'] });
    if (a('visite') && !y) {
      const p = /(express|rapide|courte|short|quick|سريع)/.test(q) ? data.parcours[0] : /(franc|french|فرنس)/.test(q) ? data.parcours[1] : /(enfant|jeune|kid|child|اطفال|طفل)/.test(q) ? data.parcours[2] : /(hasard|accident|chance|صدف)/.test(q) ? data.parcours[3] : /(afrique|arabe|africa|arab|افريقيا|عرب|موريتان)/.test(q) ? data.parcours[4] : data.parcours[0];
      const nom = tr(`parcours:${p.id}`, 'nom', l) ?? p.nom; return fini({ intention: 'visite', texte: L.visite(nom), actions: [`visite:${p.id}`], sources: p.etapes.slice(0, 3) });
    }
    if (a('fiction') && reste.length <= 3 && !ouverte) return fini({ intention: 'fiction', texte: L.fiction });

    function allerA(an) {
      if (an < 2006 || an > 2046) return { texte: L.hors };
      const x = items.filter((i) => i.annee === an); if (!x.length) return { texte: L.vide(an) };
      return { texte: (an > 2026 ? L.futur(an) : '') + L.aller(an, etiquettes(x)), actions: [`annee:${an}`], sources: source(x.slice(0, 3)) };
    }

    // Une année : y aller, ou dire ce qu'on y trouve.
    const question_ = /[?؟]/.test(question) || /(^|\s)(quoi|qu est ce|que s est|quel|quelle|what|which|ماذا|ما|شنو|شنهو|اشنهو)(\s|$)/.test(q);
    if (y && reste.length === 0 && !question_) return fini({ intention: 'annee', ...allerA(y) });
    if (y && (a('aller') || a('montrer')) && reste.length <= 1) return fini({ intention: 'annee', ...allerA(y) });

    // L'œuvre ouverte : « ça », « pourquoi », « dis-m'en plus ».
    const detail = (it, k) => {
      const f = it.statut === 'anticipation';
      const etapes = f ? [['resume', (x) => L.fictionDe(it.annee) + x], ['racine_reelle', L.racine], ['anecdote', L.anecdote]] : [['resume', (x) => L.fiche(titre(it, l), it.annee, x)], ['impact', (x) => L.pourquoi(titre(it, l), x)], ['anecdote', L.anecdote]];
      const e = etapes[k]; if (!e) return { texte: L.finFiche, sources: [it.id] };
      mem.dernier = it.id; mem.pas = k + 1; return { texte: e[1](champ(it, e[0], l)), sources: [it.id] };
    };
    const sujet = ouverte ?? (mem.dernier ? items.find((i) => i.id === mem.dernier) : null);
    if (sujet && a('plus') && reste.length <= 3) return fini({ intention: 'plus', ...detail(sujet, mem.dernier === sujet.id ? mem.pas ?? 1 : 1) });
    if (!sujet && a('plus') && reste.length <= 3) return fini({ intention: 'plus', texte: L.plusQuoi, confiance: 'incertain' });
    if (ouverte && reste.length <= 2 && (a('ca') || a('pourquoi') || a('quand') || a('quiFait') || a('ou') || a('fiction'))) return fini({ intention: 'oeuvre', ...precis(ouverte) });

    // « Qu'y a-t-il ici ? »
    if (a('ici') && reste.length <= 2 && !y) {
      if (!ici) return fini({ intention: 'ici', texte: L.roue });
      const x = items.filter((i) => i.annee === ici); return fini({ intention: 'ici', texte: (ici > 2026 ? L.futur(ici) : '') + L.ici(ici, x.length, liste(l, x.map((i) => titre(i, l)))), sources: source(x) });
    }

    function precis(it) {
      const t = titre(it, l), f = it.statut === 'anticipation' ? L.fictionDe(it.annee) : '';
      mem.dernier = it.id; mem.pas = 1;
      if (a('quiFait') && it.qui) return { texte: f + L.quiFait(t, champ(it, 'qui', l)), sources: [it.id] };
      if (a('quand')) return { texte: f + L.quand(t, it.annee), sources: [it.id] };
      if (a('ou') && it.ou) return { texte: f + L.ou(t, champ(it, 'ou', l)), sources: [it.id] };
      if (a('pourquoi')) return { texte: f + (it.impact ? L.pourquoi(t, champ(it, 'impact', l)) : L.racine(champ(it, 'racine_reelle', l))), sources: [it.id] };
      return { texte: f + L.fiche(t, it.annee, champ(it, 'resume', l)), sources: [it.id] };
    }

    // Un sujet : thème d'une salle, ou une œuvre précise.
    const { Q, res } = chercher(q, y);
    // Deux fiches presque à égalité sur leur titre : la plus ancienne d'abord (souvent la découverte d'origine), l'autre en « voir aussi ».
    if (res[1]?.titreVu && res[0].titreVu && res[1].s > res[0].s * .9 && res[1].it.annee < res[0].it.annee) [res[0], res[1]] = [res[1], res[0]];
    const [r1, r2] = res, c = confiance(r1, r2);
    const theme = Object.entries(themes).map(([k, s]) => [k, Q.filter((t) => s.has(t)).length]).filter(([, n]) => n).sort((x, z) => z[1] - x[1])[0];
    const horsTheme = theme ? Q.filter((t) => !themes[theme[0]].has(t)) : Q;
    if (theme && horsTheme.length === 0 && !(r1?.titreVu && r1.couverture === 1 && Q.length > 1)) {
      const dans = (i) => i.salle === theme[0] || (theme[0] === 'futur' && i.statut === 'anticipation'), x = [...res.map((r) => r.it).filter(dans), ...items.filter(dans)].filter((i, k, t) => t.indexOf(i) === k && (!y || i.annee === y));
      const choix = (x.length ? x : items.filter(dans)).slice(0, 3);
      return fini({ intention: 'theme', texte: L.theme(nomSalle(theme[0], l), themeSalle(theme[0], l).replace(/ & /g, { fr: ' et ', en: ' and ', ar: ' و' }[l]).toLowerCase(), liste(l, choix.map((i) => `${titre(i, l)} (${i.annee})`))), sources: source(choix) });
    }
    if (y && !r1) { const x = items.filter((i) => i.annee === y); if (y >= 2006 && y <= 2046 && x.length) { mem.proposition = y; return fini({ intention: 'annee', texte: (y > 2026 ? L.futur(y) : '') + L.annee(y, etiquettes(x)), sources: source(x.slice(0, 3)) }); } return fini({ intention: 'annee', ...allerA(y) }); }
    if (r1 && c !== 'incertain') {
      if (a('montrer') || a('aller')) { mem.dernier = r1.it.id; mem.pas = 1; return fini({ intention: 'ouvrir', confiance: c, texte: L.ouvrir(titre(r1.it, l), r1.it.annee), actions: [`oeuvre:${r1.it.id}`], sources: [r1.it.id] }); }
      const o = precis(r1.it);
      if (r2 && r2.titreVu && r2.s > r1.s * .8) { o.texte += ` ${L.aussi(`${GUILL[l][0]}${titre(r2.it, l)}${GUILL[l][1]} (${r2.it.annee})`)}`; o.sources.push(r2.it.id); }
      return fini({ intention: 'oeuvre', confiance: c, ...o });
    }
    if (r1 && r1.s >= 1 && (r1.titreVu || r1.vus >= 2 || r1.couverture >= .6)) return fini({ intention: 'doute', confiance: 'incertain', texte: L.doute(liste(l, res.slice(0, 2).map((r) => `${GUILL[l][0]}${titre(r.it, l)}${GUILL[l][1]} (${r.it.annee})`))), sources: source(res.slice(0, 2).map((r) => r.it)) });
    if (ouverte && reste.length <= 2) return fini({ intention: 'oeuvre', ...precis(ouverte) });
    return fini({ intention: 'inconnu', confiance: 'incertain', texte: L.inconnu(enLigne) });
  }

  return { repondre, chercher, langueDe, titre, champ };
}
