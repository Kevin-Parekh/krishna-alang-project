# Krishna Alang Project

[Open the live interactive demo](https://kevin-parekh.github.io/krishna-alang-project/) · [Browse equipment](https://kevin-parekh.github.io/krishna-alang-project/#equipment)

GitHub Pages uses sample data in memory. Refreshing resets the demo. Real orders, customer records and email require the Node.js server. Rebuild the static demo with `npm run build:pages` and publish the `docs` folder from the main branch.

A ship recycling website and B2B marketplace for Alang, Gujarat. Buyers can follow a vessel, inspect recovered equipment, request a quote or reserve stock for payment on collection. Staff manage vessels, yards, inventory, quotes, enquiries and private shipowner reports.

![Alang ship recycling yard, photograph by Ravi Bambhaniya, CC0](public/media/alang7.webp)

## Run locally

Use Node.js 24 or newer. There are no third-party runtime packages.

```sh
npm start
```

Open [the website](http://127.0.0.1:4180/) or [the staff portal](http://127.0.0.1:4180/#admin). The first local run creates a random password in `data/local-password.txt`. Keep that file, the database, uploads and environment settings private.

## Explore the demo

In Vessels, select Singapore and open MV Saffron. Follow its 250 kVA generator into the marketplace. Request a quote, then sign in as staff to respond. The buyer can accept the offer through their private tracking link.

## Configuration and tests

- See [the user guide](START%20HERE.txt) for setup, workflows and deployment notes.
- Replace the example public email in Site settings. [Email setup](EMAIL%20SETUP.txt) explains staff notifications. Live delivery is off by default.
- Run `npm test` to test the application using disposable data and simulated email responses.

This repository contains demo content and no production database. The public source code is separate from website hosting. The server needs Node.js and persistent SQLite storage.

## Images and credits

The [Alang photograph above](https://commons.wikimedia.org/wiki/File:Alang_ship_breaking_yard_3.jpg) is by Ravi Bambhaniya, CC0. See [photo credits in the running app](http://127.0.0.1:4180/#credits) for all photographs and their reuse terms. Sample stock and vessel illustrations were generated. Ships, prices and testimonials are illustrative.
