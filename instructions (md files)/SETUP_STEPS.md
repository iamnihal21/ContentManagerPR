# Set up "PropShort Studio" in claude.ai (about 5 minutes)

## 1. Create the Project
claude.ai → Projects → Create project → name it **PropShort Studio**.

## 2. Paste the instructions
Open the Project → "Instructions" (or "Set project instructions") →
paste the whole text of **00_PROJECT_INSTRUCTIONS.md** → Save.

## 3. Upload the files (Project knowledge / Files)
- 01_VIDEO_MASTER_PROMPT_V4.md
- 02_SCRIPT_MASTER_PROMPT.md
- 03_SCRIPT_RESEARCH_AND_FACTCHECK.md
- 04_VIDEO_QUALITY_RUBRIC.md
- the 6 pictures in the storyboards folder
- propshort-film-kit-v2.zip (in the main project folder). If the Project refuses the zip,
  skip it here and drag it into each new chat instead.

## 4. Turn on the tools (claude.ai → Settings)
- Capabilities → **Code execution and file creation**: ON
  (and allow network access for package managers, so it can install the kit's tools)
- **Web search**: ON
- Connectors → **ElevenLabs**: connect / sign in again
- Usage → **Extra usage**: keep OFF, so nothing is charged beyond your Pro plan

## 5. First test
New chat inside the Project → type **start**.
It shows 5 real estate stories and waits for your pick. After you pick, it runs script, voice, storyboards and film by itself and ends with the mp4 and a short report.

## 6. Video storage: Backblaze B2 (once, about 10 minutes, free)
The portal keeps the finished videos here at full quality, one file each. The first 10 GB are free, no card needed. Your social accounts are not connected to it: it only holds the video files.
1. backblaze.com → Sign up for **B2 Cloud Storage** → confirm your email.
2. **Buckets → Create a Bucket**: a unique name (for example `propshort-videos-2026`), Files in Bucket: **Private** → Create. On the bucket card, note the **Endpoint** (it looks like `s3.us-west-004.backblazeb2.com`).
3. **Application Keys → Add a New Application Key**: name `propshort-portal`, Allow Access to Bucket(s): only that bucket, **Read and Write** → Create New Key. The keyID and applicationKey show only once: keep this tab open for step 5.
4. Let your portal's web page read and upload files in the bucket (CORS, once). This is what lets the Inbox send a video on to YouTube and lets drag-drop work. Backblaze's help pages don't say whether the website's simple CORS option allows uploads, so set it with their command-line tool, on your own computer:
   1. Make a second, temporary key: **Add a New Application Key**, name `cors-setup`, Allow Access to Bucket(s): **All**, Read and Write.
   2. In a terminal: `pipx install b2` (or `pip install --user b2`), then `b2 account authorize` and type the temporary keyID and key when it asks.
   3. Save this as `rules.json`, with your portal address:
      ```json
      [{"corsRuleName": "propshort-portal",
        "allowedOrigins": ["https://your-portal.vercel.app"],
        "allowedOperations": ["s3_get", "s3_head", "s3_put"],
        "allowedHeaders": ["content-type"],
        "exposeHeaders": ["etag"],
        "maxAgeSeconds": 3600}]
      ```
   4. `b2 bucket update --cors-rules "$(cat rules.json)" --lifecycle-rule '{"daysFromHidingToDeleting":1,"daysFromUploadingToHiding":null,"fileNamePrefix":""}' <your-bucket-name> allPrivate`
      (the lifecycle part makes the bucket keep only the last version of each file, so the 14-day cleanup really frees space; a new bucket keeps all versions)
   5. `b2 account clear`, then delete the `cors-setup` key on the Application Keys page.
5. Vercel → the portal project → **Settings → Environment Variables**, add (do not paste them in any chat):
   - `B2_S3_ENDPOINT` = the endpoint from step 2
   - `B2_BUCKET` = the bucket name
   - `B2_KEY_ID` = the keyID
   - `B2_APPLICATION_KEY` = the applicationKey

   Save, then **Redeploy**.

## 7. Connect the Project to the portal (once)
1. Live portal → **Inbox → Connect Claude → Make the connector address** → Copy (it shows once; treat it like a password). Keep it in your password manager: every Claude account that uses the Project needs this same address.
2. claude.ai → **Customize → Connectors** (older menus: Settings → Connectors) → **Add custom connector** → name **PropShort portal** → paste the address → no sign-in → Add.
3. claude.ai → **Settings → Capabilities** → Code execution and file creation → network access: **Package managers and specific domains** → add the B2 endpoint from step 6 to the additional allowed domains (the Connect Claude window shows it with a copy button).
4. In the Project, replace 00_PROJECT_INSTRUCTIONS.md with the newest version, and in a chat turn the **PropShort portal** connector on in the tools menu.

## 8. Copy the Project to another Claude account (same quality)
claude.ai cannot move a Project between accounts, so you build the same Project again. The videos come out the same only if every piece is the same:
1. **Before you copy:** in the old Project, ask Claude: "List every rule or preference from our chats that is not written in the Project files." Add anything it finds to 00_PROJECT_INSTRUCTIONS.md, because old chats and the Project's memory do not move to the other account.
2. **The same instructions:** paste the newest 00_PROJECT_INSTRUCTIONS.md. If you ever edited the instructions inside claude.ai, copy that text from the old Project instead, so nothing differs.
3. **The same files:** 01 to 04, the 6 storyboard pictures and propshort-film-kit-v2.zip (sections 2 and 3).
4. **The same settings:** section 4: code execution and file creation ON, network access, web search ON, extra usage OFF.
5. **The same voice:** connect ElevenLabs while signed in to the same ElevenLabs account. The voice lives in that account; another ElevenLabs account would not have it.
6. **The same model:** in each new chat, pick the same Claude model (and the same thinking setting) you use in the old account. The model matters more for quality than anything else here.
7. **The portal:** add the PropShort portal connector with the same address (section 7, steps 2 to 4) and allow the B2 domain.
8. **Test:** write "check the portal", then make one video and compare it with one from the old account.

## Each video after that
1. New chat in the Project → "go" / "start" (or "start: <topic>")
2. Pick the topic (a number, "ok", or your own topic). That is the only approval in the chat
3. Claude makes the video and its thumbnail and sends both to the portal by itself, at full quality
4. Portal → **Inbox**: watch it, check the facts it flags, choose the accounts, tap **Approve**. The portal posts it (now or at the time you pick)
5. Want changes? Tap **Ask for changes** in the Inbox, then write **fix** in the same Claude chat: Claude reads your notes from the portal and sends the new version to the Inbox

Old videos clean themselves up: two weeks after a video leaves the Inbox (and its posts are out), the portal deletes its files from B2, so the free 10 GB never fills up. The originals stay in the Claude chat.
