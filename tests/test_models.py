from django.test import TestCase
from django.contrib.auth import get_user_model
from diary.models import Survey, DiaryEntry

class ModelTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='testuser', password='12345', consent_given=True
        )

    def test_survey_creation(self):
        survey = Survey.objects.create(
            user=self.user, survey_type='before',
            energy=5, mood=5, concentration=5, performance=5,
            anxiety=5, sleep_quality=5
        )
        self.assertEqual(survey.survey_type, 'before')

    def test_diary_entry_unique_day(self):
        DiaryEntry.objects.create(
            user=self.user, day_number=1, well_being=3, energy=3,
            mood=3, concentration=3, performance=3, sleep_quality=3
        )
        with self.assertRaises(Exception):
            DiaryEntry.objects.create(
                user=self.user, day_number=1, well_being=3, energy=3,
                mood=3, concentration=3, performance=3, sleep_quality=3
            )