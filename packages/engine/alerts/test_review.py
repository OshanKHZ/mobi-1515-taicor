import unittest

from packages.engine.alerts.review import Decision, ReviewConflict, decide_review


class ReviewTests(unittest.TestCase):
    def test_approval_uses_proposal_or_edit(self):
        for edit, expected in [(None, "Original"), ("Edited", "Edited")]:
            with self.subTest(edit=edit):
                outcome = decide_review(Decision.APPROVE, current_status="pending",
                                        investigation_result="propose", proposal="Original", edited_message=edit)
                self.assertEqual(outcome.message, expected)

    def test_approval_requires_a_proposal_from_investigation(self):
        for result in [None, "verify"]:
            with self.subTest(result=result), self.assertRaises(ReviewConflict):
                decide_review(Decision.APPROVE, current_status="pending",
                              investigation_result=result, proposal="Draft", edited_message="Edit")

    def test_rejection_without_investigation_has_no_public_message(self):
        outcome = decide_review(Decision.REJECT, current_status="pending", investigation_result=None,
                                proposal="Draft", edited_message="Private")
        self.assertIsNone(outcome.message)

    def test_completed_reviews_are_final(self):
        for status in ["approved", "rejected"]:
            for decision in Decision:
                with self.subTest(status=status, decision=decision), self.assertRaises(ReviewConflict):
                    decide_review(decision, current_status=status, investigation_result="propose", proposal="Draft")
