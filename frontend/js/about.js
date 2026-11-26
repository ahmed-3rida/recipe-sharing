// Contact form: validation, then POST /messages
const form = document.querySelector('#contact-form');
const msg = document.querySelector('#message');

form.addEventListener('submit', async e => {
  e.preventDefault();
  clearErrors(form);
  hideMessage(msg);
  const name = form.querySelector('#name');
  const email = form.querySelector('#email');
  const text = form.querySelector('#message-text');
  let ok = true;
  if (!name.value.trim()) { setFieldError(name, 'Name is required'); ok = false; }
  if (!email.value.trim()) { setFieldError(email, 'Email is required'); ok = false; }
  else if (!EMAIL_RE.test(email.value.trim())) { setFieldError(email, 'Enter a valid email like name@example.com'); ok = false; }
  if (text.value.trim().length < 10) { setFieldError(text, 'Message must be at least 10 characters'); ok = false; }
  if (!ok) {
    showMessage(msg, 'Please fix the errors below.', 'error');
    return;
  }
  try {
    await api('/messages', 'POST', { name: name.value.trim(), email: email.value.trim(), message: text.value.trim() });
    showMessage(msg, 'Thank you! Your message was sent.', 'success');
    form.reset();
  } catch (err) {
    showMessage(msg, err.message, 'error');
  }
});
