# Turning on login and cloud history (free)

Until this is done, the History feature still works, but saved screenings stay in the browser they were saved in. The steps below move them to an online account. They use Firebase's free Spark plan. No card is asked for.

1. Go to https://console.firebase.google.com and sign in with a Google account. Click Create a project, give it a name (for example dyslexia-screening), and turn Google Analytics off.
2. In the project, open Build, then Authentication, click Get started. Under Sign-in method, choose Email/Password and switch on the first toggle only. Save.
3. Open Build, then Firestore Database, click Create database. Choose Standard edition, pick a location close to you (for India, asia-south1 Mumbai), and start in production mode.
4. In Firestore, open the Rules tab. Delete what is there, paste the full contents of firestore.rules from this repository, and click Publish.
5. Open Authentication, then Settings, then Authorized domains. Click Add domain and enter kgunashekarnaidu.github.io (no https, no path).
6. Open Project settings (the gear icon), scroll to Your apps, click the web icon </>, give the app a name, and skip Firebase Hosting. Firebase shows a block of code with firebaseConfig. Copy the values.
7. Open docs/js/firebase-config.js and replace the line `window.FIREBASE_CONFIG = null;` with:

```
window.FIREBASE_CONFIG = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  appId: "..."
};
```

8. Commit and push. When the Actions run turns green, open the site, run a screening, tick the box and create an account.

## Notes

The apiKey in this file is not a secret. Firebase web keys identify the project. What protects the data is the rule you published in step 4, which lets each account read and delete only its own records.

The free plan allows far more than a class project needs (about 50,000 reads and 20,000 writes a day).

A saved record holds the child code, age, note, scores and model set, and the child's name and sex if they were filled in. It never holds pictures, eye-tracking files or file names. The name is optional. Whenever `firestore.rules` changes (it did when name and sex were added), paste the new version into the Rules tab and click Publish again, before saving a name.

To check the rules work: log in, save one screening, then open the Firestore Data tab. You should see users, then your user id, then screenings, with one document.
