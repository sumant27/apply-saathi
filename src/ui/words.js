import { T } from '../core/i18n.js';
import { PHONE } from '../core/where.js';
// The device in front of the person, for sentences like 'it stays on this phone'
export const DEV = PHONE ? 'phone' : 'computer';
const pick = (o, k, d) => {
  const f = o[k];
  return f ? T(...(typeof f === 'function' ? f(d || {}) : f)) : k;
};
const STATE = {
  draft: ['Draft', 'Draft'],
  needOk: ['Needs your OK', 'Aapki OK chahiye'],
  queued: ['In line', 'Line mein'],
  sending: ['Sending', 'Ja raha hai'],
  sent: ['Email sent', 'Email bheja'],
  formOpen: ['Form open', 'Form khula'],
  submitted: ['Form submitted', 'Form submit kiya'],
  confirmed: ['Confirmed', 'Confirm hua'],
  unknown: ['Not sure', 'Pakka nahi'],
  failed: ['Did not go', 'Nahi gaya'],
  action: ['Stopped', 'Ruka hua'],
  cancelled: ['Cancelled', 'Cancel']
};
const OUTCOME = {
  '': ['No answer yet', 'Abhi jawab nahi'],
  acknowledged: ['They replied', 'Jawab aaya'],
  interview: ['Interview', 'Interview'],
  offer: ['Offer', 'Offer mila'],
  rejected: ['Not selected', 'Select nahi hue'],
  noReply: ['No reply', 'Koi jawab nahi'],
  withdrawn: ['I withdrew', 'Maine chhoda']
};
const HOLD = {
  noAddress: ['No email address yet', 'Email address nahi hai'],
  unchecked: ['First confirm your details in My CV', 'Pehle "Mera CV" mein apni details sahi hai karo'],
  noFiles: ['CV file is missing, prepare it again', 'CV file nahi mili, dobara taiyaar karo'],
  blocked: ['This company is on your blocked list', 'Yeh company aapki blocked list mein hai'],
  duplicate: ['You already applied here for this job', 'Is job par pehle apply ho chuka hai'],
  facts: ['The letter says something that is not in your profile', 'Letter mein aisi baat hai jo aapke profile mein nahi'],
  canadaHunter: [
    "In Canada, only an address from the company's own site can be used",
    'Canada mein sirf company ki apni site wala address chalega'
  ],
  lowMatch: ['This job is far from your profile', 'Yeh job aapke profile se kaafi alag hai'],
  generalUninvited: ['There is no advert; this is a general application', 'Koi ad nahi hai, yeh general application hai'],
  fromHunter: ['Address came from Hunter', 'Address Hunter se mila hai'],
  typedAddress: ['You typed this address', 'Yeh address aapne likha hai'],
  checkAddress: ['Compare the address with the picture or post', 'Address ko photo ya post se milao'],
  sideAddress: ['The advert does not ask for CVs at this address', 'Ad mein is address par CV nahi maangi gayi hai'],
  noSource: ['Source of this address is not known', 'Yeh address kahan se aaya, pata nahi'],
  scam: ['This advert has warning signs', 'Is ad mein khatre ke nishaan hain'],
  freeMail: ['Company uses a Gmail or Yahoo address', 'Company ka address Gmail ya Yahoo ka hai'],
  letterNew: ['Your letter pattern is not approved yet', 'Letter ka pattern abhi aapne OK nahi kiya'],
  firstThree: ['One of your first three emails, please read it', 'Pehle teen emails mein se ek, ek baar padh lo'],
  edited: ['You changed this letter', 'Aapne yeh letter badla hai'],
  autoOff: ['Autopilot is off now', 'Autopilot ab band hai'],
  practiced: ['Practice email reached you. Send the real one?', 'Practice email aapko mil gaya. Ab asli bhejein?'],
  followUp: ['Follow-up after 7 days of silence', '7 din se jawab nahi, yaad dilane wala email']
};
const SIGN = {
  fee: ['Asks for a fee or deposit', 'Fees ya deposit maang rahe hain'],
  papers: ['Asks for Aadhaar, PAN, SIN or bank details', 'Aadhaar, PAN, SIN ya bank details maang rahe hain'],
  easyMoney: ['Big daily money for easy work', 'Aasaan kaam ke bade paise roz'],
  chatOnly: ['Contact only on WhatsApp or Telegram', 'Sirf WhatsApp ya Telegram par baat'],
  freeMail: ['Free email address for a company', 'Company ka free email address'],
  guarantee: ['Promises a sure job or visa', 'Pakki job ya visa ka vaada']
};
const KIND = {
  ad: ['from the job advert', 'job ke ad se'],
  site: ['from the company website', 'company ki website se'],
  post: ['from the post you added', 'aapke daale post se'],
  hunter: ['from Hunter', 'Hunter se'],
  typed: ['typed by you', 'aapne likha']
};
const ERR = {
  closed: d => [
    `${d.site || 'This site'} does not allow apps to read its pages. Copy the text or take a screenshot and paste it here.`,
    `${d.site || 'Yeh site'} apps ko apne pages padhne nahi deti. Text copy karo ya screenshot lo, aur yahan paste karo.`
  ],
  permission: ['Allow websites first (one click in Settings).', 'Pehle websites ki permission do (Settings mein ek click).'],
  phoneSite: [
    'A phone browser may not read that website for the app. Copy the text or share a screenshot, or open it on your laptop.',
    'Phone ka browser app ko yeh website padhne nahi deta. Text copy karo ya screenshot share karo, ya laptop par kholo.'
  ],
  badLink: ['That does not look like a web link.', 'Yeh sahi web link nahi lag raha.'],
  gone: ['That job page is no longer there.', 'Yeh job page ab nahi hai.'],
  refused: [
    'The website refused to open for the app. Open it yourself and paste the text here.',
    'Website ne app ko khulne nahi diya. Aap kholo aur text yahan paste karo.'
  ],
  siteError: ['The website has a problem right now. Try again later.', 'Website mein abhi dikkat hai. Thodi der baad try karo.'],
  siteClosed: ['Could not open that website.', 'Woh website nahi khuli.'],
  slow: ['The website took too long.', 'Website ne bahut der lagayi.'],
  offline: ['No internet right now.', 'Abhi internet nahi hai.'],
  key: ['That key was not accepted. Check it in Settings.', 'Key sahi nahi hai. Settings mein dekho.'],
  limit: ['Free limit for now is used up. Try again later.', 'Abhi ki free limit khatam. Baad mein try karo.'],
  badSheet: [
    'Could not read the sheet. Publish it to the web as CSV and paste that link.',
    'Sheet nahi padhi gayi. Use "Publish to web" karke CSV link daalo.'
  ],
  signin: ['Gmail needs to be connected again.', 'Gmail dobara jodna hoga.'],
  signinClosed: ['Sign-in was closed before it finished.', 'Sign-in poora hone se pehle band ho gaya.'],
  noSendScope: [
    'Gmail was connected but sending was not ticked. Connect again and tick the send permission.',
    'Gmail juda par bhejne ki permission tick nahi hui. Dobara jodo aur us par tick karo.'
  ],
  noClient: ['Gmail sending is not set up in this copy yet.', 'Is copy mein Gmail bhejna abhi set nahi hai.'],
  scanned: ['This PDF is a photo. Reading it with text recognition.', 'Yeh PDF photo hai. Ise photo ki tarah padh raha hoon.'],
  oldDoc: [
    'Old .doc files cannot be read. Open it in Word or Google Docs and save as .docx or PDF.',
    'Purani .doc file nahi padhi jaati. Word ya Google Docs mein kholkar .docx ya PDF save karo.'
  ],
  badType: ['Use a PDF, Word (.docx), photo or text file.', 'PDF, Word (.docx), photo ya text file daalo.'],
  maybeSent: [
    'Google did not answer. It may or may not have gone. Look in Gmail > Sent.',
    'Google se jawab nahi aaya. Gaya bhi ho sakta hai. Gmail ke Sent mein dekho.'
  ],
  tooBig: ['That page is too big to read.', 'Yeh page padhne ke liye bahut bada hai.'],
  tapAgain: ['Press it once more.', 'Ek baar aur dabao.'],
  notFound: ['No published email address found there.', 'Wahan koi email address nahi mila.']
};
const REVIEW = {
  noName: ['Add your name', 'Naam likho'],
  noEmail: ['Add a correct email address', 'Sahi email address likho'],
  noPhone: ['Add your phone number', 'Phone number likho'],
  noCity: ['Add your city', 'Sheher likho'],
  noHistory: ['Add at least one job or your education', 'Kam se kam ek job ya padhai likho'],
  unchecked: d => [
    `${d.n} part${d.n > 1 ? 's' : ''} from your old CV still need your check`,
    `Purane CV ke ${d.n} hisse abhi aapko check karne hain`
  ],
  noSummary: ['Write two lines about yourself at the top', 'Upar apne baare mein do line likho'],
  longSummary: ['Shorten the summary to 3 lines', 'Summary ko 3 line tak chhota karo'],
  fewSkills: ['Add at least four skills', 'Kam se kam chaar skills likho'],
  noTitle: d => [`Job title or company missing: ${d.at}`, `Post ya company ka naam nahi hai: ${d.at}`],
  noDates: d => [`Add dates: ${d.at}`, `Dates likho: ${d.at}`],
  badDates: d => [`End date is before start date: ${d.at}`, `Khatam hone ki date shuru se pehle hai: ${d.at}`],
  futureDate: d => [`Start date is in the future: ${d.at}`, `Shuru ki date aage ki hai: ${d.at}`],
  noBullets: d => [`Say what you did: ${d.at}`, `Kya kaam kiya, likho: ${d.at}`],
  noNumbers: d => [
    `Add a number if you have one (how many, how much): ${d.at}`,
    `Koi number ho to likho (kitne, kitna): ${d.at}`
  ],
  longBullet: d => [`One point is very long: ${d.at}`, `Ek point bahut lamba hai: ${d.at}`],
  gap: d => [
    `There is a gap of ${d.n} months between jobs. Keep an answer ready for the interview.`,
    `Jobs ke beech ${d.n} mahine ka gap hai. Interview ke liye jawab soch lo.`
  ],
  personalCanada: [
    'Canadian CVs leave out birth date, marital status, religion and nationality',
    'Canada ke CV mein janm tithi, shaadi, dharm aur nationality nahi likhte'
  ]
};
const FACT = {
  number: ['number', 'number'],
  skill: ['skill', 'skill'],
  degree: ['degree', 'degree'],
  claim: ['claim', 'daava'],
  name: ['company or college', 'company ya college'],
  file: ['word missing in file', 'file mein shabd nahi mila']
};
const SRC = {
  link: 'Link',
  paste: 'Paste',
  shot: 'Photo',
  file: 'File',
  sheet: 'Group sheet',
  watch: 'Company',
  adzuna: 'Adzuna',
  greenhouse: 'Company',
  lever: 'Company',
  ashby: 'Company',
  smartrecruiters: 'Company',
  recruitee: 'Company',
  page: 'Page'
};
const ROUTE = {
  email: ['Email', 'Email se'],
  form: ['Form', 'Form se'],
  manual: ['On the site', 'Site par khud'],
  none: ['No way yet', 'Raasta nahi mila']
};
const PART = {
  skills: ['Skills', 'Skills'],
  title: ['Kind of job', 'Kaam ka type'],
  years: ['Experience', 'Experience'],
  place: ['Place', 'Jagah']
};
export const W = {
  state: k => pick(STATE, k),
  outcome: k => pick(OUTCOME, k),
  hold: k => pick(HOLD, k),
  sign: k => pick(SIGN, k),
  kind: k => pick(KIND, k),
  err: e =>
    pick(ERR, e?.code || e, e) === (e?.code || e)
      ? T('Something went wrong. Try again.', 'Kuch gadbad hui. Dobara try karo.')
      : pick(ERR, e?.code || e, e),
  review: r => pick(REVIEW, r.code, r),
  fact: k => pick(FACT, k),
  src: k => SRC[k] || k || '',
  route: k => pick(ROUTE, k),
  part: k => pick(PART, k)
};
