# Dhoop

Dhoop helps people plan winter routines using hourly forecasts for Indian cities. Try a cotton shirt and a hoodie at the same time. Dhoop estimates when to check them, warns when rain or sunset cuts the window short, and adjusts future estimates from household feedback.

## Run the AWS demo locally

On Windows use Node 22.20+, npm, a JDK 17+ and the AWS SAM CLI. No AWS account, access keys or Docker are needed for this path. The script recognises a SAM CLI installation in `tmp/sam-venv` or on PATH. In PowerShell from the repository root, run

```powershell
npm ci
npm run demo
```

Open [the SAM demo](http://localhost:4173/). On first run the database script downloads the AWS DynamoDB Local archive, checks its published SHA-256, and starts a loopback-only instance on port 8111. The SAM script validates the template and packages the API. Vite preview loads the compiled planner from `.aws-sam/build/Planner/planner.cjs` directly in Node. DynamoDB Local persists data in `tmp/dynamodb/data`. This path runs the application code locally, without invoking the managed Lambda runtime. Use a live internet connection for the forecast. See [AWS setup](aws/README.md) for details.

For everyday development start DynamoDB Local with `./aws/start-local-db.ps1` and use `npm run dev`. This runs the same planning source through Vite at [localhost:5173](http://localhost:5173/). The two localhost ports have separate browser profiles. Only run one server during a long demo so the scheduled checks run once.

## What to try

1. In the footer, open **DynamoDB Local · Details**. Check the actual planning, storage, weather and question-answering modes.
2. Select **Ask Dhoop** and try “Kal hoodie sukh jayegi?” or “When should I take a bath?” Follow the answer into the forecast or Laundry.
3. In **Laundry**, choose **Tomorrow**, select a garment and try **What if it rains?** for a viable drying window. This introduces one simulated shower without changing the load or sending an alert.
4. For a real load, select the actual day and time it went outside, then **Track this load**. Reopen the app on the same browser and port. After the hang time, report how the estimate turned out. To test using a made-up outcome, label it as a demonstration and use a disposable browser profile. Compare **Standard** and **For you** on the next drying window.
5. Open **Cosy picks** to filter twelve winter film, drink and vegetarian food pairings by mood, diet or preparation time.

## Limits and data

- Planning uses IST. The app chooses tomorrow after sunset. Activities are independent suggestions, so some can overlap. The bathing suggestion uses outdoor temperature. It cannot measure water or bathroom temperature.
- The drying model scores 15-minute intervals using solar radiation, humidity, wind and temperature. It assumes spin-dried outdoor laundry. A wet weather code or at least a 40% precipitation chance interrupts drying. These thresholds and fabric weights are heuristics that still need field testing.
- Early and damp reports decrease or increase the household drying work multiplier by 0.10, bounded to 0.75–1.35. On-time reports leave it unchanged. A 10% change in work does not imply a 10% change in time. The baseline and adjusted times use the same forecast and start. No model is trained.
- A random key stays in the browser. A hash identifies a profile with one active load, city coordinates, an adjustment and the last 20 feedback records. Clear tracked data using the footer details before deleting site storage. Names, activity choices and saved film pairings stay in browser storage. No photos or device location permissions.
- The backend retrieves seven-day city weather from [Open-Meteo](https://open-meteo.com/) with an in-memory 15-minute cache. Search uses [GeoNames](https://www.geonames.org/) through Open-Meteo. The browser refreshes at quarter-hour boundaries. A backend failure triggers browser estimates with direct weather, same-day cache or labelled sample conditions. Tracking and Ask need the backend.
- Locally, the server rechecks tracked loads every 30 minutes while running. Updates appear in the app on refresh. No local emails. Ask uses rule-based English/Hinglish intent matching. Cloud integrations require configuration.

## Checks

```powershell
npm test
npm run build
# With the SAM demo running and Chrome installed
npm run test:demo
```

The browser check uses a disposable profile. It tests tracking and feedback only if the actual forecast has a completed drying window. Offline tests use fixed fixtures for that branch.

## Credits

Developed with OpenAI Codex and OpenAI image generation for the terrace, clothes, activity and film illustrations. The wordmark uses Fraunces. Fonts are Fraunces and DM Sans via Fontsource (OFL). Icons use Lucide (ISC and MIT). Solar calculations use SunCalc (BSD-2-Clause). React and Vite use MIT licences. The AWS SDK for JavaScript v3 and AWS SAM CLI use Apache-2.0. DynamoDB Local is downloaded separately from AWS. Forecasts and search results are processed and adapted from Open-Meteo and GeoNames under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recipes and movie notes are editorial suggestions, independent of streaming availability.
