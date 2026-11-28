#!/usr/bin/env bash
# Exit immediately on failure
set -o errexit

echo "==> Installing Python dependencies..."
pip install -r requirements.txt

echo "==> Collecting static assets for WhiteNoise..."
python manage.py collectstatic --no-input

echo "==> Running database migrations..."
python manage.py migrate

echo "==> Seeding reproducible demonstration records (idempotent)..."
python manage.py seed_demo_data

echo "==> FlowCare Backend build and initialization complete!"
