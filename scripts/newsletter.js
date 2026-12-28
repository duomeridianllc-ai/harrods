window.localeReady.then(({t, lang}) => {
  const form = document.getElementById('footer-signup-form');
  const email = document.getElementById('footer-email');
  const feedback = document.getElementById('footer-email-feedback');
  const submit = form.querySelector('button');
  submit.setAttribute('aria-label', t('subscribe'));
  email.addEventListener('input', () => {
    email.removeAttribute('aria-invalid');
    feedback.textContent = '';
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!email.validity.valid) {
      email.setAttribute('aria-invalid', 'true');
      feedback.textContent = email.validity.valueMissing ? t('emailEmpty','Enter your email address.') : t('invalid','Enter a valid email address.');
      email.focus();
      return;
    }
    email.readOnly = submit.disabled = true;
    feedback.textContent = '…';
    try {
      const response = await fetch('/api/newsletter', {
        method:'POST', headers:{'Content-Type':'application/json'},
        credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
        signal:AbortSignal.timeout(15000),
        body:JSON.stringify({email:email.value.trim(), language:lang, consent:true, website:form.elements.website.value})
      });
      if (response.status === 422) {
        email.setAttribute('aria-invalid','true');
        feedback.textContent = t('invalid','Enter a valid email address.');
        email.focus();
      } else if (response.status === 204) {
        form.reset();
        feedback.textContent = t('subscribed');
      } else feedback.textContent = t('signupFailed');
    } catch {
      feedback.textContent = t('signupFailed');
    } finally {
      email.readOnly = submit.disabled = false;
    }
  });
  feedback.textContent = '';
  submit.disabled = email.disabled = false;
});
