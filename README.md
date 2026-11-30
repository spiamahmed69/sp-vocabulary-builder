# SP Vocabulary Builder

Build English vocabulary with word collections, flashcards, multiple-choice quizzes and spelling practice — free, in the browser, with no account.

**Live demo:** https://spiamahmed69.github.io/sp-vocabulary-builder/
**GitHub repository:** https://github.com/spiamahmed69/sp-vocabulary-builder

## Features

- Word collections — create, rename, delete and export collections by topic
- Add, edit and delete words with definition, part of speech, example sentence and synonyms
- 36 example words in three collections (Academic, Daily Life, Exam English), all editable or deletable
- Flashcard learning with flip cards and "I know this / I don't know yet" marking
- Multiple-choice quiz (pick the correct definition) with a session score
- Spelling practice — type the word that matches the definition
- Difficult-first revision: words you miss, or mark difficult, come back first
- Per-word progress: times seen, correct and wrong answers, accuracy, mastered status
- Search by word, meaning, example or synonym; filter by part of speech; sort A–Z, by lowest accuracy, or newest first
- Export collections as JSON and import them back (validated); restore examples or clear everything
- All data stays in your own browser (localStorage) — nothing is uploaded

## Technology

HTML5, CSS3 and vanilla JavaScript (ES6+). No frameworks, no backend, no build step. Works as a static site on GitHub Pages.

## Project structure

```
index.html          Main vocabulary app
features.html       Feature explanations
how-to.html         How to use the app
faq.html            Frequently asked questions
developer.html      About the developer
404.html            Custom not-found page
css/                style.css, responsive.css
js/app.js           App logic
js/modules/seed.js  Example word collections
favicon.svg         Site icon
manifest.json       Web app manifest
robots.txt          Crawler rules
sitemap.xml         Page list for search engines
```

## Usage

Open `index.html` in a browser, or serve the folder with any static file server. Pick a collection, learn with flashcards, then test yourself with the quiz and spelling modes. Export your collections regularly — your words live only in this browser.

## SEO

Every page has its own title, meta description, canonical URL, Open Graph and Twitter Card tags, and JSON-LD structured data (WebApplication, Person, Organization, BreadcrumbList, FAQPage). A sitemap and robots.txt are included.

## Developer

Developed by **SP Siam Ahmed** — Full Stack Web Developer, CEO Nlith Agency.
Project by **Nlith Agency** — https://nlith-agency.netlify.app/
