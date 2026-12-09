from django.test import TestCase
from django.contrib.auth import get_user_model
from diary.models import Survey

class ComparisonTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='testuser', password='12345', consent_given=True
        )
        Survey.objects.create(
            user=self.user, survey_type='before',
            energy=3, mood=4, concentration=2, performance=3, anxiety=6, sleep_quality=4
        )
        Survey.objects.create(
            user=self.user, survey_type='after',
            energy=5, mood=5, concentration=4, performance=5, anxiety=2, sleep_quality=5
        )

    def test_comparison_diff(self):
        before = Survey.objects.get(user=self.user, survey_type='before')
        after = Survey.objects.get(user=self.user, survey_type='after')
        self.assertEqual(after.energy - before.energy, 2)