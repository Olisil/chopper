// The wider assortment: IKEA's kitchen range beyond the METOD frames (sinks, taps, appliances,
// handles, worktops, kitchen lighting) and a lighting category with Supermodular and more
// affordable fittings of a similar design. Every item has a price (`sek`, SEK incl. VAT) and,
// where the maker has one, the maker's own picture (`img`) for the library.
//
// Prices marked `approx` are estimates: Supermodular sells through dealers on quotation, so its
// prices are typical list prices; others are the maker's or a large retailer's price when checked.

const IK = 'https://www.ikea.com/se/sv/images/products/';
const SM = 'https://www.supermodular.com/globalassets/digizuite/';
const HAL = 'https://www.hidealite.com/ui/product-resources/hal/';
export const SOURCES = {
  ikea: 'https://www.ikea.com/se/sv/cat/koek-ka002/',
  sinks: 'https://www.ikea.com/se/sv/cat/diskhoar-diskbaenkar-24263/',
  taps: 'https://www.ikea.com/se/sv/cat/koeksblandare-10482/',
  appliances: 'https://www.ikea.com/se/sv/cat/vitvaror-ka002/',
  handles: 'https://www.ikea.com/se/sv/cat/knoppar-handtag-16298/',
  worktops: 'https://www.ikea.com/se/sv/cat/baenkskivor-24264/',
  ikealight: 'https://www.ikea.com/se/sv/cat/bankbelysning-och-koksbelysning-16282/',
  supermodular: 'https://www.supermodular.com/en/ceiling-lights/recessed-ceiling-light',
  hidealite: 'https://www.hidealite.com/sv-se/produkter/downlights-och-tracklights/downlights',
};

// ---------- IKEA: diskhoar ----------
// bowls: 1, 1.5 eller 2; drain: avrinningsyta på sidan; mat: steel | ceramic | quartz | quartzgrey; front: diskho med synlig front
const sink = (key, name, w, d, sek, img, o = {}) => ({cat: 'IKEA diskhoar', brand: 'IKEA', key, name, kind: 'sink', model: 'ikea', bowls: 1, mat: 'steel', notap: true,
  w, d, fixed: true, z0: 90, h: 1, snap: 'inset', tags: ['sink'], sek, img: IK + img, src: SOURCES.sinks, ...o});
const SINKS = [
  sink('ik_langudden1', 'LÅNGUDDEN inbyggnadsdiskho, 1 ho', 56, 53, 999, 'langudden-inbyggnadsdiskho-1-ho-rostfritt-stal__0754639_pe747997_s5.jpg?f=xxs'),
  sink('ik_langudden2', 'LÅNGUDDEN inbyggnadsdiskho, 2 hoar', 75, 53, 1495, 'langudden-inbyggnadsdiskho-2-hoar-rostfritt-stal__0754641_pe747999_s5.jpg?f=xxs', {bowls: 2}),
  sink('ik_hillesjon1', 'HILLESJÖN inbyggnadsdiskho, 1 ho', 56, 46, 1295, 'hillesjoen-inbyggnadsdiskho-1-ho-rostfritt-stal__0975141_pe812658_s5.jpg?f=xxs'),
  sink('ik_hillesjon15', 'HILLESJÖN inbyggnadsdiskbänk, 1½ ho', 58, 46, 1495, 'hillesjoen-inbyggnadsdiskbaenk-1-1-2-ho-rostfritt-stal__0754694_pe748045_s5.jpg?f=xxs', {bowls: 1.5}),
  sink('ik_vresjon', 'VRESJÖN inbyggnadsdiskho, 1 ho', 54, 44, 3035, 'vresjoen-inbyggnadsdiskho-1-ho-rostfritt-stal__1054573_pe847748_s5.jpg?f=xxs'),
  sink('ik_vattudalen1', 'VATTUDALEN diskho med avrinning, 1 ho', 69, 47, 799, 'vattudalen-inbyggnadsdiskho-1-ho-m-avrinning-rostfritt-stal__0754699_pe748050_s5.jpg?f=xxs', {drain: true}),
  sink('ik_vattudalen15', 'VATTUDALEN diskho med avrinning, 1½ ho', 88, 53, 1595, 'vattudalen-inbyggnadsdiskho-1-1-2-ho-m-avr-rostfritt-stal__0754695_pe748046_s5.jpg?f=xxs', {bowls: 1.5, drain: true}),
  sink('ik_vattudalen2', 'VATTUDALEN diskho med avrinning, 2 hoar', 110, 53, 1795, 'vattudalen-inbyggnadsdiskho-2-hoar-m-avr-rostfritt-stal__0754696_pe748051_s5.jpg?f=xxs', {bowls: 2, drain: true}),
  sink('ik_fyndig', 'FYNDIG inbyggnadsdiskho, 1 ho', 46, 40, 599, 'fyndig-inbyggnadsdiskho-1-ho-rostfritt-stal__0754464_pe747928_s5.jpg?f=xxs'),
  sink('ik_boholmen', 'BOHOLMEN rund diskho', 45, 45, 699, 'boholmen-inbyggnadsdiskho-1-ho-rostfritt-stal__0754413_pe747915_s5.jpg?f=xxs', {round: true}),
  sink('ik_kilsviken1', 'KILSVIKEN diskho, svart kvartskomposit', 56, 46, 2235, 'kilsviken-inbyggnadsdiskho-1-ho-svart-kvartskomposit__0831711_pe777312_s5.jpg?f=xxs', {mat: 'quartz'}),
  sink('ik_kilsvikendr', 'KILSVIKEN diskho med avrinning, svart kvarts', 72, 46, 2235, 'kilsviken-inbyggnadsdiskho-1-ho-m-avrinning-svart-kvartskomposit__0831746_pe777341_s5.jpg?f=xxs', {mat: 'quartz', drain: true}),
  sink('ik_kilsvikenr', 'KILSVIKEN rund diskho, svart kvarts', 47, 47, 2035, 'kilsviken-inbyggnadsdiskho-1-ho-svart-kvartskomposit__0831776_pe777370_s5.jpg?f=xxs', {mat: 'quartz', round: true}),
  sink('ik_havsen1', 'HAVSEN inbyggnadsdiskho, keramik', 53, 47, 1195, 'havsen-inbyggnadsdiskho-1-ho-vit__1430251_pe982059_s5.jpg?f=xxs', {mat: 'ceramic'}),
  sink('ik_havsenf1', 'HAVSEN diskho med synlig front, 1 ho', 62, 48, 1695, 'havsen-diskho-med-synlig-front-vit__0754483_pe747942_s5.jpg?f=xxs', {mat: 'ceramic', front: true, info: 'Ho med synlig front, för METOD diskbänksskåp 60 cm med passande front.'}),
  sink('ik_havsenf2', 'HAVSEN diskho med synlig front, 2 hoar', 82, 48, 2095, 'havsen-diskho-2-hoar-med-synlig-front-vit__0754481_pe747937_s5.jpg?f=xxs', {mat: 'ceramic', front: true, bowls: 2}),
  sink('ik_tallsjon', 'TALLSJÖN diskho med synlig front, kvarts', 80, 65, 5235, 'tallsjoen-diskho-med-synlig-front-moerkgra-stenmoenstrad__1425731_pe979621_s5.jpg?f=xxs', {mat: 'quartzgrey', front: true}),
];

// ---------- IKEA: blandare ----------
// fin: steel | black | brass | chrome; model: lever (sidospak/toppspak) | pull (utdragbar/neddragbar) | two (2 grepp) | tap (tappkran)
const tap = (key, name, fin, model, sek, img) => ({cat: 'IKEA blandare', brand: 'IKEA', key, name, kind: 'tap', fin, model,
  w: 6, d: 22, fixed: true, z0: 90, h: 30, snap: 'inset', tags: ['tap'], sek, img: IK + img, src: SOURCES.taps,
  info: 'Läggs på diskhon eller bänkskåpet, som en ho.'});
const TAPS = [
  tap('ik_lagan_tap', 'LAGAN köksblandare 1 grepp', 'chrome', 'lever', 299, 'lagan-koeksblandare-1-grepp-foerkromad__0756697_pe749049_s5.jpg?f=xxs'),
  tap('ik_glypen', 'GLYPEN blandare', 'steel', 'lever', 499, 'glypen-blandare-rostfritt-stalmoenstrad__0779358_pe759468_s5.jpg?f=xxs'),
  tap('ik_yttran', 'YTTRAN köksblandare m diskmaskinsavstängning', 'chrome', 'lever', 699, 'yttran-koeksblandare-m-diskmaskinsavstaengn-foerkromad__0756723_pe749058_s5.jpg?f=xxs'),
  tap('ik_sallsjon_side', 'SALLSJÖN köksblandare, enkel sidospak', 'steel', 'lever', 899, 'sallsjoen-koeksblandare-enkel-sidospak-rostfritt-stalfaerg__1501318_pe1007345_s5.jpg?f=xxs'),
  tap('ik_sallsjon_side_b', 'SALLSJÖN köksblandare, enkel sidospak, svart', 'black', 'lever', 899, 'sallsjoen-koeksblandare-enkel-sidospak-svart__1501313_pe1007342_s5.jpg?f=xu'),
  tap('ik_sallsjon_side_m', 'SALLSJÖN köksblandare, enkel sidospak, mässing', 'brass', 'lever', 899, 'sallsjoen-koeksblandare-enkel-sidospak-maessingsfaergad__1501317_pe1007344_s5.jpg?f=xu'),
  tap('ik_sallsjon_pull', 'SALLSJÖN köksblandare, utdragbar', 'steel', 'pull', 1295, 'sallsjoen-koeksblandare-utdragbar-rostfritt-stalfaerg__1468669_pe996238_s5.jpg?f=xxs'),
  tap('ik_sallsjon_dusch', 'SALLSJÖN köksblandare, neddragbar med dusch, svart', 'black', 'pull', 1795, 'sallsjoen-koeksblandare-neddragbar-med-dusch-svart__1497674_pe1006090_s5.jpg?f=xxs'),
  tap('ik_almaren', 'ÄLMAREN köksblandare', 'steel', 'lever', 899, 'aelmaren-koeksblandare-rostfritt-stalfaerg__0804883_pe769403_s5.jpg?f=xxs'),
  tap('ik_almaren_b', 'ÄLMAREN köksblandare, svart', 'black', 'lever', 899, 'aelmaren-koeksblandare-svart__1387566_pe964297_s5.jpg?f=xu'),
  tap('ik_almaren_pull', 'ÄLMAREN köksblandare med utdragbar pip', 'steel', 'pull', 1495, 'aelmaren-koeksblandare-med-utdragbar-pip-rostfritt-stalfaerg__0756724_pe749057_s5.jpg?f=xxs'),
  tap('ik_delsjon', 'DELSJÖN köksblandare, borstad svart', 'black', 'lever', 799, 'delsjoen-koeksblandare-borstad-svart-metall__1179246_pe895953_s5.jpg?f=xxs'),
  tap('ik_delsjon_m', 'DELSJÖN köksblandare, mässing', 'brass', 'lever', 799, 'delsjoen-koeksblandare-maessingsfaergad__1012016_pe828705_s5.jpg?f=xu'),
  tap('ik_glittran', 'GLITTRAN köksblandare, mässing', 'brass', 'lever', 1195, 'glittran-koeksblandare-maessingsfaergad__0830679_pe776814_s5.jpg?f=xxs'),
  tap('ik_taksjon_side', 'TAKSJÖN köksblandare, enkel sidospak', 'steel', 'lever', 995, 'taksjoen-koeksblandare-enkel-sidospak-rostfritt-stalfaerg__1501321_pe1007348_s5.jpg?f=xxs'),
  tap('ik_taksjon_dusch', 'TAKSJÖN köksblandare, neddragbar med dusch', 'steel', 'pull', 1995, 'taksjoen-koeksblandare-neddragbar-med-dusch-rostfritt-stalfaerg__1466194_pe995294_s5.jpg?f=xxs'),
  tap('ik_majsjon', 'MAJSJÖN köksblandare, neddragbar med dusch', 'steel', 'pull', 2495, 'majsjoen-koeksblandare-neddragbar-med-dusch-rostfritt-stalfaerg__1501306_pe1007339_s5.jpg?f=xxs'),
  tap('ik_morkasjon', 'MÖRKASJÖN köksblandare, enkel sidospak, svart', 'black', 'lever', 1495, 'moerkasjoen-koeksblandare-enkel-sidospak-svart__1518047_pe1016057_s5.jpg?f=xxs'),
  tap('ik_tollsjon', 'TOLLSJÖN köksblandare med dusch', 'chrome', 'pull', 1995, 'tollsjoen-koeksblandare-med-dusch-foerkromad__0723032_pe733834_s5.jpg?f=xxs'),
  tap('ik_vimmern', 'VIMMERN köksblandare med dusch', 'steel', 'pull', 1995, 'vimmern-koeksblandare-med-dusch-rostfritt-stalfaerg__1259006_pe926479_s5.jpg?f=xxs'),
  tap('ik_bosjon', 'BOSJÖN köksblandare, borstad svart', 'black', 'lever', 1495, 'bosjoen-koeksblandare-borstad-svart-metall__0756342_pe748870_s5.jpg?f=xxs'),
  tap('ik_gamlesjon', 'GAMLESJÖN köksblandare 2 grepp, svart', 'black', 'two', 1495, 'gamlesjoen-koeksblandare-2-grepp-borstad-svart-metall__0756688_pe749040_s5.jpg?f=xxs'),
  tap('ik_kallsjon', 'KALLSJÖN tappkran', 'chrome', 'tap', 299, 'kallsjoen-tappkran-foerkromad__0914025_pe783844_s5.jpg?f=xxs'),
];

// ---------- IKEA: vitvaror ----------
const app = (o) => ({cat: 'IKEA vitvaror', brand: 'IKEA', src: SOURCES.appliances, ...o, img: o.img ? IK + o.img : undefined});
const APPLIANCES = [
  app({key: 'ik_lagan_dm60', name: 'LAGAN integrerad diskmaskin 60', kind: 'base', front: 'dm', widths: [60], w: 60, d: 60, depths: [60], z0: 0, h: 90, snap: 'wall', need: 120, tags: ['dm'], sek: 3995, img: 'lagan-integrerad-diskmaskin__1472030_pe997438_s5.jpg?f=xxs'}),
  app({key: 'ik_lagan_dm45', name: 'LAGAN integrerad diskmaskin 45', kind: 'base', front: 'dm', widths: [45], w: 45, d: 60, depths: [60], z0: 0, h: 90, snap: 'wall', need: 120, tags: ['dm'], sek: 3995, img: 'lagan-integrerad-diskmaskin__1316013_pe940592_s5.jpg?f=xxs'}),
  app({key: 'ik_vilsta', name: 'VILSTA induktionshäll 59 (IKEA 300)', kind: 'hob', model: 'std', w: 59, d: 52, fixed: true, z0: 90, h: 1, snap: 'inset', tags: ['hob'], sek: 1995, img: 'vilsta-induktionshaell-ikea-300-svart__1263504_pe927337_s5.jpg?f=xxs'}),
  app({key: 'ik_matmassig', name: 'MATMÄSSIG induktionshäll 59 (IKEA 300)', kind: 'hob', model: 'std', w: 59, d: 52, fixed: true, z0: 90, h: 1, snap: 'inset', tags: ['hob'], sek: 2495, img: 'matmaessig-induktionshaell-ikea-300-svart__0854606_pe780691_s5.jpg?f=xxs'}),
  app({key: 'ik_smaklig', name: 'SMAKLIG induktionshäll 59 (IKEA 500)', kind: 'hob', model: 'std', w: 59, d: 52, fixed: true, z0: 90, h: 1, snap: 'inset', tags: ['hob'], sek: 3995, img: 'smaklig-induktionshaell-ikea-500-svart__0854617_pe780697_s5.jpg?f=xxs'}),
  app({key: 'ik_tacknan', name: 'TÄCKNAN induktionshäll med fläkt 80', kind: 'hob', model: 'bosch', w: 80, d: 52, fixed: true, z0: 90, h: 1, snap: 'inset', tags: ['hob'], minHost: 60, sek: 8995, img: 'taecknan-induktionshaell-integrerad-koeksflaekt-ikea-300-svart__1432865_pe982927_s5.jpg?f=xxs', info: 'Häll med inbyggd fläkt i mitten, 80 cm bred.'}),
  app({key: 'ik_lagan_ugn', name: 'METOD bänkskåp med LAGAN ugn', kind: 'base', front: 'oven', widths: [60], w: 60, d: 60, depths: [60], z0: 0, h: 90, snap: 'wall', need: 120, tags: ['oven'], sek: 2495, img: 'lagan-ugn-rostfritt-stalfaerg__1432831_pe982908_s5.jpg?f=xxs'}),
  app({key: 'ik_spjutbo300', name: 'METOD bänkskåp med SPJUTBO ugn (IKEA 300)', kind: 'base', front: 'oven', widths: [60], w: 60, d: 60, depths: [60], z0: 0, h: 90, snap: 'wall', need: 120, tags: ['oven'], sek: 3995, img: 'spjutbo-ugn-med-flaekt-grillfunktion-svart-ikea-300__1412017_pe973488_s5.jpg?f=xxs'}),
  app({key: 'ik_spjutbo500', name: 'METOD bänkskåp med SPJUTBO varmluftsugn (IKEA 500)', kind: 'base', front: 'oven', widths: [60], w: 60, d: 60, depths: [60], z0: 0, h: 90, snap: 'wall', need: 120, tags: ['oven'], sek: 5495, img: 'spjutbo-varmluftsugn-grillfunktion-svart-ikea-500__1484464_pe1001572_s5.jpg?f=xxs'}),
  app({key: 'ik_frillesbo', name: 'METOD bänkskåp med FRILLESBO pyrolysugn (IKEA 500)', kind: 'base', front: 'oven', widths: [60], w: 60, d: 60, depths: [60], z0: 0, h: 90, snap: 'wall', need: 120, tags: ['oven'], sek: 6495, img: 'frillesbo-varmluftsugn-pyrolytisk-tillsatt-angfunktion-rostfritt-stalfaerg-ikea-500__1470924_pe996985_s5.jpg?f=xxs'}),
  app({key: 'ik_spjutbo700_tall', name: 'METOD högskåp: SPJUTBO ångugn (IKEA 700) + LAGAN mikro', kind: 'tall', front: 'oven2', widths: [60], heights: [200, 220], hplus: 10, w: 60, d: 60, depths: [60], z0: 0, h: 230, snap: 'wall', need: 120, tags: ['oven'], sek: 8995 + 1995, img: 'spjutbo-varmluftsugn-kombinations-angfunktion-varmluftsfritoes-svart-ikea-700__1471322_pe997174_s5.jpg?f=xxs'}),
  app({key: 'ik_spjutbo_mikro_tall', name: 'METOD högskåp: SPJUTBO ugn med mikro (IKEA 700)', kind: 'tall', front: 'oven2', widths: [60], heights: [200, 220], hplus: 10, w: 60, d: 60, depths: [60], z0: 0, h: 230, snap: 'wall', need: 120, tags: ['oven'], sek: 7495 + 2995, img: 'spjutbo-varmluftsugn-m-mikrofunk-varmluftsfritoes-grillfunktion-svart-ikea-700__1484493_pe1001588_s5.jpg?f=xxs', info: 'Kombiugn med mikrovågsfunktion och FRILLESBO inbyggd mikrovågsugn ovanför.'}),
  app({key: 'ik_forsnas_kyl', name: 'FORSNÄS kylskåp, integrerat (IKEA 700)', label: 'Kyl', kind: 'tall', front: 'tall', widths: [60], heights: [200, 220], hplus: 10, w: 60, d: 60, depths: [60], z0: 0, h: 230, snap: 'wall', need: 120, tags: ['fridge'], sek: 8495, img: 'forsnaes-kylskap-ikea-700-integrerad__1281455_pe931872_s5.jpg?f=xxs'}),
  app({key: 'ik_forsnas_frys', name: 'FORSNÄS frysskåp, integrerat (IKEA 700)', label: 'Frys', kind: 'tall', front: 'tall', widths: [60], heights: [200, 220], hplus: 10, w: 60, d: 60, depths: [60], z0: 0, h: 230, snap: 'wall', need: 110, sek: 8995, img: 'forsnaes-frysskap-ikea-700-integrerad__1312982_pe940056_s5.jpg?f=xxs'}),
  app({key: 'ik_rakall', name: 'RÅKALL kyl/frys, integrerad (IKEA 500)', kind: 'tall', front: 'fridgefreezer', widths: [60], heights: [200, 220], hplus: 10, w: 60, d: 60, depths: [60], z0: 0, h: 230, snap: 'wall', need: 120, tags: ['fridge'], sek: 6495, img: 'rakall-kyl-frysskap-ikea-500-integrerad__1350666_pe951763_s5.jpg?f=xxs'}),
  app({key: 'ik_skogsnas', name: 'SKOGSNÄS kyl/frys, integrerad (IKEA 700)', kind: 'tall', front: 'fridgefreezer', widths: [60], heights: [200, 220], hplus: 10, w: 60, d: 60, depths: [60], z0: 0, h: 230, snap: 'wall', need: 120, tags: ['fridge'], sek: 9995, img: 'skogsnaes-kyl-frysskap-ikea-700-integrerad__1536742_pe1016971_s5.jpg?f=xxs'}),
  app({key: 'ik_fortoft', name: 'FÖRTOFT kyl/frys, fristående (IKEA 500)', kind: 'tall', front: 'freefridge', widths: [60], w: 60, d: 66, z0: 0, h: 186, fixed: true, snap: 'wall', need: 120, tags: ['fridge'], sek: 8995, img: 'foertoft-kyl-frysskap-ikea-500-rostfritt-stalfaerg__1547695_pe1020627_s5.jpg?f=xxs'}),
  app({key: 'ik_ribbenas', name: 'RIBBENÅS kyl/frys med dubbeldörr (IKEA 700)', kind: 'tall', front: 'freefridge', widths: [91], w: 91, d: 72, z0: 0, h: 178, fixed: true, snap: 'wall', need: 120, tags: ['fridge'], sek: 14995, img: 'ribbenas-kyl-frysskap-med-dubbeldoerr-ikea-700-fristaende-svart-rostfritt-stal__1354034_pe952440_s5.jpg?f=xxs'}),
  app({key: 'ik_lagan_flakt', name: 'LAGAN väggmonterad köksfläkt 60', kind: 'hood', widths: [60], w: 60, d: 50, fixed: true, z0: 155, h: 70, snap: 'wall', sek: 599, img: 'lagan-vaeggmonterad-koeksflaekt-vit__1406028_pe970743_s5.jpg?f=xxs'}),
  app({key: 'ik_utdrag', name: 'UTDRAG inbyggd köksfläkt 60', kind: 'wall', front: 'flap', widths: [60], heights: [40], w: 60, d: 37, depths: [37], z0: 180, h: 40, snap: 'wall', sek: 1995, img: 'utdrag-inbyggd-koeksflaekt-rostfritt-stal__0755572_pe748471_s5.jpg?f=xxs', info: 'Utdragbar fläkt i ett METOD väggskåp 60 cm.'}),
];

// ---------- Belysning ----------
// mount: recessed (infälld) | surface (utanpåliggande) | pendant (pendel) | track (skena med spotar)
//        | linear (infälld profil) | wall (vägg) | under (under väggskåp)
// lm: lumen per armatur (vid 100 %), beam: spridningsvinkel i grader, adj: största lutning i grader (0 = fast),
// spots: antal ljuspunkter, cct: färgtemperatur, color: armaturens färg i 3D
const L = (o) => ({kind: 'light', fixed: true, snap: o.mount === 'wall' || o.mount === 'under' ? 'wall' : 'ceiling', spots: 1, adj: 0, beam: 36, cct: 2700, color: '#F2F2F0', ...o});
const sm = (o) => L({cat: 'Belysning · Supermodular', brand: 'Supermodular', approx: true, src: SOURCES.supermodular, ...o, img: SM + o.img,
  info: (o.info ? o.info + ' ' : '') + 'Supermodular säljs via återförsäljare; priset är ett ungefärligt listpris.'});
const hal = (o) => L({cat: 'Belysning · Hide-a-lite', brand: 'Hide-a-lite', approx: true, src: SOURCES.hidealite, ...o, img: o.img && HAL + o.img});
const ikl = (o) => L({cat: 'Belysning · IKEA', brand: 'IKEA', src: SOURCES.ikealight, ...o, img: IK + o.img});
const LIGHTS = [
  // Supermodular (Modular Lighting Instruments). Ljusdata ur tillverkarens datablad för 2700 K, CRI 90,
  // optiken "Medium" och 500 mA där det finns flera val; spec säger vilket utförande värdena gäller.
  sm({key: 'sm_smart_lotis82', name: 'Smart Lotis 82, infälld', mount: 'recessed', w: 8.2, d: 8.2, h: 1, z0: 251, lm: 744, beam: 24, cri: 90, spec: 'LED 2700K Medium, 500 mA (9,2 W)', sek: 3300, img: '146231-en-smart-lotis-rec-82_silver-bronze-brush.jpg?width=400', color: '#B8AE9E', info: 'Infälld spot ø 82 mm med blomformad reflektor. Finns också som Spot (17°) och Flood (≈ 37°).'}),
  sm({key: 'sm_smart_cake82', name: 'Smart Cake 82, infälld', mount: 'recessed', w: 8.2, d: 8.2, h: 1, z0: 251, lm: 744, beam: 24, cri: 90, spec: 'LED 2700K Medium, 500 mA (9,2 W)', sek: 3300, img: '146229-en-smart-cake-rec-82_champ-brush_02.jpg?width=400', color: '#C9B48E'}),
  sm({key: 'sm_smart_kup82', name: 'Smart Kup 82, infälld riktbar', mount: 'recessed', w: 8.2, d: 8.2, h: 1, z0: 251, lm: 653, beam: 25, adj: 30, cri: 90, spec: 'Recessed Adjustable 82, LED 2700K Medium', sek: 3900, img: '146230-en-smart-kup-rec-82_bronze-brush_02.jpg?width=400', color: '#9C7E5C', info: 'Riktbar 30° och vridbar 355°.'}),
  sm({key: 'sm_tetrix', name: 'Tetrix Straight 62, infälld trimless', mount: 'recessed', square: true, w: 7.4, d: 7.4, h: 1, z0: 251, lm: 618, beam: 25, cri: 90, spec: 'Straight Recessed 62, IP55 LED 2700K Medium, 500 mA (7,2 W)', sek: 4900, img: '193740-en-tetrix_straight_white-matt_snoot_white-matt_frame_white-matt.jpg?width=400', info: 'Fast downlight som putsas in i taket utan kant. Den riktbara Tetrix Adjustable lutar 25°.'}),
  sm({key: 'sm_thimble70', name: 'Thimble 70, djupt infälld', mount: 'recessed', w: 7.4, d: 7.4, h: 1, z0: 251, lm: 595, beam: 30, cri: 90, spec: 'Recessed 74, IP55 LED 2700K Medium, 500 mA (8,5 W)', sek: 2600, img: '83757-en-web_thimble-70_ano-champagne.jpg?width=400', color: '#CDBB98', info: 'Djupt infälld för bländfritt ljus (UGR 0).'}),
  sm({key: 'sm_minude45', name: 'Minude 45, halvinfälld riktbar', mount: 'recessed', semi: true, w: 4.5, d: 4.5, h: 2, z0: 250, lm: 599, beam: 29, adj: 90, cri: 90, spec: 'Semi-Recessed Adjustable 45, LED 2700K Medium, 500 mA (8,5 W)', sek: 3900, img: '670-en-minude-45-adj-semi-rec_anosilverbronze_06.jpg?width=400', color: '#8F8A80', info: 'Riktbar 0–90° och vridbar 360°; ø 45 mm, håltagning ø 40 mm.'}),
  sm({key: 'sm_qbini3', name: 'Qbini Trimless Frame 3x, infälld', mount: 'recessed', square: true, w: 30, d: 10, h: 1, z0: 251, lm: 1173, beam: 24, spots: 3, cri: 90, spec: '3 × Qbini Square, IP55 LED 2700K Medium, 500 mA (391 lm var)', sek: 11500, img: '5816-en-qbini-trimless-frame_3x_whstr_qbini_square-tapered_gold_01.jpg?width=400', info: 'Tre fasta spotar i en kantlös ram. Qbini Adjustable lutar ±30° men ger 300 lm per spot.'}),
  sm({key: 'sm_marbul115', name: 'Marbul infälld 115, 2x', mount: 'recessed', square: true, w: 25, d: 13, h: 2, z0: 250, lm: 1704, beam: 30, adj: 45, spots: 2, cri: 90, spec: 'Recessed Adjustable 115 2x, LED 2700K, 500 mA (852 lm per kula), med reflektor Medium', sek: 8900, img: '2096-en-marbul-recessed-115_2xled-2700k_ge_donkeygreystr_15.jpg?width=400', color: '#6E6A64', info: 'Två riktbara kulor; spridningen bestäms av den magnetiska reflektorn (super spot, spot eller medium).'}),
  sm({key: 'sm_smart_tube_surf', name: 'Smart Tube Surface 82 L, utanpåliggande', mount: 'surface', w: 10, d: 10, h: 13, z0: 237, lm: 653, beam: 25, adj: 30, cri: 90, spec: 'Med Smart Kup Recessed Adjustable 82, LED 2700K Medium', sek: 4600, img: '199532-en-smart-tube-surf-82-l_white-struc_smart-kup-rec-adj-82_bronze-brush_02.jpg?width=400'}),
  sm({key: 'sm_kogel', name: 'Kogel, takarmatur', mount: 'surface', w: 12, d: 12, h: 12, z0: 238, lm: 651, beam: 30, adj: 50, cri: 90, spec: 'Surface Adjustable 58 1x, LED 2700K, faskapning (10,4 W)', sek: 4400, img: '189076-en-kogel_ceiling_1x_led_2700k_tre_dim_gi_blstr_10.jpg?width=400', color: '#1E1E1E', info: 'Klotformad spot på takplatta, riktbar 50° och vridbar 360°. Spridningen är uppskattad.'}),
  sm({key: 'sm_smart_tube_susp', name: 'Smart Tube Suspended 82 XL, pendel', mount: 'pendant', w: 10, d: 10, h: 19, z0: 170, lm: 744, beam: 24, cri: 90, spec: 'Med Smart Cake 82, LED 2700K Medium, 500 mA', sek: 6400, img: '199537-en-smart-susp-tubed_82_xl_ge_blstr_smart-cake_82_gold.jpg?width=400', color: '#1E1E1E', info: 'Riktat ljus rakt ner.'}),
  sm({key: 'sm_extruded_susp', name: 'Extruded Stripped Suspended 46 600, pendel', mount: 'pendant', w: 4.6, d: 4.6, h: 60, z0: 140, lm: 779, beam: 43, cri: 90, spec: 'Suspended 46 600 1x, LED 2700K Flood, 500 mA (8,8 W)', sek: 7900, img: '196772-en-residential_extruded-stripped-susp-300-600-900_champ-ano_duell-wall-up-do_silver-bronze-brush-ano.jpg?width=400', color: '#CDBB98', info: 'Smalt rör ø 46 mm, 60 cm långt; finns även 30 och 90 cm.'}),
  sm({key: 'sm_pista_marbul', name: 'Pista 48V skena 2 m med 3 Marbul-spotar', mount: 'track', fixed: false, custom: true, widths: [100, 150, 200, 300], w: 200, d: 4, h: 12, z0: 238, lm: 634, beam: 30, adj: 90, spots: 3, cri: 90, spec: 'Marbul Track 48V Adjustable 109 1x, LED 2700K (8,5 W), med reflektor Medium', sek: 3500 + 3 * 3600, perSpot: 3600, img: '196769-en-retail_marbul-track-48v-susp_48v-surf_endplate-round_black-struc_01.jpg?width=400', color: '#1E1E1E', info: 'Utanpåliggande 48 V-skena; en spot ungefär var 65:e cm. Spridningen beror på reflektorn.'}),
  sm({key: 'sm_sld50', name: 'SLD50, infälld ljusprofil', mount: 'linear', fixed: false, custom: true, widths: [60, 100, 150, 200, 300], w: 100, d: 5, h: 2, z0: 250, lm: 1925, beam: 110, cri: 90, spec: 'Poly In-diffusor, LED-linje 2700K (539 lm per 28 cm)', sek: 4900, perMeter: 4900, img: '2655-en-sld50-recessed-black-str--poly-in_03.jpg?width=400', color: '#1E1E1E', info: 'Lumen och pris per meter.'}),
  sm({key: 'sm_chival', name: 'Chival vägg upp/ner', mount: 'wall', w: 12, d: 10, h: 29, z0: 170, lm: 722, beam: 34, cri: 90, spec: 'Wall Up/Down 292 2x, LED 2700K, 500 mA (4,4 W)', sek: 6900, img: '181242-en-chival-wall-up-do-292_2x_black-chrome_08.jpg?width=400', color: '#2A2A2A', info: 'TIR-linser, smala strålar upp och ner.'}),
  sm({key: 'sm_duell', name: 'Duell Wall upp/ner', mount: 'wall', w: 10, d: 10, h: 25, z0: 180, lm: 606, beam: 61, cri: 90, spec: 'Wall Up/Down 2x, LED 2700K (11,7 W)', sek: 5400, img: '189059-en-duell_wall_ano-bronze-champagne.jpg?width=400', color: '#B39A73', info: 'Breda solfjädrar av ljus upp och ner på väggen.'}),
  // Hide-a-lite: svensk design i samma stil, till ett lägre pris
  hal({key: 'hal_optic_g2', name: 'Hide-a-lite Optic G2 Quick ISO', mount: 'recessed', w: 9.5, d: 9.5, h: 1, z0: 251, lm: 470, beam: 36, adj: 30, cri: 95, spec: 'Optic G2 Quick ISO Tilt IP44 2700K (6 W)', sek: 629, img: '7475853p-tif-_-936942.jpg?mh=630&mw=1200&att=False&hash=120BAEA94475AF813AC016C1211BC49B', info: 'Infälld, riktbar 30°, ø 95 mm, håltagning 73–85 mm.'}),
  hal({key: 'hal_comfort_g4', name: 'Hide-a-lite Comfort G4 Quick ISO Tilt', mount: 'recessed', w: 9.5, d: 9.5, h: 1, z0: 251, lm: 650, beam: 36, adj: 30, cri: 95, spec: 'Comfort G4 Quick ISO Tilt 36° 2700K (7,5 W); finns även med 60° lins', sek: 599, img: '7475838p-tif-_-936822.jpg?mh=630&mw=1200&att=False&hash=DF8C25B99E2F6C9F827278D020C84F27', info: 'Bländskyddad infälld downlight med lins, riktbar 30°.'}),
  hal({key: 'hal_optic_spot', name: 'Hide-a-lite Optic Spot XXS', mount: 'surface', w: 4, d: 4, h: 9.3, z0: 243, lm: 390, beam: 36, adj: 90, cri: 90, spec: 'Optic Spot XXS 36°, 2700/3000 K väljs med DIP-switch (5,4 W)', sek: 899, img: '7452815p-tif-_-931669.jpg?mh=630&mw=1200&att=False&hash=6D5A37C224A33684FBC28BF424770783', info: 'Cylinderspot ø 40 mm, riktbar 90° och vridbar 355°.'}),
  hal({key: 'hal_globe_pendant', name: 'Hide-a-lite Globe G2 Pendant', mount: 'pendant', w: 11.5, d: 11.5, h: 10.3, z0: 170, lm: 640, beam: 36, cri: 90, spec: 'Globe G2 Pendant vit 2700K (8 W)', sek: 1295, img: '7471927p-tif-_-936156.jpg?mh=630&mw=1200&att=False&hash=D54582936E44CEE9FDC297381592BBCC', info: 'Skålformad reflektor och djupt placerad ljuskälla.'}),
  hal({key: 'hal_optic_track', name: 'Hide-a-lite Optic Track XXS, skena med spotar', mount: 'track', fixed: false, custom: true, widths: [100, 150, 200, 300], w: 200, d: 3.5, h: 9.3, z0: 241, lm: 390, beam: 36, adj: 90, spots: 3, cri: 90, spec: 'Optic Track XXS 1-fas 36°, 2700/3000 K (5,4 W)', sek: 690 + 3 * 899, perSpot: 899, img: '7403773p-tif-_-928548.jpg?mh=630&mw=1200&att=False&hash=63154758C9D43B3BF429704CB2F63B9A', info: '1-fas skena; en spot ungefär var 65:e cm, riktbar 90°.'}),
  // IKEA köksbelysning (bänkbelysning: brett, jämnt ljus nedåt)
  ikl({key: 'ik_mittled_list60', name: 'MITTLED LED-ljuslist 60, under väggskåp', mount: 'under', w: 60, d: 2, h: 1.4, z0: 139, lm: 410, beam: 120, cri: 90, spec: '2700 K, 5,5 W', sek: 399, img: 'mittled-led-ljuslist-foer-koeksbaenk-dimbar-vit__0869936_pe781531_s5.jpg?f=xxs', info: 'Sitter under väggskåpet och lyser upp bänken. Drivdon TRÅDFRI tillkommer.'}),
  ikl({key: 'ik_mittled_spot', name: 'MITTLED LED-spot, under väggskåp', mount: 'under', w: 8.3, d: 8.3, h: 1.1, z0: 139, lm: 150, beam: 100, cri: 90, spec: '2700 K, 2,2 W', sek: 139, img: 'mittled-led-spot-dimbar-vit__0869946_pe781540_s5.jpg?f=xxs'}),
  ikl({key: 'ik_skydrag60', name: 'SKYDRAG LED-ljuslist 60 med sensor', mount: 'under', w: 60, d: 1.8, h: 1.8, z0: 139, lm: 350, beam: 120, cri: 90, spec: '2700 K, 5,6 W', sek: 199, img: 'skydrag-led-ljuslist-f-baenksk-gard-m-sensor-dimbar-vit__0812900_pe772200_s5.jpg?f=xxs'}),
  ikl({key: 'ik_irsta80', name: 'IRSTA LED-bänkbelysning 80', mount: 'under', w: 80, d: 37, h: 0.8, z0: 139, lm: 600, beam: 120, cct: 3000, cri: 90, spec: '3000 K, 8,5 W; täcker hela väggskåpets undersida', sek: 899, img: 'irsta-led-baenkbelysning-opalvit__0486139_pe621921_s5.jpg?f=xxs'}),
];

export const EXTRA_ITEMS = [...SINKS, ...TAPS, ...APPLIANCES, ...LIGHTS];

// ---------- IKEA: handtag och knoppar ----------
// [nyckel, namn, form, längd i cm, finish, pris per styck (förpackning om 2)]
// form: bar (stång), knob (knopp), cup (skålhandtag), leather (läder)
export const IKEA_HANDLES = [
  ['ik_bagganas_143', 'BAGGANÄS handtag 143 mm, rostfritt', 'bar', 14.3, 'steel', 25],
  ['ik_bagganas_335', 'BAGGANÄS handtag 335 mm, mässing', 'bar', 33.5, 'brass', 45],
  ['ik_bagganas_knopp', 'BAGGANÄS knopp 21 mm, mässing', 'knob', 2.1, 'brass', 30],
  ['ik_kallror_213', 'KALLRÖR handtag 213 mm, rostfritt', 'bar', 21.3, 'steel', 25],
  ['ik_eneryda_112', 'ENERYDA handtag 112 mm, svart', 'bar', 11.2, 'black', 35],
  ['ik_eneryda_knopp', 'ENERYDA knopp 35 mm, mässing', 'knob', 3.5, 'brass', 35],
  ['ik_eneryda_skal', 'ENERYDA skålhandtag 89 mm, mässing', 'cup', 8.9, 'brass', 35],
  ['ik_nydala_154', 'NYDALA handtag 154 mm, svart', 'bar', 15.4, 'black', 50],
  ['ik_hamphult_146', 'HAMPHULT handtag 146 mm, ek', 'bar', 14.6, 'oak', 50],
  ['ik_hamphult_knopp', 'HAMPHULT knopp 22 mm, ek', 'knob', 2.2, 'oak', 30],
  ['ik_kalerum_138', 'KALERUM handtag 138 mm, mässing', 'bar', 13.8, 'brass', 50],
  ['ik_kalerum_knopp', 'KALERUM knopp 30 mm, mässing', 'knob', 3, 'brass', 25],
  ['ik_stjarnhov_126', 'STJÄRNHOV handtag 126 mm, förkromad', 'bar', 12.6, 'chrome', 40],
  ['ik_klingstorp_141', 'KLINGSTORP handtag 141 mm, off-white', 'bar', 14.1, 'white', 40],
  ['ik_borghamn_170', 'BORGHAMN handtag 170 mm, svart järn', 'bar', 17, 'black', 50],
  ['ik_billsbro_120', 'BILLSBRO handtag 120 mm, vit', 'bar', 12, 'white', 30],
  ['ik_osternas', 'ÖSTERNÄS läderhandtag', 'leather', 6.5, 'leather', 40],
  ['ik_vinnaset_knopp', 'VINNÄSET knopp 37 mm, bok', 'knob', 3.7, 'oak', 50],
];
// Formen och färgen för de vanliga handtagen också, så att 3D-vyn kan rita alla på samma sätt.
export const HANDLE_LOOK = {
  stal: {shape: 'bar', fin: 'steel'}, svart: {shape: 'bar', fin: 'black'}, knopp_stal: {shape: 'knob', fin: 'steel'}, massing: {shape: 'knob', fin: 'brass'},
  knopp_svart: {shape: 'knob', fin: 'black'}, greppl: {shape: 'edge', fin: 'black'}, inget: {shape: 'none'},
  ...Object.fromEntries(IKEA_HANDLES.map(([k, , shape, len, fin]) => [k, {shape, len, fin}])),
};

// ---------- IKEA: bänkskivor ----------
// [nyckel, namn, yta i 3D, pris per löpmeter]
export const IKEA_WORKTOPS = [
  ['ik_ekbacken_valnot', 'EKBACKEN laminat, valnötsmönster', 'wood:walnut', 376],
  ['ik_ekbacken_ek', 'EKBACKEN laminat, ljus ek', 'wood:oak', 304],
  ['ik_ekbacken_ask', 'EKBACKEN laminat, ljus ask', 'wood:ash', 349],
  ['ik_ekbacken_marmor', 'EKBACKEN laminat, vit marmor', 'marble', 349],
  ['ik_ekbacken_betong', 'EKBACKEN laminat, ljusgrå betong', 'concrete', 349],
  ['ik_ekbacken_terrazzo', 'EKBACKEN laminat, grå terrazzo', '#B9B6AF', 325],
  ['ik_ekbacken_svart', 'EKBACKEN laminat, svart', '#232323', 376],
  ['ik_ekbacken_sten', 'EKBACKEN laminat, gråbeige sten', '#CFC7BB', 325],
  ['ik_saljan_morkgra', 'SÄLJAN laminat, mörkgrå sten', '#4A4A48', 376],
  ['ik_saljan_vit', 'SÄLJAN laminat, vit/ljusgrå sten', '#E6E4DF', 325],
  ['ik_jarstorp_vit', 'JÄRSTORP laminat, vit', '#F1F0EC', 295],
  ['ik_jarstorp_gra', 'JÄRSTORP laminat, mörkgrå', '#5B5B59', 295],
  ['ik_karlby_valnot', 'KARLBY valnötsfaner', 'wood:walnut', 1341],
  ['ik_karlby_ek', 'KARLBY ekfaner', 'wood:oak', 965],
  ['ik_vrena_ek', 'VRENA ekfaner', 'wood:oak', 1014],
  ['ik_pinnarp_ask', 'PINNARP askfaner', 'wood:ash', 1136],
  ['ik_holmared_bambu', 'HOLMARED bambufaner', 'wood:ash', 965],
];
