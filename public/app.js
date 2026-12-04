const STORAGE_KEY = 'animaliaStudySession';
const PREVIEW_STORAGE_KEY = 'animaliaStudyLocalPreview';
const IS_LOCAL_PREVIEW =
  window.location.protocol === 'file:' ||
  window.location.hostname.endsWith('github.io') ||
  new URLSearchParams(window.location.search).get('demo') === '1';
const PREVIEW_FINAL_SENTENCE =
  'Dziękuję ci bardzo, to jest koniec naszej rozmowy. Możesz przejść do dalszej części ankiety.';
const PREVIEW_OPENINGS = {
  factual:
    'Dzień dobry. Celem tej rozmowy jest omówienie zagadnień związanych z pomocą zwierzętom oraz działalnością organizacji charytatywnych zajmujących się zwierzętami bezdomnymi, porzuconymi lub skrzywdzonymi. Fundacja Dla Zwierząt Animalia prowadzi działania związane z pomocą psom i kotom, między innymi poprzez wspieranie adopcji, domów tymczasowych oraz opieki nad zwierzętami potrzebującymi pomocy. Jak ocenia Pan/Pani swoją wiedzę na temat organizacji pomagających zwierzętom w Polsce?',
  emotional:
    'Witam Cię serdecznie. Cieszę się, że tu jesteś. Chciałbym porozmawiać z Tobą o czymś naprawdę ważnym — o pomaganiu zwierzętom, które zostały porzucone, skrzywdzone albo po prostu nie mają jeszcze swojego bezpiecznego domu. Fundacja Dla Zwierząt Animalia pomaga takim psom i kotom znaleźć opiekę, wsparcie i szansę na lepsze życie. Czy masz jakieś własne wspomnienia albo uczucia związane z pomaganiem zwierzętom?',
};
const screens = Object.fromEntries(
  [...document.querySelectorAll('.screen')].map((screen) => [screen.id.replace('screen-', ''), screen])
);

const progressByScreen = {
  consent: 8,
  demographics: 25,
  chat: 48,
  support: 68,
  posttest: 86,
  debrief: 100,
  withdrawn: 100,
};

const elements = {
  progress: document.querySelector('#global-progress'),
  withdraw: document.querySelector('#withdraw-button'),
  consentForm: document.querySelector('#consent-form'),
  consentStatus: document.querySelector('#consent-status'),
  demographicsForm: document.querySelector('#demographics-form'),
  demographicsStatus: document.querySelector('#demographics-status'),
  age: document.querySelector('#age'),
  ageOutput: document.querySelector('#age-output'),
  chatMessages: document.querySelector('#chat-messages'),
  chatInput: document.querySelector('#chat-input'),
  chatSend: document.querySelector('#chat-send'),
  chatCounter: document.querySelector('#chat-counter'),
  chatStatus: document.querySelector('#chat-status'),
  chatComposer: document.querySelector('#chat-composer'),
  typing: document.querySelector('#typing-indicator'),
  chatCompleteActions: document.querySelector('#chat-complete-actions'),
  chatContinue: document.querySelector('#chat-continue'),
  supportYes: document.querySelector('#support-yes'),
  supportNo: document.querySelector('#support-no'),
  supportStatus: document.querySelector('#support-status'),
  posttestForm: document.querySelector('#posttest-form'),
  posttestStatus: document.querySelector('#posttest-status'),
  aiasItems: document.querySelector('#aias-items'),
  debriefLink: document.querySelector('#debrief-link'),
  debriefCondition: document.querySelector('#debrief-condition'),
  previewBanner: document.querySelector('#preview-banner'),
};

let credentials = readCredentials();
let currentMessages = [];
let chatComplete = false;
let previewState = readPreviewState();
let activeScreen = 'consent';
let chatStarted = false;
let outcomeClosed = false;
let navigationBusy = false;
const backTargets = Object.freeze({ chat: 'demographics' });
const backNav = document.querySelector('#back-navigation');
const backButton = document.querySelector('#back-button');
const consentNext = document.querySelector('#consent-next');

buildLikertScales();
buildAiasItems();
bindEvents();
if (IS_LOCAL_PREVIEW) elements.previewBanner.classList.remove('hidden');
resumeSession();

function bindEvents() {
  elements.age.addEventListener('input', () => {
    elements.ageOutput.value = elements.age.value;
  });
  elements.consentForm.addEventListener('submit', handleConsent);
  elements.demographicsForm.addEventListener('submit', handleDemographics);
  elements.chatSend.addEventListener('click', sendChatMessage);
  elements.chatInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      elements.chatSend.click();
    }
  });
  elements.chatContinue.addEventListener('click', () => showScreen('support'));
  elements.supportYes.addEventListener('click', () => continueFromSupport(true));
  elements.supportNo.addEventListener('click', () => continueFromSupport(false));
  backButton.addEventListener('click', () => {
    if (!navigationBusy && chatStarted && activeScreen === 'chat' && !outcomeClosed) showScreen(backTargets.chat);
  });
  elements.posttestForm.addEventListener('submit', handlePosttest);
  elements.withdraw.addEventListener('click', withdrawConsent);
  elements.debriefLink.addEventListener('click', () => recordLinkClick('debrief'));
}

async function resumeSession() {
  if (!credentials) {
    showScreen('consent');
    return;
  }
  setBusy(consentNext, true);
  try {
    const state = await api(`/api/sessions/${credentials.id}/state`);
    chatStarted = ['chat_active', 'chat_complete', 'complete'].includes(state.status);
    outcomeClosed = Boolean(state.outcomeClosed || state.status === 'complete');
    if (state.demographics) populateDemographics(state.demographics);
    if (chatStarted) {
      currentMessages = state.messages || [];
      chatComplete = state.status === 'chat_complete' || state.status === 'complete';
      renderChat(currentMessages, state.userCount, chatComplete);
    }
    if (state.status === 'consented') {
      showScreen('demographics');
    } else if (state.status === 'demographics_complete' || state.status === 'chat_active') {
      await enterChat();
    } else if (state.status === 'chat_complete') {
      showScreen(outcomeClosed ? 'posttest' : 'support');
    } else if (state.status === 'complete') {
      renderDebriefCondition(state.condition);
      showScreen('debrief');
    } else {
      showScreen('consent');
    }
  } catch (_error) {
    // A temporary connection failure must not silently create a new participant.
    if (_error.httpStatus === 404 || _error.httpStatus === 401) {
      clearCredentials();
      showScreen('consent');
    } else {
      setStatus(elements.consentStatus, 'Nie udało się wznowić sesji. Odśwież stronę, aby spróbować ponownie.');
      return;
    }
  } finally {
    setBusy(consentNext, false);
    if (credentials && activeScreen === 'consent') setBusy(consentNext, true);
  }
}

async function handleConsent(event) {
  event.preventDefault();
  if (navigationBusy) return;
  if (credentials) { showScreen('demographics'); return; }
  const button = event.submitter;
  setBusy(button, true);
  setStatus(elements.consentStatus, 'Rozpoczynam anonimową sesję…', false);
  const form = new FormData(elements.consentForm);
  try {
    const result = await api('/api/sessions', {
      method: 'POST',
      body: {
        consent: form.get('consent') === 'on',
        company: form.get('company') || '',
      },
      authenticated: false,
    });
    credentials = { id: result.sessionId, token: result.sessionToken };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(credentials));
    setStatus(elements.consentStatus, '');
    showScreen('demographics');
  } catch (error) {
    setStatus(elements.consentStatus, error.message);
  } finally {
    setBusy(button, false);
  }
}

async function handleDemographics(event) {
  event.preventDefault();
  if (navigationBusy) return;
  if (activeScreen !== 'demographics' || outcomeClosed) return;
  const returningToChat = chatStarted;
  const button = event.submitter;
  const form = new FormData(elements.demographicsForm);
  setBusy(button, true);
  for (const field of elements.demographicsForm.querySelectorAll('input')) field.disabled = true;
  setStatus(elements.demographicsStatus, 'Zapisuję odpowiedzi…', false);
  try {
    await api(`/api/sessions/${credentials.id}/demographics`, {
      method: 'PATCH',
      body: {
        age: Number(form.get('age')),
        gender: form.get('gender'),
        educationYears: Number(form.get('educationYears')),
      },
    });
    setStatus(elements.demographicsStatus, '');
    if (returningToChat) {
      showScreen('chat');
    } else {
      await enterChat();
    }
  } catch (error) {
    setStatus(elements.demographicsStatus, error.message);
  } finally {
    for (const field of elements.demographicsForm.querySelectorAll('input')) field.disabled = false;
    setBusy(button, false);
  }
}

async function enterChat() {
  showScreen('chat');
  setChatBusy(true);
  setStatus(elements.chatStatus, 'Przygotowuję rozmowę…', false);
  try {
    const result = await api(`/api/sessions/${credentials.id}/chat/start`, { method: 'POST' });
    chatStarted = true;
    backNav.classList.toggle('hidden', activeScreen !== 'chat' || outcomeClosed);
    currentMessages = result.messages;
    chatComplete = result.isCompleted;
    renderChat(result.messages, result.userCount, result.isCompleted);
    setStatus(elements.chatStatus, '');
    if (!chatComplete) elements.chatInput.focus();
  } catch (error) {
    setStatus(elements.chatStatus, error.message);
  } finally {
    setChatBusy(false);
    if (!chatStarted) { elements.chatInput.disabled = true; elements.chatSend.disabled = true; }
  }
}

async function sendChatMessage() {
  const content = elements.chatInput.value.trim();
  if (!content || !chatStarted || chatComplete || navigationBusy || activeScreen !== 'chat') return;
  if (content.length < 2) {
    setStatus(elements.chatStatus, 'Napisz nieco dłuższą odpowiedź.');
    return;
  }

  const previousMessages = currentMessages;
  elements.chatInput.value = '';
  setChatBusy(true);
  setStatus(elements.chatStatus, 'Asystent przygotowuje odpowiedź…', false);
  elements.typing.classList.remove('hidden');
  renderChat([...previousMessages, { role: 'user', content, createdAt: new Date().toISOString() }], countUsers(previousMessages), false);

  try {
    const result = await api(`/api/sessions/${credentials.id}/chat/message`, {
      method: 'POST',
      body: { content },
    });
    currentMessages = result.messages;
    chatComplete = result.isCompleted;
    renderChat(result.messages, result.userCount, result.isCompleted);
    setStatus(elements.chatStatus, '');
    if (!chatComplete) elements.chatInput.focus();
  } catch (error) {
    elements.chatInput.value = content;
    renderChat(previousMessages, countUsers(previousMessages), false);
    setStatus(elements.chatStatus, error.message);
  } finally {
    elements.typing.classList.add('hidden');
    setChatBusy(false);
  }
}

function renderChat(messages, userCount, isCompleted) {
  elements.chatMessages.replaceChildren();
  for (const message of messages) {
    const bubble = document.createElement('article');
    bubble.className = `message ${message.role}`;
    const content = document.createElement('div');
    content.textContent = message.content;
    bubble.append(content);
    if (message.createdAt) {
      const time = document.createElement('time');
      time.className = 'message-meta';
      time.dateTime = message.createdAt;
      time.textContent = new Date(message.createdAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
      bubble.append(time);
    }
    elements.chatMessages.append(bubble);
  }
  elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
  elements.chatCounter.textContent = isCompleted ? '6 z 6 · zakończono' : `${userCount} z 6 wymian`;
  elements.chatComposer.classList.toggle('hidden', isCompleted);
  elements.chatCompleteActions.classList.toggle('hidden', !isCompleted);
}

function setChatBusy(busy) {
  setNavigationBusy(busy);
  elements.chatInput.disabled = busy || chatComplete;
  elements.chatSend.disabled = busy || chatComplete;
}

function setNavigationBusy(busy) {
  navigationBusy = busy;
  backButton.disabled = busy;
  elements.chatContinue.disabled = busy;
  elements.supportYes.disabled = busy || outcomeClosed;
  elements.supportNo.disabled = busy || outcomeClosed;
  elements.withdraw.disabled = busy;
}

function populateDemographics(data) {
  elements.age.value = data.age;
  elements.ageOutput.value = data.age;
  elements.demographicsForm.elements.educationYears.value = data.educationYears;
  for (const radio of elements.demographicsForm.querySelectorAll('input[name="gender"]')) {
    radio.checked = radio.value === data.gender;
  }
}

async function continueFromSupport(wantsToOpen) {
  if (navigationBusy || activeScreen !== 'support' || !credentials) return;
  if (outcomeClosed) { showScreen('posttest'); return; }
  setNavigationBusy(true);
  setStatus(elements.supportStatus, 'Zapisuję odpowiedź…', false);
  try {
    await api(`/api/sessions/${credentials.id}/outcome/intention`, {
      method: 'POST', body: { wantsToOpen },
    });
    outcomeClosed = true;
    setStatus(elements.supportStatus, '');
    showScreen('posttest');
  } catch (error) {
    setStatus(elements.supportStatus, error.message);
  } finally { setNavigationBusy(false); }
}

function countUsers(messages) {
  return messages.filter((message) => message.role === 'user').length;
}

function recordLinkClick(phase, statusElement) {
  if (!credentials) return;
  api(`/api/sessions/${credentials.id}/link-click`, {
    method: 'POST',
    body: { phase },
    keepalive: true,
  })
    .then(() => {
      if (statusElement) setStatus(statusElement, 'Kliknięcie zostało zapisane. Po zapoznaniu się ze stroną możesz przejść dalej.', false);
    })
    .catch(() => {
      if (statusElement) setStatus(statusElement, 'Strona fundacji została otwarta, ale zapis kliknięcia może być opóźniony.');
    });
}

async function handlePosttest(event) {
  event.preventDefault();
  if (navigationBusy) return;
  const button = event.submitter;
  const form = new FormData(elements.posttestForm);
  const aias = [1, 2, 3, 4].map((index) => Number(form.get(`aias${index}`)));
  setBusy(button, true);
  setStatus(elements.posttestStatus, 'Zapisuję odpowiedzi…', false);
  try {
    const result = await api(`/api/sessions/${credentials.id}/posttest`, {
      method: 'PATCH',
      body: {
        comfort: Number(form.get('comfort')),
        naturalness: Number(form.get('naturalness')),
        chatbotFrequency: form.get('chatbotFrequency'),
        aias,
      },
    });
    setStatus(elements.posttestStatus, '');
    renderDebriefCondition(result.condition);
    showScreen('debrief');
  } catch (error) {
    setStatus(elements.posttestStatus, error.message);
  } finally {
    setBusy(button, false);
  }
}

function renderDebriefCondition(condition) {
  const descriptions = {
    factual: ['Warunek rzeczowy (faktologiczny).', ' W tym warunku chatbot miał posługiwać się stylem opartym na faktach i informacjach.'],
    emotional: ['Warunek emocjonalny.', ' W tym warunku chatbot miał posługiwać się stylem odwołującym się do emocji i empatii.'],
  };
  const description = Object.hasOwn(descriptions, condition) ? descriptions[condition] : null;
  const target = elements.debriefCondition;
  target.replaceChildren();
  target.classList.toggle('hidden', !description);
  if (!description) return;
  const heading = document.createElement('strong');
  heading.textContent = `Twój warunek eksperymentalny: ${description[0]}`;
  target.append(heading, document.createTextNode(description[1] + ' W badaniu zastosowano dwa warunki eksperymentalne.'));
}

async function withdrawConsent() {
  if (!credentials || navigationBusy) return;
  const confirmed = window.confirm('Czy na pewno chcesz wycofać zgodę? Cała sesja, odpowiedzi i rozmowa zostaną trwale usunięte.');
  if (!confirmed) return;
  setNavigationBusy(true);
  try {
    await api(`/api/sessions/${credentials.id}`, { method: 'DELETE' });
    clearCredentials();
    showScreen('withdrawn');
  } catch (error) {
    window.alert(error.message);
  } finally { setNavigationBusy(false); }
}

function buildLikertScales() {
  for (const container of document.querySelectorAll('[data-likert]')) {
    const name = container.dataset.likert;
    const min = Number(container.dataset.min);
    const max = Number(container.dataset.max);
    for (let value = min; value <= max; value += 1) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = String(value);
      input.required = true;
      const text = document.createElement('span');
      text.textContent = String(value);
      label.append(input, text);
      container.append(label);
    }
  }
}

function buildAiasItems() {
  const items = [
    'Wierzę, że SI poprawi moje życie.',
    'Uważam, że SI usprawni moją pracę.',
    'Myślę, że w przyszłości będę korzystał z technologii SI.',
    'Sądzę, że technologia SI jest korzystna dla ludzkości.',
  ];
  items.forEach((item, itemIndex) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'aias-item';
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = `${itemIndex + 1}. ${item}`;
    const scale = document.createElement('div');
    scale.className = 'mini-likert';
    for (let value = 1; value <= 10; value += 1) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `aias${itemIndex + 1}`;
      input.value = String(value);
      input.required = true;
      const text = document.createElement('span');
      text.textContent = String(value);
      label.append(input, text);
      scale.append(label);
    }
    fieldset.append(legend, scale);
    wrapper.append(fieldset);
    elements.aiasItems.append(wrapper);
  });
}

function showScreen(name) {
  activeScreen = name;
  backNav.classList.toggle('hidden', name !== 'chat' || !chatStarted || outcomeClosed);
  const consentCheck = elements.consentForm.elements.consent;
  if (credentials) consentCheck.checked = true;
  consentCheck.disabled = Boolean(credentials);
  consentNext.textContent = credentials ? 'Wróć do danych podstawowych →' : 'Rozpocznij badanie →';
  document.querySelector('#demographics-review').classList.toggle('hidden', !chatStarted);
  elements.demographicsForm.querySelector('button[type="submit"]').textContent = chatStarted ? 'Zapisz i wróć do rozmowy →' : 'Przejdź do rozmowy →';
  elements.supportYes.disabled = navigationBusy || outcomeClosed;
  elements.supportNo.disabled = navigationBusy || outcomeClosed;
  for (const screen of Object.values(screens)) screen.classList.remove('is-active');
  screens[name].classList.add('is-active');
  elements.progress.style.width = `${progressByScreen[name]}%`;
  elements.withdraw.classList.toggle('hidden', !credentials || name === 'debrief' || name === 'withdrawn');
  document.title = name === 'debrief' ? 'Badanie zakończone' : 'Badanie rozmowy o pomocy zwierzętom';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function api(url, options = {}) {
  if (IS_LOCAL_PREVIEW) return previewApi(url, options);
  const headers = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.authenticated !== false && credentials?.token) headers['x-session-token'] = credentials.token;
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    keepalive: options.keepalive === true,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || 'Nie udało się połączyć z serwerem.');
    error.httpStatus = response.status;
    throw error;
  }
  return data;
}

async function previewApi(url, options = {}) {
  await new Promise((resolve) => setTimeout(resolve, 180));
  const method = options.method || 'GET';

  if (url === '/api/sessions' && method === 'POST') {
    previewState = {
      status: 'consented',
      condition: Math.random() < 0.5 ? 'factual' : 'emotional',
      messages: [],
      userCount: 0,
    };
    savePreviewState();
    return { sessionId: 'local-preview', sessionToken: 'local-preview' };
  }
  if (url.endsWith('/state') && method === 'GET') {
    return {
      status: previewState.status || 'consented',
      ...(previewState.status === 'complete' ? { condition: previewState.condition } : {}),
      messages: previewState.messages || [],
      userCount: previewState.userCount || 0,
      demographics: previewState.demographics || null,
      outcomeClosed: Boolean(previewState.outcomeClosed),
      outcomeIntention: previewState.outcomeIntention ?? null,
    };
  }
  if (url.endsWith('/demographics') && method === 'PATCH') {
    if (!['consented', 'demographics_complete', 'chat_active', 'chat_complete'].includes(previewState.status) || previewState.outcomeClosed || previewState.outcomeLinkClicked) {
      throw new Error('Nie można zapisać danych na tym etapie badania.');
    }
    previewState.demographics = options.body;
    if (previewState.status === 'consented') previewState.status = 'demographics_complete';
    savePreviewState();
    return { ok: true };
  }
  if (url.endsWith('/chat/start') && method === 'POST') {
    if (!previewState.messages?.length) {
      previewState.messages = [previewMessage('assistant', PREVIEW_OPENINGS[previewState.condition], 0)];
    }
    previewState.status = previewState.userCount >= 6 ? 'chat_complete' : 'chat_active';
    savePreviewState();
    return {
      messages: previewState.messages,
      userCount: previewState.userCount || 0,
      isCompleted: previewState.userCount >= 6,
    };
  }
  if (url.endsWith('/chat/message') && method === 'POST') {
    const exchange = (previewState.userCount || 0) + 1;
    previewState.messages.push(previewMessage('user', options.body.content, exchange));
    previewState.messages.push(
      previewMessage('assistant', buildPreviewReply(previewState.condition, exchange), exchange)
    );
    previewState.userCount = exchange;
    previewState.status = exchange >= 6 ? 'chat_complete' : 'chat_active';
    savePreviewState();
    return {
      messages: previewState.messages,
      userCount: exchange,
      isCompleted: exchange >= 6,
    };
  }
  if (url.endsWith('/link-click') && method === 'POST') {
    if (options.body.phase !== 'debrief' || previewState.status !== 'complete') throw new Error('Nieprawidłowy etap.');
    previewState.debriefLinkClicked = true;
    savePreviewState();
    return null;
  }
  if (url.endsWith('/outcome/intention') && method === 'POST') {
    const value = options.body.wantsToOpen;
    if (typeof value !== 'boolean') throw new Error('Nieprawidłowa odpowiedź.');
    if (previewState.outcomeClosed) {
      if (previewState.outcomeIntention === value) return null;
      throw new Error('Etap został zakończony.');
    }
    if (previewState.status !== 'chat_complete') throw new Error('Nieprawidłowy etap.');
    previewState.outcomeIntention = value;
    previewState.outcomeClosed = true;
    savePreviewState();
    return null;
  }
  if (url.endsWith('/posttest') && method === 'PATCH') {
    if (!previewState.outcomeClosed) throw new Error('Najpierw wybierz odpowiedź.');
    previewState.status = 'complete';
    savePreviewState();
    return { ok: true, condition: previewState.condition };
  }
  if (method === 'DELETE') {
    localStorage.removeItem(PREVIEW_STORAGE_KEY);
    previewState = {};
    return null;
  }
  throw new Error('Ta czynność nie jest dostępna w lokalnym podglądzie.');
}

function buildPreviewReply(condition, exchange) {
  if (exchange >= 6) {
    const lead =
      condition === 'emotional'
        ? 'Dziękuję, że podzieliłeś/aś się swoimi myślami o pomaganiu zwierzętom.'
        : 'Dziękuję za przedstawienie swojej opinii dotyczącej pomocy zwierzętom.';
    return `${lead} ${PREVIEW_FINAL_SENTENCE}`;
  }
  if (condition === 'emotional') {
    return 'To zrozumiałe — każda forma troski może być ważna dla zwierzęcia, które potrzebuje bezpieczeństwa. Co w pomaganiu psom lub kotom jest Ci szczególnie bliskie?';
  }
  return 'Pomoc zwierzętom może obejmować adopcję, dom tymczasowy, wolontariat, wsparcie rzeczowe lub finansowe. Która z tych form wydaje się Panu/Pani najbardziej dostępna?';
}

function previewMessage(role, content, exchangeNo) {
  return { role, content, exchangeNo, createdAt: new Date().toISOString() };
}

function readPreviewState() {
  if (!IS_LOCAL_PREVIEW) return {};
  try {
    return JSON.parse(localStorage.getItem(PREVIEW_STORAGE_KEY)) || {};
  } catch (_error) {
    return {};
  }
}

function savePreviewState() {
  localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(previewState));
}

function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  setNavigationBusy(busy);
}

function setStatus(element, message, isError = true) {
  element.textContent = message;
  element.style.color = isError ? '' : 'var(--muted)';
}

function readCredentials() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return parsed?.id && parsed?.token ? parsed : null;
  } catch (_error) {
    return null;
  }
}

function clearCredentials() {
  localStorage.removeItem(STORAGE_KEY);
  credentials = null;
}
