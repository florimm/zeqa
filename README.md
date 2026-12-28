# Florenti

Sales website for the Florenti apartments. Plain HTML, CSS and JavaScript, with no build step: open it through any static web host.

Preview locally: `python3 -m http.server` and open http://localhost:8000

## What to edit

- `config.js`: phone, WhatsApp and email, sold and reserved apartments, prices.
- `index.html`: page text. The Albanian text is in the element and the English text is in its `data-en` attribute.
- `app.js`: the short labels used by the floor plans, in both languages.

## Floor plans

`data/apartments.js` and `img/plans/` are generated from the architect's PDFs:

    python3 tools/build_plans.py <folder with the PDFs>

Floors 1 to 7 are included. Floor 8 appears in the renderings but has no plan yet.
The plan's own room areas for A7-59 add up to 108.60 m², while its printed total is 103.40 m². The site shows the printed total.

The same script writes `data/models.js`, the walls, windows, doors and furniture behind the 3D view (`viewer.js`). `planmap.js` draws the plan beside it, turned to match, with a marker for the visitor's position. `landscape.js` makes the illustrative nature outside the windows, seen from the height of the apartment's floor.
The layout follows the plans. Colours, finishes and furniture heights are illustrative.
The 3D view uses three.js 0.170, kept in `vendor/`.
