from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.utils import timezone

class Command(BaseCommand):
    help = 'Создаёт суперпользователя OLESYA с паролем 123456789'

    def handle(self, *args, **options):
        User = get_user_model()
        username = 'OLESYA'
        password = '123456789'

        if User.objects.filter(username=username).exists():
            self.stdout.write(self.style.WARNING(f'Пользователь {username} уже существует.'))
            return

        user = User.objects.create_superuser(
            username=username,
            password=password,
            consent_given=True,
            consent_date=timezone.now(),
        )
        self.stdout.write(self.style.SUCCESS(f'Суперпользователь {username} создан.'))