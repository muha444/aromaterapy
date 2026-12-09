from django.db import models
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator, MaxValueValidator
from django.utils import timezone
from django_field_encryption.fields import EncryptedTextField

class User(AbstractUser):
    consent_given = models.BooleanField(
        default=False,
        verbose_name='Согласие на обработку персональных данных'
    )
    consent_date = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return self.username

class Survey(models.Model):
    SURVEY_TYPE_CHOICES = [
        ('before', 'До'),
        ('after', 'После'),
    ]
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='surveys')
    survey_type = models.CharField(max_length=10, choices=SURVEY_TYPE_CHOICES)
    created_at = models.DateTimeField(auto_now_add=True)

    # Оценки 0–10
    energy = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(10)])
    mood = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(10)])
    concentration = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(10)])
    performance = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(10)])
    anxiety = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(10)])
    sleep_quality = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(10)])

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['user', 'survey_type'], name='unique_survey_per_type')
        ]

class DiaryEntry(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='diary_entries')
    date = models.DateField(default=timezone.now)
    day_number = models.PositiveSmallIntegerField()  # 1..21

    # Оценки 1–5
    well_being = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    energy = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    mood = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    concentration = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    performance = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    sleep_quality = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    aromatherapy_sessions = models.PositiveSmallIntegerField(default=0)

    # Чувствительные заметки шифруются (152-ФЗ)
    notes = EncryptedTextField(blank=True, null=True, verbose_name='Заметки')

    class Meta:
        ordering = ['day_number']
        constraints = [
            models.UniqueConstraint(fields=['user', 'day_number'], name='unique_day_per_user')
        ]

    def __str__(self):
        return f'{self.user.username} — День {self.day_number}'