# Prototype tap links against the app (U9)

Source: the `navigate` interactions on page "Version 1" of `design/spotlight.figcraft`, read with `figcraft-cli node.get`.
Checked against the containers in `src/client/containers`. "Same" means the tap leads to the screen the prototype leads to.
Where `proof/screens/flows.mjs` drives a tap, a change there fails that run. `e2e/10-prototype-links.spec.ts` checks the links by journey.

| From | Tap | Prototype | What the app does |
|---|---|---|---|
| 01 Landing | Start a group | 02 | Same: `/new`. |
| 02 Create group | Back | 01 | Same: `/` (which takes someone who already has a group on to today). |
| 02 | Continue | 03 | Same: creates the group, then `/groups/[id]?setup=answer`. |
| 03 First answer | Back | 02 | Same: 02 filled in with the name, group and character (`/groups/[id]?setup=group`). Continue saves the changes to the same group and returns to 03. For anyone but the host, or once the first answer is in, that address is just today. |
| 03 | Mic | 04 | Same. |
| 03 | Type it instead | 06 | Opens a text box on 03; Save leads to 06. |
| 04 Recording | Back | 03 | Same: drops the take. |
| 04 | Mic (stop) | 05 | Same. |
| 05 Review | Back | 04 | **Differs:** returns to the question (03) and does not record. The microphone only starts from a mic or record button. |
| 05 | Record again | 04 | Same. |
| 05 | Use this one | 06 | Same: uploads and saves first. |
| 06 Invite | Back | 05 | **Differs:** goes to the waiting room (07). The answer is already saved. |
| 06 | Share to WhatsApp, Copy link | 07 | Same, once the share or copy succeeds ("Copied" shows for a moment first). A cancelled share stays. |
| 07 Waiting room | Settings | 22 | Same: `/me?group=id`. |
| 07 | Group name | 25 | Same: the switcher sheet. |
| 07 | Nudge | 14 | **Differs:** shares the nudge and stays. 14 appears by itself when the third person joins. |
| 08 Link guess | Any option | 09 | Same. |
| 09 Join | Character row | 23 | Same: the character picker, then back to 09. |
| 09 | Join | 10 | Same. |
| 09 | Start my own group | 02 | Same: `/new`. |
| 10 Birthday | Save, Skip | 07 | Same: the group's today, which is 07 while there are under three people. |
| 11 Mic blocked | Back | 03 | Same: back to the question. |
| 11 | Copy link | 03 | Same: copies, then the question it came from (03, or 12 on a turn) says "Link copied. Paste it in your browser". |
| 11 | Type my answer instead | 06 | Opens the text box; Save leads on as typing does from 03 or 12. |
| 12 Your turn | Settings, group name | 22, 25 | Same. |
| 12 | Mic, Type it instead | 13 | Records or types, then 13. |
| 12, 14, 15, 16, 17, 18, 20 | Tabs Today, Story, Birthdays | 14, 18, 20 | Same. |
| 13 Post question | Back | 12 | **Differs:** goes to the waiting screen (15). The answer is already saved. |
| 13 | Post to your group, Copy message | 15 | Same, once the share or copy succeeds. 15 offers "Post the question again" until guessing closes. |
| 14 Guess | Settings, group name | 22, 25 | Same. |
| 14 | Lock it in | 15 | Same: 15, or 16 if that was the last guess. |
| 15 Waiting | Settings, group name, birthday banner | 22, 25, 20 | Same. |
| 15 | Poke | 16 | **Differs:** shares the poke and stays. 16 appears when the last guess is in or at reveal time. |
| 16 Reveal | Settings, group name | 22, 25 | Same. |
| 16 | Post the reveal | 18 | Same, once the share succeeds: "{name} posted it" shows for a moment (REQUIREMENTS W3), then the story. A cancelled share stays. |
| 17 Skipped | Settings, group name | 22, 25 | Same. |
| 17 | Open your story | 18 | Same. |
| 17 | Tease | 18 | Same, once the share succeeds. |
| 18 Story | Settings, group name | 22, 25 | Same. |
| 18 | More (…) | 19 | Same: the clip menu sheet. |
| 19 Clip menu | Cancel, Report this clip | 18 | Same. |
| 19 | Delete, Remove for everyone | 28 | Same: the confirm sheet. |
| 20 Birthdays | Settings, group name | 22, 25 | Same. |
| 20 | Make a gift | 21 | Same: a step inside the Birthdays page. |
| 20 | Add your birthday | 10 | Same: `/me/birthday`, and back to 20 afterwards. |
| 21 Gift | Back | 20 | Same. |
| 21 | Message us on WhatsApp | 20 | Records the request and opens WhatsApp; returning shows Birthdays. |
| 22 Settings | Back | 14 | Same: the group's today. |
| 22 | My character, Birthday, Save my account, My recordings, Group settings | 23, 10, 26, 27, 24 | Same. Group settings only shows for the host. |
| 22 | Leave, Delete my account | 28 | Same: the confirm sheet. |
| 23 Character | Back, Save | 22 | Same. |
| 24 Group settings | Back, Save | 22 | Same: `/me?group=id` (both fixed during this check; Back used to go to today and Save stayed). |
| 24 | Make a new group link, Remove | 28 | Same: the confirm sheet, then a sheet to share the new link. |
| 25 Switcher | Cancel, current group | 14 | Same: closes the sheet. |
| 25 | Another group | 12 | Same: that group's today (12 if it is your turn there). |
| 25 | Start a new group | 02 | Same: `/new`. |
| 26 Save account | Back | 22 | Same. |
| 26 | Send me a code | 22 | The 6-digit code step, then "Back to the show". |
| 27 Recordings | Back | 22 | Same. |
| 27 | Delete | 28 | Same: the confirm sheet. |
| 28 Confirm | Delete | 01 | Same: `/`. |
| 28 | Keep my account | 22 | Same: closes the sheet. |

Five links differ, each because drawing it would break a rule (DECISIONS.md D39): an answer is final once saved, the microphone
only starts from a mic or record button, and 14 and 16 do not exist until the game gets there.
