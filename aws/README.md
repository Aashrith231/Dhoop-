# Dhoop on AWS

## What actually runs

| Feature | Local SAM demo | Cloud stack when deployed |
|---|---|---|
| Web application | Vite preview serves the production build | Amplify Hosting with a ZIP upload or Git builds via amplify.yml |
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

## Publish a public demo on an active Free account plan

The Windows release script uses the SAM virtual environment described above, Chrome and an AWS CLI v2 browser profile. It creates a public Amplify site and backend in one stack. The site uses the AWS-provided HTTPS address and works without a Git connection. Developer tools and user data stay outside the upload.

Run the first command to test the production build and ZIP locally with placeholder endpoints. It makes no AWS requests. For a real deployment, sign in with [AWS CLI browser login](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html) and check the account. These examples use Mumbai. If AWS assigned your account a different region, use it with both `login` and the script's `--region` argument.

```powershell
./tmp/sam-venv/Scripts/python.exe aws/publish.py package
aws login --profile dhoop --region ap-south-1
./tmp/sam-venv/Scripts/python.exe aws/publish.py check
```

The script checks the account ID, Free Tier plan and existing stack before making changes. It stops on an unverified, expired or paid plan. [AWS Free account plans](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html) are time and credit limited. Public traffic consumes credits. The script never upgrades a plan.

The following command provisions the public resources. It builds and deploys the `dhoop-winter` stack using SAM with `CAPABILITY_IAM` and `--resolve-s3` for packaged code. It sets the API's allowed browser origin to the site's exact URL, builds in a temporary directory with the stack's API outputs, uploads the site to Amplify and runs a mobile Chrome check. The check requires live weather, a Lambda response and DynamoDB connectivity. Bedrock and email stay off by default.

```powershell
./tmp/sam-venv/Scripts/python.exe aws/publish.py publish
```

For a frontend-only update to an existing stack, run `./tmp/sam-venv/Scripts/python.exe aws/publish.py site`. This keeps the account checks and browser test, reads the deployed API endpoints and updates only Amplify Hosting.

If the upload or browser check fails after provisioning, inspect the existing stack and Amplify job before retrying. The resources may already be running. To stop using the profile, run `aws logout --profile dhoop`. Signing out leaves deployed resources running.

### Check the live demo

Run `python aws/publish.py check` in the SAM environment to see the current AWS account plan, estimated remaining credits and expiry. The publisher checks before and after release and refuses to publish with $10 or less remaining. Billing data can lag. This is a release check only. Existing resources continue to serve traffic. Check the [AWS Billing console](https://console.aws.amazon.com/billing/home#/credits) for account-wide usage.

On a fresh stack, `python aws/check_watch.py` checks the enabled EventBridge rule and target, saves a disposable cotton shirt plan using live weather, invokes the recheck worker once, reads the updated watch through the public API and removes the test row. It skips manual invocation if another profile exists. This tests the worker independently of waiting for a scheduled tick.

## Alternative setup with a separately managed Amplify app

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
- To retire a deployed stack, review any data you want to keep before using SAM delete with the correct stack and region. The managed site is part of the stack when HostWebsite is true. Review separately provisioned Amplify apps, CloudWatch log groups and the SAM deployment bucket separately.
