# Wild Force Complete Chat Prototype Acceptance

## Scope

- Date: 2026-07-31 (Asia/Shanghai)
- Manual URL: `http://127.0.0.1:8770/prototypes/chat-a/`
- Repeatable browser gate: `node scripts/verify-chat-browser.mjs` starts its own temporary localhost server.
- Runtime observed: Node.js v24.15.0, agent-browser 0.31.1 with Chromium.
- Surface: complete local front-end demonstration only; no production account, model, knowledge base, network search, cloud history, remote citation, or persistence is connected.

## Executable Gates

| Command | Observed result |
| --- | --- |
| `node scripts/verify-chat-prototype.mjs` | Exit 0; semantic structure, 7 states, approved copy, local-only boundary, tokens, menu, dialog, mobile drawer, touch and accessibility contracts passed. |
| `node --check prototypes/chat-a/app.js` | Exit 0; no syntax error. |
| `node --check scripts/verify-chat-browser.mjs` | Exit 0; browser acceptance harness parses. |
| `node scripts/verify-chat-browser.mjs` | Exit 0; all desktop, short-viewport, mobile, interaction, focus, reduced-motion and page-error assertions passed. |
| `node scripts/verify-login-prototypes.mjs` | Exit 0; all login/reference regression checks passed. |
| `git diff --check` | Exit 0; no whitespace error. Line-ending conversion warnings only. |

## Browser Acceptance

### Seven URL states

At both 1440×1000 and 390×844, the following hashes restored the matching visible view after navigation or reload:

- `#welcome`
- `#answer`
- `#generating`
- `#failure`
- `#conflict`
- `#safety`
- `#model`

For every state at both widths:

- body scroll width equalled viewport width;
- the composer bottom remained at or above the viewport bottom;
- no page error was reported by Chromium;
- the visible state had a unique heading and hidden states remained inert.

### Welcome and ordinary answer

- Welcome displayed the brand title, four real recommendation rows and composer in the 1440×1000 and 390×844 first view.
- The first recommendation opened `#answer` and moved focus to `#answer-question`.
- Direct `#answer` restoration preserved the editing-style reading column without message bubbles.
- `SOURCES / 02` expanded to exactly two entries; both contained the explicit label `演示来源` and no navigable remote URL.
- Empty composer submission stayed in the current state and displayed a corrective inline error.
- Enter and Shift+Enter behavior remained covered by the prior keyboard acceptance and unchanged implementation contract.

### Generating, stop, failure and retry

- `#generating` initially showed an enabled “停止生成” control and an active evidence-checking status.
- After stopping, the status contained `生成已停止`, displayed content remained, and the stop button became disabled.
- `#failure` preserved the question and explained that retry would not create another user message.
- “重新尝试” changed the URL to `#generating` and moved focus to `#generating-title`.

### Conflict, safety and model supplement

- Conflict displayed claim A, claim B, evidence-strength notes, `两种说法为什么冲突`, and a current judgment; at 390px the comparison became one column.
- Safety displayed an immediate stop instruction, a specific professional-evaluation signal row and the boundary of what Aye cannot do; danger color remained limited to text and one hairline.
- Model supplement explicitly said the evidence was insufficient and `无法可靠判断`, then separated `已检查`, `还缺什么` and a clearly labelled general-principle supplement.
- Visual inspection found no wolf hero, persistent WebGL, dark dashboard slab, thick card shadow, or large orange surface in the reading area.

### Feedback and dialogs

- “需改进” opened the native feedback dialog and focused its heading.
- Empty submit kept the dialog open, displayed `请至少选择一个需要改进的原因。`, and focused the first checkbox.
- Selecting `依据不足` allowed local submission; the dialog closed and focus returned to “需改进”.
- At 390px the dialog measured 352px within the 390px viewport and used a one-column checkbox list with no horizontal overflow.

### Session and identity demonstrations

- The saved demonstration answer row exposed a persistent low-contrast “更多” control; the `DEMO STATES` rows are state navigation, not saved history rows.
- Session-menu Escape closed the menu and restored focus to its trigger.
- Cancel deletion preserved the row and restored focus; confirm deletion hid the row, returned to `#welcome`, and moved focus to the still-operable “新建对话”.
- Rename changed the current-page demonstration title to `新手力量训练安排`.
- Guest mode hid the history from the accessibility tree, changed the account label to `游客模式`, and kept “新建对话” operable.
- Login demonstration restored the history and `已登录演示` label.

### Desktop sidebar

- Expanded width measured 272px; collapsed width measured 72px.
- Both the rail arrow and the independent topbar `展开会话` control restored the 272px sidebar.
- At 1024×1000, collapsed and expanded states kept body width equal to the viewport and the composer operable.
- Menu Escape and dialog focus restoration remained functional with the sidebar expanded.

### Mobile drawer

- At 390×844 and 720×500, the desktop rail was replaced by a single-column workspace and a topbar `会话` button.
- The closed drawer was inert and marked hidden from assistive technology.
- Opening produced a 288px left drawer plus a clickable right-side backdrop and focused the drawer close button.
- Tab from the final drawer control wrapped to the brand link; Shift+Tab from the brand link wrapped to the final control.
- Escape, close button and backdrop all closed the drawer; Escape and backdrop restored focus to the topbar entry.
- Selecting a state or saved answer closed the drawer first, then changed the view and focused the new page heading.
- In guest mode, the open drawer hid history but retained “新建对话”.

### Short viewport and reduced motion

- At 720×500, body width was 720px, body height was 500px, composer bottom was exactly 500px, and the reading view remained independently scrollable.
- At `prefers-reduced-motion: reduce`, the drawer transition and generation scan resolved to `1e-05s`; opening, closing, stop and retry remained operable.

### Skip link and visible focus

- First Tab from page load focused `跳到聊天内容`.
- Activating the skip link focused `#main-content`.
- All tested buttons, menus, dialog fields and drawer controls retained the project’s visible coal-black outline plus orange offset.

## Screenshot Evidence

Desktop and short viewport:

- `artifacts/screenshots/chat-a-welcome-1440.png`
- `artifacts/screenshots/chat-a-answer-1440.png`
- `artifacts/screenshots/chat-a-answer-collapsed-1440.png`
- `artifacts/screenshots/chat-a-generating-1440.png`
- `artifacts/screenshots/chat-a-failure-1440.png`
- `artifacts/screenshots/chat-a-conflict-1440.png`
- `artifacts/screenshots/chat-a-safety-1440.png`
- `artifacts/screenshots/chat-a-model-1440.png`
- `artifacts/screenshots/chat-a-answer-1024.png`
- `artifacts/screenshots/chat-a-answer-200pct-equivalent.png`

Mobile:

- `artifacts/screenshots/chat-a-welcome-mobile.png`
- `artifacts/screenshots/chat-a-drawer-mobile.png`
- `artifacts/screenshots/chat-a-conflict-mobile.png`
- `artifacts/screenshots/chat-a-safety-mobile.png`
- `artifacts/screenshots/chat-a-model-mobile.png`
- `artifacts/screenshots/chat-a-feedback-mobile.png`

All 16 files were confirmed present after capture. The welcome, ordinary answer, generating, failure, conflict, safety, model, drawer, short-viewport and mobile state images were visually inspected for hierarchy, clipping and overflow.

## Remaining Manual Boundaries

- Product-owner visual approval is still required; automated acceptance does not approve taste or product direction.
- Native browser zoom at exactly 200% has not been observed; 720×500 is an equivalent CSS-layout check only.
- A real touch device has not yet verified soft keyboard behavior, notch safe areas, touch target comfort or mobile browser chrome.
- This remains a static local prototype. Account, history, feedback, sources, generation and evidence labels are demonstration data only.
- Production authentication, persistence, knowledge retrieval, model orchestration, network search, citations, deployment and China-mainland compliance work remain unstarted.
