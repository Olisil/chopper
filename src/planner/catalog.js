// Catalogue of cabinets, appliances and furniture, and the style options.
import { EXTRA_ITEMS, IKEA_HANDLES, IKEA_WORKTOPS } from './assortment.js';
// ---------- Material och stil ----------
export const STYLE_OPTIONS = {
  front: [
    ['vit','Vit','#EEEDE8'],['kritvit','Kritvit','#F8F7F3'],['ljusgra','Ljusgrå','#C9C7C1'],['salvia','Salviagrön','#9DAA94'],
    ['morkgron','Mörkgrön','#3E5246'],['marin','Marinblå','#2F3E52'],['antracit','Antracit','#3A3B3D'],['ek','Ek','wood:oak'],['valnot','Valnöt','wood:walnut'],['svart','Svart','#1E1E1F'],['egen','Egen färg…','custom']],
  frontstyle: [['slat','Släta'],['shaker','Shaker'],['shakersmal','Shaker, smal ram'],['spegel','Spegeldörr'],['spar','Spårade (lameller)']],
  finish: [['matt','Matt'],['halvmatt','Halvmatt'],['blank','Blank']],
  handle: [['stal','Stång, rostfri'],['svart','Stång, svart'],['knopp_stal','Rund knopp, rostfri'],['massing','Rund knopp, mässing'],['knopp_svart','Rund knopp, svart'],['greppl','Grepplist'],['inget','Inga (tryck)']],
  worktop: [['kvarts','Vit kvarts','#EDEBE6'],['marmor','Marmor','marble'],['betong','Grå betong','concrete'],['ek','Ek','wood:oak'],['granit','Svart granit','#1D1D1E'],['stal','Rostfritt','steel']],
  floor: [['ek','Ekparkett','floor:oak'],['fiskben','Fiskbensparkett, ek','floor:herring'],['fiskbenljus','Fiskbensparkett, ljus ek','floor:herring-light'],['klinker','Grå klinker','tile:#9C9C97:#8A8A85:60'],['schack','Schackrutigt','checker'],['terrazzo','Terrazzo','terrazzo']],
  splash: [['kakel','Vitt kakel','tile:#F4F3EF:#CFCCC4:10'],['gront','Grönt kakel','tile:#6F8C77:#C9CFC6:10'],['bank','Samma som bänken','worktop'],['ingen','Ingen (vägg)','wall']],
  wall: [['vit','Vit','#F1EFEA'],['varm','Varmvit','#EDE6DA'],['gron','Ljusgrön','#D7DED2'],['gra','Ljusgrå','#D9D8D4']],
};
STYLE_OPTIONS.handle.push(...IKEA_HANDLES.map(([k, n]) => [k, n]));
STYLE_OPTIONS.worktop.push(...IKEA_WORKTOPS.map(([k, n, spec]) => [k, n, spec]));
export const DEFAULT_STYLE = {front:'vit', frontstyle:'slat', finish:'matt', frontColor:'#D9CFA6', handle:'stal', worktop:'kvarts', floor:'ek', floorRot:0, splash:'kakel', wall:'vit'};

// ---------- Katalog ----------
// kind styr ritning/3D, snap: wall | free | inset, need = fri yta framför (cm), tags för kontroller
export const CATALOG = [
  // Rader i valfri längd: delas i luckor om ungefär 60 cm. Längden skrivs in fritt (free).
  {cat:'Bänkar i valfri längd', key:'run_base', name:'Bänk med underskåp', kind:'base', front:'run', widths:[60,90,120,150,180,240], free:true, custom:true, w:120, d:60, depths:[35,40,47,60,65], z0:0, h:90, snap:'wall', need:110, info:'Bänkskåp och bänkskiva i en rad. Skriv in längden; luckorna delas om ungefär 60 cm.'},
  {cat:'Bänkar i valfri längd', key:'run_sinkbench', name:'Diskbänk med diskho', kind:'base', front:'run', widths:[80,100,120,150,180], free:true, custom:true, w:120, d:60, depths:[60,65], z0:0, h:90, snap:'wall', need:110, combo:'sink_1', info:'En bänk i valfri längd med en diskho (50 × 40) som går att flytta längs bänken.'},
  {cat:'Bänkar i valfri längd', key:'run_wall', name:'Överskåp', kind:'wall', front:'run', widths:[60,90,120,150,180,240], free:true, custom:true, w:120, d:35, depths:[30,35,40], z0:150, h:70, snap:'wall'},
  {cat:'Bänkar i valfri längd', key:'garage', name:'Apparatskåp på bänken', kind:'wall', front:'tambour', widths:[40,50,60,80], free:true, custom:true, w:60, d:40, depths:[30,35,40], z0:90, h:50, snap:'wall', label:'Apparat', info:'Skåp med jalusi som står på bänkskivan, för kaffebryggare och brödrost.'},
  {cat:'Bänkar i valfri längd', key:'counter_top', name:'Bänkskiva / sittöverhäng', kind:'top', widths:[60,100,140,180,240], free:true, custom:true, w:140, d:25, depths:[20,25,30,40,60], z0:0, h:90, snap:'free', info:'En fri bänkskiva i bänkhöjd, till exempel som sittöverhäng på en köksö.'},
  {cat:'Bänkar i valfri längd', key:'bench_built', name:'Platsbyggd bänk', kind:'bench', label:'Sittbänk', widths:[80,100,115,140,180], free:true, custom:true, w:115, d:40, depths:[35,40,45,50,60], z0:0, h:85, snap:'wall', info:'Sittbänk byggd längs en vägg eller under ett fönster.'},

  {cat:'Bänkskåp', key:'base_door', name:'Bänkskåp med dörr', kind:'base', front:'door', widths:[20,30,40,50,60,80], w:60, d:60, depths:[35,40,47,60,65], z0:0, h:90, snap:'wall', need:110},
  {cat:'Bänkskåp', key:'base_drawers', name:'Bänkskåp med lådor', kind:'base', front:'drawers', widths:[40,50,60,80,100], w:60, d:60, depths:[35,40,47,60,65], z0:0, h:90, snap:'wall', need:110},
  {cat:'Bänkskåp', key:'base_sink', name:'Diskbänksskåp', kind:'base', front:'sink', widths:[60,80,100], w:80, d:60, depths:[60,65], z0:0, h:90, snap:'wall', need:110},
  {cat:'Bänkskåp', key:'base_corner', name:'Hörnskåp (dött hörn)', kind:'base', front:'blind', widths:[60,65], w:60, d:60, depths:[60,65], z0:0, h:90, snap:'wall', need:0},
  {cat:'Bänkskåp', key:'base_filler', name:'Passbit / öppen bänk', kind:'base', front:'filler', widths:[5,10,15,20], custom:true, w:10, d:60, depths:[35,40,60,65], z0:0, h:90, snap:'wall', need:0},
  {cat:'Bänkskåp', key:'wine_under_glass', name:'Vinkyl under bänk, glasdörr', kind:'base', front:'wineglass', widths:[15,30,45,60], w:60, d:60, depths:[57,60], z0:0, h:90, snap:'wall', need:110, info:'Inbyggd vinkyl under bänken med glasdörr, nischhöjd 82 cm. Vanliga bredder 15, 30, 45 och 60 cm.'},
  {cat:'Bänkskåp', key:'wine_under', name:'Vinkyl under bänk, med lucka', kind:'base', front:'winedoor', widths:[30,45,60], w:60, d:60, depths:[57,60], z0:0, h:90, snap:'wall', need:110, info:'Integrerad vinkyl bakom en lucka som matchar köket.'},
  {cat:'Bänkskåp', key:'dm', name:'Diskmaskin, integrerad', kind:'base', front:'dm', widths:[45,60], w:60, d:60, depths:[60,65], z0:0, h:90, snap:'wall', need:120, tags:['dm']},
  {cat:'Bänkskåp', key:'oven_base', name:'Ugn under bänk', kind:'base', front:'oven', widths:[60], w:60, d:60, depths:[60,65], z0:0, h:90, snap:'wall', need:120, tags:['oven']},

  {cat:'Högskåp', key:'tall_storage', name:'Högskåp förråd', kind:'tall', front:'tall', widths:[40,50,60], w:60, d:60, z0:0, h:220, snap:'wall', need:110},
  {cat:'Högskåp', key:'tall_oven', name:'Högskåp ugn + mikro', kind:'tall', front:'oven2', widths:[60], w:60, d:60, z0:0, h:220, snap:'wall', need:120, tags:['oven']},
  {cat:'Högskåp', key:'tall_fridge', name:'Integrerad kyl/frys', kind:'tall', front:'fridgefreezer', widths:[60], w:60, d:60, z0:0, h:220, snap:'wall', need:120, tags:['fridge']},
  {cat:'Högskåp', key:'tall_fridge1', name:'Integrerad kyl', kind:'tall', front:'tall', widths:[60], w:60, d:60, z0:0, h:220, snap:'wall', need:120, tags:['fridge'], label:'Kyl'},
  {cat:'Högskåp', key:'tall_freezer', name:'Integrerad frys', kind:'tall', front:'tall', widths:[60], w:60, d:60, z0:0, h:220, snap:'wall', need:110, label:'Frys'},
  {cat:'Högskåp', key:'wine_tall_glass', name:'Vinkyl i högskåp, glasdörr', kind:'tall', front:'wineglass', widths:[60], w:60, d:60, z0:0, h:220, snap:'wall', need:110, label:'Vinkyl', info:'Inbyggd vinkyl med glasdörr i nisch 178 cm, skåp ovanför.'},
  {cat:'Högskåp', key:'wine_tall', name:'Vinkyl i högskåp, med lucka', kind:'tall', front:'winedoor', widths:[60], w:60, d:60, z0:0, h:220, snap:'wall', need:110, label:'Vinkyl', info:'Integrerad vinkyl i nisch 178 cm bakom en lucka som matchar köket.'},
  {cat:'Högskåp', key:'wine_free', name:'Fristående vinkyl, glasdörr', kind:'tall', front:'winefree', widths:[60], w:60, d:60, z0:0, h:185, snap:'wall', need:110, fixed:true, label:'Vinkyl', info:'Fristående vinkyl 60 × 60 cm, 185 cm hög.'},
  {cat:'Högskåp', key:'wine_free_small', name:'Fristående vinkyl, liten', kind:'tall', front:'winefree', widths:[40,60], w:40, d:57, z0:0, h:85, snap:'wall', need:110, label:'Vin', info:'Liten fristående vinkyl, 85 cm hög.'},
  {cat:'Högskåp', key:'tall_app', name:'Apparatskåp (jalusi)', kind:'tall', front:'appliance', widths:[50,60], w:60, d:60, z0:0, h:220, snap:'wall', need:110},
  {cat:'Högskåp', key:'fridge_free', name:'Kyl/frys fristående, rostfri', kind:'tall', front:'freefridge', widths:[60,70], w:60, d:65, z0:0, h:186, snap:'wall', need:120, tags:['fridge']},

  // IKEA METOD: standardskåpen i sina standardbredder. Höjden är stommens höjd (högskåp står på 10 cm ben).
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_door', name:'METOD bänkskåp med hyllplan', kind:'base', front:'door', widths:[20,30,40,60,80], w:60, d:60, depths:[37,60], z0:0, h:90, snap:'wall', need:110, info:'Stomme 80 cm hög, 60 eller 37 cm djup. Bredder 20–80 cm; 80 cm får två dörrar.'},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_d3', name:'METOD bänkskåp med 3 lådor', kind:'base', front:'drawers', drawers:3, widths:[40,60,80], w:60, d:60, depths:[60], z0:0, h:90, snap:'wall', need:110, info:'MAXIMERA-lådor bakom fronter 20 + 20 + 40 cm.'},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_d4', name:'METOD bänkskåp med 4 lådor', kind:'base', front:'drawers', drawers:4, widths:[40,60,80], w:60, d:60, depths:[60], z0:0, h:90, snap:'wall', need:110, info:'Fyra lådfronter om 20 cm.'},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_d5', name:'METOD bänkskåp med 5 lådor', kind:'base', front:'drawers', drawers:5, widths:[40,60,80], w:60, d:60, depths:[60], z0:0, h:90, snap:'wall', need:110, info:'Lådfronter 10 + 10 + 20 + 20 + 20 cm.'},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_d2', name:'METOD bänkskåp med 2 lådor', kind:'base', front:'drawers', drawers:2, widths:[40,60,80], w:80, d:60, depths:[60], z0:0, h:90, snap:'wall', need:110, info:'Två höga lådor bakom 40 cm fronter, till kastruller.'},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_wire', name:'METOD bänkskåp med trådbackar och låda', kind:'base', front:'wiredoor', widths:[40,60], w:60, d:60, depths:[60], z0:0, h:90, snap:'wall', need:110, info:'En låda överst och utdragbara trådbackar bakom en dörr.'},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_pull', name:'METOD bänkskåp med utdragbar inredning', kind:'base', front:'pullout', widths:[20,30,40], w:20, d:60, depths:[60], z0:0, h:90, snap:'wall', need:110, info:'Smalt utdrag för flaskor, oljor och kryddor.'},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_sink', name:'METOD diskbänksskåp', kind:'base', front:'sink', widths:[60,80], w:80, d:60, depths:[60], z0:0, h:90, snap:'wall', need:110},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_oven', name:'METOD bänkskåp för inbyggd ugn', kind:'base', front:'oven', widths:[60], w:60, d:60, depths:[60], z0:0, h:90, snap:'wall', need:120, tags:['oven']},
  {cat:'IKEA METOD bänkskåp', brand:'IKEA', key:'m_b_corner', name:'METOD bänkhörnskåp', kind:'base', front:'blind', ikea:'cornerbase', widths:[128], fixed:true, w:128, d:68, z0:0, h:90, snap:'wall', need:0, info:'127,5 × 67,5 cm. Dörren sitter på den del som syns; resten går in i hörnet.'},
  {cat:'IKEA METOD väggskåp', brand:'IKEA', key:'m_w_door', name:'METOD väggskåp med hyllplan', kind:'wall', front:'door', widths:[20,30,40,60,80], heights:[40,60,80,100], w:60, d:37, depths:[37], z0:140, h:80, snap:'wall', info:'Djup 37 cm, höjd 40, 60, 80 eller 100 cm. Överkanten hamnar i linje med högskåpen (220 cm).'},
  {cat:'IKEA METOD väggskåp', brand:'IKEA', key:'m_w_glass', name:'METOD väggskåp med glasdörr', kind:'wall', front:'glass', widths:[30,40,60,80], heights:[60,80,100], w:40, d:37, depths:[37], z0:140, h:80, snap:'wall'},
  {cat:'IKEA METOD väggskåp', brand:'IKEA', key:'m_w_flap', name:'METOD väggskåp horisontellt', kind:'wall', front:'flap', widths:[40,60,80], heights:[40,60], w:60, d:37, depths:[37], z0:180, h:40, snap:'wall', info:'Luckan fälls uppåt. Passar över en fläkt eller som översta rad.'},
  {cat:'IKEA METOD väggskåp', brand:'IKEA', key:'m_w_fridge', name:'METOD väggskåp över kyl/frys', kind:'wall', front:'flap', widths:[60,80], heights:[40,60], w:60, d:60, depths:[60], z0:180, h:40, snap:'wall', info:'60 cm djupt, sitter ovanpå ett högskåp för kyl eller frys.'},
  {cat:'IKEA METOD väggskåp', brand:'IKEA', key:'m_w_corner', name:'METOD vägghörnskåp', kind:'wall', front:'door', ikea:'cornerwall', widths:[68], fixed:true, w:68, d:68, z0:140, h:80, snap:'wall'},
  {cat:'IKEA METOD högskåp', brand:'IKEA', key:'m_t_door', name:'METOD högskåp med hyllplan', kind:'tall', front:'tall', widths:[40,60], heights:[140,200,220], hplus:10, w:60, d:60, depths:[37,60], z0:0, h:210, snap:'wall', need:110, info:'Stomme 140, 200 eller 220 cm på 10 cm ben, 60 eller 37 cm djup.'},
  {cat:'IKEA METOD högskåp', brand:'IKEA', key:'m_t_pull', name:'METOD högskåp med utdragbart skafferi', kind:'tall', front:'pullout', widths:[20,30,40], heights:[200,220], hplus:10, w:30, d:60, depths:[60], z0:0, h:210, snap:'wall', need:110},
  {cat:'IKEA METOD högskåp', brand:'IKEA', key:'m_t_oven', name:'METOD högskåp för ugn och mikro', kind:'tall', front:'oven2', widths:[60], heights:[200,220], hplus:10, w:60, d:60, depths:[60], z0:0, h:230, snap:'wall', need:120, tags:['oven']},
  {cat:'IKEA METOD högskåp', brand:'IKEA', key:'m_t_fridge', name:'METOD högskåp för kyl/frys', kind:'tall', front:'fridgefreezer', widths:[60], heights:[200,220], hplus:10, w:60, d:60, depths:[60], z0:0, h:230, snap:'wall', need:120, tags:['fridge']},

  {cat:'Väggskåp', key:'wall_door', name:'Väggskåp', kind:'wall', front:'door', widths:[30,40,50,60,80], w:60, d:35, z0:150, h:70, snap:'wall'},
  {cat:'Väggskåp', key:'wall_glass', name:'Väggskåp med glasdörr', kind:'wall', front:'glass', widths:[40,60,80], w:60, d:35, z0:150, h:70, snap:'wall'},
  {cat:'Väggskåp', key:'hood', name:'Köksfläkt, väggmodell', kind:'hood', widths:[60,80,90], w:80, d:50, z0:155, h:97, snap:'wall'},
  {cat:'Väggskåp', key:'shelf_wall', name:'Öppen vägghylla', kind:'shelfwall', widths:[60,80,100,120], custom:true, w:100, d:25, z0:150, h:4, snap:'wall'},

  {cat:'Vitvaror', key:'hob_bosch', name:'Fläkthäll Bosch PVQ81AH26E', kind:'hob', model:'bosch', w:80.2, d:52.2, fixed:true, z0:90, h:1, snap:'inset', tags:['hob'], minHost:60, info:'80,2 × 52,2 cm, urtag 75 × 49. Bänk minst 60 cm djup (kolfilter), 70 cm för utblås via kanal.'},
  {cat:'Vitvaror', key:'hob_60', name:'Induktionshäll 60', kind:'hob', model:'std', w:59.2, d:52.2, fixed:true, z0:90, h:1, snap:'inset', tags:['hob']},
  {cat:'Vitvaror', key:'sink_1', name:'Diskho 50 × 40 (1 ho)', kind:'sink', model:'single', w:54, d:54, fixed:true, z0:90, h:1, snap:'inset', tags:['sink'], info:'Ho 50 × 40, utvändigt 54 × 44 plus blandare. Passar i 60-skåp.'},
  {cat:'Vitvaror', key:'sink_2', name:'Diskho dubbel 34 + 34', kind:'sink', model:'double', w:77, d:54, fixed:true, z0:90, h:1, snap:'inset', tags:['sink']},

  {cat:'Öar och bord', key:'island', name:'Köksö / halvö', kind:'island', widths:[120,144,150,180,200,240,260], free:true, custom:true, w:200, d:90, depths:[60,65,66,90,100,120], z0:0, h:90, snap:'free', need:110},
  {cat:'Öar och bord', key:'table_section', name:'Bordsdel 75 cm (på ö)', kind:'tabletop', widths:[100,120,160,200], custom:true, w:160, d:55, depths:[40,55,60,75], z0:0, h:75, snap:'free'},
  {cat:'Öar och bord', key:'table_rect', name:'Bord', kind:'table', widths:[80,120,140,160,180], custom:true, w:120, d:80, depths:[70,75,80,90,100], z0:0, h:75, r:3, snap:'free', tags:['table'], info:'Dra i kanterna för att ändra storlek och i prickarna i hörnen för att runda dem.'},
  {cat:'Öar och bord', key:'table_round', name:'Runt bord', kind:'table', widths:[80,90,100,110,120], custom:true, w:110, d:110, depths:[80,90,100,110,120], z0:0, h:75, r:999, snap:'free', tags:['table'], info:'Dra i kanterna för att göra det ovalt, och i prickarna för att ändra rundningen.'},
  {cat:'Öar och bord', key:'chair', name:'Stol', kind:'chair', widths:[45], w:45, d:45, z0:0, h:85, snap:'free', tags:['chair']},
  {cat:'Öar och bord', key:'barstool', name:'Barstol', kind:'stool', widths:[40], w:40, d:40, z0:0, h:75, snap:'free', tags:['chair']},
  {cat:'Växter', key:'plant_pelargon', name:'Pelargon', kind:'plant', model:'pelargon', fixed:true, w:30, d:30, pot:14, z0:90, h:35, snap:'free', pot_c:'terrakotta'},
  {cat:'Växter', key:'plant_orkide', name:'Orkidé', kind:'plant', model:'orkide', fixed:true, w:25, d:20, pot:12, z0:90, h:50, snap:'free', pot_c:'vit'},
  {cat:'Växter', key:'plant_svarmor', name:'Svärmorstunga', kind:'plant', model:'svarmor', fixed:true, w:22, d:22, pot:14, z0:90, h:55, snap:'free', pot_c:'vit'},
  {cat:'Växter', key:'plant_basilika', name:'Basilika', kind:'plant', model:'basilika', fixed:true, w:20, d:20, pot:12, z0:90, h:25, snap:'free', pot_c:'terrakotta'},
  {cat:'Växter', key:'plant_pilea', name:'Elefantöra (Pilea)', kind:'plant', model:'pilea', fixed:true, w:28, d:28, pot:12, z0:90, h:28, snap:'free', pot_c:'vit'},
  {cat:'Växter', key:'plant_kaktus', name:'Kaktus', kind:'plant', model:'kaktus', fixed:true, w:12, d:12, pot:10, z0:90, h:30, snap:'free', pot_c:'terrakotta'},
  {cat:'Växter', key:'plant_aloe', name:'Aloe vera', kind:'plant', model:'aloe', fixed:true, w:26, d:26, pot:13, z0:90, h:32, snap:'free', pot_c:'terrakotta'},
  {cat:'Växter', key:'plant_gullranka', name:'Gullranka (hängande)', kind:'plant', model:'gullranka', fixed:true, w:40, d:30, pot:14, z0:90, h:22, snap:'free', pot_c:'vit'},
  {cat:'Växter', key:'plant_monstera', name:'Monstera', kind:'plant', model:'monstera', fixed:true, w:70, d:70, pot:26, z0:0, h:90, snap:'free', pot_c:'vit'},
  {cat:'Växter', key:'plant_fikus', name:'Fiolfikus', kind:'plant', model:'fikus', fixed:true, w:55, d:55, pot:28, z0:0, h:150, snap:'free', pot_c:'terrakotta'},
  {cat:'Växter', key:'plant_oliv', name:'Olivträd', kind:'plant', model:'oliv', fixed:true, w:60, d:60, pot:30, z0:0, h:130, snap:'free', pot_c:'terrakotta'},
  {cat:'Apparater på bänken', key:'moccamaster', name:'Moccamaster KBG Select', short:'Mocca', kind:'appliance', model:'moccamaster', fixed:true, w:17, d:32, z0:90, h:36, snap:'free', acolor:'black', info:'Kaffebryggare, 17 × 32 cm, 36 cm hög.'},
  {cat:'Apparater på bänken', key:'rocket_appartamento', name:'Rocket Appartamento', short:'Rocket', kind:'appliance', model:'e61', fixed:true, w:27, d:43, z0:90, h:36, snap:'free', info:'Espressomaskin med E61-grupp, 27 × 43 cm, 36 cm hög.'},
  {cat:'Apparater på bänken', key:'lelit_marax', name:'Lelit Mara X', short:'Lelit', kind:'appliance', model:'lelit', fixed:true, w:22, d:41, z0:90, h:35, snap:'free', info:'Espressomaskin med E61-grupp, 22 × 41 cm, 35 cm hög.'},
  {cat:'Apparater på bänken', key:'sage_barista_express', name:'Sage Barista Express', short:'Sage', kind:'appliance', model:'sage', fixed:true, w:32, d:35, z0:90, h:40, snap:'free', info:'Espressomaskin med kvarn, 32 × 35 cm, 40 cm hög.'},
  {cat:'Apparater på bänken', key:'delonghi_dedica', name:"De'Longhi Dedica", short:'Dedica', kind:'appliance', model:'dedica', fixed:true, w:15, d:33, z0:90, h:31, snap:'free', info:'Smal espressomaskin, 15 × 33 cm, 31 cm hög.'},
  {cat:'Öar och bord', key:'bench', name:'Kökssoffa / fönstersoffa', kind:'bench', widths:[100,120,140,160], custom:true, w:140, d:45, depths:[40,45,50,60], z0:0, h:85, snap:'wall'},

  {cat:'Rum', key:'partition', name:'Vägg 8 cm', kind:'partition', widths:[30,60,100,150], custom:true, w:100, d:8, z0:0, h:252, snap:'free'},
  {cat:'Rum', key:'door', name:'Dörr', kind:'door', widths:[60,70,80,90], custom:true, w:60, d:8, z0:0, h:210, snap:'free'},
  {cat:'Rum', key:'shelf_pantry', name:'Skafferihylla', kind:'shelf', widths:[60,80,100], custom:true, w:90, d:30, depths:[25,30,35,40], z0:0, h:220, snap:'wall', need:60},
  {cat:'Rum', key:'radiator', name:'Element', kind:'radiator', widths:[40,60,80,100,120,160], custom:true, w:100, d:15, z0:10, h:60, snap:'wall'},
];
CATALOG.push(...EXTRA_ITEMS);
export const CAT = Object.fromEntries(CATALOG.map(c => [c.key, c]));

