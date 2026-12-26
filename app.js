import { firebaseConfigured } from './firebase-config.js';
import { getFirebase } from './firebase-client.js';
import { getLanguage, initializeLanguage, t } from './i18n.js';

const events = [];
const poojaTimings = [];
const photos = [];
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
const statuses = new Map();

const $ = (selector) => document.querySelector(selector);

function localDate(dateString) {
  const [year, month, day] = (dateString || '').split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
}

function formatDate(dateString, options = { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) {
  const date = localDate(dateString);
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat(getLanguage() === 'kn' ? 'kn-IN-u-nu-knda' : 'en-IN', options).format(date)
    : t('dateToAnnounced');
}

function setStatus(id, key, values = {}, isError = false) {
  statuses.set(id, { key, values, isError });
  const status = $(`#${id}`);
  status.textContent = key ? t(key, values) : '';
  status.classList.toggle('status-error', isError);
}

function refreshStatuses() {
  for (const [id, status] of statuses) {
    setStatus(id, status.key, status.values, status.isError);
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderTimings(updateStatus = true) {
  const container = $('#timings-list');
  container.replaceChildren();
  if (!poojaTimings.length) {
    if (updateStatus) setStatus('timings-status', 'timingsEmpty');
    return;
  }

  if (updateStatus) setStatus('timings-status', '');
  for (const timing of poojaTimings) {
    const card = element('article', 'timing-card');
    card.append(element('span', 'timing-day', timing.day || 'Daily'));
    card.append(element('h3', '', timing.name));
    card.append(element('p', 'timing-hours', [timing.startTime, timing.endTime].filter(Boolean).join(' – ')));
    if (timing.description) card.append(element('p', 'timing-description', timing.description));
    container.append(card);
  }
}

function makeEventCard(event) {
  const card = element('article', 'event-card');
  card.append(element('span', 'event-date', formatDate(event.eventDate)));
  card.append(element('h3', '', event.title));
  card.append(element('p', 'event-time', [event.startTime, event.endTime].filter(Boolean).join(' – ')));
  if (event.description) card.append(element('p', 'event-description', event.description));
  if (event.status === 'cancelled') card.append(element('span', 'cancelled-label', t('cancelled')));
  if (event.photoUrl) {
    const image = document.createElement('img');
    image.src = event.photoUrl;
    image.alt = event.title || t('eventPhotoAlt');
    image.loading = 'lazy';
    card.append(image);
  }
  return card;
}

function renderEvents(updateStatus = true) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');
  const sorted = [...events].sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
  const published = sorted.filter((event) => event.status === 'published');
  const upcoming = published.filter((event) => event.eventDate >= todayKey);
  const archive = published.filter((event) => event.eventDate < todayKey);

  const upcomingContainer = $('#events-list');
  upcomingContainer.replaceChildren(...upcoming.slice(0, 6).map(makeEventCard));
  if (updateStatus) setStatus('events-status', upcoming.length ? '' : 'eventsEmpty');

  const archiveContainer = $('#archive-list');
  archiveContainer.replaceChildren();
  for (const event of archive.slice().reverse().slice(0, 8)) {
    const item = element('article', 'archive-item');
    item.append(element('span', '', formatDate(event.eventDate, { day: 'numeric', month: 'short', year: 'numeric' })));
    item.append(element('strong', '', event.title));
    if (event.status === 'cancelled') item.append(element('span', 'cancelled-label', t('cancelled')));
    archiveContainer.append(item);
  }
  if (!archive.length) archiveContainer.append(element('p', 'status-message', t('pastEventsEmpty')));
  renderCalendar();
}

function renderCalendar() {
  const grid = $('#calendar-grid');
  const monthLabel = $('#calendar-month');
  if (!grid || !monthLabel) return;
  const locale = getLanguage() === 'kn' ? 'kn-IN-u-nu-knda' : 'en-IN';
  monthLabel.textContent = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(calendarMonth);
  grid.replaceChildren();
  for (let day = 0; day < 7; day += 1) {
    const weekday = new Date(2023, 0, 1 + day);
    grid.append(element('div', 'calendar-weekday', new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(weekday)));
  }

  const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay();
  const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
  for (let index = 0; index < firstDay; index += 1) {
    grid.append(element('div', 'calendar-cell calendar-empty'));
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const cell = element('div', 'calendar-cell');
    const key = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cell.append(element('span', 'calendar-day-number', new Intl.NumberFormat(locale).format(day)));
    for (const event of events.filter((item) => item.eventDate === key && item.status === 'published')) {
      const label = element('span', 'calendar-event', event.title);
      label.title = event.title;
      cell.append(label);
    }
    grid.append(cell);
  }
}

function renderGallery(updateStatus = true) {
  const container = $('#gallery-list');
  container.replaceChildren();
  if (!photos.length) {
    if (updateStatus) setStatus('gallery-status', 'noPhotos');
    return;
  }
  if (updateStatus) setStatus('gallery-status', '');
  for (const photo of photos) {
    const figure = document.createElement('figure');
    figure.className = 'gallery-photo';
    const image = document.createElement('img');
    image.src = photo.photoUrl;
    image.alt = photo.caption || t('galleryEyebrow');
    image.loading = 'lazy';
    figure.append(image);
    if (photo.caption) figure.append(element('figcaption', '', photo.caption));
    container.append(figure);
  }
}

function configureNavigation() {
  const button = $('.menu-toggle');
  const nav = $('.main-nav');
  button.addEventListener('click', () => {
    const expanded = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!expanded));
    button.dataset.i18nAriaLabel = expanded ? 'menuOpen' : 'menuClose';
    button.setAttribute('aria-label', t(button.dataset.i18nAriaLabel));
    nav.classList.toggle('nav-open', !expanded);
  });
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) {
      button.setAttribute('aria-expanded', 'false');
      button.dataset.i18nAriaLabel = 'menuOpen';
      button.setAttribute('aria-label', t('menuOpen'));
      nav.classList.remove('nav-open');
    }
  });
}

async function loadPublicContent() {
  if (!firebaseConfigured) return;
  try {
    const { db, firestoreSdk } = await getFirebase();
    const { collection, onSnapshot, query, where } = firestoreSdk;
    onSnapshot(query(collection(db, 'events'), where('status', '==', 'published')), (snapshot) => {
      events.splice(0, events.length, ...snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
      setStatus('events-status', '');
      renderEvents();
    }, (error) => setStatus('events-status', 'eventsError', { error: error.message }, true));

    onSnapshot(collection(db, 'poojaTimings'), (snapshot) => {
      poojaTimings.splice(0, poojaTimings.length, ...snapshot.docs.map((item) => item.data()));
      setStatus('timings-status', '');
      renderTimings();
    }, (error) => setStatus('timings-status', 'timingsError', { error: error.message }, true));

    onSnapshot(collection(db, 'photos'), (snapshot) => {
      photos.splice(0, photos.length, ...snapshot.docs.map((item) => item.data()));
      setStatus('gallery-status', '');
      renderGallery();
    }, (error) => setStatus('gallery-status', 'galleryError', { error: error.message }, true));
  } catch (error) {
    setStatus('events-status', 'firebaseInitError', { error: error.message }, true);
    setStatus('timings-status', 'timingsUnavailable', {}, true);
    setStatus('gallery-status', 'galleryUnavailable', {}, true);
  }
}

function renderCopyrightYear() {
  $('#copyright-year').textContent = new Intl.NumberFormat(
    getLanguage() === 'kn' ? 'kn-IN-u-nu-knda' : 'en-IN',
  ).format(new Date().getFullYear());
}

renderCopyrightYear();
$('#calendar-previous').addEventListener('click', () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
  renderCalendar();
});
$('#calendar-next').addEventListener('click', () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
  renderCalendar();
});

configureNavigation();
renderCalendar();
initializeLanguage(() => {
  renderCalendar();
  renderTimings(false);
  renderEvents(false);
  renderGallery(false);
  refreshStatuses();
  renderCopyrightYear();
});
loadPublicContent();
