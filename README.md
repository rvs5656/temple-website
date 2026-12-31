# Sri Mahishasura Mardhini Devi Sannidhi

The existing static temple website uses HTML, CSS, and vanilla JavaScript modules. There is no npm install, build step, or application server. This Firebase integration keeps the current public layout and calendar, adds live Firestore events and pooja timings, and provides a single-owner admin dashboard. Photo uploads and Firebase Storage are not included.

## Existing implementation

- `index.html` contains the existing temple information, page sections, navigation, and gallery markup.
- `styles.css` provides the shared public-site and admin styling.
- `app.js` renders the event list, past-event archive, month calendar, timings, gallery, and mobile navigation. The calendar's appearance and month navigation remain client-side; the event data now comes from a live Firestore listener.
- `admin.html` and `admin.js` provide the Google sign-in, single-owner check, and event/timing management.
- `firebase-client.js` loads the Firebase JavaScript SDK modules from Google's CDN. `firebase-config.js` holds the browser configuration and owner email placeholders.
- `firebase-firestore.rules` is the server-enforced access policy.

Temple description and visit information remain in `index.html`. The existing timing area had no bundled timing records; it already rendered Firestore timings when configured. The gallery remains display-only and reads the public `photos` collection as well as one manually configured Google Drive preview. This adds no photo upload feature, Firebase Storage, or Firestore rule changes.

## Phase 1: display public Google Drive photos

The gallery includes manually configured Google Drive photos from `drive-gallery-config.js`. Each entry has a `fileId` and `title`, plus an optional `description`; the page generates the preview URL from the file ID. To add or remove a Drive photo, edit the `driveGalleryPhotos` array in that file. Add one object per photo, or delete its object to remove it:

```js
{
  fileId: 'YOUR_GOOGLE_DRIVE_FILE_ID',
  title: 'Photo title',
  description: 'Optional description',
}
```

Use the ID from the Google Drive file URL (the part after `/d/` and before the next `/`). Keep the existing photo entry if it should remain in the gallery. No Google Drive API, API key, OAuth, or backend is required. Each file must be shared publicly (for example, **Anyone with the link — Viewer**) for anonymous visitors to see it.

The gallery removes duplicate photos by Drive file ID or photo URL, including duplicates between the Drive configuration and existing Firestore gallery records. Drive photo loading and unavailable messages are handled per photo, so one unavailable file does not prevent the others from appearing.

The existing gallery styles, responsive layout, lazy loading, loading indicator, and unavailable-photo message are reused. The Drive preview is embedded in an iframe. Google may require sign-in if the file is not publicly shared, impose viewing/rate limits, or show Drive controls instead of a bare image. Because the preview is cross-origin, the page cannot verify whether the embedded content is the photo or a Google error/sign-in page; for high-traffic use, Drive is not a photo CDN.

To test, confirm that the file is shared publicly, serve the repository with the local server below, and open the site in signed-out desktop and mobile browsers. The frame should use the configured preview URL and show the actual photo without prompting for Google sign-in. This environment could not resolve `drive.google.com`, so anonymous image rendering could not be confirmed here.

The public website and admin dashboard support English and Kannada using the language toggle in the header. The selected language is remembered in the browser and shared between both pages. Interface text, accessible labels, date/month names, and calendar weekdays change language; event, pooja timing, and gallery content remains exactly as entered in Firestore.

## Firebase Console setup

1. Create a Firebase project and register a Web App.
2. `firebase-config.js` is now populated with the Web App configuration from **Project settings → General → Your apps**. These are public web-app identifiers, not service-account credentials.
3. In the same file, `OWNER_EMAIL` is set to `rvs5656@gmail.com`. Change it if your Firebase Google account uses a different address.
4. Open `firebase-firestore.rules` and make sure the email in `isOwner()` matches `OWNER_EMAIL` in `firebase-config.js`, then publish the entire file in **Firestore Database → Rules**.
5. In **Authentication → Sign-in method**, enable Google. Add `localhost` for local testing and `rvs5656.github.io` (or your custom domain) to **Authorized domains**.
6. Create a Cloud Firestore database. The rules below allow public reads of published events, timings, and existing gallery metadata; only the verified owner Google account can write events or timings. No administrator collection or client-side role assignment is used.

No service-account file, Firebase Admin SDK, Storage bucket, or billing setup is needed for this integration. Follow Firebase Console's current plan limits for Authentication and Firestore.

## Admin dashboard

Use the **Admin Login** link in the public site's footer or open `/admin.html`. Sign in with the verified Google account whose exact email is configured in both the client config and the Firestore rules. The dashboard appears only for that account. Other accounts are denied and can sign out.

The owner can add, edit, publish, cancel, and delete events, and add, edit, and delete pooja timings. Events marked `published` appear publicly and update live without a GitHub Pages redeployment; cancelled events remain visible only in the owner dashboard. Published past events stay in Firestore and appear in the existing public archive.

## Firestore data model

```text
events/{eventId}
  title: string
  description: string
  eventDate: "YYYY-MM-DD"
  startTime: "HH:MM"
  endTime: "HH:MM" | ""
  photoUrl: HTTPS URL | ""
  status: "published" | "cancelled"
  createdAt: timestamp
  createdBy: Firebase Auth UID

poojaTimings/{timingId}
  name: string
  day: string
  startTime: "HH:MM"
  endTime: "HH:MM" | ""
  description: string
  updatedAt: timestamp

photos/{photoId}
  Existing gallery records are public-read only. This project grants no photo writes.
```

New events are published immediately. To prepopulate timings, add documents using the `poojaTimings` fields above or use the dashboard. Existing static temple information does not need migration.

## Local testing

Serve the repository root with any static web server (ES modules do not work reliably from a `file://` URL), for example:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`, then test `/admin.html`. Add `localhost` to Firebase Authentication's authorized domains. After setting both email placeholders and publishing the Firestore rules, verify:

1. The owner can sign in and sees the dashboard; another Google account is denied.
2. The owner can create, edit, cancel/publish, and delete an event. Public event list, archive, and calendar update without refreshing the deployment.
3. The owner can create, edit, and delete pooja timings; the public timing section updates.
4. A signed-out visitor can read published events and timings but cannot write. A non-owner signed-in visitor is also denied writes.
5. Cancelled events are hidden from the public event list/calendar and remain visible in the owner's dashboard.

## GitHub Pages

The site uses root-relative file references suitable for a GitHub Pages project site. Keep `index.html` and its sibling JavaScript/CSS files in the published root. Publish from the repository's `main` branch and `/ (root)` in **Settings → Pages**. The site URL is `https://rvs5656.github.io/temple-website/`. Add `rvs5656.github.io` to Firebase Authentication's authorized domains; do not include the repository path there. For a custom domain, configure it in GitHub Pages and add that domain to Firebase's authorized list.

## Complete Firestore Security Rules

The file `firebase-firestore.rules` contains the complete rules to publish. Replace the owner-email placeholder before publishing:

```text
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    function isOwner() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email == 'rvs5656@gmail.com'
        && request.auth.token.firebase.sign_in_provider == 'google.com';
    }

    function validEvent(data) {
      return data.keys().hasAll([
          'title', 'description', 'eventDate', 'startTime', 'endTime',
          'photoUrl', 'status', 'createdAt', 'createdBy'
        ])
        && data.keys().hasOnly([
          'title', 'description', 'eventDate', 'startTime', 'endTime',
          'photoUrl', 'status', 'createdAt', 'createdBy'
        ])
        && data.title is string
        && data.title.size() > 0
        && data.title.size() <= 120
        && data.description is string
        && data.description.size() <= 2000
        && data.eventDate is string
        && data.startTime is string
        && data.endTime is string
        && data.photoUrl is string
        && (data.photoUrl == '' || data.photoUrl.matches('https://.*'))
        && data.status in ['published', 'cancelled']
        && data.createdAt is timestamp
        && data.createdBy is string;
    }

    function validTiming(data) {
      return data.keys().hasAll([
          'name', 'day', 'startTime', 'endTime', 'description', 'updatedAt'
        ])
        && data.keys().hasOnly([
          'name', 'day', 'startTime', 'endTime', 'description', 'updatedAt'
        ])
        && data.name is string
        && data.name.size() > 0
        && data.name.size() <= 100
        && data.day is string
        && data.startTime is string
        && data.endTime is string
        && data.description is string
        && data.updatedAt is timestamp;
    }

    match /events/{eventId} {
      allow read: if isOwner() || resource.data.status == 'published';
      allow create: if isOwner()
        && validEvent(request.resource.data)
        && request.resource.data.createdBy == request.auth.uid
        && request.resource.data.createdAt == request.time;
      allow update: if isOwner()
        && validEvent(request.resource.data)
        && request.resource.data.createdBy == resource.data.createdBy
        && request.resource.data.createdAt == resource.data.createdAt;
      allow delete: if isOwner();
    }

    match /poojaTimings/{timingId} {
      allow read: if true;
      allow create, update: if isOwner()
        && validTiming(request.resource.data)
        && request.resource.data.updatedAt == request.time;
      allow delete: if isOwner();
    }

    // The existing gallery remains public and read-only. No upload rules exist.
    match /photos/{photoId} {
      allow read: if true;
      allow write: if false;
    }
  }
}
```
