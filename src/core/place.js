// Which country a job is in: India, Canada, somewhere else, or not clear
const wordsOf = s =>
  new RegExp(
    `(?<![\\p{L}])(${s
      .trim()
      .split(/\s*\n\s*|\s*,\s*/)
      .filter(Boolean)
      .join('|')})(?![\\p{L}])`,
    'iu'
  );
const CA_PLACES = wordsOf(`
  ontario, british columbia, alberta, manitoba, quebec, québec, nova scotia, saskatchewan, new brunswick, newfoundland, prince edward island, yukon, nunavut
  toronto, mississauga, brampton, scarborough, north york, etobicoke, markham, vaughan, richmond hill, oakville, milton, ajax, pickering, whitby, oshawa
  hamilton, burlington on, ottawa, kitchener, waterloo, cambridge on, windsor, barrie, guelph, kingston on, niagara falls, sudbury, thunder bay
  vancouver, surrey, burnaby, abbotsford, kelowna, victoria bc, langley, coquitlam, calgary, edmonton, red deer, lethbridge, winnipeg, montreal, montréal
  brantford, newmarket, caledon, st\\.? catharines, sarnia, medicine hat, kamloops, nanaimo, charlottetown, kingston
  laval, gatineau, halifax, moncton, fredericton, regina, saskatoon, greater toronto area, gta`);
const CA_CODE = /,\s*(ON|BC|AB|MB|QC|NS|SK|NB|PE|NL|YT|NT|NU)\b/;
const IN_PLACES = wordsOf(`
  punjab, haryana, himachal, himachal pradesh, delhi, new delhi, ncr, karnataka, maharashtra, telangana, tamil nadu, andhra pradesh, gujarat, rajasthan
  uttar pradesh, uttarakhand, madhya pradesh, west bengal, kerala, bihar, odisha, assam, goa, jharkhand, chhattisgarh, jammu, srinagar
  zirakpur, chandigarh, mohali, sas nagar, panchkula, kharar, dera ?bassi, tricity, ludhiana, amritsar, jalandhar, patiala, bathinda, ambala, karnal, panipat
  kurukshetra, yamunanagar, jagadhri, hisar, rohtak, sonipat, gurugram, gurgaon, noida, greater noida, faridabad, ghaziabad, bengaluru, bangalore, hyderabad
  pune, mumbai, navi mumbai, thane, nagpur, nashik, chennai, coimbatore, kolkata, ahmedabad, vadodara, surat, jaipur, udaipur, jodhpur, lucknow, kanpur, agra
  varanasi, indore, bhopal, kochi, trivandrum, thiruvananthapuram, mysuru, mysore, mangalore, visakhapatnam, vijayawada, bhubaneswar, patna, ranchi, raipur
  guwahati, dehradun, shimla, solan, baddi, lalru, banur, kurali, morinda, dhakoli, baltana, pinjore, kalka, parwanoo, nalagarh, barwala, rajpura, khanna, phagwara
  hoshiarpur, pathankot, moga, firozpur, sangrur, barnala, ropar, nawanshahr, sirsa, bhiwani, rewari, kaithal, dharamshala, haridwar, roorkee, rishikesh, meerut
  prayagraj, bareilly, moradabad, aligarh, ajmer, bikaner, rajkot, siliguri, madurai, kozhikode, gwalior, howrah, manesar, derabassi, kala amb, paonta sahib`);
const ELSEWHERE = wordsOf(`
  afghanistan, albania, algeria, andorra, angola, argentina, armenia, australia, austria, azerbaijan, bahamas, bahrain, bangladesh, barbados, belarus, belgium, belize, benin
  bhutan, bolivia, bosnia, botswana, brazil, brunei, bulgaria, cambodia, cameroon, chile, china, colombia, costa rica, croatia, cuba, cyprus, czechia, czech republic, denmark
  dominican republic, ecuador, egypt, el salvador, estonia, ethiopia, fiji, finland, france, germany, ghana, greece, guatemala, honduras, hong kong, hungary, iceland
  indonesia, iran, iraq, ireland, israel, italy, jamaica, japan, kazakhstan, kenya, korea, kosovo, kuwait, kyrgyzstan, laos, latvia, lebanon, libya, lithuania, luxembourg
  macau, madagascar, malawi, malaysia, maldives, malta, mauritius, mexico, moldova, monaco, mongolia, montenegro, morocco, mozambique, myanmar, namibia, nepal, netherlands
  new zealand, nicaragua, nigeria, north macedonia, norway, oman, pakistan, panama, paraguay, peru, philippines, poland, portugal, puerto rico, qatar, romania, russia
  rwanda, saudi arabia, senegal, serbia, singapore, slovakia, slovenia, somalia, south africa, spain, sri lanka, sudan, sweden, switzerland, syria, taiwan, tajikistan
  tanzania, thailand, tunisia, turkey, türkiye, turkmenistan, uganda, ukraine, united arab emirates, uae, united kingdom, uk, england, scotland, wales, great britain, united states
  usa, u\\.s\\.a?\\.?, uruguay, uzbekistan, venezuela, vietnam, yemen, zambia, zimbabwe, emea, apac, latam
  new york, san francisco, los angeles, san jose, san diego, palo alto, mountain view, sunnyvale, menlo park, santa clara, cupertino, irvine, oakland, sacramento, seattle, austin
  boston, chicago, denver, atlanta, miami, dallas, houston, philadelphia, phoenix, indianapolis, washington dc, washington, portland, nashville, salt lake city, california, texas
  florida, massachusetts, illinois, colorado, alabama, alaska, arizona, arkansas, connecticut, delaware, georgia, hawaii, idaho, indiana, iowa, kansas, kentucky, louisiana
  maine, maryland, michigan, minnesota, mississippi, missouri, montana, nebraska, nevada, new hampshire, new jersey, new mexico, north carolina, north dakota, ohio, oklahoma
  oregon, pennsylvania, rhode island, south carolina, south dakota, tennessee, utah, vermont, virginia, wisconsin, wyoming, brooklyn, bay area, silicon valley, tampa, orlando
  charlotte, pittsburgh, minneapolis, detroit, las vegas, london, manchester, dublin, berlin, munich, hamburg, paris, amsterdam, brussels, madrid, barcelona, lisbon, rome, milan, zurich
  geneva, vienna, prague, warsaw, krakow, budapest, bucharest, sofia, athens, stockholm, oslo, copenhagen, helsinki, tel aviv, istanbul, dubai, abu dhabi, doha, riyadh, cairo
  lagos, nairobi, cape town, johannesburg, karachi, lahore, islamabad, dhaka, colombo, kathmandu, bangkok, jakarta, kuala lumpur, manila, hanoi, ho chi minh city, tokyo, osaka
  seoul, beijing, shanghai, shenzhen, taipei, sydney, melbourne, brisbane, perth, auckland, mexico city, guadalajara, bogota, bogotá, sao paulo, são paulo, buenos aires, santiago, lima`);
// Names that cannot be anywhere else, unlike Surrey, Hamilton, Punjab or Hyderabad
const SURE_CA = wordsOf(
  `ontario, british columbia, alberta, quebec, toronto, mississauga, brampton, markham, ottawa, calgary, edmonton, montreal, winnipeg`
);
const SURE_IN = wordsOf(
  `bengaluru, bangalore, mumbai, pune, gurugram, gurgaon, noida, chennai, kolkata, mohali, chandigarh, karnataka, maharashtra`
);
const US_SHORT = /\b(NYC|SF|SSF|SFO|DC)\b/;
const US_CODE =
  /,\s*(AL|AK|AZ|AR|CO|CT|DE|FL|GA|HI|ID|IL|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b|(^|[\s,(-])US(A)?\b/;

// A place as written on a job: "Toronto, ON", "Bucharest, Romania", "Remote - India"
export function countryOf(place, fallback = '') {
  const t = String(place ?? '').trim();
  if (!t) return fallback;
  if (/\bcanada\b|\(CAN\)|\bCAN$/i.test(t)) return 'CA';
  if (/\b(india|bharat)\b/i.test(t)) return 'IN';
  if (CA_CODE.test(t) || SURE_CA.test(t)) return 'CA';
  if (SURE_IN.test(t)) return 'IN';
  if (/\bUS-/.test(t) && /\bCA-/.test(t)) return 'CA'; // "US-Remote; CA-Remote"
  const foreign = ELSEWHERE.test(t);
  // "Surrey, United Kingdom" is not in Canada, "Toronto or New York" partly is
  if (foreign && /\b(united kingdom|uk|england|united states|usa|pakistan|australia|jamaica|south africa|new zealand)\b/i.test(t))
    return 'OTHER';
  if (CA_PLACES.test(t)) return 'CA';
  if (IN_PLACES.test(t)) return 'IN';
  if (foreign || US_CODE.test(t) || US_SHORT.test(t)) return 'OTHER';
  return /\bIN$/.test(t) ? 'IN' : fallback;
}
// A whole advert: the words for home count first, since companies name foreign offices too
export function countryInText(text) {
  const t = String(text ?? '');
  if (/\bcanada\b/i.test(t) || CA_CODE.test(t) || CA_PLACES.test(t))
    return IN_PLACES.test(t) && !CA_CODE.test(t) && !/\bcanada\b/i.test(t) ? 'IN' : 'CA';
  if (/\bindia\b/i.test(t) || IN_PLACES.test(t)) return 'IN';
  return ELSEWHERE.test(t) ? 'OTHER' : '';
}
// A country code or name as job systems send it: "in", "CAN", "Poland"
export function land(c) {
  const s = String(c ?? '').trim();
  if (!s) return '';
  const known = { in: 'IN', ind: 'IN', india: 'IN', ca: 'CA', can: 'CA', canada: 'CA' }[s.toLowerCase()];
  return known || (/^[a-z]{2,3}$/i.test(s) || ELSEWHERE.test(s) ? 'OTHER' : '');
}
