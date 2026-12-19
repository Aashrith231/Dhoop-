# Optional Dhoop forecast service

The browser uses [Open-Meteo](https://open-meteo.com/en/docs) directly by default. With this stack, [API Gateway HTTP API](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-httpapi.html) routes `GET /forecast?latitude=28.614&longitude=77.209` to [Node.js Lambda](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html). Each warm instance caches up to 100 seven-day forecasts for 15 minutes, rounded to 0.01° cells. Entries expire at IST midnight. Sun positions use the original coordinates in the browser.

## Local checks

From the project root with dependencies installed and Node 22.13 or newer, run the following offline test. It passes a simulated browser request through the handler and checks caching and failover.

```sh
node --experimental-strip-types --test aws/forecast.test.mjs src/weather.test.ts
```

## Optional deployment

Use the AWS SAM CLI and a configured AWS account. This creates public, metered resources. API Gateway throttling limits traffic on a best-effort basis. The browser origin setting controls CORS. Anyone can still invoke the public API.

```sh
cd aws
sam validate
sam build
sam deploy --guided
```

Use a stack name such as `dhoop-forecast`. Set `WebOrigin` to the actual website origin including the scheme and port, without a trailing slash. Use the `ForecastUrl` output in the root project's `.env.local` or hosting build environment.

```dotenv
VITE_FORECAST_URL=https://YOUR_API_ID.execute-api.ap-south-1.amazonaws.com/forecast
```

Restart Vite or rebuild the site. Check the Network tab for the GET request. A failed request retries Open-Meteo directly, then tries today's local cache, then an illustrative forecast. Remove the environment variable and rebuild to return to direct access. To retire the stack, run `sam delete --stack-name dhoop-forecast` with the chosen stack name and region.
