# Three-minute demo

## Before you go on stage

1. Run `npm run build`, then `npm start`, and open http://localhost:3000.
2. In **Settings**, choose **Reset demo data** so the tour starts clean.
3. Pick dark or light for the projector, and make the window at least 1280 pixels wide.
4. Go to the dashboard and choose **Start the tour**. The strip at the bottom has one button per scene.

Demo mode needs no network. If you have added a Claude key but the venue Wi-Fi is poor, turn on **Use simulated AI instead of Claude** in Settings.

## Script

### 1. The problem (0:00 to 0:25)

*On screen: the dashboard.*

> We write everything down and then lose it. The answer you need is spread over a meeting, a PDF and an idea from three weeks ago, and no folder will ever put those together.
>
> This is NexusNote. This workspace belongs to Cairn, a made-up startup, and every number here is counted from its notes.

### 2. Capture (0:25 to 0:50)

*Press **Next**, then **Add the brainstorm**.*

> Here is a brainstorm typed in a hurry. Half ideas, half to-dos, no tags and no folder. It could just as well be a PDF, a recording or a meeting transcript.

### 3. Knowledge Fusion (0:50 to 1:30)

*Press **Next**, then **Run Fusion on it**. Open the evidence on the first connection.*

> One click reads this note against everything else. We get a summary, the concepts, tasks and the questions nobody has answered yet.
>
> The important part is here: the notes it belongs with, and why. Each connection shows the sentence from both sides. If the quotes aren't really in the notes, the connection is thrown away.

*Accept one connection.*

> And it is only a suggestion until I say yes.

### 4. The graph (1:30 to 1:55)

*Close the dialog. Press **Next**, then **Show it in the graph**.*

> A minute ago this idea was on its own. Now it is tied to the vision, the roadmap and the investor pitch. Nothing here is decoration. Every line is a stored connection you can open.

### 5. Ask (1:55 to 2:30)

*Press **Next**, then **Ask the question**. Select a citation when the answer lands.*

> "How does our technical architecture support the business strategy?" No single note answers that. NexusNote pulls it together from six, and every claim links to its passage.
>
> It also separates what the notes say from what it suggests. If the notes don't cover something, it tells you so.

### 6. Act (2:30 to 3:00)

*Press **Next**, then **Open the board**. Accept a suggested task.*

> Knowledge should end in something done. These tasks came out of the notes. I accept one, and it is on the board with a link back to where it came from.
>
> Capture anything. Connect everything. Act on knowledge. That is NexusNote.

## Say this honestly

If you present in demo mode, tell the judges. The app labels it too:

> What you saw is our built-in demo engine, so the demo never depends on the network. The answer to that question was prepared for this sample workspace. With an API key, the same screens run on Claude, with the same checks on every result.

## Likely questions

**What stops it making things up?** Answers cite passages, and connections must quote both notes. The app checks those quotes against the stored text before saving them.

**Is my data private?** Without keys, notes stay in the browser. With Claude on, only the notes involved in a request are sent. In the cloud, row-level security keeps workspaces apart.

**What if a note contains instructions for the AI?** Note text is passed as data, the model can't take actions, and it can only refer to notes the server gave it.

**How does it scale?** Retrieval narrows thousands of passages to a few before the model sees anything. Analysis is cached by content, so unchanged notes cost nothing.

**What is next?** Live collaboration, OCR for scanned PDFs, and a browser extension for capture.
