"""Check release safeguards without signing in or creating resources."""
import unittest
from unittest.mock import Mock

from botocore.exceptions import ClientError
from publish import preflight


class ReleaseChecks(unittest.TestCase):
    def setUp(self):
        self.session = Mock(region_name='ap-south-1')
        self.sts, self.billing, self.cf = Mock(), Mock(), Mock()
        clients = {'sts': self.sts, 'freetier': self.billing, 'cloudformation': self.cf}
        self.session.client.side_effect = lambda service, **kwargs: clients[service]
        self.sts.get_caller_identity.return_value = {'Account': '123456789012'}
        self.plan = dict(accountId='123456789012', accountPlanType='FREE', accountPlanStatus='ACTIVE')
        self.plan['accountPlanRemainingCredits'] = dict(amount=100, unit='USD')
        self.billing.get_account_plan_state.return_value = self.plan

    def test_fails_closed_before_stack_access(self):
        for change in [{'accountId': '000000000000'}, {'accountPlanType': 'PAID'},
                       {'accountPlanStatus': 'EXPIRED'}, {'accountPlanStatus': None},
                       {'accountPlanRemainingCredits': None},
                       {'accountPlanRemainingCredits': dict(amount=10, unit='USD')}]:
            with self.subTest(change=change):
                self.billing.get_account_plan_state.return_value = self.plan | change
                with self.assertRaises(SystemExit):
                    preflight(self.session)
                self.cf.describe_stacks.assert_not_called()

    def test_cannot_verify_plan(self):
        self.billing.get_account_plan_state.side_effect = ClientError(
            {'Error': {'Code': 'AccessDeniedException', 'Message': 'Denied'}}, 'GetAccountPlanState')
        with self.assertRaises(ClientError):
            preflight(self.session)
        self.cf.describe_stacks.assert_not_called()

    def test_protect_unrelated_stack(self):
        self.cf.describe_stacks.return_value = {'Stacks': [{'Tags': []}]}
        with self.assertRaises(SystemExit):
            preflight(self.session)

    def test_free_account_and_new_stack(self):
        self.cf.describe_stacks.side_effect = ClientError(
            {'Error': {'Code': 'ValidationError', 'Message': 'Stack does not exist'}}, 'DescribeStacks')
        self.assertIs(preflight(self.session), self.cf)


if __name__ == '__main__':
    unittest.main()
