// Glasshouse rounds. Every round is data: who is watching (`sees`), which controls exist, what a safe answer needs, and the lesson.
// Channels: screen (live screen view), keys (keylogger), clip (clipboard sniffer), store (browser, notes, mail and photos are read by an
// infostealer), cookie (session theft), breach (leaked-password replay), dom (a rogue extension reads the form), sim (SIM swap), offline (cracking a stolen hash).
export const TIERS = [{ n: 1, name: 'Glass', blurb: 'Someone is watching your screen.' }, { n: 2, name: 'Pocket', blurb: 'Malware on your own device.' }, { n: 3, name: 'Vault', blurb: 'What you save, and where.' }, { n: 4, name: 'Trench', blurb: 'Breaches, phishing and tricks.' }];

export const CHANNELS = {
  screen: { label: 'Live screen viewer', icon: 'lens', why: 'A live viewer sees everything drawn on your screen in plain text: the generator preview, the Show button, a typed password you reveal. Masked dots are safe, readable text is not.' },
  keys: { label: 'Keylogger', icon: 'pad', why: 'A keylogger records every key you press. Typing a password, or the master password of your vault, hands it over. Anything you did not type, they did not get.' },
  clip: { label: 'Clipboard sniffer', icon: 'clip', why: 'Clipboard-reading malware polls constantly and sees a copied password within milliseconds. Clearing it afterwards is too late. Fill fields directly instead of copying.' },
  store: { label: 'Infostealer malware', icon: 'store', why: 'Infostealers harvest browser-saved passwords, notes, drafts and synced photos, then sell them. A password in the browser, a notes app, an email to yourself or a screenshot is stored in plain reach.' },
  cookie: { label: 'Session thief', icon: 'cookie', why: 'A stolen session cookie is the logged-in account: no password and no second factor needed. "Stay signed in" keeps that cookie valid for weeks. Chrome’s device-bound sessions are fighting this, but you should not leave one lying around.' },
  breach: { label: 'Breach replay', icon: 'warn', why: 'Attackers replay leaked passwords, and predictable variations of them (Harbor2024! becomes Harbor2025!), against every site. A password is safe only if it is unique and was never typed anywhere else.' },
  dom: { label: 'Rogue extension', icon: 'bolt', why: 'A malicious browser extension reads the form field the instant you submit, masked or not. A password cannot hide from code that runs inside the page. Remove the extension, or use a passkey, which has no secret to read.' },
  sim: { label: 'SIM-swap fraudster', icon: 'phone', why: 'SIM swappers move your phone number to their SIM and receive your text-message codes. SMS is better than nothing, and far weaker than an authenticator app, a security key or a passkey.' },
};

const create = (o) => ({ kind: 'create', controls: ['submit'], need: {}, gen: { mode: 'random', len: 12, words: 6, preview: false }, ...o });
const decide = (o) => ({ kind: 'decide', ...o });

export const ROUNDS = [
  create({
    id: 'open-window', tier: 1, title: 'The Open Window', sees: ['screen'], observer: 'Someone is viewing your screen live',
    brief: 'A remote-support session you forgot about is still running. A stranger sees your screen in real time. Create a password for your new account without them learning it.',
    controls: ['gen', 'type', 'show'], gen: { mode: 'random', len: 16, words: 6, preview: true }, need: { bits: 60 },
    tip: 'Generators often show the result in plain text. Switch the preview off: you never need to read it.',
    lesson: 'Do not display a secret while anyone could be watching. Masked dots are safe. Let a manager or generator fill the field without showing it.', source: 'FCA: screen sharing scams',
  }),
  create({
    id: 'weak-link', tier: 1, title: 'The Weak Link', sees: ['screen'], observer: 'Someone is viewing your screen live',
    brief: 'The viewer is still there. This site rejects guessable passwords and wants at least 60 bits of strength. The generator’s defaults are not good enough.',
    controls: ['gen', 'type', 'show'], gen: { mode: 'random', len: 8, words: 4, preview: false }, need: { bits: 60 },
    tip: 'Length is strength. Each extra character adds about 6 bits. Raise the length or use more words, and keep the preview off.',
    lesson: 'NIST SP 800-63B-4 asks for long passwords (15 characters minimum when a password is the only factor), no forced symbol rules, and a blocklist of known-bad ones. Humans pick short, patterned passwords. Machines pick long random ones.', source: 'NIST SP 800-63B-4',
  }),
  decide({
    id: 'bank-caller', tier: 1, title: 'The Bank Calls', observer: 'A caller wants to see your screen', sees: ['screen'],
    brief: 'A caller says they are from your bank’s fraud team. Someone is trying to empty your account. To "secure it" they want you to install a screen-sharing app and read out the code you are about to receive by SMS.',
    options: [
      { t: 'Hang up, then call the number printed on your bank card', ok: true, why: 'Banks never ask you to share your screen or read out codes. Calling back on a number you trust ends the scam.' },
      { t: 'Install the app but do not read out the code', ok: false, why: 'Screen sharing and remote control show them your balance, your banking app and your codes as they arrive. The code is just one door.' },
      { t: 'Read out the code, they are clearly the bank', ok: false, why: 'The code approves a payment or a login. Whoever asks for it is the one logging in.' },
      { t: 'Ask them to prove who they are by naming your last transaction', ok: false, why: 'Scammers buy leaked data that includes recent transactions. Knowing it proves nothing.' },
    ],
    tip: 'Real banks never need your screen or your codes.', lesson: 'Screen-sharing scams work because you hand over the view and control voluntarily. Hang up and call back on a number you looked up yourself.', source: 'UK FCA: screen sharing scams',
  }),
  create({
    id: 'clipboard-gull', tier: 2, title: 'Clipboard Gull', sees: ['clip'], observer: 'A clipboard sniffer is running',
    brief: 'A clipboard-reading app is installed on this device. The generator is a separate app: its result lives outside the form, and moving it across means copy and paste. Your vault can fill the field directly.',
    controls: ['gen', 'copy', 'paste', 'clear', 'unlockBio', 'autofill'], gen: { mode: 'random', len: 16, words: 6, preview: true, external: true }, need: { bits: 60 },
    tip: 'Anything you copy is read at once. Unlock the vault with your fingerprint and let it fill the field.',
    lesson: 'Prefer autofill from a password manager to copy and paste. Managers clear the clipboard after about 30 seconds, but a sniffer polls in milliseconds, so the safest copy is the one you never make.', source: 'Password manager guidance',
  }),
  create({
    id: 'keystroke-eel', tier: 2, title: 'Keystroke Eel', sees: ['keys'], observer: 'A keylogger is recording every key',
    brief: 'Malware logs every key you press on this keyboard. Your password vault is locked. It opens with a master password (typed) or with your fingerprint.',
    controls: ['gen', 'type', 'unlockMaster', 'unlockBio', 'autofill', 'copy', 'paste'], gen: { mode: 'random', len: 16, words: 6, preview: true }, need: { bits: 60 },
    tip: 'A keylogger only sees what you type. Typing the master password counts. Use something you do not type.',
    lesson: 'Biometric or hardware-key unlock keeps typed secrets off the keyboard. Autofill and generator fill avoid keystrokes. Typing is the leak.', source: 'Keylogger mitigation',
  }),
  create({
    id: 'both-eyes', tier: 2, title: 'Both Eyes Open', sees: ['screen', 'keys', 'clip'], observer: 'Screen viewer, keylogger and clipboard sniffer',
    brief: 'Three watchers at once: your screen, your keyboard and your clipboard. Every easy path is a trap. Find the path that touches none of them.',
    controls: ['gen', 'show', 'type', 'copy', 'paste', 'unlockMaster', 'unlockBio', 'autofill'], gen: { mode: 'random', len: 16, words: 6, preview: true }, need: { bits: 60 },
    tip: 'No preview, no typing, no copying. A vault unlocked by fingerprint, or the generator with its preview off.',
    lesson: 'Defence is about channels. Screen, keyboard and clipboard are three separate leaks, and a good flow uses none of them: fingerprint unlock, direct fill, nothing displayed.', source: 'Layered defence',
  }),
  create({
    id: 'sticky-browser', tier: 3, title: 'Sticky Browser', sees: ['store', 'cookie'], observer: 'An infostealer is reading this browser',
    brief: 'Infostealer malware dumps the browser’s saved passwords and session cookies. Make an account you can sign in to later, with a second factor, that it cannot use.',
    controls: ['gen', 'saveBrowser', 'unlockBio', 'saveVault', 'stay', 'twofa', 'submit'], gen: { mode: 'random', len: 16, words: 6, preview: false }, need: { bits: 60, twofa: 'strong', saved: true }, twofaOptions: ['sms', 'app', 'key'],
    tip: 'Do not let the browser remember it. Save to the vault, turn off Stay signed in, and use an authenticator app or key.',
    lesson: 'An infostealer takes the password and the live session. A second factor stops a stolen password, not a stolen session, which is why long-lived "remember me" cookies are dangerous. Chrome’s Device Bound Session Credentials now tie a session to the device’s hardware, so a copied cookie stops working elsewhere.', source: 'Chrome DBSC; infostealer research',
  }),
  create({
    id: 'where-to-keep', tier: 3, title: 'Where To Keep It', sees: ['store'], observer: 'Info-stealing malware reads notes, mail and photos',
    brief: 'You have a strong generated password. You must keep it somewhere so you can sign in tomorrow. Nothing you store in an everyday app is safe from this malware. Choose well.',
    controls: ['gen', 'saveNotes', 'saveEmail', 'saveShot', 'unlockBio', 'saveVault', 'savePaper'], gen: { mode: 'words', len: 12, words: 8, preview: true }, need: { bits: 60, saved: true },
    tip: 'Notes, email-to-self and screenshots (which sync to cloud photos) are all readable. A vault or paper in a safe is not.',
    lesson: 'Store secrets in an encrypted vault, or offline on paper in a safe place. "Email it to myself" and "screenshot it" are the two most common ways passwords and recovery codes leak.', source: 'OWASP guidance on secret storage',
  }),
  create({
    id: 'reused-key', tier: 3, title: 'Reused Key', sees: ['breach'], observer: 'A breach list is being replayed everywhere',
    brief: 'The forum you joined in 2024 was breached. Your old password there was Harbor2024! and attackers are replaying it, and its variations, against every site. Make a password for this one.',
    controls: ['reuse', 'mutate', 'type', 'gen', 'submit'], old: 'Harbor2024!', gen: { mode: 'random', len: 16, words: 6, preview: false }, need: { bits: 60 },
    tip: 'Reuse and tweaks are guessed automatically. Make something unrelated: let the generator do it.',
    lesson: 'Credential stuffing powers most account takeovers. Breached passwords and obvious variations are tried automatically, so every site needs its own unrelated password. NIST now requires checking new passwords against breached lists.', source: 'NIST SP 800-63B-4; OWASP credential stuffing',
  }),
  create({
    id: 'stolen-vault', tier: 4, title: 'The Stolen Vault', sees: ['offline'], observer: 'The site’s database will be stolen next year',
    brief: 'This site stores passwords with a fast hash. One day the database will leak and a cracking rig will try 10 billion guesses a second. Your password must survive offline attack: at least 80 bits.',
    controls: ['gen', 'type', 'show'], gen: { mode: 'random', len: 12, words: 6, preview: false }, need: { bits: 80 },
    tip: 'Raise the length until the meter says 80 bits. 14 random characters or 10 words does it.',
    lesson: 'Online guessing is rate-limited, offline cracking is not. A stolen fast hash lets attackers try billions of guesses a second, so only length and true randomness protect you. Sites should use Argon2id, you should use a long random password.', source: 'OWASP Password Storage Cheat Sheet',
  }),
  decide({
    id: 'perfect-copy', tier: 4, title: 'A Perfect Copy', observer: 'A phishing site mimics your bank', sees: ['dom'],
    brief: 'A text says your account is locked. The link opens a login page that looks exactly like your bank’s. The address is hadopsalm-secure.bank-login.invalid. Your password manager did not offer to fill anything.',
    options: [
      { t: 'Close it, open your bank from your bookmark or app, and see if there is a real alert', ok: true, why: 'Go in by a route you control. The manager refusing to autofill was the alarm: it matches the real domain, not the look.' },
      { t: 'Type the password manually, since autofill failed', ok: false, why: 'Autofill staying silent is the signal that the domain is wrong. Typing it by hand is exactly what the page wants.' },
      { t: 'Check there is a padlock in the address bar first', ok: false, why: 'Phishing sites use valid certificates too. The padlock means the connection is encrypted, not that the site is who you think.' },
      { t: 'Use "fill anyway" in the manager', ok: false, why: 'That overrides the one check that was protecting you.' },
    ],
    tip: 'Managers match the real address. If they stay quiet, believe them.', lesson: 'Password managers and passkeys are bound to the real domain, so they will not fill or sign for a look-alike. Modern phishing kits also relay your one-time code in real time (adversary-in-the-middle), which is why phishing-resistant passkeys matter.', source: 'CISA phishing-resistant MFA guidance',
  }),
  decide({
    id: 'push-storm', tier: 4, title: 'Push Storm', observer: 'Someone has your password and is spamming approvals', sees: ['sim'],
    brief: 'At 3 a.m. your phone buzzes with nine "Approve sign-in?" prompts in a row. You did not try to sign in. Someone has your password and is hoping you will tap Approve to make it stop.',
    options: [
      { t: 'Deny them all, then change the password and sign out other sessions', ok: true, why: 'Denying is right, but the prompts prove your password leaked. Change it, revoke sessions, and report the account.' },
      { t: 'Approve one, it will stop the notifications', ok: false, why: 'One tap gives the attacker a full login. This is MFA fatigue, used in real breaches.' },
      { t: 'Ignore them, they cannot get in without you', ok: false, why: 'They can, eventually: people approve out of exhaustion. And your password is already compromised.' },
      { t: 'Approve and then check what they do', ok: false, why: 'Approving hands over the account. Your only safe move is to refuse and rotate the password.' },
    ],
    tip: 'Unprompted approval requests mean your password leaked.', lesson: 'MFA fatigue (push bombing) abuses approval prompts. Number matching, authenticator codes and passkeys defeat it, and any unsolicited prompt should trigger a password change.', source: 'MFA fatigue attacks',
  }),
  decide({
    id: 'fake-captcha', tier: 4, title: 'Fake Captcha', observer: 'A page that wants you to run a command', sees: ['store'],
    brief: 'A site says "Verify you are human". The button copies something and shows steps: press Win+R, paste, press Enter. No images, no puzzle.',
    options: [
      { t: 'Close the tab. No real captcha asks you to run commands', ok: true, why: 'This is ClickFix: the page secretly copied a malicious command, and running it installs an infostealer. Real verification never involves your Run box or Terminal.' },
      { t: 'Follow the steps, it only takes a second', ok: false, why: 'You ran the attacker’s command yourself. ClickFix kits deliver infostealers like Lumma and RATs this way, and it became one of the most common ways in.' },
      { t: 'Run it as administrator to be safe', ok: false, why: 'Administrator rights give the malware more power, not less.' },
      { t: 'Do it, but only in a private window', ok: false, why: 'The command runs on your computer, not in the browser. Private mode does nothing.' },
    ],
    tip: 'Pasting a command from a web page into Run or Terminal is the trap.', lesson: 'ClickFix (fake captcha, fake update, fake error) tricks you into running the malware yourself. Variants include FileFix, CrashFix and consent-screen tricks. If a page asks you to paste anything into Run or Terminal, close it.', source: 'ClickFix research, 2025 to 2026',
  }),
  decide({
    id: 'voice-clone', tier: 4, title: 'A Familiar Voice', observer: 'An AI voice clone is calling you', sees: ['sim'],
    brief: 'Your daughter calls, upset, from an unknown number. She lost her phone and needs you to read her the 6-digit code that just arrived, to get into her account. It sounds exactly like her.',
    options: [
      { t: 'Hang up and call her back on her saved number, or ask for the family safe word', ok: true, why: 'Voices can be cloned from seconds of audio. Calling back on a known number, or a pre-agreed safe word, defeats it. The code was meant for the attacker’s login.' },
      { t: 'Read the code, she sounds panicked and real', ok: false, why: 'Panic is the tool. The code approves the attacker’s sign-in, to your account.' },
      { t: 'Ask a question only she would know', ok: false, why: 'Answers are often in social media or leaked data, and the caller can stall while an assistant looks them up.' },
      { t: 'Read half the code to test them', ok: false, why: 'A partial code is still most of the code, and it tells them you are willing.' },
    ],
    tip: 'Never read out a one-time code. Verify through a second channel.', lesson: 'AI voice cloning makes urgent family and boss scams convincing. Agree a safe word, never share one-time codes with anyone, and verify through a second channel you already trust.', source: 'Voice-clone fraud advisories',
  }),
  create({
    id: 'sms-fallback', tier: 4, title: 'The SMS Fallback', sees: ['sim'], observer: 'A SIM-swap fraudster has your number',
    brief: 'Your mobile number was hijacked through a SIM swap. Choose a second factor for this account that survives that, along with a password strong enough for the site.',
    controls: ['gen', 'twofa'], gen: { mode: 'random', len: 16, words: 6, preview: false }, need: { bits: 60, twofa: 'strong' }, twofaOptions: ['sms', 'app', 'key'],
    tip: 'A text message goes wherever the number goes. An app or key stays on your device.',
    lesson: 'SMS codes can be redirected by SIM swapping and intercepted by phishing. Authenticator apps are better, and hardware keys and passkeys are phishing-resistant because they only answer the real site.', source: 'NIST SP 800-63B-4: authenticators',
  }),
  create({
    id: 'rogue-extension', tier: 4, title: 'Rogue Extension', sees: ['dom'], observer: 'A browser extension reads every form field',
    brief: 'You installed a handy extension last week. Unknown to you it reads form fields when you submit them. A password hidden behind dots is no help. What could still keep this account safe?',
    controls: ['gen', 'unlockBio', 'autofill', 'removeExt', 'passkey', 'twofa'], gen: { mode: 'random', len: 16, words: 6, preview: false }, need: { bits: 60 }, twofaOptions: ['sms', 'app', 'key'],
    tip: 'Remove the extension, or create a passkey: there is no password for it to read.',
    lesson: 'Anything running in your browser sees what the page sees. The fixes are removing the extension and using a passkey. A strong second factor still limits the damage, but the password is gone. Researchers have also shown that tricking an extension’s autofill with clickjacking can expose saved logins.', source: 'DOM-based extension clickjacking, 2025',
  }),
  create({
    id: 'final-watch', tier: 4, title: 'The Final Watch', sees: ['screen', 'keys', 'clip', 'store', 'cookie', 'breach', 'dom', 'offline'], observer: 'Everything at once',
    brief: 'Every attacker you have met is here at the same time. Create an account that survives screen, keyboard, clipboard, stored data, session theft, breach replay, a rogue extension and an offline crack. One mistake is enough.',
    controls: ['gen', 'show', 'type', 'copy', 'paste', 'unlockMaster', 'unlockBio', 'autofill', 'saveBrowser', 'saveNotes', 'saveVault', 'stay', 'twofa', 'passkey', 'removeExt', 'reuse'], old: 'Harbor2024!', gen: { mode: 'random', len: 12, words: 6, preview: true }, need: { bits: 80, twofa: 'strong', saved: true }, twofaOptions: ['sms', 'app', 'key'],
    tip: 'Fingerprint, vault autofill, remove the extension, no Stay signed in, authenticator app. Or a passkey, with Stay off.',
    lesson: 'There are two good answers. A passkey removes the password entirely, so nothing can be seen, typed, copied or cracked. Or a long random password generated and filled by a vault you unlock without typing, with the session and second factor handled. Pick the thing the attacker cannot see.', source: 'Passkeys (FIDO2); NIST SP 800-63B-4',
  }),
];
export const BY_ID = Object.fromEntries(ROUNDS.map((r) => [r.id, r]));
