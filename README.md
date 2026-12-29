# My to-dos

A one-page to-do app that reads and updates a Notion Tasks database.

- `app/index.html` is the app. It has no build step.
- `index.html` is the page for GitHub Pages. It carries the Home Screen icon and opens the app in Claude.
- It runs as a Claude artifact, which gives it access to Notion. Opened anywhere else (this repo, GitHub Pages, a local file), it loads no tasks.
- No tasks, passwords or keys are stored in this code.
- It reads a saved Notion view called "My to-dos app (keep)". Don't delete that view.
