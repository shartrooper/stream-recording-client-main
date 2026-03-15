# VICI Call Recordings Search

A lightweight, modern web application for searching and playing VICI call recordings by phone number or lead ID.

## 🚀 Features

- **Quick Search**: Find recordings by phone number or Lead ID.
- **Advanced Filtering**: Filter results by Recording ID or Date Range.
- **Integrated Audio Player**: Stream and play recordings directly in the browser.
- **Embed Mode**: Support for embedding the application into other platforms via URL parameters.
- **Dark/Light Mode**: Toggle between themes for optimal viewing.

## 🛠 Tech Stack

- **Framework**: [Preact](https://preactjs.com/) (Fast 3kB React alternative)
- **Build Tool**: [Vite](https://vitejs.dev/)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: Vanilla CSS
- **API**: Custom n8n webhook integration

## 📦 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (Latest LTS version recommended)
- `npm` or `yarn`

### Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd stream-recording-client
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables:
   Create a `.env` file in the root directory (or update the existing one):
   ```env
   VITE_RECORDINGS_API_URL=https://*********/n8n/webhook/searchRecordings
   ```

### Development

Run the development server:
```bash
npm run dev
```
The application will be available at `http://localhost:5173`.

## 🚢 Deployment

### Build

To create a production-ready build:
```bash
npm run build
```
The optimized files will be generated in the `dist` directory.

### Hosting

The application is configured with a relative base path (`base: './'`), allowing it to be served from any subdirectory or path. Simply upload the contents of the `dist` folder to your web server (e.g., Laragon, Apache, Nginx, or a static hosting provider).

## 📄 License

Private - All rights reserved.
