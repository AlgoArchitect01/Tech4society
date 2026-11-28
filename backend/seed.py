import os
import django
from django.core.management import call_command

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'flowcare_backend.settings')
django.setup()

def seed():
    call_command('seed_demo')

if __name__ == '__main__':
    seed()
