"""Exercise a new demo stack with a disposable laundry profile, then erase it."""
import hashlib
import json
import secrets
from urllib.request import Request, urlopen

import boto3
from publish import preflight, STACK


def verify():
    session = boto3.Session(profile_name='dhoop', region_name='ap-south-1')
    cf = preflight(session)
    outputs = cf.describe_stacks(StackName=STACK)['Stacks'][0]['Outputs']
    url = next(o['OutputValue'] for o in outputs if o['OutputKey'] == 'PlannerUrl')
    resources = cf.list_stack_resources(StackName=STACK)['StackResourceSummaries']
    names = {r['LogicalResourceId']: r['PhysicalResourceId'] for r in resources}
    events = session.client('events')
    rule = events.describe_rule(Name=names['RecheckRecheckLaundry'])
    assert rule['State'] == 'ENABLED' and rule['ScheduleExpression'] == 'rate(30 minutes)'
    targets = events.list_targets_by_rule(Rule=rule['Name'])['Targets']
    assert any(t['Arn'].endswith(':' + names['Recheck']) for t in targets)
    print('EventBridge 30-minute rule enabled and connected to Recheck.')
    token = secrets.token_hex(32)
    key = hashlib.sha256(token.encode()).hexdigest()
    table = session.resource('dynamodb').Table(names['Profiles'])

    def api(action, **args):
        payload = dict(action=action, city=dict(name='Hyderabad', state='Telangana',
                       lat=17.385, lon=78.487), fabric='Cotton shirt', **args)
        request = Request(url, data=json.dumps(payload).encode(), headers={
            'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token})
        with urlopen(request, timeout=30) as response:
            return json.load(response)

    data = api('plan')
    slot = data['planner']['plans'][1]['best']
    assert slot['reason'] == 'dry', 'No dry window tomorrow in this city'
    try:
        api('watch', date=data['forecast']['days'][1]['date'], start=slot['start'], email=False)
        before = api('plan')['personal']['watch']
        # Only trigger the whole scheduled job on an otherwise empty new stack.
        page = table.scan(ConsistentRead=True, ProjectionExpression='id', Limit=2)
        if page.get('LastEvaluatedKey') or page['Items'] != [{'id': key}]:
            raise SystemExit('Other profiles present. Skipping manual invocation.')
        response = session.client('lambda').invoke(FunctionName=names['Recheck'], Payload=b'{}')
        stats = json.load(response['Payload'])
        assert stats.get('checked') == 1 and stats['failed'] == 0
        after = api('plan')['personal']['watch']
        assert after['id'] == before['id'] and after['checkedAt'] > before['checkedAt']
        assert after['checks'] >= 1
        print('Live forecast, tracking, manual Recheck invocation and persisted result passed.')
    finally:
        table.delete_item(Key={'id': key})


if __name__ == '__main__':
    verify()
