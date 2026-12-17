# Sharing a decision

Use sharing when it helps someone act with another person. First establish [what the tool helps them decide](DECISION_VALUE.md). This helper is available to the portfolio. It runs only where an owner opts in.

Load `/assets/tool-share-v1.js` as a deferred script. `ToolShareV1.url('/tool/', {item: publicId})` builds an origin-bound link from explicit public state. Each owner must allowlist fields, validate IDs on both ends and handle missing or expired evidence. Do not pass location histories, precise coordinates, account identifiers, private inputs, unfiltered queries or storage. Keep the recipient’s preferences intact.

Call `send({title,url}, textarea)` on a user gesture or `copy(value, textarea)` on an explicit copy action. Supply a hidden readonly textarea to recover from denied clipboard access. Cancellation must stop the share. A copy event measures intent only.

Use `card({label,title,answer,detail,dated,footer,paint})` and `download(canvas, filename)` for a dated snapshot. Show the source time and qualify forecasts. A link should reopen current evidence.

`embed('/embed/tool/', {item: publicId}, title, height)` produces iframe markup. Only offer it after the owning tool supplies a real, narrow, noindex document. Check framing headers, source time, failure states and a normal link to the full tool. Keep the frame free of advertising, analytics and stored preferences. Verify deployed markup before distribution.
