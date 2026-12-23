# TED University Smart Cane Attachment

CMPE 491 Senior Design Project I, Fall 2026, Group 18.

**Project:** Design and Development of a Smart Cane Attachment with Obstacle Detection and User Alerting for Visually Impaired Individuals

**Website:** https://mertsaglm.github.io/tedu-smart-cane/

## Team

- Zeynep Ece Yılmaz
- Tugin Buğra Bilgiç
- Mert Sağlam
- Onat Genelioğlu

Supervisor: Mehmet Evren Coşkun. Jury: Ayşenur Birtürk and Eren Ulu.

## Scope

The proposed project investigates a detachable white-cane attachment for obstacle awareness. Hardware, feedback and performance targets will be refined during requirements analysis and testing. The website includes the project concept and documented bench prototype evidence. Full system validation remains in progress.

## Website maintenance

The site is plain HTML, CSS and JavaScript, served by GitHub Pages from the `docs` directory on the `main` branch. It has no build step or external dependencies.

- Main page: `docs/index.html`
- Prototype lab: `docs/prototype.html` (recorded ToF playback, alert simulator and read-only Web Serial telemetry)
- Recorded telemetry: `docs/data/bench-recording.json` (219 normal ToF rows projected from the 22 December v0.3.1 firmware log). The field-of-view median is from a separate 60 cm experiment. Live USB requires a compatible Chromium browser and an ESP32 in normal ToF CSV mode at 115200 baud.
- Appearance: `docs/styles.css`
- Public reports: `docs/reports/`
- Original concept drawing: `docs/assets/cane-concept.svg`

To preview, run `python3 -m http.server 8765 --directory docs`, then visit http://localhost:8765.

Add future reports to `docs/reports/` and update the document links, project progress and date in `docs/index.html`. Keep claims consistent with completed work. Student identifiers and private working material should stay out of this public repository.

The website uses semantic headings, keyboard focus states, a skip link, meaningful link labels and responsive layouts. All fonts and assets are served locally.
