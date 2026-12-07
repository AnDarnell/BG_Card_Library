(() => {
  const CARD_DATA_URL = './season-15.json';
  const COMP_DATA_URL = './comps.json';
  const BG_CARD_URL = (id) => `https://static.firestoneapp.com/cards/bgs/enUS/512/${encodeURIComponent(id)}.png`;
  const WIKI_CARD_URL = (id) => `https://hearthstone.wiki.gg/wiki/Special:FilePath/${encodeURIComponent(id)}_Battlegrounds.png`;
  const ART_URL = (id) => `https://art.hearthstonejson.com/v1/256x/${encodeURIComponent(id)}.jpg`;
  const ART_WEBP_URL = (id) => `https://art.hearthstonejson.com/v1/256x/${encodeURIComponent(id)}.webp`;
  const $ = (selector) => document.querySelector(selector);
  const els = {
    grid: $('#card-grid'), search: $('#search-input'), typeFilters: $('#type-filters'), modeFilters: $('#mode-filters'), tribeFilters: $('#tribe-filters'), tier: $('#tier-filter'), tierLabel: $('#tier-label'), keyword: $('#keyword-filter'), timewarp: $('#timewarp-filter'),
    sort: $('#sort-select'), filterCount: $('#filter-count'), activeFilters: $('#active-filters'), results: $('#results-label'),
    apiStatus: $('#api-status'), total: $('#total-count'), empty: $('#empty-state'), error: $('#load-error'),
    modal: $('#card-modal'), detailImage: $('#detail-image'), detailKicker: $('#detail-kicker'), detailTitle: $('#detail-title'), detailStats: $('#detail-stats'), detailText: $('#detail-text'),
    referencePopover: $('#reference-popover'), referenceImage: $('#reference-image'), referenceTitle: $('#reference-title'), referenceKicker: $('#reference-kicker'), referenceText: $('#reference-text'),
  };
  const compEls = {
    status: $('#comp-status'), loadError: $('#comp-load-error'), loadErrorText: $('#comp-load-error-text'), retry: $('#comp-retry-button'),
    workspace: $('#comp-workspace'), list: $('#comp-list'), editor: $('#comp-editor'), empty: $('#comp-empty'),
    tierList: $('#comp-tier-list'), tribeFilter: $('#comp-tribe-filter'),
    newButton: $('#comp-new-button'), duplicateButton: $('#comp-duplicate-button'), deleteButton: $('#comp-delete-button'),
    importButton: $('#comp-import-button'), importFile: $('#comp-import-file'), exportButton: $('#comp-export-button'),
    name: $('#comp-name'), description: $('#comp-description'), descriptionSuggestions: $('#comp-description-suggestions'), descriptionPreview: $('#comp-description-preview'),
    tribe: $('#comp-tribe'), tier: $('#comp-tier'), complementaryTribes: $('#comp-complementary-tribes'), coverCard: $('#comp-cover-card'),
    newCardRole: $('#comp-card-role'), cardCount: $('#comp-card-count'),
    cardList: $('#comp-card-list'), noCards: $('#comp-no-cards'), cardSearch: $('#comp-card-search'), cardResults: $('#comp-card-results'),
  };
  const state = { cards: [], comps: [], compsLoaded: false, compsDirty: false, selectedCompId: null, compSearch: '', compTribeFilter: 'all', type: 'MINION', mode: 'SOLO', tribe: 'all', tier: 'all', keyword: 'all', search: '', sort: 'tier', includeTimewarp: false };
  let draggedCompId = null;
  let descriptionSuggestionMatches = [];
  let activeDescriptionSuggestion = -1;
  const tribeNames = { ABERRATION: 'Aberrations', BEAST: 'Beast', DEMON: 'Demon', DRAGON: 'Dragon', ELEMENTAL: 'Elemental', MECHANICAL: 'Mech', MECH: 'Mech', MURLOC: 'Murloc', NAGA: 'Naga*', PIRATE: 'Pirate', QUILBOAR: 'Quilboar', UNDEAD: 'Undead', NEUTRAL: 'Neutral', ALL: 'All', PET: 'Pet' };
  const compRoleNames = { core: 'Core', addon: 'Addon', timewarp: 'Timewarps' };
  const compRoleOrder = Object.keys(compRoleNames);
  const compTribeNames = { aberration: 'Aberration', beast: 'Beast', demon: 'Demon', dragon: 'Dragon', elemental: 'Elemental', mech: 'Mech', murloc: 'Murloc', naga: 'Naga', pirate: 'Pirate', quilboar: 'Quilboar', undead: 'Undead', other: 'Other' };
  const compTribeOrder = Object.keys(compTribeNames);
  const compTierOrder = ['S', 'A', 'B', 'C', ''];
  const mechanicNames = { ACTIVATE: 'Activate', AURA: 'Aura', AVENGE: 'Avenge', BATTLECRY: 'Battlecry', CHOOSE_ONE: 'Choose One', DEATHRATTLE: 'Deathrattle', DISCOVER: 'Discover', DIVINE_SHIELD: 'Divine Shield', END_OF_TURN: 'End of Turn', LIFESTEAL: 'Lifesteal', MAGNETIC: 'Magnetic', MISSION: 'Mission', PASS: 'Pass', RALLY: 'Rally', REBORN: 'Reborn', REFRESH: 'Refresh', RESILIENT: 'Resilient', SPELLCRAFT: 'Spellcraft', START_OF_COMBAT: 'Start of Combat', START_OF_TURN: 'Start of Turn', STEALTH: 'Stealth', TAUNT: 'Taunt', VENOMOUS: 'Venomous', WINDFURY: 'Windfury' };
  const nonCardReferenceNames = new Set(['AVENGE', 'TRIPLE REWARD', 'REFRESH THE TAVERN']);
  const keywordCache = new WeakMap();

  function cleanText(value = '') { return String(value).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/\[x\]/gi, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim(); }
  function races(card) { return [...new Set([...(card.races || []), card.race].filter(Boolean).map((race) => race.toUpperCase()))]; }
  function filterTribes(card) { const tribes = races(card); if (tribes.includes('ALL')) return ['ALL']; return tribes.length ? tribes : card.type === 'MINION' ? ['NEUTRAL'] : []; }
  function cardKeywords(card) {
    if (keywordCache.has(card)) return keywordCache.get(card);
    const found = new Set((card.mechanics || []).map((keyword) => {
      const normalized = String(keyword).toUpperCase().replace(/[ -]+/g, '_');
      return normalized === 'POISONOUS' ? 'VENOMOUS' : normalized;
    }));
    const text = cleanText(card.text);
    Object.entries(mechanicNames).forEach(([key, label]) => {
      const phrase = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      if (new RegExp(`(^|[^\\p{L}\\p{N}])${phrase}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(text)) found.add(key);
    });
    const keywords = [...found].filter((keyword) => Object.hasOwn(mechanicNames, keyword));
    keywordCache.set(card, keywords);
    return keywords;
  }
  function libraryCards() { return state.cards.filter((card) => !card.isReferenceOnly); }
  function cardById(id) { return state.cards.find((card) => String(card.dbfId) === String(id)); }
  function cardImageUrl(card) { return card.imageUrl || BG_CARD_URL(card.id); }
  function cardImageSource(card) { return card.imageUrl ? (card.imageUrl.includes('/patch-notes/') ? 'patch' : 'hsbg') : 'firestone'; }
  function openCardDetails(id) {
    const card = cardById(id);
    if (!card) return;
    els.detailImage.dataset.cardArt = card.id;
    els.detailImage.dataset.imageSource = cardImageSource(card);
    els.detailImage.src = cardImageUrl(card);
    els.detailImage.alt = card.name;
    const tierLabel = card.isTimewarp ? card.timewarpTier?.toUpperCase() : card.techLevel ? `TIER ${card.techLevel}` : '';
    els.detailKicker.textContent = [card.type === 'MINION' ? 'MINION' : 'TAVERN SPELL', card.isTimewarp ? 'TIMEWARP' : '', tierLabel].filter(Boolean).join(' · ');
    els.detailTitle.textContent = card.name;
    const tribe = filterTribes(card).map((race) => tribeNames[race] || race).join(' · ');
    const stats = card.type === 'MINION' ? `<span>${card.attack ?? 0} ATK</span><span>${card.health ?? 0} HP</span>` : '';
    els.detailStats.innerHTML = `${tribe ? `<span>${escapeHtml(tribe)}</span>` : ''}${stats}`;
    els.detailText.innerHTML = linkedCardText(card) || (card.type === 'SPELL' ? 'Tavern spell' : '');
    els.modal.hidden = false;
    document.body.classList.add('modal-open');
    els.modal.querySelector('.detail-close').focus();
  }
  function closeCardDetails() { els.modal.hidden = true; els.referencePopover.hidden = true; document.body.classList.remove('modal-open'); }
  function cardNameVariants(name) {
    const variants = [name];
    const match = name.match(/^(.*\s)?(\S+)$/);
    if (!match) return variants;
    const [, prefix = '', lastWord] = match;
    const plural = /[^aeiou]y$/i.test(lastWord)
      ? `${lastWord.slice(0, -1)}ies`
      : /(s|x|z|ch|sh)$/i.test(lastWord)
        ? `${lastWord}es`
        : `${lastWord}s`;
    variants.push(`${prefix}${plural}`);
    return variants;
  }
  function findCardReferences(card) {
    const text = cleanText(card.text);
    const candidates = state.cards.filter((candidate) => String(candidate.dbfId) !== String(card.dbfId) && !nonCardReferenceNames.has(candidate.name.toUpperCase())).sort((a, b) => b.name.length - a.name.length);
    const byVariant = new Map();
    candidates.forEach((candidate) => cardNameVariants(candidate.name).forEach((variant) => byVariant.set(variant.toLocaleLowerCase('en'), candidate)));
    candidates.forEach((candidate) => (candidate.referenceAliases || []).forEach((alias) => {
      cardNameVariants(alias).forEach((variant) => {
        const key = variant.toLocaleLowerCase('en');
        if (!byVariant.has(key)) byVariant.set(key, candidate);
      });
    }));
    const names = [...byVariant.keys()].sort((a, b) => b.length - a.length).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!names.length) return [];
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${names.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    return [...text.matchAll(pattern)].map((match) => ({ name: match[0], index: match.index, card: byVariant.get(match[0].toLocaleLowerCase('en')) }));
  }
  function linkedCardText(card) {
    const text = cleanText(card.text);
    const references = findCardReferences(card);
    if (!references.length) return escapeHtml(text);
    let markup = '';
    let cursor = 0;
    references.forEach(({ name, index, card: reference }) => {
      markup += escapeHtml(text.slice(cursor, index));
      markup += `<button type="button" class="card-reference" aria-describedby="reference-popover" data-reference-id="${reference.dbfId}">${escapeHtml(name)}</button>`;
      cursor = index + name.length;
    });
    return markup + escapeHtml(text.slice(cursor));
  }
  function linkedCompDescription(description) {
    const text = String(description || '');
    const matches = [...text.matchAll(/\[([^\]\r\n]+)\]/g)];
    if (!matches.length) return escapeHtml(text);
    let markup = '';
    let cursor = 0;
    matches.forEach((match) => {
      const target = match[1].trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
      const card = state.cards.find((candidate) => candidate.name.toLocaleLowerCase('en') === target)
        || state.cards.find((candidate) => (candidate.referenceAliases || []).some((alias) => String(alias).replace(/\s+/g, ' ').toLocaleLowerCase('en') === target));
      markup += escapeHtml(text.slice(cursor, match.index));
      markup += card
        ? `<button type="button" class="card-reference" aria-describedby="reference-popover" data-reference-id="${card.dbfId}">${escapeHtml(match[1])}</button>`
        : escapeHtml(match[0]);
      cursor = match.index + match[0].length;
    });
    return markup + escapeHtml(text.slice(cursor));
  }
  function findReferencedCards(card) { return [...new Map(findCardReferences(card).map(({ card: reference }) => [String(reference.dbfId), reference])).values()]; }
  let referenceHideTimer = null;
  let hoveredGalleryCard = null;
  function showReference(id, anchor) {
    const card = cardById(id);
    if (!card) return;
    clearTimeout(referenceHideTimer);
    els.referenceImage.dataset.cardArt = card.id;
    els.referenceImage.dataset.imageSource = cardImageSource(card);
    els.referenceImage.src = cardImageUrl(card);
    els.referenceImage.alt = card.name;
    els.referenceTitle.textContent = card.name;
    const tier = card.isTimewarp ? card.timewarpTier : card.techLevel ? `Tier ${card.techLevel}` : '';
    els.referenceKicker.textContent = [card.type === 'MINION' ? 'MINION' : 'TAVERN SPELL', tier].filter(Boolean).join(' · ');
    els.referenceText.textContent = cleanText(card.text) || 'No additional card text.';
    els.referencePopover.hidden = false;
    const anchorRect = anchor.getBoundingClientRect();
    const popoverRect = els.referencePopover.getBoundingClientRect();
    const gap = 12;
    let left = anchorRect.right + gap;
    if (left + popoverRect.width > window.innerWidth - 12) left = anchorRect.left - popoverRect.width - gap;
    left = Math.max(12, Math.min(left, window.innerWidth - popoverRect.width - 12));
    const top = Math.max(12, Math.min(anchorRect.top, window.innerHeight - popoverRect.height - 12));
    els.referencePopover.style.left = `${left}px`;
    els.referencePopover.style.top = `${top}px`;
  }
  function scheduleHideReference() { clearTimeout(referenceHideTimer); referenceHideTimer = setTimeout(() => { els.referencePopover.hidden = true; }, 140); }
  function imageFallback(image) {
    const id = image.dataset.cardArt;
    const source = image.dataset.imageSource;
    if (source === 'patch' || source === 'hsbg') { image.dataset.imageSource = 'firestone'; image.src = BG_CARD_URL(id); return; }
    if (source === 'firestone') { image.dataset.imageSource = 'wiki'; image.src = WIKI_CARD_URL(id); return; }
    if (source === 'wiki') { image.dataset.imageSource = 'hearthstonejson'; image.classList.add('image-fallback'); image.src = ART_URL(id); return; }
    if (source === 'hearthstonejson') { image.dataset.imageSource = 'hearthstonejson-webp'; image.src = ART_WEBP_URL(id); return; }
    image.onerror = null;
    image.removeAttribute('src');
    image.classList.add('image-missing');
  }
  function imageLoaded(image) {
    if (['patch', 'hsbg', 'firestone', 'wiki'].includes(image.dataset.imageSource)) image.closest('.minion-card')?.classList.add('full-render');
  }
  window.imageFallback = imageFallback;
  window.imageLoaded = imageLoaded;

  async function fetchCards() {
    els.error.hidden = true; els.empty.hidden = true; els.apiStatus.classList.remove('error'); els.apiStatus.innerHTML = '<i></i> CONNECTING'; els.results.textContent = 'Loading card data';
    els.grid.innerHTML = '<div class="loading-note">Loading Battlegrounds cards…</div>';
    try {
      const response = await fetch(CARD_DATA_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      const data = payload.cards;
      if (!Array.isArray(data)) throw new Error('Unexpected card data');
      state.cards = data.filter((card) => card && card.dbfId && card.name && ['MINION', 'SPELL'].includes(card.type));
      if (!state.cards.length) throw new Error('No Battlegrounds cards found');
      populateTribes();
      populateKeywords();
      els.apiStatus.innerHTML = '<i></i> S15 · PATCH 37.2';
      els.total.textContent = `${libraryCards().length.toLocaleString('en-US')} cards`;
      render();
      await loadComps();
    } catch (error) {
      console.error('Unable to load Season 15 cards:', error);
      els.grid.innerHTML = ''; els.error.hidden = false; els.apiStatus.classList.add('error');
      els.apiStatus.innerHTML = '<i></i> OFFLINE'; els.results.textContent = 'Could not load card data';
      state.compsLoaded = false;
      compEls.loadErrorText.textContent = 'Comps cannot be loaded until the card library data is available.';
      compEls.loadError.hidden = false;
      renderComps();
      setCompStatus('Card data required to load comps.', true);
    }
  }

  function validateCompsPayload(payload) {
    if (!payload || ![1, 2, 3, 4, 5, 6, 7, 8].includes(payload.version) || !Array.isArray(payload.comps)) {
      throw new Error('Expected a version 1 through 8 comps file with a comps array.');
    }
    const compIds = new Set();
    const comps = payload.comps.map((comp, index) => {
      if (!comp || typeof comp !== 'object' || Array.isArray(comp)) {
        throw new Error(`Comp ${index + 1} must be an object.`);
      }
      const id = typeof comp.id === 'string' ? comp.id.trim() : '';
      const name = typeof comp.name === 'string' ? comp.name.trim() : '';
      if (!id || !name) throw new Error(`Comp ${index + 1} needs a non-empty id and name.`);
      if (compIds.has(id)) throw new Error(`Duplicate comp id: ${id}.`);
      compIds.add(id);
      if (comp.description !== undefined && typeof comp.description !== 'string') {
        throw new Error(`The description for "${name}" must be text.`);
      }
      if (comp.sortOrder !== undefined && (!Number.isInteger(comp.sortOrder) || comp.sortOrder < 0)) {
        throw new Error(`The sort order for "${name}" must be a non-negative integer.`);
      }
      if (!Array.isArray(comp.cards)) throw new Error(`The cards for "${name}" must be an array.`);
      const cards = comp.cards.map((entry, cardIndex) => {
        const dbfId = payload.version === 1 ? entry : entry?.dbfId;
        const oldEnabler = payload.version === 2 && entry?.role === 'enabler';
        const role = payload.version === 1 || oldEnabler ? 'core' : entry?.role;
        const enabler = payload.version === 1 ? false : payload.version === 2 ? oldEnabler : entry?.enabler;
        if (!Number.isInteger(dbfId) || dbfId <= 0) {
          throw new Error(`Card ${cardIndex + 1} in "${name}" must have a positive integer dbfId.`);
        }
        if (!Object.hasOwn(compRoleNames, role) || (role === 'timewarp' && payload.version < 7)) {
          if (!oldEnabler) throw new Error(`Card ${cardIndex + 1} in "${name}" has an invalid role.`);
        }
        if (typeof enabler !== 'boolean') {
          throw new Error(`Card ${cardIndex + 1} in "${name}" must have an Enabler checkbox value.`);
        }
        return { dbfId, role, enabler };
      });
      cards.sort((a, b) => compRoleOrder.indexOf(a.role) - compRoleOrder.indexOf(b.role));
      const tribe = payload.version < 4 ? 'other' : comp.tribe;
      const importedTier = payload.version < 4 ? '' : comp.tier;
      const tier = payload.version === 4 && ['D', 'E', 'F'].includes(importedTier) ? '' : importedTier;
      const coverCardDbfId = comp.coverCardDbfId ?? null;
      if (coverCardDbfId !== null && (!Number.isInteger(coverCardDbfId) || coverCardDbfId <= 0 || !cards.some(({ dbfId }) => dbfId === coverCardDbfId))) {
        throw new Error(`The cover card for "${name}" must be one of its listed cards.`);
      }
      if (!Object.hasOwn(compTribeNames, tribe)) {
        throw new Error(`The tribe for "${name}" is invalid.`);
      }
      if (!compTierOrder.includes(tier)) {
        throw new Error(`The tier for "${name}" must be S, A, B, C, or unranked.`);
      }
      const importedComplementaryTribes = payload.version >= 8 && Array.isArray(comp.complementaryTribes)
        ? comp.complementaryTribes
        : [];
      if (importedComplementaryTribes.some((value) => typeof value !== 'string' || !Object.hasOwn(compTribeNames, value))) {
        throw new Error(`The complementary tribes for "${name}" are invalid.`);
      }
      const complementaryTribes = [...new Set(importedComplementaryTribes)].filter((value) => value !== tribe);
      return { id, name, description: comp.description || '', tribe, tier, sortOrder: comp.sortOrder ?? null, coverCardDbfId, complementaryTribes, cards };
    });
    return normalizeCompSortOrders(comps);
  }

  function compareCompSortOrder(a, b) {
    return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  }

  function normalizeCompSortOrders(comps) {
    compTierOrder.forEach((tier) => {
      const tierComps = comps.filter((comp) => comp.tier === tier);
      tierComps.sort((a, b) => {
        const aHasOrder = Number.isInteger(a.sortOrder);
        const bHasOrder = Number.isInteger(b.sortOrder);
        if (aHasOrder && bHasOrder) return compareCompSortOrder(a, b);
        if (aHasOrder) return -1;
        if (bHasOrder) return 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      });
      tierComps.forEach((comp, index) => { comp.sortOrder = index; });
    });
    return comps;
  }

  function nextCompSortOrder(tier, excludedComp = null) {
    return state.comps
      .filter((comp) => comp !== excludedComp && comp.tier === tier)
      .reduce((maxOrder, comp) => Math.max(maxOrder, comp.sortOrder), -1) + 1;
  }

  function selectedComp() {
    return state.comps.find((comp) => comp.id === state.selectedCompId) || null;
  }

  function setCompStatus(message, isError = false) {
    compEls.status.textContent = message;
    compEls.status.classList.toggle('error', isError);
  }

  function markCompsDirty(message = 'Changes are not exported yet.') {
    state.compsDirty = true;
    compEls.exportButton.disabled = false;
    setCompStatus(message);
  }

  async function loadComps() {
    compEls.loadError.hidden = true;
    compEls.workspace.hidden = true;
    compEls.newButton.disabled = true;
    compEls.importButton.disabled = true;
    compEls.exportButton.disabled = true;
    compEls.duplicateButton.disabled = true;
    compEls.deleteButton.disabled = true;
    setCompStatus('Loading comps…');
    try {
      if (!state.cards.length) throw new Error('Card library data is unavailable.');
      const response = await fetch(COMP_DATA_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const comps = validateCompsPayload(await response.json());
      populateCompTribeOptions();
      state.comps = comps;
      state.compsLoaded = true;
      state.compsDirty = false;
      state.selectedCompId = comps[0]?.id || null;
      state.compSearch = '';
      compEls.newButton.disabled = false;
      compEls.importButton.disabled = false;
      compEls.exportButton.disabled = false;
      compEls.workspace.hidden = false;
      renderComps();
      const missingCards = comps.reduce((count, comp) => count + comp.cards.filter(({ dbfId }) => !cardById(dbfId)).length, 0);
      const missingNote = missingCards ? ` ${missingCards} card reference${missingCards === 1 ? ' is' : 's are'} unavailable and can be removed.` : '';
      setCompStatus(comps.length ? `Loaded ${comps.length} comp${comps.length === 1 ? '' : 's'}.${missingNote}` : 'No comps yet. Create one to get started.');
    } catch (error) {
      console.error('Unable to load comps:', error);
      state.compsLoaded = false;
      compEls.loadErrorText.textContent = `Comps could not be loaded: ${error.message}`;
      compEls.loadError.hidden = false;
      renderComps();
      setCompStatus('Comps unavailable.', true);
    }
  }

  function renderCompList() {
    compEls.list.innerHTML = state.comps.length
      ? state.comps.map((comp) => `<button class="comp-list-item${comp.id === state.selectedCompId ? ' selected' : ''}" type="button" data-comp-id="${escapeHtml(comp.id)}" aria-pressed="${comp.id === state.selectedCompId}"><span>${escapeHtml(comp.name)}</span><small>${comp.cards.length} ${comp.cards.length === 1 ? 'card' : 'cards'}</small></button>`).join('')
      : '<p class="comp-list-empty">No comps yet.</p>';
  }

  function populateCompTribeOptions() {
    const options = compTribeOrder.map((tribe) => `<option value="${tribe}">${compTribeNames[tribe]}</option>`).join('');
    compEls.tribe.innerHTML = options;
    compEls.tribeFilter.innerHTML = `<option value="all">All tribes</option>${options}`;
  }

  function renderComplementaryTribes(comp) {
    compEls.complementaryTribes.innerHTML = compTribeOrder
      .filter((tribe) => tribe !== comp.tribe)
      .map((tribe) => `<label><input type="checkbox" value="${tribe}"${comp.complementaryTribes.includes(tribe) ? ' checked' : ''} /><span>${compTribeNames[tribe]}</span></label>`)
      .join('');
  }

  function compDescriptionExcerpt(description) {
    const text = String(description || '').replace(/\[([^\]\r\n]+)\]/g, '$1').replace(/\s+/g, ' ').trim();
    return text.length > 180 ? `${text.slice(0, 177)}…` : text;
  }

  function compCoverEntry(comp) {
    return comp.cards.find(({ dbfId }) => dbfId === comp.coverCardDbfId)
      || comp.cards.find((entry) => entry.role === 'core')
      || comp.cards[0]
      || null;
  }

  function renderTierComp(comp, openCompIds) {
    const coreCards = comp.cards.filter((entry) => entry.role === 'core');
    const availableCoreCards = coreCards.map((entry) => cardById(entry.dbfId)).filter(Boolean);
    const coverEntry = compCoverEntry(comp);
    const coverCard = coverEntry ? cardById(coverEntry.dbfId) : null;
    const coverImage = coverCard
      ? `<span class="tier-comp-cover"><img src="${escapeHtml(cardImageUrl(coverCard))}" data-card-art="${escapeHtml(coverCard.id)}" data-image-source="${cardImageSource(coverCard)}" alt="${escapeHtml(`${comp.name} cover: ${coverCard.name}`)}" title="${escapeHtml(coverCard.name)}" loading="lazy" onerror="imageFallback(this)" /></span>`
      : '<span class="tier-comp-cover missing" aria-label="No cover card">?</span>';
    const cardPreview = availableCoreCards.slice(0, 5).map((card) => {
      return `<button type="button" class="tier-comp-preview-art card-reference" aria-label="${escapeHtml(card.name)}" aria-describedby="reference-popover" data-reference-id="${card.dbfId}" title="${escapeHtml(card.name)}"><img src="${escapeHtml(cardImageUrl(card))}" data-card-art="${escapeHtml(card.id)}" data-image-source="${cardImageSource(card)}" alt="" loading="lazy" onerror="imageFallback(this)" /></button>`;
    }).join('');
    const cardPreviewRemainder = Math.max(0, availableCoreCards.length - 5);
    const renderCardArt = (entry) => {
      const card = cardById(entry.dbfId);
      const name = card ? card.name : `Unavailable card (dbfId ${entry.dbfId})`;
      return card
        ? `<button type="button" class="tier-comp-card-art card-reference" aria-label="${escapeHtml(name)}${entry.enabler ? ', Enabler' : ''}" aria-describedby="reference-popover" data-reference-id="${card.dbfId}" title="${escapeHtml(name)}">
            <img src="${escapeHtml(cardImageUrl(card))}" data-card-art="${escapeHtml(card.id)}" data-image-source="${cardImageSource(card)}" alt="" loading="lazy" onerror="imageFallback(this)" />
            ${entry.enabler ? '<span class="tier-enabler-badge" aria-hidden="true">E</span>' : ''}
          </button>`
        : `<span class="tier-comp-card-missing" title="${escapeHtml(name)}">?</span>`;
    };
    const primaryGroups = compRoleOrder.map((role) => {
      const entries = comp.cards.filter((entry) => entry.role === role);
      if (!entries.length) return '';
      const cards = entries.map(renderCardArt).join('');
      const label = compRoleNames[role];
      return `<section class="tier-comp-card-group">
        <h4><button type="button" class="tier-comp-card-group-heading" data-action="toggle-comp-card-group" aria-expanded="false" title="Hover to show all ${entries.length} ${label} cards; select to toggle">
          <span>${label}</span><small>${entries.length}</small>
        </button></h4>
        <div class="tier-comp-card-gallery">${cards}</div>
      </section>`;
    }).join('');
    const cardGroups = primaryGroups;
    const description = comp.description
      ? linkedCompDescription(comp.description)
      : '<span class="tier-comp-empty-description">No description yet.</span>';
    const goodWithSummary = comp.complementaryTribes.length
      ? `<span class="tier-comp-good-with-summary"><span>Good with:</span>${comp.complementaryTribes.map((tribe) => `<span class="tier-comp-tribe tier-comp-good-tribe" data-complementary-tribe="${escapeHtml(tribe)}">${escapeHtml(compTribeNames[tribe])}</span>`).join('')}</span>`
      : '';
    const goodWith = comp.complementaryTribes.length
      ? `<p class="tier-comp-good-with"><strong>Good with:</strong> ${comp.complementaryTribes.map((tribe) => escapeHtml(compTribeNames[tribe])).join(', ')}</p>`
      : '';
    return `<details class="tier-comp" data-comp-id="${escapeHtml(comp.id)}" data-tribe="${escapeHtml(comp.tribe)}"${openCompIds.has(comp.id) ? ' open' : ''}>
      <summary>
        ${coverImage}
        <span class="tier-comp-title"><button type="button" class="tier-comp-order-handle" draggable="true" aria-label="Reorder ${escapeHtml(comp.name)} within its tier; use arrow keys to move" title="Drag to reorder; use arrow keys to move">⠿</button><strong>${escapeHtml(comp.name)}</strong><span class="tier-comp-tribe" data-tribe="${escapeHtml(comp.tribe)}">${compTribeNames[comp.tribe]}</span>${goodWithSummary}</span>
        <span class="tier-comp-excerpt">${escapeHtml(compDescriptionExcerpt(comp.description))}</span>
        <span class="tier-comp-preview" aria-label="Core card previews">${cardPreview}${cardPreviewRemainder ? `<span class="tier-comp-preview-more">+${cardPreviewRemainder}</span>` : ''}</span>
      </summary>
      <div class="tier-comp-details">
        <div class="tier-comp-description-block">
          <strong class="tier-comp-description-heading">Description:</strong>
          <p class="tier-comp-description">${description}</p>
          ${goodWith}
        </div>
        <div class="tier-comp-card-groups">${cardGroups || '<p class="tier-comp-empty-description">No cards added.</p>'}</div>
      </div>
    </details>`;
  }

  function renderTierList() {
    const visibleComps = state.comps.filter((comp) => state.compTribeFilter === 'all' || comp.tribe === state.compTribeFilter);
    const openCompIds = new Set([...compEls.tierList.querySelectorAll('.tier-comp[open]')].map((details) => details.dataset.compId));
    compEls.tierList.innerHTML = compTierOrder.map((tier) => {
      const comps = visibleComps
        .filter((comp) => comp.tier === tier)
        .sort(compareCompSortOrder);
      const label = tier || 'Unranked';
      const entries = comps.length
        ? comps.map((comp) => renderTierComp(comp, openCompIds)).join('')
        : `<p class="comp-tier-empty">No comps in ${label} tier.</p>`;
      return `<section class="comp-tier-row${tier ? ` tier-${tier.toLowerCase()}` : ' tier-unranked'}" aria-label="${label} tier">
        <div class="comp-tier-grade"><strong>${label}</strong></div>
        <div class="comp-tier-comps">${entries}</div>
      </section>`;
    }).join('');
  }

  function moveCompWithinTier(compId, targetCompId, after, restoreFocus = false) {
    const comp = state.comps.find((entry) => entry.id === compId);
    const targetComp = state.comps.find((entry) => entry.id === targetCompId);
    if (!comp || !targetComp || comp === targetComp || comp.tier !== targetComp.tier) return false;

    const orderedComps = state.comps.filter((entry) => entry.tier === comp.tier).sort(compareCompSortOrder);
    const fromIndex = orderedComps.indexOf(comp);
    const reorderedComps = orderedComps.filter((entry) => entry !== comp);
    const targetIndex = reorderedComps.indexOf(targetComp);
    const toIndex = targetIndex + Number(after);
    if (fromIndex === toIndex) return false;

    reorderedComps.splice(toIndex, 0, comp);
    reorderedComps.forEach((entry, index) => { entry.sortOrder = index; });
    renderTierList();
    if (restoreFocus) {
      [...compEls.tierList.querySelectorAll('.tier-comp-order-handle')]
        .find((handle) => handle.closest('.tier-comp')?.dataset.compId === comp.id)
        ?.focus();
    }
    markCompsDirty('Comp order changed. Export JSON to save your changes.');
    return true;
  }

  function clearCompDragState() {
    compEls.tierList.querySelectorAll('.tier-comp').forEach((comp) => {
      comp.classList.remove('is-dragging', 'drop-before', 'drop-after');
    });
    draggedCompId = null;
  }

  function cardSummary(card) {
    const details = [];
    if (card.type === 'MINION') details.push(`${card.attack ?? 0}/${card.health ?? 0}`);
    if (card.techLevel) details.push(`Tier ${card.techLevel}`);
    const tribes = filterTribes(card).map((tribe) => tribeNames[tribe] || tribe);
    if (tribes.length) details.push(tribes.join(' · '));
    if (card.type === 'SPELL') details.push('Tavern spell');
    return details.join(' · ');
  }

  function setTierCompGroupExpansion(group, source, expanded) {
    group.classList.toggle(`${source}-expanded`, expanded);
    const heading = group.querySelector('.tier-comp-card-group-heading');
    if (heading) {
      const isExpanded = ['hover', 'focus', 'pinned'].some((kind) => group.classList.contains(`${kind}-expanded`));
      heading.setAttribute('aria-expanded', String(isExpanded));
    }
  }

  function compCardRow(entry, index, roleIndex, roleCardCount) {
    const card = cardById(entry.dbfId);
    const name = card ? card.name : `Unavailable card (dbfId ${entry.dbfId})`;
    const image = card
      ? `<img src="${escapeHtml(cardImageUrl(card))}" data-card-art="${escapeHtml(card.id)}" data-image-source="${cardImageSource(card)}" alt="" loading="lazy" onerror="imageFallback(this)" />`
      : '<span class="comp-card-image-placeholder" aria-hidden="true"></span>';
    const summary = card ? cardSummary(card) : 'Not found in the current card library.';
    const roleOptions = compRoleOrder.map((role) => `<option value="${role}"${entry.role === role ? ' selected' : ''}>${compRoleNames[role]}</option>`).join('');
    return `<li class="comp-card-row${card ? '' : ' missing'}" draggable="true" data-card-index="${index}" data-role="${entry.role}" data-role-index="${roleIndex}">
      <span class="comp-card-drag" aria-hidden="true">⠿</span>
      ${image}
      <span class="comp-card-copy"><strong>${escapeHtml(name)}</strong><small>${escapeHtml(summary)}</small></span>
      <select class="comp-role-select" data-action="set-comp-role" data-index="${index}" aria-label="Role for ${escapeHtml(name)}">${roleOptions}</select>
      <label class="comp-enabler-toggle"><input type="checkbox" data-action="set-comp-enabler" data-index="${index}" aria-label="Mark ${escapeHtml(name)} as an Enabler"${entry.enabler ? ' checked' : ''} /><span>Enabler</span></label>
      <span class="comp-card-controls">
        <button type="button" data-action="move-comp-card" data-index="${index}" data-direction="-1" aria-label="Move ${escapeHtml(name)} up"${roleIndex === 0 ? ' disabled' : ''}>↑</button>
        <button type="button" data-action="move-comp-card" data-index="${index}" data-direction="1" aria-label="Move ${escapeHtml(name)} down"${roleIndex === roleCardCount - 1 ? ' disabled' : ''}>↓</button>
        <button type="button" data-action="remove-comp-card" data-index="${index}" aria-label="Remove ${escapeHtml(name)}">×</button>
      </span>
    </li>`;
  }

  function renderCompCards(comp) {
    compEls.cardCount.textContent = comp.cards.length;
    compEls.noCards.hidden = comp.cards.length > 0;
    compEls.cardList.innerHTML = compRoleOrder.map((role) => {
      const roleCards = comp.cards.map((entry, index) => ({ entry, index })).filter(({ entry }) => entry.role === role);
      return `<section class="comp-role-group" data-role="${role}">
        <div class="comp-role-heading"><h4>${compRoleNames[role]}</h4><span>${roleCards.length}</span></div>
        <ol class="comp-role-list" data-role="${role}">${roleCards.map(({ entry, index }, roleIndex) => compCardRow(entry, index, roleIndex, roleCards.length)).join('')}</ol>
        ${roleCards.length ? '' : `<p class="comp-role-empty">No ${compRoleNames[role]} cards.</p>`}
      </section>`;
    }).join('');
  }

  function renderCompCoverOptions(comp) {
    const automatic = '<option value="">Automatic (first Core, or first card)</option>';
    const options = comp.cards.map((entry) => {
      const card = cardById(entry.dbfId);
      const name = card ? card.name : `Unavailable card (dbfId ${entry.dbfId})`;
      return `<option value="${entry.dbfId}"${entry.dbfId === comp.coverCardDbfId ? ' selected' : ''}>${escapeHtml(name)}</option>`;
    }).join('');
    compEls.coverCard.innerHTML = automatic + options;
    compEls.coverCard.value = comp.coverCardDbfId ?? '';
  }

  function renderCardPicker() {
    const query = state.compSearch.trim().toLocaleLowerCase('en');
    if (query.length < 2) {
      compEls.cardResults.innerHTML = '<p class="comp-picker-hint">Enter at least two characters to search the card library.</p>';
      return;
    }
    const matches = libraryCards().filter((card) => {
      const searchable = `${card.name} ${cleanText(card.text)} ${filterTribes(card).map((tribe) => tribeNames[tribe] || tribe).join(' ')}`.toLocaleLowerCase('en');
      return searchable.includes(query);
    }).slice(0, 20);
    compEls.cardResults.innerHTML = matches.length
      ? matches.map((card) => `<button class="comp-card-result" type="button" data-action="add-comp-card" data-dbf-id="${card.dbfId}">
          <img src="${escapeHtml(cardImageUrl(card))}" data-card-art="${escapeHtml(card.id)}" data-image-source="${cardImageSource(card)}" alt="" loading="lazy" onerror="imageFallback(this)" />
          <span><strong>${escapeHtml(card.name)}</strong><small>${escapeHtml(cardSummary(card))}</small></span><b>Add</b>
        </button>`).join('')
      : '<p class="comp-picker-hint">No cards match that search.</p>';
  }

  function descriptionReferenceContext() {
    const value = compEls.description.value;
    const cursor = compEls.description.selectionStart;
    const opening = value.lastIndexOf('[', cursor - 1);
    if (opening < 0) return null;
    const query = value.slice(opening + 1, cursor);
    if (query.includes(']') || /[\r\n]/.test(query)) return null;
    return { opening, cursor, query, closing: value.indexOf(']', cursor) };
  }

  function hideDescriptionSuggestions() {
    descriptionSuggestionMatches = [];
    activeDescriptionSuggestion = -1;
    compEls.descriptionSuggestions.hidden = true;
    compEls.descriptionSuggestions.innerHTML = '';
    compEls.description.setAttribute('aria-expanded', 'false');
    compEls.description.removeAttribute('aria-activedescendant');
  }

  function setActiveDescriptionSuggestion(index) {
    activeDescriptionSuggestion = index;
    const options = [...compEls.descriptionSuggestions.querySelectorAll('[role="option"]')];
    options.forEach((option, optionIndex) => option.setAttribute('aria-selected', String(optionIndex === index)));
    const activeOption = options[index];
    if (activeOption) {
      compEls.description.setAttribute('aria-activedescendant', activeOption.id);
      activeOption.scrollIntoView({ block: 'nearest' });
    } else {
      compEls.description.removeAttribute('aria-activedescendant');
    }
  }

  function renderDescriptionSuggestions() {
    const context = descriptionReferenceContext();
    const query = context?.query.trim().toLocaleLowerCase('en');
    if (!context || !query) {
      hideDescriptionSuggestions();
      return;
    }
    const replaceEnd = context.closing >= 0 ? context.closing + 1 : context.cursor;
    const availableLength = compEls.description.maxLength - (compEls.description.value.length - (replaceEnd - context.opening));
    const names = new Map();
    libraryCards().forEach((card) => {
      const name = String(card.name || '').trim();
      const normalizedName = name.toLocaleLowerCase('en');
      if (name && `[${name}]`.length <= availableLength && normalizedName.includes(query) && !names.has(normalizedName)) names.set(normalizedName, name);
    });
    descriptionSuggestionMatches = [...names.values()]
      .sort((a, b) => {
        const aStartsWithQuery = a.toLocaleLowerCase('en').startsWith(query);
        const bStartsWithQuery = b.toLocaleLowerCase('en').startsWith(query);
        return Number(bStartsWithQuery) - Number(aStartsWithQuery) || a.localeCompare(b);
      })
      .slice(0, 8);
    if (!descriptionSuggestionMatches.length) {
      hideDescriptionSuggestions();
      return;
    }
    activeDescriptionSuggestion = -1;
    compEls.descriptionSuggestions.innerHTML = descriptionSuggestionMatches.map((name, index) => (
      `<button type="button" class="comp-description-suggestion" id="comp-description-suggestion-${index}" role="option" aria-selected="false" data-suggestion-index="${index}">${escapeHtml(name)}</button>`
    )).join('');
    compEls.descriptionSuggestions.hidden = false;
    compEls.description.setAttribute('aria-expanded', 'true');
    compEls.description.removeAttribute('aria-activedescendant');
  }

  function selectDescriptionSuggestion(index) {
    const name = descriptionSuggestionMatches[index];
    const context = descriptionReferenceContext();
    const comp = selectedComp();
    if (!name || !context || !comp) return;
    const end = context.closing >= 0 ? context.closing + 1 : context.cursor;
    const insertion = `[${name}]`;
    compEls.description.setRangeText(insertion, context.opening, end, 'end');
    comp.description = compEls.description.value;
    compEls.descriptionPreview.innerHTML = linkedCompDescription(comp.description);
    renderTierList();
    markCompsDirty();
    hideDescriptionSuggestions();
  }

  function renderComps() {
    const comp = selectedComp();
    hideDescriptionSuggestions();
    compEls.workspace.hidden = !state.compsLoaded;
    compEls.newButton.disabled = !state.compsLoaded;
    compEls.importButton.disabled = !state.compsLoaded;
    compEls.exportButton.disabled = !state.compsLoaded;
    compEls.duplicateButton.disabled = !state.compsLoaded || !comp;
    compEls.deleteButton.disabled = !state.compsLoaded || !comp;
    if (!state.compsLoaded) return;
    renderCompList();
    renderTierList();
    compEls.editor.hidden = !comp;
    compEls.empty.hidden = Boolean(comp);
    if (!comp) {
      compEls.cardList.innerHTML = '';
      compEls.cardResults.innerHTML = '';
      return;
    }
    compEls.name.value = comp.name;
    compEls.description.value = comp.description;
    compEls.tribe.value = comp.tribe;
    compEls.tier.value = comp.tier;
    renderComplementaryTribes(comp);
    renderCompCoverOptions(comp);
    compEls.descriptionPreview.innerHTML = linkedCompDescription(comp.description);
    compEls.cardSearch.value = state.compSearch;
    renderCompCards(comp);
    renderCardPicker();
  }

  function sortCompCards(comp) {
    comp.cards.sort((a, b) => compRoleOrder.indexOf(a.role) - compRoleOrder.indexOf(b.role));
  }

  function addCompCard(comp, dbfId, role) {
    const roleRank = compRoleOrder.indexOf(role);
    let insertAt = comp.cards.length;
    for (let index = 0; index < comp.cards.length; index += 1) {
      if (comp.cards[index].role === role) insertAt = index + 1;
      else if (insertAt === comp.cards.length && compRoleOrder.indexOf(comp.cards[index].role) > roleRank) {
        insertAt = index;
        break;
      }
    }
    comp.cards.splice(insertAt, 0, { dbfId, role, enabler: false });
  }

  function createCompId() {
    let id;
    do {
      id = `comp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    } while (state.comps.some((comp) => comp.id === id));
    return id;
  }

  function moveCompCard(fromIndex, toIndex) {
    const comp = selectedComp();
    if (!comp || fromIndex < 0 || fromIndex >= comp.cards.length || toIndex < 0 || toIndex >= comp.cards.length) return;
    if (comp.cards[fromIndex].role !== comp.cards[toIndex].role) return;
    const [card] = comp.cards.splice(fromIndex, 1);
    comp.cards.splice(toIndex, 0, card);
    renderComps();
    markCompsDirty();
  }

  function exportComps() {
    try {
      const comps = validateCompsPayload({ version: 8, comps: state.comps });
      const data = JSON.stringify({ version: 8, comps }, null, 2);
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'comps.json';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      state.compsDirty = false;
      setCompStatus('Downloaded comps.json. Replace the repository file and commit it to publish your changes.');
    } catch (error) {
      console.error('Unable to export comps:', error);
      setCompStatus(`Export failed: ${error.message}`, true);
    }
  }

  function populateTribes() {
    const available = [...new Set(libraryCards().filter((card) => card.type === 'MINION').flatMap(filterTribes))].sort((a, b) => (tribeNames[a] || a).localeCompare(tribeNames[b] || b));
    els.tribeFilters.innerHTML = '<button class="chip tribe-chip selected" data-value="all">All tribes</button>' + available.map((tribe) => `<button class="chip tribe-chip" data-value="${tribe}">${tribeNames[tribe] || tribe}</button>`).join('');
  }

  function populateKeywords() {
    const available = [...new Set(libraryCards().flatMap(cardKeywords))].sort((a, b) => mechanicNames[a].localeCompare(mechanicNames[b]));
    els.keyword.innerHTML = '<option value="all">All keywords</option>' + available.map((keyword) => `<option value="${keyword}">${mechanicNames[keyword]}</option>`).join('');
    els.keyword.value = state.keyword;
  }

  function updateTierOptions() {
    const options = state.includeTimewarp
      ? [['all', 'All'], ['minor', 'Minor'], ['major', 'Major']]
      : [['all', 'All tiers'], ...Array.from({ length: 7 }, (_, index) => [String(index + 1), `Tier ${index + 1}`])];
    els.tier.innerHTML = options.map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
    els.tier.value = state.tier;
    els.tierLabel.textContent = state.includeTimewarp ? 'TIMEWARP TIER' : 'TAVERN TIER';
  }

  function filteredCards() {
    const query = state.search.toLocaleLowerCase('en');
    let cards = state.cards.filter((card) => {
      if (card.isReferenceOnly) return false;
      if (card.type !== state.type) return false;
      if (state.mode === 'SOLO' && card.isDuosOnly) return false;
      if (state.mode === 'DUOS' && card.isSolosOnly) return false;
      const isTimewarpCard = Boolean(card.isTimewarp || /timewarp/i.test(card.name));
      if (isTimewarpCard !== state.includeTimewarp) return false;
      if (state.tribe !== 'all' && !filterTribes(card).includes(state.tribe)) return false;
      if (state.keyword !== 'all' && !cardKeywords(card).includes(state.keyword)) return false;
      if (state.tier !== 'all') {
        const cardTier = state.includeTimewarp ? String(card.timewarpTier || '').toLowerCase() : String(card.techLevel ?? '');
        if (cardTier !== state.tier) return false;
      }
      if (query) {
        const searchable = `${card.name} ${cleanText(card.text)} ${filterTribes(card).map((race) => tribeNames[race] || race).join(' ')} ${(card.mechanics || []).map((item) => mechanicNames[item] || item).join(' ')}`.toLocaleLowerCase('en');
        if (!searchable.includes(query)) return false;
      }
      return true;
    });
    cards.sort((a, b) => {
      if (state.sort === 'name') return a.name.localeCompare(b.name);
      if (state.sort === 'attack') return (b.attack || 0) - (a.attack || 0) || (b.health || 0) - (a.health || 0);
      if (state.sort === 'health') return (b.health || 0) - (a.health || 0) || (b.attack || 0) - (a.attack || 0);
      return (a.techLevel || 99) - (b.techLevel || 99) || a.name.localeCompare(b.name);
    });
    return cards;
  }

  function cardMarkup(card) {
    const id = String(card.dbfId);
    const imageUrl = cardImageUrl(card);
    const imageSource = cardImageSource(card);
    const tags = [card.isNew ? '<span class="card-tag new-badge">New</span>' : '', card.isChanged ? '<span class="card-tag changed-badge">Chg.</span>' : '', card.isReturning ? '<span class="card-tag returning-badge">Ret.</span>' : ''].filter(Boolean).join('');
    return `<article class="minion-card" data-card-id="${id}">
      <button class="card-preview" data-action="details" aria-label="View details for ${escapeHtml(card.name)}"><div class="card-image-wrap"><img class="card-image" data-card-art="${escapeHtml(card.id)}" data-image-source="${imageSource}" loading="lazy" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(card.name)}" onerror="imageFallback(this)" onload="imageLoaded(this)" />${tags ? `<span class="card-tags">${tags}</span>` : ''}</div></button>
    </article>`;
  }

  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
  function render() {
    if (!state.cards.length) return;
    const cards = filteredCards();
    const tiers = new Map();
    cards.forEach((card) => {
      const tier = state.includeTimewarp ? (card.timewarpTier || 'other').toLowerCase() : (card.techLevel || 'other');
      if (!tiers.has(tier)) tiers.set(tier, []);
      tiers.get(tier).push(card);
    });
    const orderedTiers = [...tiers.keys()].sort((a, b) => state.includeTimewarp ? ({ minor: 0, major: 1, other: 2 }[a] ?? 3) - ({ minor: 0, major: 1, other: 2 }[b] ?? 3) : a === 'other' ? 1 : b === 'other' ? -1 : Number(a) - Number(b));
    els.grid.innerHTML = orderedTiers.map((tier) => {
      const tierCards = tiers.get(tier);
      const label = tier === 'other' ? 'Other' : state.includeTimewarp ? tier[0].toUpperCase() + tier.slice(1) : `Tier ${tier}`;
      const tierIcon = !state.includeTimewarp && /^\d+$/.test(String(tier)) ? `<img class="tier-icon" src="./assets/tiers/Tier${tier}.png" alt="" aria-hidden="true" />` : '';
      return `<section class="tier-row"><div class="tier-row-heading">${tierIcon}<span>${label}</span><i></i><small>${tierCards.length} cards</small></div><div class="tier-row-grid">${tierCards.map(cardMarkup).join('')}</div></section>`;
    }).join('');
    els.empty.hidden = cards.length !== 0;
    els.results.textContent = `${cards.length.toLocaleString('en-US')} CARDS SHOWN`;
    const activeCount = Number(state.type !== 'MINION') + Number(state.mode !== 'SOLO') + Number(state.includeTimewarp) + Number(state.tribe !== 'all') + Number(state.tier !== 'all') + Number(state.keyword !== 'all') + Number(Boolean(state.search));
    els.filterCount.textContent = activeCount; els.filterCount.hidden = !activeCount;
    els.activeFilters.innerHTML = [state.type !== 'MINION' ? 'Tavern spells' : '', state.mode !== 'SOLO' ? 'Duos' : '', state.includeTimewarp ? 'Timewarp' : '', state.tribe !== 'all' ? tribeNames[state.tribe] || state.tribe : '', state.tier !== 'all' ? state.includeTimewarp ? state.tier[0].toUpperCase() + state.tier.slice(1) : `Tier ${state.tier}` : '', state.keyword !== 'all' ? mechanicNames[state.keyword] : '', state.search ? `Search: ${state.search}` : ''].filter(Boolean).map((label) => `<span class="active-tag">${escapeHtml(label)}</span>`).join('');
  }

  function clearFilters() { state.type = 'MINION'; state.mode = 'SOLO'; state.includeTimewarp = false; state.tribe = 'all'; state.tier = 'all'; state.keyword = 'all'; state.search = ''; els.search.value = ''; els.timewarp.checked = false; els.keyword.value = 'all'; updateTierOptions(); document.querySelectorAll('#type-filters .chip').forEach((chip) => chip.classList.toggle('selected', chip.dataset.value === 'MINION')); document.querySelectorAll('#mode-filters .chip').forEach((chip) => chip.classList.toggle('selected', chip.dataset.value === 'SOLO')); document.querySelectorAll('#tribe-filters .chip').forEach((chip) => chip.classList.toggle('selected', chip.dataset.value === 'all')); render(); }
  els.search.addEventListener('input', () => { state.search = els.search.value.trim(); render(); });
  els.tier.addEventListener('change', () => { state.tier = els.tier.value; render(); });
  els.keyword.addEventListener('change', () => { state.keyword = els.keyword.value; render(); });
  els.sort.addEventListener('change', () => { state.sort = els.sort.value; render(); });
  els.timewarp.addEventListener('change', () => { state.includeTimewarp = els.timewarp.checked; state.tier = 'all'; updateTierOptions(); render(); });
  els.typeFilters.addEventListener('click', (event) => { const button = event.target.closest('.chip'); if (!button) return; state.type = button.dataset.value; els.typeFilters.querySelectorAll('.chip').forEach((chip) => chip.classList.toggle('selected', chip === button)); render(); });
  els.modeFilters.addEventListener('click', (event) => { const button = event.target.closest('.chip'); if (!button) return; state.mode = button.dataset.value; els.modeFilters.querySelectorAll('.chip').forEach((chip) => chip.classList.toggle('selected', chip === button)); render(); });
  els.tribeFilters.addEventListener('click', (event) => { const button = event.target.closest('.chip'); if (!button) return; state.tribe = button.dataset.value; els.tribeFilters.querySelectorAll('.chip').forEach((chip) => chip.classList.toggle('selected', chip === button)); render(); });
  els.grid.addEventListener('pointerover', (event) => {
    const article = event.target.closest('.minion-card');
    if (!article || hoveredGalleryCard === article.dataset.cardId) return;
    hoveredGalleryCard = article.dataset.cardId;
    const card = cardById(hoveredGalleryCard);
    const reference = card && findReferencedCards(card)[0];
    if (reference) showReference(reference.dbfId, article.querySelector('.card-preview'));
    else scheduleHideReference();
  });
  els.grid.addEventListener('pointerout', (event) => {
    const article = event.target.closest('.minion-card');
    const nextArticle = event.relatedTarget?.closest?.('.minion-card');
    if (article && article !== nextArticle) { hoveredGalleryCard = null; scheduleHideReference(); }
  });
  els.grid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="details"]');
    if (button) openCardDetails(button.closest('.minion-card').dataset.cardId);
  });
  els.detailText.addEventListener('pointerover', (event) => { const reference = event.target.closest('.card-reference'); if (reference) showReference(reference.dataset.referenceId, reference); });
  els.detailText.addEventListener('pointerout', (event) => { if (event.target.closest('.card-reference') && !event.relatedTarget?.closest?.('.card-reference')) scheduleHideReference(); });
  els.detailText.addEventListener('focusin', (event) => { const reference = event.target.closest('.card-reference'); if (reference) showReference(reference.dataset.referenceId, reference); });
  els.detailText.addEventListener('focusout', scheduleHideReference);
  els.detailText.addEventListener('click', (event) => { const reference = event.target.closest('.card-reference'); if (reference) showReference(reference.dataset.referenceId, reference); });
  [compEls.descriptionPreview, compEls.tierList].forEach((container) => {
    container.addEventListener('pointerover', (event) => {
      const heading = event.target.closest('.tier-comp-card-group-heading');
      if (heading) setTierCompGroupExpansion(heading.closest('.tier-comp-card-group'), 'hover', true);
      const reference = event.target.closest('.card-reference');
      if (reference) showReference(reference.dataset.referenceId, reference);
    });
    container.addEventListener('pointerout', (event) => {
      const group = event.target.closest('.tier-comp-card-group');
      if (group && event.relatedTarget?.closest?.('.tier-comp-card-group') !== group) {
        setTierCompGroupExpansion(group, 'hover', false);
      }
      if (event.target.closest('.card-reference') && !event.relatedTarget?.closest?.('.card-reference')) scheduleHideReference();
    });
    container.addEventListener('focusin', (event) => {
      const heading = event.target.closest('.tier-comp-card-group-heading');
      if (heading) setTierCompGroupExpansion(heading.closest('.tier-comp-card-group'), 'focus', true);
      const reference = event.target.closest('.card-reference');
      if (reference) showReference(reference.dataset.referenceId, reference);
    });
    container.addEventListener('focusout', (event) => {
      const group = event.target.closest('.tier-comp-card-group');
      if (group && event.relatedTarget?.closest?.('.tier-comp-card-group') !== group) {
        setTierCompGroupExpansion(group, 'focus', false);
      }
      scheduleHideReference();
    });
    container.addEventListener('click', (event) => {
      const heading = event.target.closest('.tier-comp-card-group-heading');
      if (heading) {
        const group = heading.closest('.tier-comp-card-group');
        const pinned = !group.classList.contains('pinned-expanded');
        setTierCompGroupExpansion(group, 'pinned', pinned);
        if (!pinned) {
          setTierCompGroupExpansion(group, 'hover', false);
          setTierCompGroupExpansion(group, 'focus', false);
        }
        return;
      }
      const reference = event.target.closest('.card-reference');
      if (reference) showReference(reference.dataset.referenceId, reference);
    });
  });
  compEls.tierList.addEventListener('click', (event) => {
    if (!event.target.closest('.tier-comp-order-handle')) return;
    event.preventDefault();
    event.stopPropagation();
  });
  compEls.tierList.addEventListener('keydown', (event) => {
    const handle = event.target.closest('.tier-comp-order-handle');
    if (!handle || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const compElement = handle.closest('.tier-comp');
    const comp = state.comps.find((entry) => entry.id === compElement?.dataset.compId);
    if (!comp) return;
    const orderedComps = state.comps.filter((entry) => entry.tier === comp.tier).sort(compareCompSortOrder);
    const index = orderedComps.indexOf(comp);
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    const targetComp = orderedComps[index + direction];
    if (targetComp) moveCompWithinTier(comp.id, targetComp.id, direction > 0, true);
  });
  compEls.tierList.addEventListener('dragstart', (event) => {
    const handle = event.target.closest('.tier-comp-order-handle');
    const compElement = handle?.closest('.tier-comp');
    if (!compElement || !event.dataTransfer) return;
    draggedCompId = compElement.dataset.compId;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', draggedCompId);
    compElement.classList.add('is-dragging');
  });
  function compDropTarget(event) {
    const tierRow = event.target.closest('.comp-tier-row');
    if (!tierRow) return null;
    const hoveredComp = event.target.closest('.tier-comp');
    if (hoveredComp) {
      return {
        element: hoveredComp,
        after: event.clientY >= hoveredComp.getBoundingClientRect().top + hoveredComp.offsetHeight / 2,
      };
    }
    const comps = [...tierRow.querySelectorAll('.tier-comp')];
    for (const comp of comps) {
      if (event.clientY < comp.getBoundingClientRect().top + comp.offsetHeight / 2) {
        return { element: comp, after: false };
      }
    }
    return comps.length ? { element: comps[comps.length - 1], after: true } : null;
  }
  compEls.tierList.addEventListener('dragover', (event) => {
    const dropTarget = compDropTarget(event);
    const targetElement = dropTarget?.element;
    const movingComp = state.comps.find((comp) => comp.id === draggedCompId);
    const targetComp = state.comps.find((comp) => comp.id === targetElement?.dataset.compId);
    if (!movingComp || !targetComp || movingComp === targetComp || movingComp.tier !== targetComp.tier) {
      compEls.tierList.querySelectorAll('.drop-before, .drop-after').forEach((item) => item.classList.remove('drop-before', 'drop-after'));
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    compEls.tierList.querySelectorAll('.drop-before, .drop-after').forEach((item) => item.classList.remove('drop-before', 'drop-after'));
    const position = dropTarget.after ? 'drop-after' : 'drop-before';
    targetElement.classList.add(position);
  });
  compEls.tierList.addEventListener('dragleave', (event) => {
    const targetElement = event.target.closest('.tier-comp');
    if (targetElement && !targetElement.contains(event.relatedTarget)) {
      targetElement.classList.remove('drop-before', 'drop-after');
    }
  });
  compEls.tierList.addEventListener('drop', (event) => {
    const dropTarget = compDropTarget(event);
    const targetElement = dropTarget?.element;
    const targetCompId = targetElement?.dataset.compId;
    if (!draggedCompId || !targetCompId) return;
    const movingComp = state.comps.find((comp) => comp.id === draggedCompId);
    const targetComp = state.comps.find((comp) => comp.id === targetCompId);
    if (!movingComp || !targetComp || movingComp.tier !== targetComp.tier) return;
    event.preventDefault();
    const after = dropTarget.after;
    const compId = draggedCompId;
    clearCompDragState();
    moveCompWithinTier(compId, targetCompId, after);
  });
  compEls.tierList.addEventListener('dragend', clearCompDragState);
  document.addEventListener('click', (event) => { if (!event.target.closest('.card-reference') && !event.target.closest('#reference-popover')) els.referencePopover.hidden = true; });
  els.modal.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]'); if (!button) return;
    if (button.dataset.action === 'close-modal') closeCardDetails();
  });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !els.referencePopover.hidden) { els.referencePopover.hidden = true; return; } if (event.key === 'Escape' && !els.modal.hidden) closeCardDetails(); });
  $('#clear-filters').addEventListener('click', clearFilters); $('#empty-clear').addEventListener('click', clearFilters);
  function refreshCardData() {
    const message = state.compsDirty
      ? 'Reload card data and compositions? Your unexported composition changes will be lost.'
      : 'Reload card data and compositions?';
    if (window.confirm(message)) fetchCards();
  }
  $('#refresh-button').addEventListener('click', refreshCardData); $('#retry-button').addEventListener('click', refreshCardData);
  $('#filter-toggle').addEventListener('click', () => { const button = $('#filter-toggle'); const expanded = button.getAttribute('aria-expanded') === 'true'; button.setAttribute('aria-expanded', String(!expanded)); $('#filters').hidden = expanded; });
  const tabList = $('#hub-tabs');
  function activateTab(tab) {
    const panelId = tab.getAttribute('aria-controls');
    tabList.querySelectorAll('[role="tab"]').forEach((item) => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll('.hub-panel[role="tabpanel"]').forEach((panel) => {
      panel.hidden = panel.id !== panelId;
    });
  }
  tabList.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) activateTab(tab);
  });
  tabList.addEventListener('keydown', (event) => {
    const currentTab = event.target.closest('[role="tab"]');
    if (!currentTab) return;
    const tabs = [...tabList.querySelectorAll('[role="tab"]')];
    const currentIndex = tabs.indexOf(currentTab);
    let nextIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    activateTab(tabs[nextIndex]);
    tabs[nextIndex].focus();
  });
  compEls.newButton.addEventListener('click', () => {
    if (!state.compsLoaded) return;
    const comp = { id: createCompId(), name: 'New comp', description: '', tribe: 'other', tier: '', sortOrder: nextCompSortOrder(''), coverCardDbfId: null, complementaryTribes: [], cards: [] };
    state.comps.push(comp);
    state.selectedCompId = comp.id;
    state.compSearch = '';
    renderComps();
    markCompsDirty();
    compEls.name.focus();
  });
  compEls.duplicateButton.addEventListener('click', () => {
    const comp = selectedComp();
    if (!comp) return;
    const copy = { ...comp, id: createCompId(), name: `Copy of ${comp.name}`, sortOrder: nextCompSortOrder(comp.tier), complementaryTribes: [...comp.complementaryTribes], cards: comp.cards.map((entry) => ({ ...entry })) };
    state.comps.splice(state.comps.indexOf(comp) + 1, 0, copy);
    state.selectedCompId = copy.id;
    state.compSearch = '';
    renderComps();
    markCompsDirty();
    compEls.name.focus();
  });
  compEls.deleteButton.addEventListener('click', () => {
    const comp = selectedComp();
    if (!comp || !window.confirm(`Delete "${comp.name}"? This will be included in the next JSON export.`)) return;
    const compIndex = state.comps.indexOf(comp);
    state.comps.splice(compIndex, 1);
    normalizeCompSortOrders(state.comps);
    state.selectedCompId = state.comps[Math.min(compIndex, state.comps.length - 1)]?.id || null;
    state.compSearch = '';
    renderComps();
    markCompsDirty();
  });
  compEls.list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-comp-id]');
    if (!button) return;
    state.selectedCompId = button.dataset.compId;
    state.compSearch = '';
    renderComps();
  });
  compEls.name.addEventListener('input', () => {
    const comp = selectedComp();
    if (!comp) return;
    comp.name = compEls.name.value;
    renderCompList();
    renderTierList();
    markCompsDirty();
  });
  compEls.description.addEventListener('input', () => {
    const comp = selectedComp();
    if (!comp) return;
    comp.description = compEls.description.value;
    compEls.descriptionPreview.innerHTML = linkedCompDescription(comp.description);
    renderTierList();
    markCompsDirty();
    renderDescriptionSuggestions();
  });
  compEls.description.addEventListener('keydown', (event) => {
    if (!descriptionSuggestionMatches.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = activeDescriptionSuggestion < 0
        ? (direction > 0 ? 0 : descriptionSuggestionMatches.length - 1)
        : (activeDescriptionSuggestion + direction + descriptionSuggestionMatches.length) % descriptionSuggestionMatches.length;
      setActiveDescriptionSuggestion(nextIndex);
    } else if (event.key === 'Enter' && activeDescriptionSuggestion >= 0) {
      event.preventDefault();
      selectDescriptionSuggestion(activeDescriptionSuggestion);
    } else if (event.key === 'Tab' && activeDescriptionSuggestion >= 0) {
      event.preventDefault();
      selectDescriptionSuggestion(activeDescriptionSuggestion);
    } else if (event.key === 'Escape') {
      hideDescriptionSuggestions();
    }
  });
  compEls.descriptionSuggestions.addEventListener('click', (event) => {
    const option = event.target.closest('[data-suggestion-index]');
    if (option) selectDescriptionSuggestion(Number(option.dataset.suggestionIndex));
  });
  compEls.descriptionSuggestions.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') event.preventDefault();
  });
  compEls.description.addEventListener('blur', () => {
    window.setTimeout(() => {
      if (!compEls.descriptionSuggestions.contains(document.activeElement)) hideDescriptionSuggestions();
    }, 120);
  });
  compEls.description.addEventListener('focus', renderDescriptionSuggestions);
  compEls.description.addEventListener('click', renderDescriptionSuggestions);
  document.addEventListener('pointerdown', (event) => {
    if (!compEls.descriptionSuggestions.contains(event.target) && event.target !== compEls.description) hideDescriptionSuggestions();
  });
  compEls.tribe.addEventListener('change', () => {
    const comp = selectedComp();
    if (!comp) return;
    comp.tribe = compEls.tribe.value;
    comp.complementaryTribes = comp.complementaryTribes.filter((tribe) => tribe !== comp.tribe);
    renderComplementaryTribes(comp);
    renderTierList();
    markCompsDirty();
  });
  compEls.complementaryTribes.addEventListener('change', () => {
    const comp = selectedComp();
    if (!comp) return;
    comp.complementaryTribes = [...compEls.complementaryTribes.querySelectorAll('input:checked')]
      .map((input) => input.value);
    renderTierList();
    markCompsDirty();
  });
  compEls.tier.addEventListener('change', () => {
    const comp = selectedComp();
    if (!comp) return;
    comp.tier = compEls.tier.value;
    comp.sortOrder = nextCompSortOrder(comp.tier, comp);
    normalizeCompSortOrders(state.comps);
    renderTierList();
    markCompsDirty();
  });
  compEls.coverCard.addEventListener('change', () => {
    const comp = selectedComp();
    if (!comp) return;
    comp.coverCardDbfId = compEls.coverCard.value ? Number(compEls.coverCard.value) : null;
    renderTierList();
    markCompsDirty();
  });
  compEls.tribeFilter.addEventListener('change', () => {
    state.compTribeFilter = compEls.tribeFilter.value;
    renderTierList();
  });
  compEls.cardSearch.addEventListener('input', () => {
    state.compSearch = compEls.cardSearch.value;
    renderCardPicker();
  });
  compEls.cardResults.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="add-comp-card"]');
    const comp = selectedComp();
    if (!button || !comp) return;
    const dbfId = Number(button.dataset.dbfId);
    if (!cardById(dbfId)) return;
    addCompCard(comp, dbfId, compEls.newCardRole.value);
    renderComps();
    markCompsDirty();
    compEls.cardSearch.focus();
  });
  compEls.cardList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const comp = selectedComp();
    if (!button || !comp) return;
    const index = Number(button.dataset.index);
    if (!Number.isInteger(index) || index < 0 || index >= comp.cards.length) return;
    if (button.dataset.action === 'move-comp-card') {
      moveCompCard(index, index + Number(button.dataset.direction));
    } else if (button.dataset.action === 'remove-comp-card') {
      const [removed] = comp.cards.splice(index, 1);
      if (removed.dbfId === comp.coverCardDbfId) comp.coverCardDbfId = null;
      renderComps();
      markCompsDirty();
    }
  });
  compEls.cardList.addEventListener('change', (event) => {
    const comp = selectedComp();
    const control = event.target.closest('[data-action="set-comp-role"], [data-action="set-comp-enabler"]');
    if (!control || !comp) return;
    const index = Number(control.dataset.index);
    if (!Number.isInteger(index) || !comp.cards[index]) return;
    if (control.dataset.action === 'set-comp-role') {
      if (!Object.hasOwn(compRoleNames, control.value)) return;
      comp.cards[index].role = control.value;
      sortCompCards(comp);
    } else {
      comp.cards[index].enabler = control.checked;
    }
    renderComps();
    markCompsDirty();
  });
  compEls.cardList.addEventListener('dragstart', (event) => {
    const row = event.target.closest('.comp-card-row[draggable="true"]');
    if (!row || !event.dataTransfer) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', JSON.stringify({ index: row.dataset.cardIndex, role: row.dataset.role }));
  });
  compEls.cardList.addEventListener('dragover', (event) => {
    const row = event.target.closest('.comp-card-row[draggable="true"]');
    if (!row) return;
    event.preventDefault();
    row.classList.add('drag-over');
  });
  compEls.cardList.addEventListener('dragleave', (event) => {
    event.target.closest('.comp-card-row')?.classList.remove('drag-over');
  });
  compEls.cardList.addEventListener('drop', (event) => {
    const row = event.target.closest('.comp-card-row[draggable="true"]');
    if (!row || !event.dataTransfer) return;
    event.preventDefault();
    let dragged;
    try {
      dragged = JSON.parse(event.dataTransfer.getData('text/plain'));
    } catch (error) {
      console.error('Unable to read dragged comp card:', error);
      return;
    }
    if (dragged.role !== row.dataset.role) return;
    const fromIndex = Number(dragged.index);
    const toIndex = Number(row.dataset.cardIndex);
    compEls.cardList.querySelectorAll('.drag-over').forEach((item) => item.classList.remove('drag-over'));
    if (fromIndex !== toIndex) moveCompCard(fromIndex, toIndex);
  });
  compEls.cardList.addEventListener('dragend', () => {
    compEls.cardList.querySelectorAll('.drag-over').forEach((item) => item.classList.remove('drag-over'));
  });
  compEls.importButton.addEventListener('click', () => compEls.importFile.click());
  compEls.importFile.addEventListener('change', async () => {
    const file = compEls.importFile.files[0];
    if (!file) return;
    try {
      if (state.compsDirty && !window.confirm('Importing will replace your current unexported changes. Continue?')) return;
      const imported = validateCompsPayload(JSON.parse(await file.text()));
      state.comps = imported;
      state.selectedCompId = imported[0]?.id || null;
      state.compSearch = '';
      renderComps();
      markCompsDirty('Imported JSON. Export it when you are ready to save the updated file.');
    } catch (error) {
      console.error('Unable to import comps:', error);
      setCompStatus(`Import failed: ${error.message}`, true);
    } finally {
      compEls.importFile.value = '';
    }
  });
  compEls.exportButton.addEventListener('click', exportComps);
  compEls.retry.addEventListener('click', () => state.cards.length ? loadComps() : fetchCards());
  window.addEventListener('beforeunload', (event) => {
    if (!state.compsDirty) return;
    event.preventDefault();
    event.returnValue = '';
  });
  document.addEventListener('keydown', (event) => { if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) { event.preventDefault(); els.search.focus(); } if (event.key === 'Escape') { els.search.blur(); } });

  fetchCards();
})();
