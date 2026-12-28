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

## Each video after that
1. New chat in the Project → "start" (or "start: <topic>")
2. Pick the topic (a number, "ok", or your own topic). That is the only approval
3. Wait for the delivery. If it stops on a blocker, do the one thing it asks, then type "continue"
4. Read "what I must confirm", watch the mp4 on your phone
5. Upload the mp4 to the portal for approval and posting
