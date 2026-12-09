from django import forms
from django.contrib.auth.forms import UserCreationForm
from .models import User, Survey, DiaryEntry

class RegisterForm(UserCreationForm):
    consent = forms.BooleanField(
        required=True,
        label='Я согласен на обработку персональных данных',
        help_text='Согласно Федеральному закону № 152-ФЗ'
    )

    class Meta:
        model = User
        fields = ('username', 'password1', 'password2', 'consent')

    def save(self, commit=True):
        user = super().save(commit=False)
        user.consent_given = self.cleaned_data['consent']
        user.consent_date = timezone.now()
        if commit:
            user.save()
        return user

class SurveyForm(forms.ModelForm):
    class Meta:
        model = Survey
        fields = ['energy', 'mood', 'concentration', 'performance', 'anxiety', 'sleep_quality']
        widgets = {
            field: forms.NumberInput(attrs={'min': 0, 'max': 10, 'type': 'range'})
            for field in fields
        }
        labels = {
            'energy': 'Уровень энергии',
            'mood': 'Настроение',
            'concentration': 'Концентрация внимания',
            'performance': 'Работоспособность',
            'anxiety': 'Уровень тревожности',
            'sleep_quality': 'Качество сна',
        }

class DiaryEntryForm(forms.ModelForm):
    class Meta:
        model = DiaryEntry
        fields = [
            'well_being', 'energy', 'mood', 'concentration',
            'performance', 'sleep_quality', 'aromatherapy_sessions', 'notes'
        ]
        widgets = {
            field: forms.NumberInput(attrs={'min': 1, 'max': 5})
            for field in ['well_being', 'energy', 'mood', 'concentration', 'performance', 'sleep_quality']
        }
        labels = {
            'well_being': 'Самочувствие в течение дня',
            'energy': 'Уровень энергии',
            'mood': 'Настроение',
            'concentration': 'Концентрация внимания',
            'performance': 'Работоспособность',
            'sleep_quality': 'Качество сна',
            'aromatherapy_sessions': 'Сеансов ароматерапии за день',
            'notes': 'Заметки (необязательно)',
        }