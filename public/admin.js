document.addEventListener('submit', e => {
  const q = e.submitter?.dataset.confirm || e.target.dataset.confirm;
  if (q && !confirm(q)) e.preventDefault();
});
