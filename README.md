# My to-dos

A to-do app that reads and updates a Notion Tasks database. Open it at https://barnaarts.github.io/todo/

- `app/index.html` is the app, and also the version that runs inside Claude. Edit this one.
- `python3 build.py` makes `index.html`, the standalone version, from it.
- `standalone.js` asks for the passcode and sends requests to the go-between.
- `worker.js` is the go-between. It runs on Cloudflare Workers with two secrets: `NOTION_KEY` and `PASSCODE`.

Never put the Notion key or the passcode in this repo. It is public.
