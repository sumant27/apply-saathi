// Skill and occupation knowledge. It is only a helper list: anything the user types is always accepted.
const G = {
  Programming:
    'Python;Java;JavaScript|js|es6;TypeScript;C++;C#|c sharp|.net|dotnet|asp.net;C language|c programming;Go|golang;Rust;PHP|laravel;Ruby|ruby on rails|rails;Kotlin;Swift;Scala;R programming|r language|rstudio;MATLAB;Shell scripting|bash|shell;Perl;Dart;VBA',
  'Web and mobile':
    'HTML|html5;CSS|css3|sass|scss;React|react.js|reactjs;Angular|angularjs;Vue|vue.js|vuejs;Node.js|nodejs|node js|express.js|expressjs;Next.js|nextjs;Django;Flask;FastAPI;Spring Boot|spring framework|spring mvc;REST API|rest apis|restful|web services;GraphQL;jQuery;Bootstrap;Tailwind CSS|tailwind;WordPress;Shopify;React Native;Flutter;Android development|android studio|android sdk;iOS development|ios sdk|xcode;Microservices',
  Data: 'SQL|mysql|t-sql|pl/sql|plsql;PostgreSQL|postgres;MongoDB|nosql;Oracle Database|oracle db;SQL Server|mssql|ssis|ssrs;Snowflake;BigQuery;Redshift;Databricks;Apache Spark|spark|pyspark;Hadoop|hive|hdfs;Kafka;Airflow|apache airflow;dbt;ETL|elt|data pipelines|data pipeline;Data warehousing|data warehouse;Data modelling|data modeling;Data analysis|data analytics|analytics;Power BI|powerbi;Tableau;Looker;Excel|microsoft excel|ms excel|advanced excel|vlookup|pivot tables|pivot table;Pandas;NumPy;Statistics|statistical analysis;Machine learning|ml|scikit-learn|sklearn;Deep learning|tensorflow|pytorch|keras;NLP|natural language processing;Generative AI|llm|llms|large language models;Computer vision|opencv;Data visualization|data visualisation',
  'Cloud and DevOps':
    'AWS|amazon web services|ec2|s3 bucket|aws lambda;Azure|microsoft azure;Google Cloud|gcp|google cloud platform;Docker;Kubernetes|k8s;Terraform;Ansible;Jenkins;CI/CD|ci cd|continuous integration;Git|github|gitlab|bitbucket;Linux|unix|ubuntu|red hat;Networking|ccna|tcp/ip|routing and switching;Cyber security|cybersecurity|information security|siem|penetration testing;System administration|sysadmin|active directory|windows server;VMware|virtualization;Troubleshooting|technical support|desktop support|help desk|helpdesk;ServiceNow;Jira|confluence;Agile|scrum|kanban;Software testing|manual testing|qa testing|test cases;Test automation|selenium|cypress|playwright|automation testing',
  Teaching:
    'Lesson planning|lesson plans|lesson plan;Classroom management|class management;CBSE|cbse curriculum;ICSE|isc curriculum|cisce;IB curriculum|international baccalaureate|ib pyp|ib myp;IGCSE|cambridge curriculum;State board|pseb|hbse;Mathematics teaching|maths teaching|mathematics|maths;Science teaching|physics|chemistry|biology;English teaching|english literature|spoken english|esl|tesol|tefl|ielts;Hindi teaching;Punjabi teaching;Social science teaching|social studies|history teaching|geography;Computer teaching|computer science teaching;Early childhood education|ece|nursery teaching|montessori|kindergarten|preschool|pre-primary;Special education|special needs|inclusive education;Assessment and grading|student assessment|exam preparation|question papers|grading;Smart class|smart board|smartboard|google classroom|digital classroom|online teaching;Parent communication|parent teacher meeting|ptm|parent-teacher;Student counselling|student counseling|career guidance;Curriculum development|curriculum design;Extracurricular activities|co-curricular|sports day|annual day;Child safety|first aid|child protection;B.Ed|bachelor of education|b.ed.;CTET|tet qualified|pstet|htet;Mentoring|student mentoring',
  'Office and admin':
    'MS Office|microsoft office|ms-office|office suite;MS Word|microsoft word;PowerPoint|ms powerpoint|powerpoint presentations;Google Workspace|google sheets|google docs|g suite;Data entry|typing speed|typing;Office administration|office management|administrative support|admin work|administration;Front desk|reception|receptionist|front office;Calendar management|scheduling|appointment setting;Record keeping|filing|documentation|record maintenance;Email correspondence|business correspondence|email writing;Travel arrangements|travel desk;Inventory management|stock management|inventory control;Procurement|purchasing|vendor management|vendor coordination;Customer service|customer support|customer care|client service|client servicing;Call centre|call center|inbound calls|outbound calls|bpo|telecalling|tele calling;CRM|salesforce|zoho crm|hubspot;Event coordination|event management|event planning;MIS reporting|mis reports|mis report;Tally|tally erp|tally prime;SAP|sap erp|sap fico|sap mm|sap sd;ERP|erp systems',
  Finance:
    'Accounting|accounts|general accounting|bookkeeping;GST|gst returns|gst filing;TDS|income tax|tax filing|taxation|itr;Accounts payable|ap processing|invoice processing;Accounts receivable|collections|billing;Bank reconciliation|reconciliation;Financial reporting|financial statements|balance sheet;Financial analysis|financial modelling|financial modeling|valuation;Budgeting|forecasting|budget planning;Auditing|internal audit|statutory audit|audit;Payroll|payroll processing;QuickBooks;Xero|sage 50;Costing|cost accounting;Banking operations|retail banking|kyc|aml;Credit analysis|loan processing|underwriting;Insurance|claims processing;Investment|mutual funds|equity research|wealth management',
  'Sales and marketing':
    'Sales|field sales|direct sales|inside sales|b2b sales|b2c sales;Business development|lead generation|prospecting;Negotiation|negotiation skills;Key account management|account management|client relationship;Retail|retail sales|merchandising|store operations|cash handling|pos system;Digital marketing|online marketing;SEO|search engine optimization;Google Ads|ppc|sem|adwords|facebook ads|meta ads;Social media marketing|social media management|social media;Content writing|copywriting|blog writing|content creation;Email marketing|mailchimp;Market research|competitor analysis;Brand management|branding;Graphic design|photoshop|illustrator|canva|coreldraw|adobe creative suite|indesign;Video editing|premiere pro|after effects|final cut;UI/UX design|ui design|ux design|figma|adobe xd|wireframing;Photography;Public relations|media relations',
  'People and leadership':
    'Recruitment|talent acquisition|hiring|sourcing candidates|screening resumes;Onboarding|employee onboarding|induction;Employee relations|employee engagement|grievance handling;HR operations|hr policies|human resources|hrms|hris;Labour law|labor law|statutory compliance|pf and esi;Training and development|training delivery|employee training|l&d;Performance management|performance appraisal|kpi;Team leadership|team management|people management|leadership|led a team|team handling;Project management|project planning|pmp|prince2;Operations management|business operations;Strategic planning|strategy;Stakeholder management|stakeholder engagement;Change management;Process improvement|six sigma|lean|kaizen|process optimization;P&L management|p&l|profit and loss|revenue growth;Risk management;Product management|product roadmap|product owner',
  Health:
    'Patient care|bedside care|patient handling;Nursing|staff nurse|gnm|registered nurse|bsc nursing;Vital signs|vitals monitoring;Medication administration|iv therapy|injections;Medical records|emr|ehr|electronic medical records;Infection control|sterilization;CPR|bls|acls|basic life support;ICU|critical care|emergency care;Laboratory testing|phlebotomy|lab technician|pathology;Pharmacy|dispensing|pharmacist;Physiotherapy|rehabilitation;Medical billing|medical coding|icd-10;Home care|personal support worker|psw|caregiver|elder care;Radiology|x-ray|mri|ultrasound;Dental assistance|dental assistant;Clinical research|clinical trials|gcp guidelines',
  'Engineering and trades':
    'AutoCAD|auto cad;SolidWorks|creo|catia;Revit|bim;STAAD Pro|staad|etabs;Civil engineering|site engineer|construction supervision|quantity surveying|estimation;Mechanical maintenance|preventive maintenance|machine maintenance;Electrical work|electrical maintenance|wiring|electrician;PLC|scada|plc programming;CNC|cnc machining|vmc;Welding|fabrication;Quality control|quality assurance|qc inspection|iso 9001;Production planning|production supervision|manufacturing;Safety|ehs|osha|workplace safety|whmis|health and safety;HVAC|refrigeration;Plumbing;Forklift operation|forklift|order picking|picker packer|picking and packing|warehouse operations|warehousing|shipping and receiving;Driving|truck driving|class 1 licence|class g licence|az licence|delivery driver;Supply chain|logistics|supply chain management|dispatch;Food safety|food handler|food preparation|kitchen helper|cook|cooking;Housekeeping|cleaning|janitorial;Hospitality|hotel operations|barista|server|food and beverage;Security guard|security licence|surveillance',
  'Personal strengths':
    'Communication|communication skills|verbal communication|written communication;Teamwork|team player|collaboration;Problem solving|problem-solving|analytical skills|critical thinking;Time management|multitasking|multi-tasking|prioritization;Presentation skills|presentations|public speaking;Attention to detail|detail oriented|detail-oriented;Adaptability|flexibility;Creativity|creative thinking;Interpersonal skills|people skills;Decision making;Conflict resolution;Hindi;Punjabi;English;French;Spanish;German'
};
export const SKILLS = [];
for (const [group, line] of Object.entries(G))
  for (const part of line.split(';')) {
    const [name, ...alias] = part.split('|');
    SKILLS.push({ name, group, soft: group === 'Personal strengths', alias: [name.toLowerCase(), ...alias] });
  }
const BY_ALIAS = new Map();
SKILLS.forEach(s => s.alias.forEach(a => BY_ALIAS.set(a, s)));
const SHORT_OK = new Set(['r', 'c', 'go']);
const rx = (() => {
  const all = [...BY_ALIAS.keys()]
    .filter(a => a.length > 1 && !SHORT_OK.has(a))
    .sort((a, b) => b.length - a.length)
    .map(a => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ \\-]+'));
  return new RegExp(`(?<![a-z0-9+#.])(?:${all.join('|')})(?![a-z0-9+#])`, 'gi');
})();
// Words that are ordinary English as well as skills: count them only when written as a skill
const NEEDS_CASE = {
  go: /\bGo(lang)?\b(?=\s*(,|;|\/|\)|developer|programming|and\b|or\b|$))/,
  rust: /\bRust\b/,
  swift: /\bSwift\b/,
  dart: /\bDart\b/,
  scala: /\bScala\b/,
  spark: /\b(Apache )?Spark\b/,
  sage: /\bSage\b/,
  lean: /\bLean\b/,
  excel: /\bExcel\b/,
  sales: /\b[Ss]ales\b/,
  server: /\bServer\b(?=\s*(,|position|role))/,
  strategy: /\b[Ss]trateg/,
  cleaning: /\b[Cc]leaning\b/,
  leadership: /\b[Ll]eadership\b/,
  rails: /\bRails\b/,
  shell: /\bShell\b/,
  flask: /\bFlask\b/,
  cook: /\bCook\b/,
  typing: /\b[Tt]yping\b/,
  retail: /\b[Rr]etail\b/,
  insurance: /\b[Ii]nsurance\b(?! (benefits|coverage|plan))/,
  driving: /\b[Dd]riving (licen|test|experience|skills)/,
  flexibility: /\b[Ff]lexibility\b/,
  ml: /\bML\b/,
  analytics: /\b[Aa]nalytics\b/,
  accounts: /\b[Aa]ccounts\b(?! (team|for))/,
  hiring: /\bhiring (process|managers|support)/,
  audit: /\b[Aa]udit/,
  safety: /\b[Ss]afety (officer|protocol|procedure|training|standards)/,
  english: /\bEnglish\b/,
  french: /\bFrench\b/,
  german: /\bGerman\b/,
  spanish: /\bSpanish\b/
};
export function findSkills(text) {
  const t = String(text ?? ''),
    out = new Map();
  for (const m of t.matchAll(rx)) {
    const k = m[0]
      .toLowerCase()
      .replace(/[ \-]+/g, ' ')
      .replace('problem solving', 'problem-solving');
    const s = BY_ALIAS.get(k) || BY_ALIAS.get(m[0].toLowerCase()) || BY_ALIAS.get(k.replace(/ /g, '-'));
    if (!s) continue;
    const need = NEEDS_CASE[k];
    if (need && !need.test(t.slice(Math.max(0, m.index - 12), m.index + m[0].length + 24))) continue;
    const e = out.get(s.name) || { ...s, n: 0, at: m.index };
    e.n++;
    out.set(s.name, e);
  }
  if (
    /\bGo\b(?=\s*(,|;|\/|\)|\.|developer|programming|microservices|and\s+[A-Z]|or\s+[A-Z]|$))/m.test(t) &&
    !out.has('Go') &&
    /python|java|docker|kubernetes|backend|back-end|developer|engineer|aws|sql/i.test(t)
  )
    out.set('Go', { ...BY_ALIAS.get('go'), n: 1, at: 0 });
  if (/\bR\b(?=\s*(,|;|\/|and|or|programming|studio))/.test(t) && /python|statist|sql|data/i.test(t))
    out.set('R programming', { ...BY_ALIAS.get('r programming'), n: 1, at: 0 });
  return [...out.values()];
}
export const canonSkill = s => BY_ALIAS.get(clean1(s))?.name || null;
const clean1 = s =>
  String(s ?? '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

// Job families: used for title matching, first questions and section order
export const FAMILIES = {
  teacher: {
    en: 'Teaching',
    hi: 'Teaching',
    rx: /\b(teachers?|teaching|educators?|faculty|lecturers?|professors?|tutors?|pgt|tgt|prt|ntt|(?:vice )?principal|instructors?|academic coordinator|montessori)\b/i
  },
  it: {
    en: 'IT and software',
    hi: 'IT aur software',
    rx: /\b(developers?|(?:web|app|software) develop\w*|software|programmers?|sde|devops|data (engineer|analyst|scientist)s?|full[ -]?stack|front[ -]?end|back[ -]?end|(?:qa|quality assurance) (?:engineer|analyst|tester|lead)|test(ers?| engineers?)|cloud|sysadmin|system admin\w*|network engineers?|it support|database|machine learning|ai engineers?|web designers?|cyber ?\w*|support engineers?)\b/i
  },
  office: {
    en: 'Office and admin',
    hi: 'Office aur admin',
    rx: /\b(office|admin|administrat\w*|assistants?|reception\w*|front desk|data entry|clerks?|clerical|co-?ordinators?|secretar\w*|back office|customer (service|support|care)|call cent\w*|telecall\w*|computer operators?)\b/i
  },
  finance: {
    en: 'Accounts and finance',
    hi: 'Accounts aur finance',
    rx: /\b(account(s|ants?|ing|ancy)?|finance|financial|audit\w*|tax(?:es|ation)?|payroll|bank\w*|credit|billing|book-?keep\w*|treasury)\b/i
  },
  sales: {
    en: 'Sales and marketing',
    hi: 'Sales aur marketing',
    rx: /\b(sales\w*|marketing|business development|brand|seo|social media|content|retail|stores?|merchandis\w*|promoters?)\b/i
  },
  health: {
    en: 'Healthcare',
    hi: 'Healthcare',
    rx: /\b(nurses?|nursing|doctors?|medical|pharma\w*|physio\w*|lab technicians?|patients?|clinic\w*|hospitals?|caregivers?|psw|dental|dentists?|health\w*|anm|gnm)\b/i
  },
  hr: { en: 'HR', hi: 'HR', rx: /\b(hr|human resources?|recruit\w*|talent acquisition|people operations)\b/i },
  engineer: {
    en: 'Engineering and trades',
    hi: 'Engineering aur technical kaam',
    rx: /\b(civil|mechanical|electrical|site engineers?|production|maintenance|technicians?|electricians?|welders?|fitters?|mechanics?|machinists?|dra(?:ughts|fts)man|autocad|quality (control|engineer|inspector)|supervisors?|plumbers?|carpenters?|hvac)\b/i
  },
  manager: {
    en: 'Senior management',
    hi: 'Senior management',
    rx: /\b(general manager|director|head of|vice president|vp|chief|ceo|cto|cfo|coo|operations manager|plant manager|regional manager)\b/i
  },
  service: {
    en: 'Warehouse, driving, hotel and retail',
    hi: 'Warehouse, driving, hotel aur retail',
    rx: /\b(warehouse|drivers?|driving|forklift|pickers?|packers?|cooks?|chefs?|kitchen|servers?|waiters?|waitress|barista|cashiers?|housekeep\w*|cleaners?|security guards?|labou?rers?|general labou?r|hotel|peon|helpers?)\b/i
  },
  other: { en: 'Something else', hi: 'Kuch aur', rx: /$^/ }
};
const FAM_ORDER = ['manager', 'teacher', 'health', 'hr', 'it', 'finance', 'engineer', 'service', 'sales', 'office'];
export const familyOf = t => FAM_ORDER.find(f => FAMILIES[f].rx.test(String(t ?? ''))) || 'other';

// Extra questions per family. Stored under profile.extra[key]; every answer is a fact the user typed.
export const QUESTIONS = {
  teacher: [
    ['subjects', 'Which subjects do you teach?', 'Kaun se subjects padhate ho?', 'Mathematics, Science'],
    ['classes', 'Which classes or grades?', 'Kaun si classes?', 'Class 6 to 10'],
    ['board', 'Which boards have you taught?', 'Kaun sa board padhaya hai?', 'CBSE, PSEB'],
    [
      'tet',
      'B.Ed, CTET or other teaching qualification',
      'B.Ed, CTET ya koi aur teaching qualification',
      'B.Ed (2019), CTET Paper 2'
    ],
    ['result', 'A result your students achieved', 'Students ka koi result jo aapko yaad ho', 'Class 10 pass rate 96% in 2024']
  ],
  it: [
    ['stack', 'Main tools and languages', 'Main tools aur languages', 'Python, SQL, AWS'],
    ['scale', 'Size of data, users or systems you handled', 'Kitne data, users ya systems sambhale?', '2 TB a day, 40 pipelines'],
    [
      'outcome',
      'One thing that got faster, cheaper or more reliable',
      'Kya cheez tez, sasti ya behtar hui?',
      'Cut report time from 3 hours to 20 minutes'
    ],
    ['links', 'GitHub, portfolio or live project', 'GitHub, portfolio ya live project', 'github.com/yourname']
  ],
  office: [
    ['tools', 'Software you use daily', 'Roz kaun sa software use karte ho?', 'Excel, Tally, Google Sheets'],
    ['volume', 'How much work you handle in a day', 'Din mein kitna kaam sambhalte ho?', '60 calls, 40 entries'],
    ['typing', 'Typing speed, if you know it', 'Typing speed, agar pata ho', '40 words a minute']
  ],
  finance: [
    ['tools', 'Accounting software', 'Accounting software', 'Tally Prime, QuickBooks'],
    ['scope', 'Work you close each month', 'Har mahine kya-kya close karte ho?', 'GST returns for 12 firms, bank reconciliation'],
    ['cert', 'CA, CMA, CPA or other stage', 'CA, CMA, CPA ya koi aur stage', 'CA Inter cleared']
  ],
  sales: [
    ['target', 'Your target and what you achieved', 'Aapka target aur kitna achieve kiya', '112% of a 40 lakh yearly target'],
    ['market', 'Products and area you sold in', 'Kya becha aur kis area mein', 'FMCG, Mohali and Chandigarh']
  ],
  health: [
    ['reg', 'Registration or licence', 'Registration ya licence', 'Punjab Nurses Registration Council'],
    ['ward', 'Departments and number of beds', 'Kaun se department aur kitne beds', 'ICU, 12 beds'],
    ['cert', 'BLS, ACLS or other training', 'BLS, ACLS ya koi aur training', 'BLS (2025)']
  ],
  hr: [
    [
      'hires',
      'How many people you hired and for which roles',
      'Kitne log hire kiye aur kis role ke liye',
      '45 hires in a year, IT roles'
    ],
    ['tools', 'HR software', 'HR software', 'Keka, Zoho People']
  ],
  engineer: [
    ['tools', 'Machines, software or standards', 'Machines, software ya standards', 'AutoCAD, CNC, ISO 9001'],
    ['scope', 'Size of site, plant or project', 'Site, plant ya project kitna bada tha', '8-storey residential block']
  ],
  manager: [
    ['team', 'Team size', 'Team kitni badi thi', '35 people in 3 cities'],
    ['budget', 'Budget or revenue you owned', 'Kitna budget ya revenue aapke paas tha', 'Rs 12 crore yearly budget'],
    ['result', 'Your biggest business result', 'Sabse bada business result', 'Costs down 14% in one year']
  ],
  service: [
    [
      'licence',
      'Driving, forklift, food or security licence',
      'Driving, forklift, food ya security licence',
      'G licence, Food Handler certificate'
    ],
    ['shifts', 'Shifts you can work', 'Kaun si shifts kar sakte ho', 'Nights and weekends']
  ],
  other: [
    ['tools', 'Tools or equipment you use', 'Kaun se tools ya machines use karte ho', ''],
    ['result', 'Something you are proud of at work', 'Kaam mein kis baat par garv hai', '']
  ]
};
