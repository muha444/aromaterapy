from django.test import TestCase
from diary.forms import RegisterForm

class FormTests(TestCase):
    def test_register_form_requires_consent(self):
        form = RegisterForm(data={
            'username': 'newuser',
            'password1': 'strongpass123',
            'password2': 'strongpass123',
            'consent': False,
        })
        self.assertFalse(form.is_valid())