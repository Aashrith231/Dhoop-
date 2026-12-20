"""Publish the SAM stack and its static site from the Windows SAM environment."""
import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.error import URLError
from urllib.request import Request, urlopen
from zipfile import ZipFile, ZIP_DEFLATED

import boto3
from botocore.exceptions import BotoCoreError, ClientError


ROOT = Path(__file__).resolve().parents[1]
STACK = 'dhoop-winter'
TAG = 'DhoopWinterDemo'


def package(directory, planner, forecast):
    if not re.fullmatch(r'https://[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com/planner', planner):
        raise SystemExit('Unexpected planner URL.')
    if forecast != planner.removesuffix('planner') + 'forecast':
        raise SystemExit('Planner and forecast must use the same API.')
    site = directory / 'site'
    env = dict(os.environ, VITE_PLANNER_URL=planner, VITE_FORECAST_URL=forecast)
    subprocess.run([shutil.which('npm.cmd') or 'npm', 'run', 'build', '--', '--outDir',
                    str(site.relative_to(ROOT))], env=env, check=True)
    bundle = ''.join(js.read_text(encoding='utf-8') for js in (site / 'assets').glob('*.js'))
    if planner not in bundle or forecast not in bundle or '/api/planner' in bundle:
        raise SystemExit('The web build is missing its cloud API endpoints.')
    archive = directory / 'site.zip'
    with ZipFile(archive, 'w', ZIP_DEFLATED) as z:
        for file in sorted(site.rglob('*')):
            if file.is_dir():
                continue
            if file.is_symlink() or file.suffix not in {'.html', '.css', '.js', '.woff2', '.webp', '.svg'}:
                raise SystemExit('Unexpected public file: ' + file.name)
            z.write(file, file.relative_to(site).as_posix())
    with ZipFile(archive) as z:
        if 'index.html' not in z.namelist() or z.testzip() is not None:
            raise SystemExit('Invalid Amplify archive.')
    return archive


def preflight(session):
    identity = session.client('sts').get_caller_identity()
    plan = session.client('freetier', region_name='us-east-1').get_account_plan_state()
    if plan.get('accountId') != identity['Account']:
        raise SystemExit('Account plan could not be verified.')
    print('AWS account ending', identity['Account'][-4:], 'in', session.region_name,
          plan.get('accountPlanType'), plan.get('accountPlanStatus'))
    balance = plan.get('accountPlanRemainingCredits') or {}
    print('Estimated account credits remaining:', balance.get('amount', 'unknown'),
          balance.get('unit', ''), 'Plan expiry:', plan.get('accountPlanExpirationDate', 'unknown'))
    if plan.get('accountPlanType') != 'FREE' or plan.get('accountPlanStatus') != 'ACTIVE':
        raise SystemExit('An active Free account plan is required by this release script.')
    if balance.get('unit') != 'USD' or not (balance.get('amount') or 0) > 10:
        raise SystemExit('Unable to confirm more than $10 in Free plan credits. Release paused.')
    cf = session.client('cloudformation')
    try:
        current = cf.describe_stacks(StackName=STACK)['Stacks'][0]
    except ClientError as exc:
        error = exc.response['Error']
        if error['Code'] != 'ValidationError' or 'does not exist' not in error['Message']:
            raise
    else:
        if {'Key': 'Project', 'Value': TAG} not in current.get('Tags', []):
            raise SystemExit('Refusing to update an unrelated stack with the same name.')
    return cf


def release(session, cf, directory):
    sam = Path(sys.executable).with_name('sam.exe')
    subprocess.run([str(sam) if sam.is_file() else 'sam', 'deploy',
                    '--profile', session.profile_name, '--region', session.region_name,
                    '--stack-name', STACK, '--template-file', '.aws-sam/build/template.yaml',
                    '--resolve-s3', '--capabilities', 'CAPABILITY_IAM',
                    '--parameter-overrides', 'HostWebsite=true', '--tags', 'Project=' + TAG,
                    '--no-confirm-changeset', '--no-fail-on-empty-changeset'], check=True)
    publish_site(session, cf, directory)


def publish_site(session, cf, directory):
    stack = cf.describe_stacks(StackName=STACK)['Stacks'][0]
    outputs = {o['OutputKey']: o['OutputValue'] for o in stack['Outputs']}
    archive = package(directory, outputs['PlannerUrl'], outputs['ForecastUrl'])
    amp = session.client('amplify')
    branch = dict(appId=outputs['WebsiteId'], branchName='main')
    deployment = amp.create_deployment(**branch)
    # The upload URL is short-lived and must never be written to logs.
    try:
        put = Request(deployment['zipUploadUrl'], data=archive.read_bytes(), method='PUT',
                      headers={'Content-Type': 'application/zip'})
        with urlopen(put, timeout=90) as result:
            if result.status != 200:
                raise SystemExit('Amplify upload did not succeed.')
    except URLError:
        raise SystemExit('Amplify upload failed. Check the deployment job.') from None
    job = dict(**branch, jobId=deployment['jobId'])
    amp.start_deployment(**job)
    for _ in range(90):
        state = amp.get_job(**job)['job']['summary']['status']
        if state == 'SUCCEED':
            break
        if state in {'CANCELLED', 'FAILED'}:
            raise SystemExit('Amplify job ' + state)
        time.sleep(5)
    else:
        raise SystemExit('Amplify job still pending. Inspect the current job before retrying.')
    print('Amplify published', outputs['WebsiteUrl'])
    subprocess.run(['node', 'aws/check-cloud.mjs', outputs['WebsiteUrl'], outputs['PlannerUrl']], check=True)
    preflight(session)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['package', 'check', 'publish', 'site'])
    parser.add_argument('--profile', default='dhoop')
    parser.add_argument('--region', default='ap-south-1')
    args = parser.parse_args()
    os.chdir(ROOT)
    os.environ['SAM_CLI_TELEMETRY'] = '0'
    os.environ['AWS_EC2_METADATA_DISABLED'] = 'true'
    (ROOT / 'tmp').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / 'tmp') as temp:
        if args.mode == 'package':
            api = 'https://example123.execute-api.ap-south-1.amazonaws.com/'
            archive = package(Path(temp), api + 'planner', api + 'forecast')
            print('Local package verified using placeholder URLs.', archive.stat().st_size, 'bytes.')
            return
        session = boto3.Session(profile_name=args.profile, region_name=args.region)
        cf = preflight(session)
        if args.mode == 'site':
            publish_site(session, cf, Path(temp))
        if args.mode == 'publish':
            subprocess.run(['powershell.exe', '-NoProfile', '-File', './aws/sam-build.ps1'], check=True)
            release(session, cf, Path(temp))


if __name__ == '__main__':
    try:
        main()
    except ClientError as error:
        raise SystemExit(f'AWS {error.operation_name} failed ({error.response["Error"]["Code"]}).') from None
    except BotoCoreError as error:
        raise SystemExit(f'{type(error).__name__}. Check your AWS CLI profile and sign-in.') from None
