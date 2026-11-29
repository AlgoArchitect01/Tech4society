#!/usr/bin/env bash
# Exit immediately on failure
set -o errexit

# Navigate to backend directory regardless of where Render invokes this script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "==> Current working directory: $(pwd)"

echo "==> Upgrading pip..."
python -m pip install --upgrade pip

echo "==> Installing Python dependencies from requirements.txt..."
pip install -r requirements.txt

echo "==> Collecting static assets for WhiteNoise..."
python manage.py collectstatic --no-input

echo "==> Running database migrations..."
python manage.py migrate

echo "==> Seeding reproducible demonstration records (idempotent)..."
python manage.py seed_demo

echo "==> Ensuring all 26 individual employee accounts exist (idempotent, preserves passwords)..."
python manage.py provision_staff_accounts --no-handover

echo "==> FlowCare Backend build and initialization complete!"
