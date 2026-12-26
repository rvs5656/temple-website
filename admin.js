import { firebaseConfigured, OWNER_EMAIL } from './firebase-config.js';
import { getFirebase } from './firebase-client.js';
import { getLanguage, initializeLanguage, t } from './i18n.js';

const $ = (selector) => document.querySelector(selector);
let services;
let currentUser;
let events = [];
let timings = [];
let unsubscribeData = [];
let currentStatus = null;
let accessMessageState = null;

function textElement(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = value;
  return node;
}

function showStatus(key, values = {}, isError = false) {
  currentStatus = key ? { key, values, isError } : null;
  const status = $('#dashboard-status');
  status.textContent = key ? t(key, values) : '';
  status.classList.toggle('status-error', isError);
}

function clearSubscriptions() {
  unsubscribeData.forEach((unsubscribe) => unsubscribe());
  unsubscribeData = [];
}

function stopDashboard() {
  clearSubscriptions();
  $('#dashboard').hidden = true;
}

function formatDate(dateString) {
  const [year, month, day] = (dateString || '').split('-').map(Number);
  if (!year || !month || !day) return t('dateNotSet');
  return new Intl.DateTimeFormat(getLanguage() === 'kn' ? 'kn-IN-u-nu-knda' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
}

function addAction(container, label, action, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'text-button';
  button.textContent = label;
  button.disabled = disabled;
  button.addEventListener('click', action);
  container.append(button);
}

function renderEvents() {
  const container = $('#admin-events');
  container.replaceChildren();
  if (!events.length) {
    container.append(textElement('p', 'empty-message', t('noEvents')));
    return;
  }
  for (const item of [...events].sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''))) {
    const row = document.createElement('article');
    row.className = 'admin-row';
    const details = document.createElement('div');
    details.append(textElement('strong', '', item.title));
    details.append(textElement('p', '', `${formatDate(item.eventDate)} · ${item.startTime || ''}${item.endTime ? ` – ${item.endTime}` : ''}${item.status === 'cancelled' ? ` · ${t('cancelled')}` : ''}`));
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    addAction(actions, t('edit'), () => editEvent(item));
    const nextStatus = item.status === 'cancelled' ? 'published' : 'cancelled';
    addAction(actions, item.status === 'cancelled' ? t('publish') : t('cancel'), async () => {
      if (nextStatus === 'cancelled' && !window.confirm(t('confirmCancelEvent', { name: item.title }))) return;
      await perform(() => services.firestoreSdk.updateDoc(
        services.firestoreSdk.doc(services.db, 'events', item.id),
        { status: nextStatus },
      ), nextStatus === 'published' ? 'eventPublished' : 'eventCancelled');
    });
    addAction(actions, t('delete'), async () => {
      if (!window.confirm(t('confirmDeleteEvent', { name: item.title }))) return;
      await perform(() => services.firestoreSdk.deleteDoc(
        services.firestoreSdk.doc(services.db, 'events', item.id),
      ), 'eventDeleted');
    });
    row.append(details, actions);
    container.append(row);
  }
}

function renderTimings() {
  const container = $('#admin-timings');
  container.replaceChildren();
  if (!timings.length) {
    container.append(textElement('p', 'empty-message', t('noTimings')));
    return;
  }
  for (const item of timings) {
    const row = document.createElement('article');
    row.className = 'admin-row';
    const details = document.createElement('div');
    details.append(textElement('strong', '', item.name));
    details.append(textElement('p', '', `${item.day} · ${item.startTime}${item.endTime ? ` – ${item.endTime}` : ''}`));
    if (item.description) details.append(textElement('p', 'row-description', item.description));
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    addAction(actions, t('edit'), () => editTiming(item));
    addAction(actions, t('delete'), async () => {
      if (!window.confirm(t('confirmDeleteTiming', { name: item.name }))) return;
      await perform(() => services.firestoreSdk.deleteDoc(
        services.firestoreSdk.doc(services.db, 'poojaTimings', item.id),
      ), 'timingDeleted');
    });
    row.append(details, actions);
    container.append(row);
  }
}

function editEvent(item) {
  $('#event-id').value = item.id;
  $('#event-title').value = item.title || '';
  $('#event-date').value = item.eventDate || '';
  $('#event-start').value = item.startTime || '';
  $('#event-end').value = item.endTime || '';
  $('#event-description').value = item.description || '';
  $('#event-photo').value = item.photoUrl || '';
  $('#event-status').value = item.status === 'cancelled' ? 'cancelled' : 'published';
  $('#event-form-heading').textContent = t('editEvent');
  $('#event-submit').textContent = t('saveChanges');
  $('#event-cancel-edit').hidden = false;
  $('#event-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetEventForm() {
  $('#event-form').reset();
  $('#event-id').value = '';
  $('#event-status').value = 'published';
  $('#event-form-heading').textContent = t('addEvent');
  $('#event-submit').textContent = t('publishEvent');
  $('#event-cancel-edit').hidden = true;
}

function editTiming(item) {
  $('#timing-id').value = item.id;
  $('#timing-name').value = item.name || '';
  $('#timing-day').value = item.day || '';
  $('#timing-start').value = item.startTime || '';
  $('#timing-end').value = item.endTime || '';
  $('#timing-description').value = item.description || '';
  $('#timing-form-heading').textContent = t('editTiming');
  $('#timing-submit').textContent = t('saveChanges');
  $('#timing-cancel-edit').hidden = false;
  $('#timing-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetTimingForm() {
  $('#timing-form').reset();
  $('#timing-id').value = '';
  $('#timing-form-heading').textContent = t('poojaTimings');
  $('#timing-submit').textContent = t('addTiming');
  $('#timing-cancel-edit').hidden = true;
}

async function perform(operation, successKey) {
  showStatus('');
  try {
    await operation();
    showStatus(successKey);
  } catch (error) {
    showStatus('firebaseOperationError', { error: error.message }, true);
  }
}

function listenToCollection(collectionName, onData) {
  const { collection, onSnapshot } = services.firestoreSdk;
  const unsubscribe = onSnapshot(collection(services.db, collectionName), (snapshot) => {
    onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
  }, (error) => showStatus('loadCollectionError', { collection: collectionName, error: error.message }, true));
  unsubscribeData.push(unsubscribe);
}

function startDashboard() {
  clearSubscriptions();
  $('#login-panel').hidden = true;
  $('#access-panel').hidden = true;
  $('#dashboard').hidden = false;
  $('#admin-email').textContent = currentUser.email || '';
  showStatus('');

  listenToCollection('events', (items) => { events = items; renderEvents(); });
  listenToCollection('poojaTimings', (items) => { timings = items; renderTimings(); });
}

async function refreshAccess(user) {
  currentUser = user;
  stopDashboard();
  $('#login-panel').hidden = Boolean(user);
  $('#access-panel').hidden = true;
  if (!user) return;

  try {
    const token = await services.authSdk.getIdTokenResult(user, true);
    if (currentUser?.uid !== user.uid) return;
    const googleVerified = token.signInProvider === 'google.com'
      && token.claims.email_verified === true;
    const authorized = googleVerified && user.email === OWNER_EMAIL;
    if (!authorized) {
      $('#login-panel').hidden = true;
      $('#access-panel').hidden = false;
      accessMessageState = { key: 'ownerOnly', values: { email: OWNER_EMAIL } };
      $('#access-message').textContent = t(accessMessageState.key, accessMessageState.values);
      return;
    }
    startDashboard();
  } catch (error) {
    if (currentUser?.uid !== user.uid) return;
    $('#login-panel').hidden = true;
    $('#access-panel').hidden = false;
    accessMessageState = { key: 'permissionCheckError', values: { error: error.message } };
    $('#access-message').textContent = t(accessMessageState.key, accessMessageState.values);
  }
}

async function signOut() {
  try {
    await services.authSdk.signOut(services.auth);
  } catch (error) {
    showStatus('signOutError', { error: error.message }, true);
  }
}

$('#event-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { collection, addDoc, doc, updateDoc, serverTimestamp } = services.firestoreSdk;
  const id = $('#event-id').value;
  const photoUrl = $('#event-photo').value.trim();
  if (photoUrl && !/^https:\/\//i.test(photoUrl)) {
    showStatus('photoHttpsOnly', {}, true);
    return;
  }
  const data = {
    title: $('#event-title').value.trim(),
    description: $('#event-description').value.trim(),
    eventDate: $('#event-date').value,
    startTime: $('#event-start').value,
    endTime: $('#event-end').value,
    photoUrl,
    status: $('#event-status').value,
  };
  await perform(() => id
    ? updateDoc(doc(services.db, 'events', id), data)
    : addDoc(collection(services.db, 'events'), {
      ...data,
      createdAt: serverTimestamp(),
      createdBy: currentUser.uid,
    }), id ? 'eventUpdated' : 'eventPublished');
  if (!$('#dashboard-status').classList.contains('status-error')) resetEventForm();
});

$('#event-cancel-edit').addEventListener('click', resetEventForm);

$('#timing-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { collection, addDoc, doc, updateDoc, serverTimestamp } = services.firestoreSdk;
  const id = $('#timing-id').value;
  const data = {
    name: $('#timing-name').value.trim(),
    day: $('#timing-day').value.trim(),
    startTime: $('#timing-start').value,
    endTime: $('#timing-end').value,
    description: $('#timing-description').value.trim(),
    updatedAt: serverTimestamp(),
  };
  await perform(() => id
    ? updateDoc(doc(services.db, 'poojaTimings', id), data)
    : addDoc(collection(services.db, 'poojaTimings'), data), id ? 'timingUpdated' : 'timingAdded');
  if (!$('#dashboard-status').classList.contains('status-error')) resetTimingForm();
});

$('#timing-cancel-edit').addEventListener('click', resetTimingForm);

$('#google-sign-in').addEventListener('click', async () => {
  try {
    await services.authSdk.signInWithPopup(services.auth, services.googleProvider);
  } catch (error) {
    const panel = $('#login-panel');
    let message = panel.querySelector('.login-error');
    if (!message) {
      message = textElement('p', 'login-error', '');
      panel.append(message);
    }
    message.textContent = error.message;
  }
});
$('#access-sign-out').addEventListener('click', signOut);
$('#dashboard-sign-out').addEventListener('click', signOut);

const ownerEmailConfigured = OWNER_EMAIL
  && OWNER_EMAIL.includes('@')
  && !OWNER_EMAIL.startsWith('REPLACE_WITH');

if (!firebaseConfigured || !ownerEmailConfigured) {
  $('#configuration-message').hidden = false;
} else {
  getFirebase().then((connected) => {
    services = connected;
    $('#login-panel').hidden = false;
    services.authSdk.onAuthStateChanged(services.auth, refreshAccess);
  }).catch((error) => {
    $('#configuration-message').hidden = false;
    $('#configuration-message').append(textElement('p', 'login-error', error.message));
  });
}

initializeLanguage(() => {
  renderEvents();
  renderTimings();
  if ($('#event-id').value) {
    $('#event-form-heading').textContent = t('editEvent');
    $('#event-submit').textContent = t('saveChanges');
  } else {
    $('#event-form-heading').textContent = t('addEvent');
    $('#event-submit').textContent = t('publishEvent');
  }
  if ($('#timing-id').value) {
    $('#timing-form-heading').textContent = t('editTiming');
    $('#timing-submit').textContent = t('saveChanges');
  } else {
    $('#timing-form-heading').textContent = t('poojaTimings');
    $('#timing-submit').textContent = t('addTiming');
  }
  if (currentStatus) showStatus(currentStatus.key, currentStatus.values, currentStatus.isError);
  if (accessMessageState) {
    $('#access-message').textContent = t(accessMessageState.key, accessMessageState.values);
  }
});
