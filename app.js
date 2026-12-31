import { firebaseConfigured } from './firebase-config.js';
import { getFirebase } from './firebase-client.js';
import { driveGalleryPhotos } from './drive-gallery-config.js';
import { getLanguage, initializeLanguage, t } from './i18n.js';

const events = [];
const poojaTimings = [];
const photos = [];
let firestoreGalleryError = '';
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = dateKey(new Date());
let timingsLoaded = false;
const statuses = new Map();

const $ = (selector) => document.querySelector(selector);

function localDate(dateString) {
  const [year, month, day] = (dateString || '').split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
}

function dateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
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

function makeTimingCard(timing) {
  const card = element('article', 'timing-card');
  card.append(element('span', 'timing-day', timing.day || ''));
  card.append(element('h3', '', timing.name));
  card.append(element('p', 'timing-hours', [timing.startTime, timing.endTime].filter(Boolean).join(' – ')));
  if (timing.description) card.append(element('p', 'timing-description', timing.description));
  return card;
}

function isTimingForToday(timing, date = new Date()) {
  const day = (timing.day || '').trim().toLocaleLowerCase();
  if (/\bdaily\b|\bevery day\b/.test(day) || /ಪ್ರತಿದಿನ|ಪ್ರತಿ ದಿನ|ಎಲ್ಲಾ ದಿನ/.test(day)) return true;
  const weekday = date.getDay();
  const englishDays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const kannadaDays = ['ಭಾನುವಾರ', 'ಸೋಮವಾರ', 'ಮಂಗಳವಾರ', 'ಬುಧವಾರ', 'ಗುರುವಾರ', 'ಶುಕ್ರವಾರ', 'ಶನಿವಾರ'];
  return day.includes(englishDays[weekday]) || day.includes(kannadaDays[weekday]);
}

function renderTimings(updateStatus = true) {
  const container = $('#timings-list');
  container.replaceChildren(...poojaTimings.map(makeTimingCard));
  if (updateStatus) setStatus('timings-status', poojaTimings.length ? '' : 'timingsEmpty');
  renderTodayTimings(updateStatus);
}

function renderTodayTimings(updateStatus = true) {
  const container = $('#today-timings-list');
  const todaysTimings = poojaTimings.filter((timing) => isTimingForToday(timing));
  container.replaceChildren(...todaysTimings.map(makeTimingCard));
  if (!updateStatus) return;
  if (!timingsLoaded) {
    setStatus('today-timings-status', 'timingsSetup');
  } else {
    setStatus('today-timings-status', todaysTimings.length ? '' : 'todayTimingsEmpty');
  }
}

function makeEventCard(event, { shortDescription = false } = {}) {
  const card = element('article', 'event-card');
  card.append(element('span', 'event-date', formatDate(event.eventDate)));
  card.append(element('h3', '', event.title));
  const eventTime = [event.startTime, event.endTime].filter(Boolean).join(' – ');
  if (eventTime) card.append(element('p', 'event-time', eventTime));
  if (event.description) {
    const description = shortDescription && event.description.length > 150
      ? `${event.description.slice(0, 147).trimEnd()}…`
      : event.description;
    card.append(element('p', 'event-description', description));
  }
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
  upcomingContainer.replaceChildren(...upcoming.map((event) => makeEventCard(event)));
  if (updateStatus) setStatus('events-status', upcoming.length ? '' : 'eventsEmpty');

  const homeEvents = $('#home-events-list');
  homeEvents.replaceChildren(...upcoming.slice(0, 3).map((event) => makeEventCard(event, { shortDescription: true })));
  if (updateStatus) setStatus('home-events-status', upcoming.length ? '' : 'todayEventsEmpty');

  const archiveContainer = $('#archive-list');
  archiveContainer.replaceChildren(...archive.slice().reverse().map((event) => makeEventCard(event)));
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
    const dateEvents = events.filter((item) => item.eventDate === key && item.status === 'published');
    cell.setAttribute('role', 'button');
    cell.setAttribute('tabindex', '0');
    cell.setAttribute('aria-pressed', String(selectedCalendarDate === key));
    cell.setAttribute('aria-label', formatDate(key));
    cell.addEventListener('click', () => selectCalendarDate(key));
    cell.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectCalendarDate(key);
      }
    });
    for (const event of dateEvents) {
      const label = element('span', 'calendar-event', event.title);
      label.title = event.title;
      cell.append(label);
    }
    grid.append(cell);
  }
  renderCalendarSelection();
}

function selectCalendarDate(key) {
  selectedCalendarDate = key;
  renderCalendar();
  $('#calendar-grid [aria-pressed="true"]')?.focus();
}

function renderCalendarSelection() {
  const label = $('#calendar-selection-label');
  const container = $('#calendar-selection-events');
  label.textContent = formatDate(selectedCalendarDate, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const dateEvents = events.filter((event) => event.eventDate === selectedCalendarDate && event.status === 'published');
  container.replaceChildren(...(dateEvents.length
    ? dateEvents.map((event) => makeEventCard(event))
    : [element('p', 'status-message', t('calendarNoEvents'))]));
}

function getDriveFileId(url) {
  if (!url) return '';
  try {
    const parsedUrl = new URL(url, window.location.href);
    if (parsedUrl.hostname !== 'drive.google.com') return '';
    return parsedUrl.pathname.match(/\/file\/d\/([^/]+)/)?.[1]
      || parsedUrl.searchParams.get('id')
      || '';
  } catch {
    return '';
  }
}

function getPhotoKey(photo) {
  const fileId = photo.fileId || getDriveFileId(photo.previewUrl || photo.photoUrl);
  if (fileId) return `drive:${fileId}`;
  const photoUrl = photo.photoUrl || photo.previewUrl;
  if (!photoUrl) return '';
  try {
    const normalizedUrl = new URL(photoUrl, window.location.href);
    normalizedUrl.hash = '';
    return `url:${normalizedUrl.href}`;
  } catch {
    return `url:${photoUrl}`;
  }
}

function uniquePhotos(collection) {
  const seen = new Set();
  return collection.filter((photo) => {
    const key = getPhotoKey(photo);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function makePhotoFigure(photo) {
  const figure = document.createElement('figure');
  figure.className = 'gallery-photo';
  const loading = element('span', 'gallery-loading', t('photoLoading'));
  loading.setAttribute('aria-live', 'polite');
  figure.append(loading);

  const title = photo.title || photo.caption || '';
  const caption = [title, photo.description].filter(Boolean).join(' — ');
  const previewUrl = photo.fileId
    ? `https://drive.google.com/file/d/${encodeURIComponent(photo.fileId)}/preview`
    : photo.previewUrl;

  if (previewUrl) {
    const preview = document.createElement('iframe');
    preview.src = previewUrl;
    preview.title = caption || t('galleryEyebrow');
    preview.loading = 'lazy';
    const loadTimeout = window.setTimeout(() => {
      loading.textContent = t('photoUnavailable');
      loading.classList.add('gallery-photo-error');
    }, 15000);
    preview.addEventListener('load', () => {
      window.clearTimeout(loadTimeout);
      figure.classList.add('gallery-photo-loaded');
      loading.remove();
    }, { once: true });
    preview.addEventListener('error', () => {
      window.clearTimeout(loadTimeout);
      loading.textContent = t('photoUnavailable');
      loading.classList.add('gallery-photo-error');
    }, { once: true });
    figure.append(preview);
    if (caption) figure.append(element('figcaption', '', caption));
    return figure;
  }

  const image = document.createElement('img');
  image.src = photo.photoUrl;
  image.alt = caption || t('galleryEyebrow');
  image.loading = 'lazy';
  image.addEventListener('load', () => {
    figure.classList.add('gallery-photo-loaded');
    loading.remove();
  }, { once: true });
  image.addEventListener('error', () => {
    loading.textContent = t('photoUnavailable');
    loading.classList.add('gallery-photo-error');
  }, { once: true });
  figure.append(image);
  if (caption) figure.append(element('figcaption', '', caption));
  return figure;
}

function renderPhotoCollection(container, collection) {
  container.replaceChildren(...collection.map(makePhotoFigure));
  container.hidden = collection.length === 0;
}

function renderGallery(updateStatus = true) {
  const galleryPhotos = uniquePhotos([
    ...photos,
    ...driveGalleryPhotos.filter((photo) => photo.fileId?.trim()),
  ]);
  if (updateStatus) {
    if (firestoreGalleryError) setStatus('gallery-status', 'galleryError', { error: firestoreGalleryError }, true);
    else if (galleryPhotos.length) setStatus('gallery-status');
    else setStatus('gallery-status', 'noPhotos');
  }
  renderPhotoCollection($('#gallery-list'), galleryPhotos);
  renderPhotoCollection($('#home-photos'), galleryPhotos.slice(0, 1));
  renderPhotoCollection($('#about-photos'), galleryPhotos);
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
    }, (error) => {
      setStatus('events-status', 'eventsError', { error: error.message }, true);
      setStatus('home-events-status', 'eventsError', { error: error.message }, true);
    });

    onSnapshot(collection(db, 'poojaTimings'), (snapshot) => {
      poojaTimings.splice(0, poojaTimings.length, ...snapshot.docs.map((item) => item.data()));
      timingsLoaded = true;
      setStatus('timings-status', '');
      renderTimings();
    }, (error) => {
      timingsLoaded = true;
      setStatus('timings-status', 'timingsError', { error: error.message }, true);
      setStatus('today-timings-status', 'timingsError', { error: error.message }, true);
    });

    onSnapshot(collection(db, 'photos'), (snapshot) => {
      photos.splice(0, photos.length, ...snapshot.docs.map((item) => item.data()));
      firestoreGalleryError = '';
      renderGallery();
    }, (error) => {
      firestoreGalleryError = error.message;
      renderGallery();
    });
  } catch (error) {
    setStatus('events-status', 'firebaseInitError', { error: error.message }, true);
    setStatus('home-events-status', 'firebaseInitError', { error: error.message }, true);
    setStatus('timings-status', 'timingsUnavailable', {}, true);
    setStatus('today-timings-status', 'timingsUnavailable', {}, true);
    firestoreGalleryError = error.message;
    renderGallery();
  }
}

function renderCopyrightYear() {
  $('#copyright-year').textContent = new Intl.NumberFormat(
    getLanguage() === 'kn' ? 'kn-IN-u-nu-knda' : 'en-IN',
  ).format(new Date().getFullYear());
}

$('#calendar-previous').addEventListener('click', () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
  selectedCalendarDate = dateKey(calendarMonth);
  renderCalendar();
});
$('#calendar-next').addEventListener('click', () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
  selectedCalendarDate = dateKey(calendarMonth);
  renderCalendar();
});

configureNavigation();
initializeLanguage(() => {
  renderCalendar();
  renderTimings(false);
  renderTodayTimings(false);
  renderEvents(false);
  renderGallery(false);
  refreshStatuses();
  renderCopyrightYear();
});
renderCopyrightYear();
renderCalendar();
setStatus('today-timings-status', 'timingsSetup');
setStatus('home-events-status', 'eventsSetup');
loadPublicContent();
