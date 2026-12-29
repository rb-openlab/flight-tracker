# Contributing

Everybody is welcome to use, copy, change and improve this project. You do not have to ask first.

## Try it on your computer

    node scripts/fetch-positions.mjs .
    python3 -m http.server --bind 127.0.0.1

Open http://127.0.0.1:8000/. There is nothing to install or build for the pages. They need no key.

Only if you work on accounts and saves, start your own accounts server in a second window. It keeps its data on your computer, and local pages use it by themselves:

    cd backend
    npx wrangler@4.177.0 d1 execute flight-saves --local --file schema.sql
    npx wrangler@4.177.0 pages dev public --ip 127.0.0.1 --port 8799

## Propose a change

1. Fork the repository, and make one change for each pull request.
2. Try it in a browser, at the size of a phone and of a computer. Say in the pull request what you tried, and add a picture if it can be seen.
3. If you changed a page, a library or a service that is contacted, run `node scripts/lock-pages.mjs`. Without it the page may not start.
4. If you changed what is stored or who is contacted, change `privacy.html` too.

You can report a mistake or suggest something in an issue. For a security problem, use **Report a vulnerability** under the Security tab instead, so that it is not public before it is fixed.

This is a free project without a team. An answer can take a while, and there may be none. You do not need to mention or write to anybody personally. If you do not want to wait, your fork is yours to publish; the README says what to change to host your own.

## What fits

- Real data over invented data. Places, planes, weather and the sky should be as they are.
- Smooth on an ordinary computer and on a phone: 60 frames a second is the aim.
- Free for everybody: no advertisements, no tracking, no key that visitors need.
- Material that may be used here. Name the source and its licence in the README. Nothing under a non-commercial or unknown licence, and no code copied from GPL projects.

Never put keys, passwords or personal details in a change. Your name and email address in a commit are public for good; GitHub can give you a [private address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) for that.

What you contribute is published under the [MIT licence](LICENSE), like the rest of the code.
