# Connect the Firebase database (one time)

After this, your folders and tasks are saved in your own online database, and you see the
same tracker on every device where you sign in. The free Spark plan is enough, with no card needed.

## 1. Create the Firebase project
1. Open <https://console.firebase.google.com/> and sign in with your Google account.
2. Click **Create a project** (or **Add project**).
3. If you already made `Studio Tracker` in Google Cloud, choose the option to **add Firebase to an
   existing Google Cloud project** and pick it. Otherwise type `Studio Tracker` as a new name.
4. Google Analytics is not needed; turn it off. Finish creating the project.

## 2. Turn on Google sign-in
1. In the left menu open **Authentication** and click **Get started**.
2. Under **Sign-in method**, choose **Google**, switch on **Enable**, pick your support email, **Save**.
3. To sign in with an email and password too, click **Add new provider**, choose **Email/Password**,
   switch on the first **Enable** (not "Email link"), and **Save**.
4. Open **Settings > Authorized domains**. If `localhost` is not listed, click **Add domain** and add `localhost`.

## 3. Create the database
1. In the left menu open **Firestore Database** and click **Create database**.
2. Keep the database ID as `(default)`, and the Standard edition if asked.
3. Pick a location near you (for India: `asia-south1`, Mumbai). It cannot be changed later.
4. Choose **production mode** and create it.

## 4. Publish the privacy rules
1. In Firestore, open the **Rules** tab.
2. Delete what is there, paste everything from `firestore.rules` in this folder, and click **Publish**.

These rules let each signed-in person reach only their own tasks. Do not use "test mode" rules:
they would let anyone read and delete your data.

## 5. Copy the connection values
1. Click the gear next to **Project Overview**, then **Project settings**.
2. Under **Your apps**, click the web icon `</>`, name it `Studio Tracker`, and register it.
   Leave Firebase Hosting unticked for now.
3. Firebase shows a block called `firebaseConfig`. Copy its values into the `firebase` part of `config.js`.

These values are safe to publish. They only say which database to talk to; the rules above protect
the data. Never put a **service account key** or a **client secret** in this folder.

## 6. Sign in
Reload <http://localhost:5173>, click **Create an account** (or **Continue with Google**), and choose what to start with:
everything in this browser, only your folders, or empty.

After creating your account you can stop anyone else from making one: **Authentication > Settings >
User actions**, untick **Enable create (sign-up)**.

## Using it on other devices
`localhost` only works on this computer. To open the tracker anywhere, the site also has to be hosted
online. Add the hosted address under **Authentication > Settings > Authorized domains** too.

## How it behaves
- Changes appear on your other open devices within a moment.
- It keeps working offline and syncs when you are back online. The first sign-in on a device needs internet.
- The bottom of the sidebar shows **Synced**, **Saving…** or **Offline**.
- If two devices change the same field of the same task, the last change wins.
