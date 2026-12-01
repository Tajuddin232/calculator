# ShoeCalc

Sales and profit calculator for a footwear shop. React + Tailwind + Recharts (client), Express + MongoDB (server).

## Run (development)
1. Start MongoDB locally (or set `MONGO_URI` to an Atlas URL).
2. `cd server && npm install && npm start`   (API on :5000)
3. `cd client && npm install && npm run dev`  (app on :5173, proxies /api)

## Run (production / install on Android)
1. `cd client && npm install && npm run build`
2. `cd ../server && npm install && npm start`  (serves the app and API on one port)
3. Host it over HTTPS (Render, Railway, a VPS, etc.). Open it in Chrome on Android, then Menu > Install app.

## Notes
- Profit is always calculated on the server. Reports are calculated from raw sales, never stored totals.
- Day, month and year boundaries use Asia/Kolkata; timestamps are stored in UTC.
- Backup: Home > Backup downloads every sale as JSON.
- PIN login is optional in the brief and is not included.
