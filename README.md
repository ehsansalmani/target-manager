# Target Manager

A clean, manual target management tool for security assessments.

Track targets, subdomains, ports/services, and work through a configurable vulnerability checklist. **No automated scanning** — everything is entered and tracked manually.

## Features

- Create and manage multiple targets
- Track subdomains with status and notes
- Track ports, protocols, services and their status (Open / Closed / Filtered)
- 50-item web vulnerability checklist (editable)
- Mark each checklist item as: Not Checked / Checked / Vulnerable / Not Vulnerable / N/A
- Add notes and evidence per vulnerability
- Report status tracking (Not Started → In Progress → Completed → Delivered)
- Clean dark UI dashboard

## Requirements

- Node.js 16+ 

## Installation

```bash
cd target-manager
npm install
```

## Run

```bash
npm start
```

Then open **http://localhost:3000** in your browser.

## Project Structure

```
target-manager/
├── server.js                 # Express backend + API
├── package.json
├── config/
│   └── vulnerabilities.json  # Editable checklist (50 items)
├── data/
│   └── db.json               # Auto-created database (JSON)
└── public/
    ├── index.html
    ├── styles.css
    └── app.js
```

## Editing the Vulnerability Checklist

Edit `config/vulnerabilities.json` to add, remove or change items.

After editing the file, go to **Settings** in the app and click **Reload Vulnerabilities from File**.

New targets will automatically get the updated checklist. Existing targets keep their current checklist.

## Data Storage

All data is stored locally in `data/db.json` using lowdb. No external database required.

## License

MIT
