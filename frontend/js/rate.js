// Rate this recipe: validation, then POST /reviews
const form = document.querySelector('#rate-form');
const msg = document.querySelector('#message');
const recipeSelect = document.querySelector('#recipe');

async function loadRecipeOptions() {
  try {
    const recipes = await api('/recipes');
    recipes.slice().sort((a, b) => a.title.localeCompare(b.title)).forEach(r => {
      const opt = el('option', '', r.title);
      opt.value = r.id;
      recipeSelect.appendChild(opt);
    });
    // the "Rate this recipe" button on the details page sends ?recipe=ID
    const preselected = new URLSearchParams(location.search).get('recipe');
    if (preselected) recipeSelect.value = preselected;
  } catch (err) {
    showMessage(msg, 'Could not load recipes: ' + err.message, 'error');
  }
}

function validate() {
  clearErrors(form);
  let ok = true;
  const name = form.querySelector('#name');
  const email = form.querySelector('#email');
  const rating = form.querySelector('#rating');
  const comment = form.querySelector('#comment');

  if (!name.value.trim()) { setFieldError(name, 'Name is required'); ok = false; }
  if (!email.value.trim()) { setFieldError(email, 'Email is required'); ok = false; }
  else if (!EMAIL_RE.test(email.value.trim())) { setFieldError(email, 'Enter a valid email like name@example.com'); ok = false; }
  if (!recipeSelect.value) { setFieldError(recipeSelect, 'Choose a recipe'); ok = false; }
  const r = Number(rating.value);
  if (!rating.value) { setFieldError(rating, 'Rating is required'); ok = false; }
  else if (!Number.isInteger(r) || r < 1 || r > 5) { setFieldError(rating, 'Rating must be between 1 and 5'); ok = false; }
  if (comment.value.trim().length < 10) { setFieldError(comment, 'Comment must be at least 10 characters'); ok = false; }
  return ok;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  hideMessage(msg);
  if (!validate()) {
    showMessage(msg, 'Please fix the errors below.', 'error');
    return;
  }
  try {
    const data = await api('/reviews', 'POST', {
      name: form.querySelector('#name').value.trim(),
      email: form.querySelector('#email').value.trim(),
      recipe_id: recipeSelect.value,
      rating: form.querySelector('#rating').value,
      comment: form.querySelector('#comment').value.trim()
    });
    showMessage(msg, 'Thank you! Your review was saved. Review number: ' + data.id, 'success');
    form.reset();
  } catch (err) {
    showMessage(msg, err.message, 'error');
  }
});

loadRecipeOptions();
