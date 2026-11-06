const sets = document.querySelector('#sets');
const titles = { impeccable: 'Impeccable', hallmark: 'Hallmark' };
const directions = ['Complete ledger', 'Issue desk', 'Merchant groups', 'Month sections', 'Ledger with source'];
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};
sets.replaceChildren();
for (const [key, title] of Object.entries(titles)) {
  const section = element('section', 'set');
  section.id = key;
  const heading = element('div', 'set-heading');
  heading.append(element('h2', '', title), element('p', '', 'The same brief, brand, and sample records.'));
  section.append(heading);
  sets.append(section);
  try {
    const response = await fetch(`${key}/manifest.json`);
    if (!response.ok) throw new Error('Missing manifest');
    const result = await response.json();
    const concepts = Array.isArray(result) ? result : result.concepts;
    if (!Array.isArray(concepts) || concepts.length !== 5) throw new Error('Incomplete manifest');
    const grid = element('div', 'concept-grid');
    concepts.forEach((concept, index) => {
      const url = new URL(concept.path, location.href);
      if (url.origin !== location.origin || !url.pathname.startsWith(`/${key}/`)) throw new Error('Invalid concept path');
      const card = element('article', 'concept');
      const preview = element('a', 'preview-link');
      preview.href = url.href;
      preview.tabIndex = -1;
      preview.setAttribute('aria-hidden', 'true');
      const img = element('img');
      img.src = `previews/${key}-${index + 1}.png`;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => preview.remove());
      preview.append(img);
      const body = element('div', 'concept-body');
      body.append(element('p', 'concept-number', `${index + 1} / 5 · ${directions[index]}`));
      body.append(element('h3', '', concept.name));
      body.append(element('p', 'concept-description', concept.description));
      const link = element('a', 'open', `Open ${concept.name}`);
      link.href = url.href;
      const arrow = element('span', '', '↗');
      arrow.setAttribute('aria-hidden', 'true');
      link.append(arrow);
      body.append(link);
      card.append(preview, body);
      grid.append(card);
    });
    section.append(grid);
  } catch {
    section.append(element('p', 'load-error', `${title} concepts could not load. Check the local files, then reload this page.`));
  }
}
