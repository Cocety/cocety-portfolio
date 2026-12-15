'use strict';

const catalog = window.COCETY_CATALOG;
const byId = new Map(catalog.map(product => [product.id, product]));
const categories = {
  all: 'All furniture',
  sofas: 'Sofas',
  'electric-sofas': 'Electric sofas',
  'sofa-beds': 'Sofa beds',
  'compression-sofas': 'Compression sofas',
  'compression-beds': 'Compression beds',
  beds: 'Beds',
  nightstands: 'Nightstands',
  mattresses: 'Mattresses'
};
const rooms = {
  living: ['sofas', 'electric-sofas', 'sofa-beds', 'compression-sofas'],
  bedroom: ['compression-beds', 'beds', 'nightstands', 'mattresses']
};
const featured = ['u-sb016', 'u-bb2504', 'u-fcs01', 'u-bst2502', 'u-sb015', 'u-sb005', 'u-fcb04', 'u-fcm01'];
const featuredRanks = new Map(featured.map((id, index) => [id, index]));
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const pageSize = 12;
const icons = {
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.6 8.8c0 4.1-8.6 9.4-8.6 9.4s-8.6-5.3-8.6-9.4a4.5 4.5 0 0 1 8.6-2 4.5 4.5 0 0 1 8.6 2Z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>'
};

const filters = document.querySelector('#filters');
const grid = document.querySelector('#products');
const search = document.querySelector('#search-field');
const sort = document.querySelector('#sort');
const detail = document.querySelector('#product-dialog');
const drawer = document.querySelector('#drawer');
const announcement = document.querySelector('#announcement');
const bagButton = document.querySelector('#open-bag');
const savedButton = document.querySelector('#open-saved');

let activeCategory = 'all';
let limit = pageSize;
let drawerMode = '';
let lastLocation = '';
let activeProduct;
let imageIndex = 0;

function readList(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

const saved = new Set(readList('cocety-favourites').filter(id => byId.has(id)));
const bag = readList('cocety-bag').filter(item => {
  const product = item && byId.get(item.id);
  return product && Number.isInteger(item.option) && item.option >= 0 &&
    item.option < Math.max(1, product.options.length) &&
    Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99;
});

function remember(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Shopping still works in memory when the browser blocks local storage.
  }
}

function announce(message) {
  announcement.textContent = message;
}

function productLink(product) {
  return '#product/' + product.id;
}

function closeButton(label) {
  return `<button type="button" class="icon-button dialog-close" data-action="close" aria-label="${label}">${icons.close}</button>`;
}

function showModal(dialog) {
  if (!dialog.open) dialog.showModal();
}

function setCategory(category) {
  activeCategory = category;
  limit = pageSize;
  renderCollection();
}

function productCard(product) {
  const link = productLink(product);
  const isSaved = saved.has(product.id);
  const aria = isSaved ? 'Remove from saved furniture' : 'Save furniture';
  return `<article class="product-card">
    <div class="card-media">
      <a class="card-photo" href="${link}" aria-label="View ${product.name}">
        <img class="${product.contain ? 'contain' : ''}" src="${product.images[0]}" alt="${product.name}" loading="lazy" width="520" height="437">
      </a>
      <button type="button" class="icon-button save" data-save="${product.id}" aria-pressed="${isSaved}" aria-label="${aria}: ${product.name}">${icons.heart}</button>
    </div>
    <div class="card-caption">
      <p class="card-category">${categories[product.category]}</p>
      <h3><a href="${link}">${product.name}</a></h3>
      <p class="card-info">${product.sku}</p>
    </div>
  </article>`;
}

function renderCollection() {
  const query = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matching = catalog.filter(product => {
    const groupMatches = activeCategory === 'all' || activeCategory === product.category ||
      rooms[activeCategory]?.includes(product.category);
    const searchText = `${product.name} ${product.sku} ${product.sku.replace(/-/g, '')} ${categories[product.category]}`.toLowerCase();
    return groupMatches && query.every(word => searchText.includes(word));
  });

  const comparators = {
    featured: (a, b) => (featuredRanks.get(a.id) ?? featured.length) - (featuredRanks.get(b.id) ?? featured.length),
    'name-asc': (a, b) => collator.compare(a.name, b.name),
    'name-desc': (a, b) => collator.compare(b.name, a.name),
    sku: (a, b) => collator.compare(a.sku, b.sku)
  };
  matching.sort(comparators[sort.value] || comparators.featured);
  for (const button of filters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.collection === activeCategory));
  }
  for (const link of document.querySelectorAll('.main-nav a')) {
    if (link.dataset.collection === activeCategory) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  const roomLabel = activeCategory === 'living' ? 'Living room · ' : 'Bedroom · ';
  document.querySelector('#result-count').textContent =
    `${rooms[activeCategory] ? roomLabel : ''}${matching.length} ${matching.length === 1 ? 'product' : 'products'}`;
  grid.innerHTML = matching.length
    ? matching.slice(0, limit).map(productCard).join('')
    : '<div class="empty"><h3>No matching furniture</h3><p>Try a different search or browse the full collection.</p><button class="button outline" type="button" data-action="reset">Clear filters</button></div>';
  document.querySelector('#more').hidden = matching.length <= limit;
}

function updateSaveButtons(product) {
  const isSaved = saved.has(product.id);
  const label = isSaved ? 'Remove from saved furniture' : 'Save furniture';
  for (const button of document.querySelectorAll(`button[data-save="${product.id}"]`)) {
    button.setAttribute('aria-pressed', String(isSaved));
    button.setAttribute('aria-label', `${label}: ${product.name}`);
  }
}

function toggleSaved(id) {
  const product = byId.get(id);
  if (!product) return;
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  remember('cocety-favourites', [...saved]);
  updateSaveButtons(product);
  if (drawerMode === 'saved' && drawer.open) {
    renderDrawer('saved');
    (drawer.querySelector('[data-action="remove-saved"]') || drawer.querySelector('.dialog-close')).focus();
  }
  announce(saved.has(id) ? `${product.name} saved.` : `${product.name} removed from saved furniture.`);
}

function selectedOption() {
  return Number(detail.querySelector('#product-option')?.value ?? 0);
}

function variantSpecs(product, optionIndex) {
  return [...product.specs, ...(product.options[optionIndex]?.specs || [])];
}

function showSpecs() {
  const specs = variantSpecs(activeProduct, selectedOption());
  const list = detail.querySelector('.specs');
  list.hidden = specs.length === 0;
  list.innerHTML = specs.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
}

function setDetailPhoto(index) {
  const photo = detail.querySelector('.detail-photo');
  imageIndex = index;
  photo.src = activeProduct.images[index];
  photo.alt = `${activeProduct.name}, catalog photo ${index + 1}`;
  for (const button of detail.querySelectorAll('.thumb')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.image) === index));
  }
}

function showProduct(product) {
  if (drawer.open) drawer.close();
  activeProduct = product;
  imageIndex = 0;
  const options = product.options.map((option, index) => `<option value="${index}">${option.label}</option>`).join('');
  const thumbs = product.images.map((image, index) => `<button type="button" class="thumb" data-image="${index}" aria-pressed="${index === 0}" aria-label="Show photo ${index + 1}"><img src="${image}" alt="" width="56" height="48" loading="lazy"></button>`).join('');
  detail.innerHTML = `${closeButton('Close product details')}
    <div class="detail-layout">
      <div class="detail-gallery">
        <img class="detail-photo" src="${product.images[0]}" alt="${product.name}" width="660" height="584">
        ${product.images.length > 1 ? `<div class="thumb-list" role="group" aria-label="Product photos">${thumbs}</div>` : ''}
      </div>
      <div class="detail-content">
        <p class="eyebrow">${categories[product.category]}</p>
        <h2 id="product-title">${product.name}</h2>
        <p class="detail-model">Model ${product.sku}</p>
        <p class="detail-pricing">Price on request</p>
        ${options ? `<label class="detail-option" for="product-option">${product.optionLabel || 'Size'}<select id="product-option">${options}</select></label>` : ''}
        <dl class="specs"></dl>
        ${product.note ? `<p class="detail-note">${product.note}</p>` : ''}
        <div class="detail-actions">
          <button type="button" class="button primary" data-action="add">Add to bag</button>
          <button type="button" class="icon-button detail-save" data-save="${product.id}">${icons.heart}</button>
        </div>
      </div>
    </div>`;
  showSpecs();
  updateSaveButtons(product);
  showModal(detail);
}

function syncRoute() {
  const id = location.hash.replace(/^#product\//, '');
  if (location.hash.startsWith('#product/') && byId.has(id)) showProduct(byId.get(id));
  else if (detail.open) detail.close();
}

function syncBag() {
  const count = bag.reduce((sum, item) => sum + item.quantity, 0);
  document.querySelector('#bag-count').textContent = count;
  bagButton.setAttribute('aria-label', `Shopping bag, ${count} ${count === 1 ? 'item' : 'items'}`);
  remember('cocety-bag', bag);
}

function addToBag() {
  const product = activeProduct;
  const option = selectedOption();
  const line = bag.find(item => item.id === product.id && item.option === option);
  if (line && line.quantity < 99) line.quantity += 1;
  if (!line) bag.push({ id: product.id, option, quantity: 1 });
  syncBag();
  announce(`${product.name} added to your bag.`);
  detail.close();
  renderDrawer('bag');
  showModal(drawer);
}

function itemMarkup(product, subtitle, actions, imageIndex = 0) {
  return `<article class="line-item">
    <a href="${productLink(product)}" tabindex="-1" aria-hidden="true"><img src="${product.images[imageIndex]}" alt="" width="84" height="78"></a>
    <div><h3><a href="${productLink(product)}">${product.name}</a></h3><p>${subtitle}</p>${actions}</div>
  </article>`;
}

function quoteText() {
  const lines = bag.flatMap(({ id, option, quantity }) => {
    const product = byId.get(id);
    const variant = product.options[option];
    return [
      `• ${product.name} (${product.sku})${variant ? ' · ' + variant.label : ''} · Quantity ${quantity}`,
      ...variantSpecs(product, option).map(([key, value]) => `  ${key}: ${value}`),
      ''
    ];
  });
  return ['Cocety Sofa & Living | Quote request', '', 'Please provide pricing, availability and delivery options for the following items.', '', ...lines].join('\n');
}

function renderDrawer(mode) {
  drawerMode = mode;
  const empty = message => `<div class="drawer-empty"><p>${message}</p><button class="button outline" type="button" data-action="close">Continue shopping</button></div>`;
  let title, body, footer = '';
  if (mode === 'saved') {
    title = 'Saved furniture';
    body = [...saved].map(id => {
      const product = byId.get(id);
      return itemMarkup(product, product.sku, `<button type="button" class="link-button" data-action="remove-saved" data-id="${id}">Remove</button>`);
    }).join('') || empty('Your saved furniture will appear here.');
  } else if (mode === 'quote') {
    title = 'Quote request';
    body = '<label class="quote-label" for="quote-text">Copy or download your request to share with Cocety.</label><textarea class="quote-preview" id="quote-text" readonly></textarea><p class="quote-notice" id="quote-status" role="status"></p>';
    footer = '<div class="quote-controls"><button type="button" class="button primary" data-action="copy">Copy request</button><button type="button" class="button outline" data-action="download">Download request</button><button type="button" class="link-button" data-action="back">Back to bag</button></div>';
  } else {
    title = 'Shopping bag';
    body = bag.map((item, index) => {
      const product = byId.get(item.id);
      const option = product.options[item.option];
      const subtitle = product.sku + (option ? ` · ${option.label}` : '');
      const controls = `<div class="item-actions">
        <div class="quantity" aria-label="Quantity">
          <button type="button" data-action="decrease" data-index="${index}" aria-label="Decrease quantity of ${product.name}" ${item.quantity === 1 ? 'disabled' : ''}>−</button>
          <span>${item.quantity}</span>
          <button type="button" data-action="increase" data-index="${index}" aria-label="Increase quantity of ${product.name}" ${item.quantity === 99 ? 'disabled' : ''}>+</button>
        </div>
        <button type="button" class="link-button" data-action="remove" data-index="${index}">Remove</button>
      </div>`;
      return itemMarkup(product, subtitle, controls, option?.image ?? 0);
    }).join('') || empty('Your bag is empty.');
    if (bag.length) footer = '<p>Pricing and availability are confirmed by quote.</p><button type="button" class="button primary" data-action="quote">Prepare quote request</button>';
  }

  drawer.innerHTML = `<div class="drawer-shell">
    ${closeButton('Close ' + title.toLowerCase())}
    <header class="drawer-header"><h2 id="drawer-title">${title}</h2></header>
    <div class="drawer-body">${body}</div>
    ${footer ? `<footer class="drawer-footer">${footer}</footer>` : ''}
  </div>`;
  if (mode === 'quote') drawer.querySelector('#quote-text').value = quoteText();
}

function openDrawer(mode) {
  renderDrawer(mode);
  showModal(drawer);
}

function changeQuantity(action, index) {
  const item = bag[index];
  if (!item) return;
  if (action === 'remove') bag.splice(index, 1);
  if (action === 'increase') item.quantity = Math.min(99, item.quantity + 1);
  if (action === 'decrease') item.quantity = Math.max(1, item.quantity - 1);
  syncBag();
  renderDrawer('bag');
  const focus = drawer.querySelector(`[data-action="${action}"][data-index="${index}"]:not(:disabled)`) ||
    drawer.querySelector(`[data-action="increase"][data-index="${index}"]:not(:disabled)`) ||
    drawer.querySelector('.dialog-close');
  focus.focus();
}

async function copyQuote() {
  const field = drawer.querySelector('#quote-text');
  const status = drawer.querySelector('#quote-status');
  try {
    await navigator.clipboard.writeText(field.value);
    status.textContent = 'Quote request copied.';
  } catch {
    field.focus();
    field.select();
    status.textContent = 'Quote request selected. Use your device’s copy command.';
  }
}

function downloadQuote() {
  const url = URL.createObjectURL(new Blob([quoteText()], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Cocety-quote-request.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  drawer.querySelector('#quote-status').textContent = 'Quote request downloaded.';
}

filters.innerHTML = Object.entries(categories).map(([id, name]) =>
  `<button type="button" class="filter" data-collection="${id}" aria-pressed="false">${name}</button>`).join('');

search.addEventListener('input', () => {
  limit = pageSize;
  renderCollection();
});
sort.addEventListener('change', () => {
  limit = pageSize;
  renderCollection();
});
document.querySelector('#catalog-search').addEventListener('submit', event => event.preventDefault());
document.querySelector('#open-search').addEventListener('click', () => {
  document.querySelector('#collection').scrollIntoView();
  search.focus({ preventScroll: true });
});
document.querySelector('#show-more').addEventListener('click', () => {
  const previousLimit = limit;
  limit += pageSize;
  renderCollection();
  grid.children[previousLimit]?.querySelector('a').focus({ preventScroll: true });
});
savedButton.addEventListener('click', () => openDrawer('saved'));
bagButton.addEventListener('click', () => openDrawer('bag'));
document.querySelector('#footer-bag').addEventListener('click', () => openDrawer('bag'));

document.addEventListener('click', event => {
  const control = event.target.closest('a, button');
  if (!control) return;
  if (control.dataset.collection) {
    if (control.matches('a')) search.value = '';
    setCategory(control.dataset.collection);
  }
  if (control.dataset.save) toggleSaved(control.dataset.save);
  if (control.dataset.action === 'reset') {
    search.value = '';
    setCategory('all');
    search.focus();
  }
  const target = control.getAttribute('href');
  if (target?.startsWith('#product/') && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
    event.preventDefault();
    if (!location.hash.startsWith('#product/')) lastLocation = location.hash;
    if (location.hash !== target) history.pushState(null, '', target);
    syncRoute();
  }
});

detail.addEventListener('change', event => {
  if (event.target.id !== 'product-option') return;
  showSpecs();
  const variantImage = activeProduct.options[selectedOption()]?.image;
  if (variantImage !== undefined && imageIndex !== variantImage) setDetailPhoto(variantImage);
});
detail.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button?.dataset.image !== undefined) setDetailPhoto(Number(button.dataset.image));
  if (button?.dataset.action === 'close' || event.target === detail) detail.close();
  if (button?.dataset.action === 'add') addToBag();
});
detail.addEventListener('close', () => {
  if (location.hash.startsWith('#product/') && !detail.open) {
    history.replaceState(null, '', lastLocation || location.pathname + location.search);
  }
});

drawer.addEventListener('click', event => {
  const button = event.target.closest('button');
  const action = button?.dataset.action;
  if (event.target === drawer || action === 'close') drawer.close();
  if (action === 'remove-saved') toggleSaved(button.dataset.id);
  if (['increase', 'decrease', 'remove'].includes(action)) changeQuantity(action, Number(button.dataset.index));
  if (action === 'quote' || action === 'back') {
    renderDrawer(action === 'quote' ? 'quote' : 'bag');
    drawer.querySelector('.drawer-footer .primary')?.focus();
  }
  if (action === 'copy') copyQuote();
  if (action === 'download') downloadQuote();
});

window.addEventListener('hashchange', syncRoute);
window.addEventListener('popstate', syncRoute);
renderCollection();
syncBag();
syncRoute();
