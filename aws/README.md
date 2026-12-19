# Dhoop on AWS

## What actually runs

| Feature | Local SAM demo | Cloud stack when deployed |
|---|---|---|
| Web application | Vite preview serves the production build | Amplify Hosting via the root amplify.yml |
| Planning | Node loads SAM’s compiled planner artifact | POST /planner on HTTP API Gateway invokes Planner Lambda |
| Storage | AWS SDK v3 with DynamoDB Local on 127.0.0.1:8111 | DynamoDB with conditional writes and a 90-day expiry after writes |
| Forecast | Public Open-Meteo API and a 15-minute cache | Same logic, plus a standalone GET /forecast Lambda |
| Recheck | In-process 30-minute timer and in-app messages | EventBridge scheduled rule invokes Recheck Lambda |
| Email | Disabled | Opt-in SNS topic for one confirmed demo owner only |
| Ask Dhoop | Rule-based interpretation | Rules for everyone, optional Bedrock Converse classification for the demo owner |

## Local workflow

`npm run demo` calls `aws/demo.ps1` from the repository root. If a system SAM CLI isn't available, the tested Python 3.13 setup was

```powershell
py -3.13 -m venv tmp/sam-venv
./tmp/sam-venv/Scripts/python.exe -m pip install aws-sam-cli==1.175.0
```

The script uses a private SAM settings directory under tmp and disables telemetry. The database launcher uses a small Java wrapper to bind the embedded Jetty connector to loopback only. Tested with JDK 24 and DynamoDB Local 3.3.1. An incompatible new connector will fail closed. Stop the running preview with Ctrl+C and the database with `./aws/start-local-db.ps1 -Stop`. Do not publish tmp, .env files, SAM build outputs or device keys.

To build just the Lambda artifacts run `./aws/sam-build.ps1`. The script bundles the planner, SDK and shared TypeScript code with esbuild. SAM then validates the stack and copies the bundle for both Planner and Recheck. The forecast handler is standalone. The SAM message about missing package.json in those directories is expected because dependencies are already bundled.

## Optional cloud deployment

The local demo is sufficient to run and verify the app. The following commands would provision metered public resources. Use a configured AWS account and review the proposed changes and pricing first.

```powershell
./aws/sam-build.ps1
sam deploy --guided --template-file .aws-sam/build/template.yaml
```

Choose a region such as ap-south-1 and a stack name such as dhoop. WebOrigin should be the exact site origin, including https, with no path or trailing slash. Keep OwnerKey and ModelId empty for the initial deployment. Set the Amplify build environment variable VITE_PLANNER_URL to the PlannerUrl output, and optionally VITE_FORECAST_URL to ForecastUrl. Use the root amplify.yml to build and publish dist. Rebuild after changing those values. Verify **Lambda** and **DynamoDB** in the footer details. A static frontend without that configuration will show browser fallback.

The personal key is a browser-held bearer capability. A hash of it is used as the DynamoDB partition key. Treat it as private. The API permits new anonymous devices and has a basic rate limit. CORS is not authentication. This is a hackathon prototype. Before making optional model inference public add authentication, per-user quotas and spend controls. Do not use it for sensitive information.

## Optional integrations

- For a private email demo, use the intended browser’s fingerprint shown in Details as OwnerKey and configure a confirmed email subscription to the AlertsTopic stack output. The app never collects an email address. Use a dedicated topic with one recipient. Only this browser can request email when tracking. Updates are sent only for changed outcomes or shifts of at least 30 minutes. Exercise the in-app simulation instead of triggering a real email in a public demo.
- For Bedrock, set OwnerKey to the intended browser’s fingerprint from Details and ModelId to a regional foundation model supporting Converse. The same OwnerKey governs both Bedrock and email. Only requests from that browser with explicit opt-in can invoke the model. The model receives only the typed question and classification instructions. Dhoop calculates times and links and falls back to rules if interpretation fails.
- The scheduled worker scans the small demo table, fetches changed forecasts and conditionally saves updates. This is suitable for a small demo. At scale use an index of due plans and queued workers. Delivery is best effort. The worker records an update before sending email and does not retry an individual failed notification.
- DynamoDB Local ignores managed TTL deletion. The code treats expired rows as empty. Delete saved history using Details before losing the browser key.
- To retire a deployed stack, review any data you want to keep before using SAM delete with the correct stack and region. Amplify Hosting is separate.
