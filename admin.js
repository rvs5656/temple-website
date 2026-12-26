import { firebaseConfigured } from './firebase-config.js';
import { getFirebase } from './firebase-client.js';

const $ = (selector) => document.querySelector(selector);
let services;
let currentUser;
let currentAdmin;
let events = [];
let timings = [];
let administrators = [];
let unsubscribeData = [];

function textElement(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = value;
  return node;
}

function showStatus(message, isError = false) {
  const status = $('#dashboard-status');
  status.textContent = message;
  status.classList.toggle('status-error', isError);
}

function clearSubscriptions() {
  unsubscribeData.forEach((unsubscribe) => unsubscribe());
  unsubscribeData = [];
}

function stopDashboard() {
  clearSubscriptions();
  $('#dashboard').hidden = true;
  $('#super-admin-panel').hidden = true;
}

function formatDate(dateString) {
  const [year, month, day] = (dateString || '').split('-').map(Number);
  if (!year || !month || !day) return 'Date not set';
  return new Intl.DateTimeFormat('en-IN', {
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
    container.append(textElement('p', 'empty-message', 'No events have been added yet.'));
    return;
  }
  for (const item of [...events].sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''))) {
    const row = document.createElement('article');
    row.className = 'admin-row';
    const details = document.createElement('div');
    details.append(textElement('strong', '', item.title));
    details.append(textElement('p', '', `${formatDate(item.eventDate)} · ${item.startTime || ''}${item.endTime ? ` – ${item.endTime}` : ''}${item.status === 'cancelled' ? ' · Cancelled' : ''}`));
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    addAction(actions, 'Edit', () => editEvent(item));
    if (item.status !== 'cancelled') {
      addAction(actions, 'Cancel', async () => {
        if (!window.confirm(`Cancel "${item.title}"?`)) return;
        await perform(() => services.firestoreSdk.updateDoc(
          services.firestoreSdk.doc(services.db, 'events', item.id),
          { status: 'cancelled' },
        ), 'Event cancelled.');
      });
    }
    addAction(actions, 'Delete', async () => {
      if (!window.confirm(`Permanently delete "${item.title}"?`)) return;
      await perform(() => services.firestoreSdk.deleteDoc(
        services.firestoreSdk.doc(services.db, 'events', item.id),
      ), 'Event deleted.');
    });
    row.append(details, actions);
    container.append(row);
  }
}

function renderTimings() {
  const container = $('#admin-timings');
  container.replaceChildren();
  if (!timings.length) {
    container.append(textElement('p', 'empty-message', 'No pooja timings have been added.'));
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
    addAction(actions, 'Edit', () => editTiming(item));
    addAction(actions, 'Delete', async () => {
      if (!window.confirm(`Delete "${item.name}"?`)) return;
      await perform(() => services.firestoreSdk.deleteDoc(
        services.firestoreSdk.doc(services.db, 'poojaTimings', item.id),
      ), 'Pooja timing deleted.');
    });
    row.append(details, actions);
    container.append(row);
  }
}

function renderAdministrators() {
  const container = $('#admin-users');
  container.replaceChildren();
  for (const account of administrators) {
    const row = document.createElement('article');
    row.className = 'admin-row';
    const details = document.createElement('div');
    details.append(textElement('strong', '', account.email));
    details.append(textElement('p', '', `${account.role === 'super-admin' ? 'Super Admin' : 'Content Admin'} · ${account.active ? 'Active' : 'Revoked'}`));
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    if (account.id !== currentUser.uid) {
      addAction(actions, account.active ? 'Revoke' : 'Restore', async () => {
        const nextActive = !account.active;
        await perform(() => services.firestoreSdk.updateDoc(
          services.firestoreSdk.doc(services.db, 'administrators', account.id),
          { active: nextActive },
        ), nextActive ? 'Administrator access restored.' : 'Administrator access revoked.');
      });
      addAction(actions, 'Remove', async () => {
        if (!window.confirm(`Remove ${account.email} from the administrator list?`)) return;
        await perform(() => services.firestoreSdk.deleteDoc(
          services.firestoreSdk.doc(services.db, 'administrators', account.id),
        ), 'Administrator removed.');
      });
    }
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
  $('#event-form-heading').textContent = 'Edit event';
  $('#event-submit').textContent = 'Save changes';
  $('#event-cancel-edit').hidden = false;
  $('#event-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetEventForm() {
  $('#event-form').reset();
  $('#event-id').value = '';
  $('#event-form-heading').textContent = 'Add an event';
  $('#event-submit').textContent = 'Publish event';
  $('#event-cancel-edit').hidden = true;
}

function editTiming(item) {
  $('#timing-id').value = item.id;
  $('#timing-name').value = item.name || '';
  $('#timing-day').value = item.day || '';
  $('#timing-start').value = item.startTime || '';
  $('#timing-end').value = item.endTime || '';
  $('#timing-description').value = item.description || '';
  $('#timing-form-heading').textContent = 'Edit pooja timing';
  $('#timing-submit').textContent = 'Save changes';
  $('#timing-cancel-edit').hidden = false;
  $('#timing-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetTimingForm() {
  $('#timing-form').reset();
  $('#timing-id').value = '';
  $('#timing-form-heading').textContent = 'Pooja timings';
  $('#timing-submit').textContent = 'Add timing';
  $('#timing-cancel-edit').hidden = true;
}

async function perform(operation, successMessage) {
  showStatus('');
  try {
    await operation();
    showStatus(successMessage);
  } catch (error) {
    showStatus(error.message, true);
  }
}

function listenToCollection(collectionName, onData) {
  const { collection, onSnapshot } = services.firestoreSdk;
  const unsubscribe = onSnapshot(collection(services.db, collectionName), (snapshot) => {
    onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
  }, (error) => showStatus(`Could not load ${collectionName}: ${error.message}`, true));
  unsubscribeData.push(unsubscribe);
}

function startDashboard(adminRecord) {
  clearSubscriptions();
  currentAdmin = adminRecord;
  $('#login-panel').hidden = true;
  $('#access-panel').hidden = true;
  $('#dashboard').hidden = false;
  $('#admin-email').textContent = currentUser.email || '';
  $('#super-admin-panel').hidden = adminRecord.role !== 'super-admin';
  showStatus('');

  listenToCollection('events', (items) => { events = items; renderEvents(); });
  listenToCollection('poojaTimings', (items) => { timings = items; renderTimings(); });
  if (adminRecord.role === 'super-admin') {
    listenToCollection('administrators', (items) => { administrators = items; renderAdministrators(); });
  }
}

async function refreshAccess(user) {
  currentUser = user;
  stopDashboard();
  $('#login-panel').hidden = Boolean(user);
  $('#access-panel').hidden = true;
  if (!user) return;

  try {
    const { db, firestoreSdk } = services;
    const snapshot = await firestoreSdk.getDoc(firestoreSdk.doc(db, 'administrators', user.uid));
    const record = snapshot.exists() ? snapshot.data() : null;
    const authorized = record
      && record.active === true
      && record.email === user.email
      && ['super-admin', 'content-admin'].includes(record.role);
    if (!authorized) {
      $('#login-panel').hidden = true;
      $('#access-panel').hidden = false;
      $('#access-message').textContent = `The Google account ${user.email || ''} is not authorized. Contact a Super Admin to request access.`;
      return;
    }
    startDashboard(record);
  } catch (error) {
    $('#login-panel').hidden = true;
    $('#access-panel').hidden = false;
    $('#access-message').textContent = `Could not verify your permissions: ${error.message}`;
  }
}

async function signOut() {
  try {
    await services.authSdk.signOut(services.auth);
  } catch (error) {
    showStatus(`Sign out failed: ${error.message}`, true);
  }
}

$('#event-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { collection, addDoc, doc, updateDoc, serverTimestamp } = services.firestoreSdk;
  const id = $('#event-id').value;
  const photoUrl = $('#event-photo').value.trim();
  if (photoUrl && !/^https:\/\//i.test(photoUrl)) {
    showStatus('Event photo links must use HTTPS.', true);
    return;
  }
  const data = {
    title: $('#event-title').value.trim(),
    description: $('#event-description').value.trim(),
    eventDate: $('#event-date').value,
    startTime: $('#event-start').value,
    endTime: $('#event-end').value,
    photoUrl,
    status: 'upcoming',
  };
  await perform(() => id
    ? updateDoc(doc(services.db, 'events', id), data)
    : addDoc(collection(services.db, 'events'), {
      ...data,
      createdAt: serverTimestamp(),
      createdBy: currentUser.uid,
    }), id ? 'Event updated.' : 'Event published.');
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
    : addDoc(collection(services.db, 'poojaTimings'), data), id ? 'Pooja timing updated.' : 'Pooja timing added.');
  if (!$('#dashboard-status').classList.contains('status-error')) resetTimingForm();
});

$('#timing-cancel-edit').addEventListener('click', resetTimingForm);

$('#administrator-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const uid = $('#administrator-uid').value.trim();
  const email = $('#administrator-email').value.trim();
  const role = $('#administrator-role').value;
  if (!uid || !email) return;
  await perform(() => services.firestoreSdk.setDoc(
    services.firestoreSdk.doc(services.db, 'administrators', uid),
    { email, role, active: true },
  ), 'Administrator authorized.');
  if (!$('#dashboard-status').classList.contains('status-error')) $('#administrator-form').reset();
});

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

if (!firebaseConfigured) {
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
