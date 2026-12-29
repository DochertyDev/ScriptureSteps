<p align="center">
  <a href="https://dochertydev.github.io/ScriptureSteps/">
    <img src="public/favicon.svg" width="128" alt="Open ScriptureSteps">
  </a>
</p>

<div align="center">

_Click the logo above to access the website!_
</div>

<h1 align="center">
ScriptureSteps
</h1>

<h2 align="center">Bible Progress Tracker</h2>

<div align="center">

 [![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![Site](https://img.shields.io/badge/Webpage-fafaf9)](https://dochertydev.github.io/ScriptureSteps/) [![GitHub Stars](https://img.shields.io/github/stars/DochertyDev/ScriptureSteps)](https://github.com/DochertyDev/ScriptureSteps)

</div>

:star: _Love ScriptureSteps? Give us a star to help other developers discover it!_

<br />

<p align="center">
  <img src="images/ScriptureStepsScreenshot.png" alt="ScriptureSteps on desktop with a sample bookmark at Luke 8:15, chapter marks, word-weighted progress, backup controls and the book index" width="900">
</p>

---

## 📋 Table of Contents

- [Overview](#-overview)
  - [Features](#features)
- [Quick Start](#-quick-start-local-development)
  - [Prerequisites](#prerequisites)
  - [Setup Instructions](#setup-instructions)
- [Usage](#️-usage)
- [Technologies Used](#️-technologies-used)
- [Security Notes](#-security-notes)
- [Troubleshooting](#-troubleshooting)
- [Contributing](#-contributing)
- [Support the Project](#-support-the-project)
- [Disclaimer](#️-disclaimer)

## 📄 Overview

ScriptureSteps saves your place in the Bible down to the verse. As you mark chapters read, it estimates how much of the Bible you’ve covered by word count. Each chapter counts for an equal share of its book’s estimated words.

Your progress stays in this browser’s `localStorage`. No account is required. Progress doesn’t sync across devices, and clearing site data removes it. Save a backup before changing browsers or devices.

### Features

- Return to your saved verse and see which chapters you’ve finished in that book.
- Track progress through the whole Bible and each testament, alongside chapter and book totals.
- Search all 66 books, filter by testament and compare book lengths in the index.
- Mark individual chapters or entire books as read and record book completion dates.
- Keep favorite books and chapters together for quick access.
- Save a private backup file and compare it with this browser’s progress before restoring.

## 🚀 Quick Start (Local Development)

This project includes a simple build process for local development. **But it is recommended to just use the web app by clicking on the logo above.**

### Prerequisites

-   Node.js (v18.x or later recommended)
-   npm (comes with Node.js)

### Setup Instructions

1. Clone the repository:

    ```sh
    git clone https://github.com/DochertyDev/ScriptureSteps.git
    ```

2. Navigate to the project directory:

    ```sh
    cd ScriptureSteps
    ```

3. Install the required dependencies:
    ```sh
    npm install
    ```

4. Start the local development server:
    ```sh
    npm run dev
    ```

## ⚙️ Usage

1. Choose **Set your place** or **Update place**. Select a book, enter the chapter and verse, then choose **Save place**. This moves your bookmark without marking the chapter read.
2. Select a chapter number and choose **Mark read** or **Mark unread**. Chapter marks and favorites save immediately.
3. Open **Books** to search by name or filter by testament. Longer bars represent more words. The green portion shows the share of each book you’ve read.
4. Select a book to see its chapters. Use **Mark all read** or **Mark all unread** to update the whole book. When all chapters are read, enter a **Completion date** with a four-digit year (1000–9999) and leave the field to save it. Press Escape while editing to cancel, or choose **Clear date** to remove the saved date.
5. Choose **Favorite book** or **Favorite chapter** in the relevant details view. Open **Favorites** to jump back to a saved book or chapter.

### Move progress to another device

1. Below the progress summary, choose **Save backup**. Keep the downloaded JSON file somewhere private. It contains your bookmark, chapter marks, favorite books and chapters, completion dates and last update time in plain text.
2. Transfer the file to your other device. Open ScriptureSteps there and choose **Restore from file**.
3. Compare **This browser** with **Backup**. Choose **Save current progress first** if you want a copy of the existing progress. Check that the download finished before continuing.
4. Choose **Replace progress** to overwrite this browser’s record, or **Cancel** to leave it unchanged. Restoring replaces the whole record, including when the backup is empty. It does not merge records or keep devices in sync.

ScriptureSteps reads the file locally. It checks the backup format, version and progress before offering a preview. If the saved record changes during preview, cancel and open the file again. Both download buttons use the latest saved record.

### Multiple tabs and bookmarks

Individual chapter marks and favorites apply to the latest saved copy. If another tab changes the same bookmark, completion date or book being marked in bulk, review the updated record before retrying. Clearing progress also requires a current view. Close tabs running older versions before restoring.

Saving and backup require HTTPS or localhost, Web Locks, IndexedDB and browser storage. Progress stays in `localStorage`. IndexedDB stores a digest so tabs can detect stale copies. If the browser cannot verify the latest copy, close other tabs and reload before trying again.

The editor and backups use local chapter limits from the default numbering in [Bible Passage Reference Parser 3.2.0](https://www.npmjs.com/package/bible-passage-reference-parser/v/3.2.0) ([MIT license](public/verse-limits-license.txt)). Editions can number verses differently. These limits check the range of a reference only. If an older saved verse exceeds the limit, use **Update place** to correct it before exporting. The app does not change that bookmark automatically.

## 🛠️ Technologies Used

-   **React:** A JavaScript library for building user interfaces.
-   **TypeScript:** A typed superset of JavaScript that compiles to plain JavaScript.
-   **Vite:** A modern frontend build tool that significantly improves the development experience.
-   **CSS** for responsive layouts and system fonts.

## 🔒 Security Notes

This application is designed with a client-first security posture.

-   **Client-Side Operation:** The entire application runs in your web browser. There is no backend server that processes or stores your data.
-   **Local Data Storage:** Reading progress stays in your browser’s `localStorage` unless you save a backup file. ScriptureSteps does not upload your progress or backups.
-   **No Authentication:** The application does not require user accounts, logins, or passwords, minimizing security risks associated with user credentials.

## ❓ Troubleshooting

This is a client-side, static web application with no complex dependencies or backend. Therefore, extensive troubleshooting is generally not required.

**Issue**: Progress is not being saved after closing the browser tab.
- **Solution**: Ensure that your browser is not set to clear "Cookies and other site data" on exit. Also, check that browser extensions (like privacy blockers) are not configured to block or clear `localStorage` for the site.

**Issue**: The application does not load correctly or shows a blank page.
- **Solution**: Open your browser's developer tools (usually F12 or Ctrl+Shift+I) and check the Console for any error messages. Ensure all dependencies were installed correctly by running `npm install` again.

## 🤝 Contributing

<div align="center">
<a href="https://github.com/DochertyDev/ScriptureSteps/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=DochertyDev/ScriptureSteps&max=400&columns=20"  width="100"/>
</a>
</div>

We welcome contributions from the community! If you have suggestions for improvements or new features, feel free to open an issue or submit a pull request.

## 🌟 Support the Project

**Love ScriptureSteps?** Give us a ⭐ on GitHub!

<div align="center">
  <p>
      <img width="800" src="https://api.star-history.com/svg?repos=DochertyDev/ScriptureSteps&type=Date" alt="Star-history">
  </p>
</div>

## ⚠️ Disclaimer

This software is provided "as is," without warranty of any kind, express or implied. The Bible word count data used for progress calculation is based on standard English translations and is for estimation purposes only; actual counts may vary slightly between different versions or editions.
