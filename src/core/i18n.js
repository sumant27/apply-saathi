// Two languages, written side by side where they are used: T('Send', 'Bhejo')
let lang = 'hi';
export const setLang = l => {
  lang = l === 'en' ? 'en' : 'hi';
};
export const getLang = () => lang;
export const T = (en, hi) => (lang === 'en' || hi === undefined ? en : hi);
