# Dhoop

A winter routine planner for Indian cities. Check sunny hours, compare drying times for seven types of laundry, plan daily activities and find a film, drink and food combination for the evening. No photos, account, GPS or home model.

## Run locally

Use Node 22.13+ (tested on 22.20) and npm. From this directory run

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. Settings edits the greeting. Development starts with a sample first name. The production build starts with a generic greeting. The default city is New Delhi. All dates and times use IST.

```sh
npm test
npm run build
npm run preview
```

## How it works

- The browser requests seven days of hourly weather and city search from [Open-Meteo](https://open-meteo.com/), with location data from [GeoNames](https://www.geonames.org/). Forecasts refresh every 30 minutes while the page is open. The browser can reuse a same-day forecast when the request fails. A labelled illustrative forecast fills in when there is no cache. The terrace illustration is decorative.
- Settings, the city, activity choices, garment, saved pairings and cached forecasts use local storage in this browser. City search text and city coordinates are used for weather lookups.
- SunCalc estimates sunrise and sunset. Forecast sunlight, cloud cover, rain and visibility determine sunny hours. After sunset the plan opens on tomorrow. The activity times are independent suggestions, so they may overlap. The bathing window follows outdoor temperature, without measuring indoor conditions.
- The laundry model in `src/plan.ts` scores 15-minute intervals using sunlight, humidity, wind and temperature. It searches candidate starts and stops at sunset or expected precipitation. The fabric weights are uncalibrated estimates for spin-dried clothes on an open line. Real drying time varies. Test them with actual laundry before claiming accuracy.
- Cosy picks rotates through 12 curated pairings by day. Mood and recipe filters narrow the selection. The quick filter applies to each recipe separately.

## AWS

The standard local build calls the weather provider directly. An optional SAM stack in [aws](aws/README.md) provides a regional API Gateway and Lambda forecast endpoint with a short cache. Set `VITE_FORECAST_URL` before building to enable it. The local tests also exercise the Lambda handler using a simulated upstream service. The included `amplify.yml` builds the frontend for AWS Amplify Hosting. No AWS resources are created by local development or testing.

