# Apply Saathi

CV banao, openings dhoondho, aur apne Gmail se apply karo. Doston aur family ke liye, free, bina kisi server ke. CV aur data har kisi ke apne phone ya laptop mein hi rehta hai.

- **Phone:** https://sumant27.github.io/apply-saathi/
- **Kaise lagana aur chalana hai (laptop bhi):** https://sumant27.github.io/apply-saathi/guide.html
- **Laptop ke liye ZIP:** https://sumant27.github.io/apply-saathi/Apply-Saathi-laptop.zip

## For whoever works on the code

One code base, two builds: a Chrome extension (Manifest V3) for Windows, Mac and Chromebook, and an installable web page for phones.

```
npm ci
node release.mjs        # dist (extension), dist-phone (web page + laptop ZIP)
npm test                # unit tests
npm run lint
```

| Folder         | What is in it                                                                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core`     | Pure logic: reading CVs and adverts, matching, letters, sending rules, form fields                                                                                                                       |
| `src/docs`     | PDF and Word files, and reading them back to check them                                                                                                                                                  |
| `src/platform` | Storage, Gmail, job boards, backup                                                                                                                                                                       |
| `src/bg`       | Background worker of the extension, the sending queue, the daily look                                                                                                                                    |
| `src/filler`   | The form helper that runs inside a company's page                                                                                                                                                        |
| `src/phone`    | What only the phone page has: its own worker, offline copy, share target, sign-in by redirect                                                                                                            |
| `src/ui`       | Screens, shared by both builds                                                                                                                                                                           |
| `tests/unit`   | Unit tests                                                                                                                                                                                               |
| `tests/e2e`    | Whole journeys in a real Chrome against a pretend internet on this machine: `xvfb-run -a node tests/e2e/b-apply.mjs` after `node build.mjs --test --dev` (the phone test needs `node build.mjs --phone`) |

To publish: push the contents of `dist-phone` to the `gh-pages` branch. Raise `version` in `package.json` first; laptops compare it with `version.json` once a day and tell the person.

The extension ID is fixed by the public key in `extension-key.json`. Changing it breaks the Google redirect address and every friend's saved data.

### Limits that no setting can change

No invented experience, no guessed addresses, at most 20 emails a day, no automatic form submission, no automatic answers about salary, visa or citizenship, no reading of sites that do not allow it (LinkedIn, Naukri, Indeed, Instagram, Facebook and others), no bypassing of CAPTCHA or OTP.

Third-party fonts and libraries keep their own licences, listed in `licences.txt` of each build.
