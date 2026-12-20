# Dhoop

[Try Dhoop on AWS Amplify](https://main.d20bh95ugxhl04.amplifyapp.com) · Mumbai region

Choose tomorrow’s laundry and track a load. Even with the tab closed, EventBridge runs a Lambda every 30 minutes to check active loads against Open-Meteo. Reopen the same browser to see the latest check saved in DynamoDB. If the original window looks too wet or too short before you start, the worker looks for a better time that day or the next. Your tracked time stays unchanged.

**Will Sunday’s wash be dry for school on Monday?** Dhoop turns an hourly forecast for an Indian city into a plan for the winter daylight left. Ask in English or Hinglish, choose a garment and check a hang time. If it’s too late, one tap selects the closest start that could still work that day.

![Dhoop showing New Delhi weather, a snowy mountain clothesline, daily activities and daylight hours](docs/dhoop.jpg)

The snowfall is decorative. Use the snowflake button to switch it off. The weather beside the temperature comes from the hourly forecast.

## When will the clouds clear?

The home screen shows the current hour’s forecast cloud cover and the next expected sunny spell across seven days. A spell in progress shows its end time. Tap the time to open that day’s forecast, or ask **When will it be sunny?** The hourly view hides elapsed hours today until you choose **Include earlier hours**.

**Driving outlook** compares two consecutive daylight hours at a time. It favours the pair with the highest minimum forecast visibility. Try **When can I drive without fog or snow?** in Ask Dhoop. The homepage and the AWS Lambda answer use the same comparison. Forecast lets you check any of the seven days.

The comparison requires visibility of at least 5 km, temperature above 2°C, wind below 40 km/h and less than a 40% precipitation chance in each hour. It excludes fog and precipitation codes and looks back up to 24 hours for snow, freezing fog or freezing precipitation within the available forecast. These are app filters, not official travel thresholds. Dhoop withholds driving windows on sample and cached weather. City forecasts cannot tell you whether your route is open or icy. Check local advisories and [winter travel guidance](https://www.nhtsa.gov/winter-driving-tips) before leaving.

## The Delhi example

We recorded an Open-Meteo forecast on 19 December 2026. These results are for Sunday 20 December in New Delhi, with sunset at 5:29 pm IST.

| Garment | Hang outside | Estimated outcome |
| --- | --- | --- |
| School uniform | 1 pm | Still damp at sunset |
| School uniform | 12:30 pm | Dry around 4:45 pm, the smallest change that works in this forecast |
| School uniform | 9 am | Dry around 1:30 pm |
| Hoodie | 9 am | Dry around 4:15 pm |

One simulated “Still damp” report on Saturday changes Sunday’s 9 am uniform estimate to 1:45 pm. The original estimate stays visible alongside the adjustment. The [short project writeup](SUBMISSION.md) describes the problem and the [AWS guide](aws/README.md) explains the build.

## Run the AWS demo locally

On Windows use Node 22.20+, npm, a JDK 17+ and the AWS SAM CLI. No AWS account, access keys or Docker are needed for this path. The script recognises a SAM CLI installation in `tmp/sam-venv` or on PATH. For the first run, use PowerShell from the repository root.

```powershell
npm ci
npm run demo
```

On later runs, use `npm run demo` alone. Stop a running Vite server with Ctrl+C before reinstalling dependencies on Windows so that Rollup releases its native module.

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
- Sunshine is estimated from [Open-Meteo’s hourly forecast](https://open-meteo.com/en/docs). A qualifying hour requires daylight, at least 100 W/m² shortwave radiation, cloud cover below 65%, visibility of at least 1 km, a clear to partly cloudy weather code and precipitation probability below 40%. Local shade and passing clouds can change actual conditions.
- The drying model scores 15-minute intervals using solar radiation, humidity, wind and temperature. It assumes spin-dried outdoor laundry. A wet weather code or at least a 40% precipitation chance interrupts drying. These thresholds and fabric weights are heuristics that still need field testing.
- Early and damp reports decrease or increase the household drying work multiplier by 0.10, bounded to 0.75–1.35. On-time reports leave it unchanged. A 10% change in work does not imply a 10% change in time. The baseline and adjusted times use the same forecast and start. No model is trained.
- A random key stays in the browser. A hash identifies a profile with one active load, city coordinates, an adjustment and the last 20 feedback records. Clear tracked data using the footer details before deleting site storage. Names, activity choices and saved film pairings stay in browser storage. No photos or device location permissions.
- The backend retrieves seven-day city weather from [Open-Meteo](https://open-meteo.com/) with an in-memory 15-minute cache. Search uses [GeoNames](https://www.geonames.org/) through Open-Meteo. The browser refreshes at quarter-hour boundaries. A backend failure triggers browser estimates with direct weather, same-day cache or labelled sample conditions. Tracking and Ask need the backend.
- Locally, the server rechecks tracked loads every 30 minutes while running. Updates appear in the app on refresh. No local emails. Ask uses rule-based English/Hinglish intent matching. Cloud integrations require configuration.

## Checks

```powershell
npm test
npm run build
# With DynamoDB Local running and the SAM build in place
npm run test:replay
# With the local preview running, a live forecast and Chrome installed
npm run test:demo
```

The replay works offline after setup. It feeds the recorded Delhi forecast and time into the built planner, checks the same-day correction, simulates a noon shower and verifies that feedback survives a fresh handler. It uses real DynamoDB Local reads and writes, rejects duplicate reports and removes its own test row. The recording is only used in this test. The browser check uses a disposable profile and tests feedback when the live forecast has a completed drying window.

The [test recording](aws/delhi-2026-12-19.json) contains hourly data from [Open-Meteo](https://open-meteo.com/) for 28.61° N, 77.21° E, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We regrouped the values by field. The test reconstructs the hourly timestamps in IST.

## Credits

Developed with OpenAI Codex and OpenAI image generation for the terrace, clothes, activity and film illustrations. The wordmark uses Fraunces. Fonts are Fraunces and DM Sans via Fontsource (OFL). Icons use Lucide (ISC and MIT). Solar calculations use SunCalc (BSD-2-Clause). React and Vite use MIT licences. The AWS SDK for JavaScript v3 and AWS SAM CLI use Apache-2.0. DynamoDB Local is downloaded separately from AWS. Forecasts and search results are processed and adapted from Open-Meteo and GeoNames under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recipes and movie notes are editorial suggestions, independent of streaming availability.
