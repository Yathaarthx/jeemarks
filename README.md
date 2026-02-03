# JEE Marks Calculator

A clean, Apple‑inspired web app that calculates your JEE marks from the official response sheet and answer key PDFs. Scoring is +4 for correct, -1 for wrong, and 0 for unattempted. Everything runs locally in your browser.

## Features
- PDF upload for response sheet and answer key
- MCQ + numerical question support
- Status‑based attempted/unattempted handling
- Subject‑wise analysis table
- Screen Time‑style subject score chart
- Fully offline after first load (PDF.js via CDN)

## How to Run
1. Open `index.html` in your browser.
2. Upload your response sheet PDF and the answer key PDF.
3. Click **Calculate Marks**.

## Expected PDF Format
The parser is tuned for the standard NTA response sheet and answer key layouts:
- Response Sheet: `Question ID`, `Option 1 ID`…`Option 4 ID`, `Chosen Option`, `Status`
- Numerical: `Question Type`, `Given Answer`, `Status`
- Answer Key: `Question ID` with `Correct Option ID` or `Correct Answer`

If your PDFs are scanned images (not selectable text), the parser won’t be able to read them.

## Files
- `index.html` – UI layout
- `styles.css` – Apple‑like glassy dark theme
- `app.js` – PDF parsing, scoring, and chart

## Deploy (Netlify)
1. Go to Netlify → New site
2. Drag‑and‑drop the project folder
3. Done

## Notes
- PDFs are processed locally in the browser.
- For best results, use the official downloadable PDFs (text‑selectable).
