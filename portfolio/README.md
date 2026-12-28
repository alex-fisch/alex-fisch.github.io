# Portfolio

My portfolio site: https://alex-fisch.github.io/portfolio/

It lives in the `portfolio` folder of the `alex-fisch.github.io` repository, next to the DialLinePlus site.

Plain HTML, CSS and JavaScript. There is nothing to install or build.

## Update the site

**The easy way.** Open https://alex-fisch.github.io/portfolio/edit.html, change what you want, watch the preview, and press **Publish**. The first time, you need a GitHub access token. The Publish window explains how to get one. Limit the token to the `alex-fisch.github.io` repository, and never put it in a file here.

**By hand.** Open `content.json` on GitHub, press the pencil, edit, and commit. To add a project, copy an existing block inside `"projects"`:

```json
{
  "title": "Project name",
  "kind": "Software",
  "summary": "One line that shows in the list.",
  "details": "A short paragraph that shows when it's opened.",
  "skills": ["Python", "Linux"],
  "link": "https://github.com/alex-fisch/some-repo",
  "linkLabel": "See the code",
  "image": "images/my-photo.jpg",
  "imageAlt": "What the photo shows",
  "demo": ""
}
```

Only `title` is required. Put a comma between blocks, but not after the last one. Projects show in the order they're listed, and the first one starts open.

## What's where

| File | What it does |
| --- | --- |
| `content.json` | All the words, links and projects |
| `images/` | Photos |
| `style.css` | Colors, type and layout. The colors are at the top |
| `js/demos.js` | The rolling robot and the interactive demos |
| `js/main.js` | Builds the page from `content.json` |
| `demo/` | The DialLinePlus demo |
| `edit.html`, `js/edit.js` | The editor |

## The DialLinePlus demo

`demo/` is the real DialLinePlus front end (version 2026.12.04-1) with made-up data. `backend.js` stands in for the server and answers everything inside the visitor's browser, so nothing is dialed, texted or saved, and a refresh resets it. Billing, server code and real carrier rates are not included. It is a snapshot, so it doesn't change when the live app does.

The page title, search description and link preview are in the top of `index.html`.

## Preview on your computer

```
python3 -m http.server
```

Run that in this folder, then open http://localhost:8000.

The typeface is Mona Sans by GitHub, under the SIL Open Font License (`fonts/LICENSE.txt`).
