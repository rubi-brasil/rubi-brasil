(() => {
  'use strict';

  const form = document.querySelector('#lead-form');
  const nameInput = document.querySelector('#nome');
  const phoneInput = document.querySelector('#whatsapp');
  const emailInput = document.querySelector('#email');
  const submitButton = form.querySelector('button[type="submit"]');
  const errorBox = document.querySelector('#form-error');
  const GENERIC_ERROR = 'Não foi possível concluir sua inscrição agora. Tente novamente em instantes.';

  const normalizePhone = value => {
    let digits = value.replace(/\D/g, '');
    if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2);
    return digits.slice(0, 11);
  };

  const formatPhone = value => {
    const digits = normalizePhone(value);
    if (!digits) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    const split = digits.length > 10 ? 7 : 6;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, split)}-${digits.slice(split)}`;
  };

  const showError = message => {
    errorBox.textContent = message;
    errorBox.hidden = !message;
  };

  phoneInput.addEventListener('input', () => {
    phoneInput.setCustomValidity('');
    phoneInput.value = formatPhone(phoneInput.value);
    showError('');
  });
  nameInput.addEventListener('input', () => {
    nameInput.setCustomValidity('');
    showError('');
  });
  emailInput.addEventListener('input', () => showError(''));

  let submitting = false;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;
    nameInput.setCustomValidity(nameInput.value.trim().split(/\s+/).filter(Boolean).length >= 2 ? '' : 'Informe seu nome completo.');
    phoneInput.setCustomValidity(normalizePhone(phoneInput.value).length >= 10 ? '' : 'Informe um WhatsApp válido com DDD.');
    if (!form.reportValidity()) return;

    submitting = true;
    submitButton.disabled = true;
    showError('');

    try {
      // A URL de entrada segue inteira (com todos os parâmetros de query); o
      // servidor valida e a repassa ao Studio Seller como landingUrl.
      const response = await fetch('/api/inscricao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: nameInput.value.trim(),
          email: emailInput.value.trim(),
          whatsapp: phoneInput.value,
          landingUrl: window.location.href,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        const fieldError = payload?.errors && Object.values(payload.errors)[0];
        showError(fieldError || payload?.error || GENERIC_ERROR);
        return;
      }
      window.location.assign('/obrigado');
      return;
    } catch {
      showError(GENERIC_ERROR);
    } finally {
      submitting = false;
      submitButton.disabled = false;
    }
  });

  // Mantém o FAQ exclusivo também em navegadores sem suporte a details[name].
  const questions = [...document.querySelectorAll('.faq details')];
  questions.forEach(question => question.addEventListener('toggle', () => {
    if (question.open) questions.forEach(other => {
      if (other !== question) other.open = false;
    });
  }));
})();
