from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib import messages
from django.utils import timezone
from .models import Survey, DiaryEntry
from .forms import SurveyForm, DiaryEntryForm
from .decorators import superuser_required
from django.contrib.auth import get_user_model

User = get_user_model()

def home(request):
    return render(request, 'home.html')

def register(request):
    from .forms import RegisterForm
    if request.method == 'POST':
        form = RegisterForm(request.POST)
        if form.is_valid():
            form.save()
            messages.success(request, 'Регистрация прошла успешно. Войдите в систему.')
            return redirect('login')
    else:
        form = RegisterForm()
    return render(request, 'registration/register.html', {'form': form})

@login_required
def dashboard(request):
    has_before = Survey.objects.filter(user=request.user, survey_type='before').exists()
    has_after = Survey.objects.filter(user=request.user, survey_type='after').exists()
    entries = DiaryEntry.objects.filter(user=request.user).order_by('day_number')
    filled_days = entries.count()
    progress = int(filled_days / 21 * 100)

    context = {
        'has_before': has_before,
        'has_after': has_after,
        'entries': entries,
        'filled_days': filled_days,
        'progress': progress,
        'diary_complete': filled_days >= 21,
    }
    return render(request, 'dashboard.html', context)

@login_required
def survey_create(request, survey_type):
    if survey_type not in ['before', 'after']:
        return redirect('dashboard')

    # Проверка порядка
    if survey_type == 'after' and not Survey.objects.filter(user=request.user, survey_type='before').exists():
        messages.error(request, 'Сначала заполните анкету ДО.')
        return redirect('dashboard')

    existing = Survey.objects.filter(user=request.user, survey_type=survey_type).first()
    if existing:
        messages.info(request, 'Вы уже заполнили эту анкету.')
        return redirect('survey_detail', pk=existing.pk)

    if request.method == 'POST':
        form = SurveyForm(request.POST)
        if form.is_valid():
            survey = form.save(commit=False)
            survey.user = request.user
            survey.survey_type = survey_type
            survey.save()
            messages.success(request, 'Анкета сохранена.')
            return redirect('dashboard')
    else:
        form = SurveyForm()

    title = 'Анкета ДО' if survey_type == 'before' else 'Анкета ПОСЛЕ'
    return render(request, 'survey/survey_form.html', {'form': form, 'title': title})

@login_required
def survey_detail(request, pk):
    survey = get_object_or_404(Survey, pk=pk, user=request.user)
    return render(request, 'survey/survey_detail.html', {'survey': survey})

@login_required
def diary_entry(request, day):
    if day < 1 or day > 21:
        return redirect('diary_list')

    entry = DiaryEntry.objects.filter(user=request.user, day_number=day).first()

    if request.method == 'POST':
        form = DiaryEntryForm(request.POST, instance=entry)
        if form.is_valid():
            obj = form.save(commit=False)
            obj.user = request.user
            obj.day_number = day
            obj.date = timezone.now().date()
            obj.save()
            messages.success(request, f'Запись за день {day} сохранена.')
            return redirect('diary_list')
    else:
        form = DiaryEntryForm(instance=entry)

    return render(request, 'diary/diary_entry.html', {
        'form': form,
        'day': day,
        'entry': entry,
    })

@login_required
def diary_list(request):
    entries = DiaryEntry.objects.filter(user=request.user).order_by('day_number')
    days_range = range(1, 22)
    entry_map = {e.day_number: e for e in entries}
    return render(request, 'diary/diary_list.html', {
        'entry_map': entry_map,
        'days_range': days_range,
    })

@login_required
def comparison(request):
    before = Survey.objects.filter(user=request.user, survey_type='before').first()
    after = Survey.objects.filter(user=request.user, survey_type='after').first()

    if not before or not after:
        messages.warning(request, 'Для сравнения нужны обе анкеты.')
        return redirect('dashboard')

    fields = ['energy', 'mood', 'concentration', 'performance', 'anxiety', 'sleep_quality']
    labels = {
        'energy': 'Энергия',
        'mood': 'Настроение',
        'concentration': 'Концентрация',
        'performance': 'Работоспособность',
        'anxiety': 'Тревожность',
        'sleep_quality': 'Качество сна',
    }

    comparison_data = []
    for f in fields:
        b = getattr(before, f)
        a = getattr(after, f)
        comparison_data.append({
            'field': labels[f],
            'before': b,
            'after': a,
            'diff': a - b,
        })

    return render(request, 'comparison.html', {'comparison_data': comparison_data})

# ---------- Кастомная админка для суперпользователя ----------
@superuser_required
def admin_users_list(request):
    users = User.objects.filter(is_superuser=False).order_by('username')
    return render(request, 'admin_custom/users_list.html', {'users': users})

@superuser_required
def admin_user_detail(request, user_id):
    user = get_object_or_404(User, pk=user_id, is_superuser=False)
    surveys = Survey.objects.filter(user=user)
    entries = DiaryEntry.objects.filter(user=user).order_by('day_number')
    return render(request, 'admin_custom/user_detail.html', {
        'target_user': user,
        'surveys': surveys,
        'entries': entries,
    })