(() => {
  // Signup checks prevent obvious joke names and fake emails.
  var JOKE_NAMES = [
    'test',
    'testing',
    'tester',
    'asdf',
    'asdfgh',
    'qwerty',
    'fake',
    'none',
    'nobody',
    'noname',
    'no name',
    'anon',
    'anonymous',
    'unknown',
    'name',
    'first name',
    'firstname',
    'user',
    'admin',
    'null',
    'undefined',
    'na',
    'n a',
    'idk',
    'lol',
    'lmao',
    'bruh',
    'deez nuts',
    'deez',
    'ligma',
    'sugma',
    'joe mama',
    'yo mama',
    'your mom',
    'ur mom',
    'ben dover',
    'mike hunt',
    'hugh jass',
    'mike oxlong',
    'hugh mungus',
    'amanda hugginkiss',
    'seymour butz',
    'harry balls',
    'phil mccracken',
    'barack obama',
    'donald trump',
    'joe biden',
    'elon musk',
    'mr beast',
    'mrbeast',
    'ronald mcdonald',
    'skibidi',
    'rizz',
    'sigma',
    'gyatt',
    'among us',
    'sus',
    'hello',
    'hi',
    'hey',
    'nope',
    'no',
    'yes',
    'xxx',
    'abc',
    'aaa',
    'bob bob',
  ];
  // Text is normalized before checking: lowercase, accents removed, look-alike numbers and
  // symbols swapped for letters (n1gg@ -> nigga), everything but letters removed, and repeated
  // letters squashed (niiigga -> niga). So the lists below are written in that squashed form.
  // Patterns blocked anywhere inside a name or email (they don't occur in real names)
  var BAD_PATTERNS = [
    /nig(a|ah|uh|[aeiouy]r|r)/,
    /negro/,
    /fu?ck/,
    /fuk/,
    /fvck/,
    /bia?tch/,
    /cunt/,
    /retard/,
    /porn/,
    /whore/,
    /slut/,
    /pusy/,
    /penis/,
    /vagina/,
    /hitler/,
    /nazi/,
    /dildo/,
    /wank/,
    /fagot/,
    /wetback/,
    /beaner/,
    /trany/,
    /rapist/,
    /molest/,
    /pedo/,
    /kys/,
    /kilyourself/,
    /heil/,
    /kkk/,
  ];
  // Words only blocked when they stand on their own (so names like Shital, Analia or Hancock still work)
  var BAD_WORDS = [
    'shit',
    'shity',
    'shithead',
    'cock',
    'cum',
    'anal',
    'sex',
    'sexy',
    'bobies',
    'tits',
    'tity',
    'bals',
    'but',
    'buthole',
    'pop',
    'pe',
    'fart',
    'as',
    'ashole',
    'dumbas',
    'damn',
    'hel',
    'crap',
    'pis',
    'fag',
    'dick',
    'dickhead',
    'nuts',
    'kike',
    'spic',
    'chink',
    'gok',
    'dyke',
    'rape',
    'jiz',
    'jizm',
    'twat',
    'prick',
    'skank',
    'hoe',
  ];
  var LEET = {
    0: 'o',
    1: 'i',
    '!': 'i',
    '|': 'i',
    3: 'e',
    4: 'a',
    '@': 'a',
    5: 's',
    $: 's',
    6: 'g',
    9: 'g',
    7: 't',
    '+': 't',
    8: 'b',
    2: 'z',
  };

  function normalize(s) {
    return s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[01!|3@4$5679+82]/g, function (c) {
        return LEET[c] || c;
      })
      .replace(/[^a-z]/g, '')
      .replace(/([a-z])\1+/g, '$1');
  }
  var FAKE_DOMAINS = [
    'example.com',
    'example.org',
    'example.net',
    'test.com',
    'test.org',
    'fake.com',
    'email.test',
    'mailinator.com',
    'guerrillamail.com',
    'guerrillamail.net',
    'sharklasers.com',
    '10minutemail.com',
    'tempmail.com',
    'temp-mail.org',
    'tempmail.net',
    'yopmail.com',
    'trashmail.com',
    'getnada.com',
    'dispostable.com',
    'maildrop.cc',
    'throwawaymail.com',
    'fakeinbox.com',
    'mailnesia.com',
    'mintemail.com',
    'emailondeck.com',
    'mohmal.com',
    'burnermail.io',
    'spamgourmet.com',
    'tempinbox.com',
    'discard.email',
    'mailcatch.com',
    'mytemp.email',
    'tempr.email',
    'moakt.com',
    'inboxkitten.com',
  ];
  var FAKE_LOCALS = [
    'test',
    'testing',
    'asdf',
    'qwerty',
    'fake',
    'none',
    'nope',
    'no',
    'null',
    'abc',
    'abc123',
    'aaa',
    'xxx',
    'user',
    'email',
    'mail',
    'noreply',
    'no-reply',
    'admin',
    'nobody',
    'anon',
    'example',
    'sample',
    'demo',
    'spam',
    'junk',
    'idk',
    'lol',
    'deeznuts',
    'ligma',
    'joemama',
  ];
  var DOMAIN_TYPOS = {
    'gmial.com': 'gmail.com',
    'gamil.com': 'gmail.com',
    'gmai.com': 'gmail.com',
    'gmal.com': 'gmail.com',
    'gmaill.com': 'gmail.com',
    'gnail.com': 'gmail.com',
    'gmail.co': 'gmail.com',
    'gmail.con': 'gmail.com',
    'gmail.cm': 'gmail.com',
    'gmail.om': 'gmail.com',
    'hotmial.com': 'hotmail.com',
    'hotmai.com': 'hotmail.com',
    'hotmail.con': 'hotmail.com',
    'yahooo.com': 'yahoo.com',
    'yaho.com': 'yahoo.com',
    'yahoo.con': 'yahoo.com',
    'outlok.com': 'outlook.com',
    'outlook.con': 'outlook.com',
    'iclod.com': 'icloud.com',
    'icloud.con': 'icloud.com',
  };

  function simplify(s) {
    return s
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[^a-zÀ-ɏ]+/g, ' ')
      .trim();
  }

  function hasBadRoot(s) {
    var squashed = normalize(s);
    return BAD_PATTERNS.some(function (re) {
      return re.test(squashed);
    });
  }

  function hasBadWord(s) {
    if (hasBadRoot(s)) return true;
    return s.split(/[\s._+-]+/).some(function (w) {
      return BAD_WORDS.indexOf(normalize(w)) !== -1;
    });
  }

  // Common providers we know are real; anything else gets a quick "does this domain exist" check
  var KNOWN_DOMAINS = [
    'gmail.com',
    'icloud.com',
    'me.com',
    'mac.com',
    'yahoo.com',
    'outlook.com',
    'hotmail.com',
    'live.com',
    'msn.com',
    'aol.com',
    'proton.me',
    'protonmail.com',
  ];

  function domainCanReceiveMail(domain) {
    if (KNOWN_DOMAINS.indexOf(domain) !== -1) return Promise.resolve(true);
    var ask = function (type) {
      var ctrl = 'AbortController' in window ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctrl) ctrl.abort();
      }, 3000);
      return fetch(
        'https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(domain) + '&type=' + type,
        {
          headers: { Accept: 'application/dns-json' },
          signal: ctrl ? ctrl.signal : undefined,
        },
      )
        .then(function (response) {
          return response.json();
        })
        .finally(function () {
          clearTimeout(timer);
        });
    };
    return ask('MX')
      .then(function (mx) {
        if (mx.Status === 3) return false; // domain doesn't exist
        if (
          mx.Answer &&
          mx.Answer.some(function (a) {
            return a.type === 15;
          })
        )
          return true;
        return ask('A').then(function (a) {
          return !!(
            a.Answer &&
            a.Answer.some(function (x) {
              return x.type === 1;
            })
          );
        });
      })
      .catch(function () {
        return true;
      }); // if the lookup fails, don't block a real person
  }

  function checkName(name) {
    if (!name) return 'Please add your first name.';
    if (name.length < 2) return 'Please enter your full first name.';
    if (!/^[\p{L}][\p{L}\p{M} '’.-]*$/u.test(name))
      return 'Names can only use letters, spaces, hyphens and apostrophes.';
    if (name.split(/\s+/).length > 3) return 'Just your first name is fine.';
    var simple = simplify(name);
    var squashedJokes = JOKE_NAMES.map(normalize);
    if (JOKE_NAMES.indexOf(simple) !== -1 || squashedJokes.indexOf(normalize(name)) !== -1) {
      return 'Nice try. What’s your real name?';
    }
    if (hasBadWord(name)) return 'Let’s keep it clean. What’s your real name?';
    if (/(.)\1\1/i.test(name)) return 'That doesn’t look like a real name.';
    var latin = name.replace(/[^a-z]/gi, '');
    if (
      latin.length === name.replace(/[\s'’.-]/g, '').length &&
      latin.length > 3 &&
      !/[aeiouy]/i.test(latin)
    ) {
      return 'That doesn’t look like a real name.';
    }
    return '';
  }

  function checkEmail(email) {
    var e = email.toLowerCase();
    if (!e) return 'Please add your email.';
    if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) || /\.\./.test(e)) {
      return 'That email looks off. Check for typos?';
    }
    var parts = e.split('@'),
      local = parts[0],
      domain = parts[1];
    if (DOMAIN_TYPOS[domain]) return 'Did you mean ' + local + '@' + DOMAIN_TYPOS[domain] + '?';
    if (/\.(con|cmo|coom|comm|cpm)$/.test(domain))
      return 'Check the end of your email. Did you mean .com?';
    var isFakeDomain = FAKE_DOMAINS.some(function (d) {
      return domain === d || domain.slice(-(d.length + 1)) === '.' + d;
    });
    if (isFakeDomain || /^(test|fake|temp|trash|spam)/.test(domain))
      return 'Please use a real email you check, not a throwaway.';
    if (FAKE_LOCALS.indexOf(local.replace(/[0-9]+$/, '')) !== -1)
      return 'Please use your real email.';
    if (hasBadWord(local)) return 'Please use your real email.';
    if (hasBadRoot(domain.split('.')[0])) return 'Please use your real email.';
    if (/(.)\1{4,}/.test(local) || /[bcdfghjklmnpqrstvwxz]{7,}/.test(local))
      return 'That email doesn’t look real.';
    return '';
  }

  const form = document.getElementById('signup');
  const nameInput = document.getElementById('name');
  const emailInput = document.getElementById('email');
  const button = form.querySelector('button[type="submit"]');
  const error = document.getElementById('form-error');
  const receipt = document.getElementById('receipt');
  const emailKey = 'ffl_waitlist_email';
  const nameKey = 'ffl_waitlist_name';
  const claimLabel = button.textContent;

  function showReceipt(email, name) {
    document.getElementById('rc-email').textContent = email;
    document.getElementById('rc-name').textContent = name || '';
    document.getElementById('rc-name-row').hidden = !name;
    form.hidden = true;
    receipt.hidden = false;
  }

  function showError(message, field) {
    error.textContent = message;
    error.hidden = false;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  }

  // Earlier versions stored the email and name under these same keys.
  try {
    const email = localStorage.getItem(emailKey);
    if (email) showReceipt(email, localStorage.getItem(nameKey));
  } catch {
    // The signup works even when local storage is unavailable.
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled || form.hidden) return;

    error.hidden = true;
    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    const email = emailInput.value.trim();
    const nameError = checkName(name);
    const emailError = checkEmail(email);
    nameInput.removeAttribute('aria-invalid');
    emailInput.removeAttribute('aria-invalid');
    if (nameError && emailError) emailInput.setAttribute('aria-invalid', 'true');
    if (nameError || emailError) {
      showError(nameError || emailError, nameError ? nameInput : emailInput);
      return;
    }

    // Capture the submission before waiting on DNS so the receipt matches what was saved.
    const data = new FormData(form);
    data.set('name', name);
    data.set('email', email);
    button.disabled = true;
    button.textContent = 'Saving your spot...';
    form.setAttribute('aria-busy', 'true');

    try {
      const domain = email.split('@')[1].toLowerCase();
      if (!(await domainCanReceiveMail(domain))) {
        showError('That email domain doesn’t exist. Check for typos?', emailInput);
        return;
      }

      const response = await fetch(form.action, {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok || (await response.json()).ok !== true) {
        throw new Error('Formspree did not confirm the signup.');
      }

      try {
        localStorage.setItem(emailKey, email);
        localStorage.setItem(nameKey, name);
      } catch {
        // A successful submission can still display its receipt.
      }

      showReceipt(email, name);
      form.reset();
      receipt.focus({ preventScroll: true });
    } catch {
      showError('Something went wrong. Please try again in a minute.');
    } finally {
      button.disabled = false;
      button.textContent = claimLabel;
      form.removeAttribute('aria-busy');
    }
  });
})();
