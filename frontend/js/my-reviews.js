// My reviews: search by email (GET /reviews?search=), cancel with PATCH /reviews/:id/status
const form = document.querySelector('#search-form');
const msg = document.querySelector('#message');
const tableBox = document.querySelector('#table-box');
const tbody = document.querySelector('#reviews');
const emailInput = document.querySelector('#email');

async function loadMine() {
  const email = emailInput.value.trim();
  const list = await api('/reviews?search=' + encodeURIComponent(email));
  // keep only the reviews written with exactly this email
  const mine = list.filter(r => r.email.toLowerCase() === email.toLowerCase());
  tbody.innerHTML = '';
  if (!mine.length) {
    tableBox.classList.add('hidden');
    showMessage(msg, 'No reviews found for this email.', 'info');
    return;
  }
  hideMessage(msg);
  tableBox.classList.remove('hidden');
  mine.forEach(r => {
    const tr = el('tr');
    tr.appendChild(el('td', '', r.id));
    tr.appendChild(el('td', '', r.recipe_title));
    tr.appendChild(el('td', 'stars', stars(r.rating)));
    tr.appendChild(el('td', '', r.comment));
    const st = el('td');
    st.appendChild(el('span', 'badge ' + (r.status === 'visible' ? 'green' : 'gray'), r.status === 'visible' ? 'Visible' : 'Hidden'));
    tr.appendChild(st);
    const act = el('td');
    if (r.status === 'visible') {
      const btn = el('button', 'btn danger small', 'Cancel');
      btn.type = 'button';
      btn.addEventListener('click', () => cancelReview(r.id));
      act.appendChild(btn);
    }
    tr.appendChild(act);
    tbody.appendChild(tr);
  });
}

async function cancelReview(id) {
  if (!confirm('Cancel this review? It will be hidden from the recipe page.')) return;
  try {
    await api('/reviews/' + id + '/status', 'PATCH', { status: 'hidden' });
    await loadMine();
    showMessage(msg, 'Review #' + id + ' was cancelled.', 'success');
  } catch (err) {
    showMessage(msg, err.message, 'error');
  }
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  clearErrors(form);
  hideMessage(msg);
  const email = emailInput.value.trim();
  if (!email) { setFieldError(emailInput, 'Email is required'); return; }
  if (!EMAIL_RE.test(email)) { setFieldError(emailInput, 'Enter a valid email like name@example.com'); return; }
  try {
    await loadMine();
  } catch (err) {
    showMessage(msg, err.message, 'error');
  }
});
