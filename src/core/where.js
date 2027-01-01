// The same code runs as a Chrome extension on computers and as an ordinary web page on phones
export const PHONE = typeof __PHONE__ !== 'undefined' && __PHONE__;
