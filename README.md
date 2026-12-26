# Sri Mahishasura Mardhini Devi Sannidhi

A static temple website built with HTML, CSS, and browser JavaScript modules. There is no npm install, build step, or application server. GitHub Pages serves the public website; Firebase Authentication and Cloud Firestore provide Google sign-in and managed content.

## What is included

- Public home, temple information, pooja timings, event list and archive, monthly events calendar, photo gallery, and contact/visit sections.
- `/admin.html` Google sign-in and role-aware dashboard for events and pooja timings.
- Super Admin tools to authorize or revoke other Super Admins and Content Admins.
- Firestore rules that permit public reads, but require an active administrator record for content writes.
- Photo upload code is intentionally not enabled. The gallery can display HTTPS photo records, but no Storage bucket is created and the dashboard cannot upload or delete images yet.

## Free services and photo-storage decision

| Service | Intended use | Cost / setup note |
| --- | --- | --- |
| GitHub Pages | Static website hosting and HTTPS | Available without charge for public repositories. GitHub Pages on private repositories may require a paid GitHub plan. |
| Firebase Authentication | Google sign-in | Google-provider sign-in can be used on Firebase's no-cost plan, subject to current Firebase terms and quotas. |
| Cloud Firestore | Events, timings, and admin records | Can be used on the Spark plan within its current quotas. Check the Firebase console for current limits and usage. |
| Firebase Storage | Photo uploads | **Not enabled.** Firebase Storage bucket billing requirements have changed over time and can require a billing account/Blaze plan, including for some new projects. I could not verify the current bucket eligibility or pricing from this environment. Do not create a bucket, enable billing, or deploy Storage rules until you have checked the current Firebase console pricing and explicitly chosen this option. |

No paid service or billing account is enabled by this project. For a no-billing launch, leave photo uploads disabled. A practical alternative is to add optimized, appropriately licensed images to the website repository and link them from the gallery, accepting that updates then require editing and publishing the site. If you need an admin upload workflow, first select and verify a storage provider and its pricing; the frontend alone cannot securely make private uploads public without an authorized storage service.

Firebase web configuration in `firebase-config.js` contains public project identifiers, not administrator credentials. Firestore rules are the access boundary; never put a service-account key, private key, or secret in the website.

## Local preview

1. Create a Firebase project (or skip Firebase to preview the static page).
2. Copy the web-app configuration into `firebase-config.js`.
3. Serve this folder using any static file server, for example `python3 -m http.server 8000`, and visit `http://localhost:8000`. ES modules should not be tested by opening the HTML directly using a `file://` URL.
4. Without Firebase settings the public design still loads, with messages where live events and timings will appear.

## Create and configure Firebase

1. In the Firebase console, create a project. Review the current plan and quotas; this project does not opt into billing.
2. Register a Web App and copy its Firebase configuration into `firebase-config.js`. The Firebase API key and app identifiers are expected to be public browser configuration. Do not add service-account credentials.
3. Under **Authentication → Sign-in method**, enable Google. Add the website's hostname (for example, `rvs5656.github.io`) and any custom hostname to the authorized domains.
4. Under **Firestore Database**, create a database. Choose its region carefully; Firestore location is difficult to change later.
5. Open the Firestore **Rules** tab, replace its contents with `firebase-firestore.rules`, then publish the rules.
6. Do not enable Storage for this version. Verify current Firebase Storage requirements and pricing first; see the section above.

## Bootstrap and manage administrators

Roles are stored as Firestore documents at `administrators/{Firebase Auth UID}`:

```text
email: "admin@example.com"
role: "super-admin" | "content-admin"
active: true | false
```

Only a trusted Super Admin can manage other administrator records from the dashboard. Adding an account requires its owner to sign in once with Google first, so Firebase Authentication has created a user and UID.

To bootstrap the first Super Admin:

1. Deploy the Firestore rules.
2. Sign in to `admin.html` with the intended Google account. It will show that the account is not authorized; this is expected.
3. In Firebase **Authentication → Users**, copy that account's UID.
4. In Firestore, create collection `administrators` and a document whose document ID is exactly the UID. Set `email` to the exact Google account email, `role` to `super-admin`, and `active` to `true`.
5. Reload `admin.html`. The Super Admin can now authorize other signed-in users by UID and email, assign a role, and revoke or restore access.

The rules prohibit an administrator from changing or deleting their own administrator record. At least one other Super Admin should be available before revoking an administrator. To revoke the last Super Admin, use a trusted project owner in the Firebase console; do not loosen the published security rules.

## Firestore data model

```text
events/{eventId}
  title, description, eventDate (YYYY-MM-DD), startTime, endTime,
  photoUrl (optional HTTPS URL), status ("upcoming" | "cancelled"),
  createdAt, createdBy

poojaTimings/{timingId}
  name, day, startTime, endTime, description, updatedAt

photos/{photoId}
  photoUrl (HTTPS URL), caption, createdAt, createdBy

administrators/{authUid}
  email, role ("super-admin" | "content-admin"), active
```

Past events stay in Firestore and appear in the public archive; cancellation is also retained as an event status. Recurring events and photo uploads are not implemented.

## Publish with GitHub Pages

1. Create a GitHub repository. For free GitHub Pages, make it **public**; GitHub Pages for private repositories can require a paid plan. A public repository makes all website source files and Firebase browser configuration visible, so never commit secrets.
2. Upload the site files to the repository's default branch, keeping `index.html` in the repository root. The required files are `index.html`, `styles.css`, `app.js`, `firebase-config.js`, `firebase-client.js`, `admin.html`, `admin.js`, `firebase-firestore.rules`, and `README.md`.
3. In the repository, open **Settings → Pages**. Choose **Deploy from a branch**, select the default branch and the `/ (root)` folder, then save.
4. Wait for the Pages deployment to finish. The project site is normally `https://OWNER.github.io/REPOSITORY/`; use its hostname (not the repository path) in Firebase's authorized domains.
5. Complete Firebase setup and bootstrap the Super Admin as described above.

For a custom domain, add it in **Settings → Pages**, create the DNS records GitHub specifies at your domain provider, wait for DNS to propagate, and enable **Enforce HTTPS** once available.

Updating a static page requires committing or uploading the changed files to the Pages branch. Firestore content changes appear without republishing the site.
