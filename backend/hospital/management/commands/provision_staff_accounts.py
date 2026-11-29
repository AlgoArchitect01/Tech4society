import os
import json
import secrets
import string
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from hospital.models import Doctor, Staff, Department

def generate_secure_password(length=18) -> str:
    """Generate cryptographically secure 18-character password with letters, digits, and safe symbols."""
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*-_=+"
    while True:
        password = ''.join(secrets.choice(alphabet) for _ in range(length))
        if (any(c.islower() for c in password)
            and any(c.isupper() for c in password)
            and any(c.isdigit() for c in password)
            and any(c in "!@#$%^&*-_=+" for c in password)):
            return password

class Command(BaseCommand):
    help = 'Provisions individual authenticated Django user accounts for all doctors and hospital staff members with cryptographically secure passwords.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--reset-passwords',
            action='store_true',
            help='Regenerate new passwords for existing staff and doctor user accounts.',
        )
        parser.add_argument(
            '--output',
            type=str,
            default='flowcare_credentials_handover.json',
            help='Output path for the local uncommitted credential handover file.',
        )
        parser.add_argument(
            '--no-handover',
            action='store_true',
            help='Skip writing credential handover JSON (safe for automated deploy scripts).',
        )

    def handle(self, *args, **options):
        reset_passwords = options['reset_passwords']
        output_file = options['output']
        no_handover = options['no_handover']
        env_default_pass = os.environ.get('DEFAULT_STAFF_PASSWORD')

        self.stdout.write(self.style.NOTICE("Initializing FlowCare individual staff & doctor account provisioning..."))

        credentials_records = []

        # 1. Ensure Standard Staff Profiles Exist for All Key Operational Departments
        staff_definitions = [
            # Reception & Triage
            {
                'id': 'STF-REC-001',
                'name': 'Priya Verma',
                'role': 'RECEPTIONIST',
                'username': 'reception.priya.verma',
                'email': 'priya.verma@flowcare.hospital',
                'dept_id': 'DEP-REG',
                'qualifications': ['Certified Hospital Registrar', 'Patient Intake Specialist']
            },
            {
                'id': 'STF-REC-002',
                'name': 'Amit Kumar',
                'role': 'RECEPTIONIST',
                'username': 'reception.amit.kumar',
                'email': 'amit.kumar@flowcare.hospital',
                'dept_id': 'DEP-REG',
                'qualifications': ['Triage Desk Lead', 'Multilingual Intake Desk']
            },
            # Laboratory & Phlebotomy
            {
                'id': 'STF-011',
                'name': 'Arun Nair',
                'role': 'LAB_STAFF',
                'username': 'lab.arun.nair',
                'email': 'arun.nair@flowcare.hospital',
                'dept_id': 'DEP-LAB',
                'qualifications': ['Senior Medical Lab Technologist', 'Phlebotomy Lead']
            },
            {
                'id': 'STF-014',
                'name': 'Manoj Pillai',
                'role': 'LAB_STAFF',
                'username': 'lab.manoj.pillai',
                'email': 'manoj.pillai@flowcare.hospital',
                'dept_id': 'DEP-LAB',
                'qualifications': ['Certified Phlebotomist', 'Specimen Triage']
            },
            {
                'id': 'STF-019',
                'name': 'Geeta Menon',
                'role': 'LAB_STAFF',
                'username': 'lab.geeta.menon',
                'email': 'geeta.menon@flowcare.hospital',
                'dept_id': 'DEP-LAB',
                'qualifications': ['Hematology Technologist', 'Rapid Response Lab Specialist']
            },
            # Pharmacy
            {
                'id': 'STF-PHARM-001',
                'name': 'Sunita Rao',
                'role': 'PHARMACY_STAFF',
                'username': 'pharmacy.sunita.rao',
                'email': 'sunita.rao@flowcare.hospital',
                'dept_id': 'DEP-PHARM',
                'qualifications': ['Chief Pharmacist', 'Clinical Dispensing Lead']
            },
            {
                'id': 'STF-PHARM-002',
                'name': 'Rahul Desai',
                'role': 'PHARMACY_STAFF',
                'username': 'pharmacy.rahul.desai',
                'email': 'rahul.desai@flowcare.hospital',
                'dept_id': 'DEP-PHARM',
                'qualifications': ['Registered Pharmacist', 'Outpatient Formulary Specialist']
            },
            # Support & Patient Escort
            {
                'id': 'STF-SUP-001',
                'name': 'Kavita Shinde',
                'role': 'SUPPORT_STAFF',
                'username': 'support.kavita.shinde',
                'email': 'kavita.shinde@flowcare.hospital',
                'dept_id': 'DEP-REG',
                'qualifications': ['Patient Escort Specialist', 'Multilingual Assistance']
            },
            {
                'id': 'STF-SUP-002',
                'name': 'Deepak Joshi',
                'role': 'SUPPORT_STAFF',
                'username': 'support.deepak.joshi',
                'email': 'deepak.joshi@flowcare.hospital',
                'dept_id': 'DEP-REG',
                'qualifications': ['Mobility & Wheelchair Escort Lead']
            },
            # Hospital Command & Administration
            {
                'id': 'STF-ADM-001',
                'name': 'Dr. Vikram Anand',
                'role': 'ADMINISTRATOR',
                'username': 'admin.vikram.anand',
                'email': 'admin@flowcare.hospital',
                'dept_id': 'DEP-GM',
                'qualifications': ['Chief Operating Officer', 'Healthcare Systems Engineer']
            }
        ]

        # 2. Provision Staff Accounts
        for sdef in staff_definitions:
            dept = Department.objects.filter(id=sdef['dept_id']).first()
            staff, _ = Staff.objects.get_or_create(
                id=sdef['id'],
                defaults={
                    'name': sdef['name'],
                    'role': sdef['role'],
                    'department': dept,
                    'qualifications': sdef['qualifications'],
                    'is_available': True,
                    'current_assignment': 'Active Shift'
                }
            )

            # Check or create associated Django user
            user = staff.user
            password_generated = None

            if not user:
                # Look up by username or email
                user = User.objects.filter(username=sdef['username']).first()
                if not user:
                    user = User.objects.filter(email=sdef['email']).first()

            if not user:
                user = User.objects.create(
                    username=sdef['username'],
                    email=sdef['email'],
                    first_name=sdef['name'].split()[0],
                    last_name=' '.join(sdef['name'].split()[1:]),
                    is_active=True,
                    is_staff=(sdef['role'] == 'ADMINISTRATOR'),
                    is_superuser=(sdef['role'] == 'ADMINISTRATOR')
                )
                password_generated = env_default_pass or generate_secure_password()
                user.set_password(password_generated)
                user.save()
            elif env_default_pass:
                password_generated = env_default_pass
                user.set_password(password_generated)
                user.save()
            elif reset_passwords:
                password_generated = generate_secure_password()
                user.set_password(password_generated)
                user.save()

            # Ensure staff -> user link
            if staff.user_id != user.id:
                staff.user = user
                staff.save()

            credentials_records.append({
                'employeeId': staff.id,
                'name': staff.name,
                'role': staff.role,
                'department': dept.name if dept else 'General',
                'username': user.username,
                'email': user.email,
                'password': password_generated if password_generated else '[PRESERVED_EXISTING]',
                'status': 'ACTIVE'
            })

        # 3. Provision All Doctors
        doctors = Doctor.objects.all().order_by('id')
        self.stdout.write(f"Provisioning accounts for {doctors.count()} registered hospital doctors...")

        for doc in doctors:
            # Generate deterministic, clean username from doctor's full name
            clean_name = doc.name.lower().replace('dr.', '').replace('dr ', '').strip()
            parts = [p for p in clean_name.replace('-', ' ').replace('_', ' ').split() if p]
            if len(parts) >= 2:
                doc_username = f"doctor.{parts[0]}.{parts[-1]}"
            elif len(parts) == 1:
                doc_username = f"doctor.{parts[0]}"
            else:
                doc_username = f"doctor.{doc.id.lower().replace('-', '_')}"

            user = doc.user
            password_generated = None

            if not user:
                user = User.objects.filter(username=doc_username).first()

            if not user:
                user = User.objects.create(
                    username=doc_username,
                    email=f"{doc_username}@flowcare.hospital",
                    first_name='Dr.',
                    last_name=' '.join(parts).title(),
                    is_active=True,
                    is_staff=False
                )
                password_generated = env_default_pass or generate_secure_password()
                user.set_password(password_generated)
                user.save()
            elif env_default_pass:
                password_generated = env_default_pass
                user.set_password(password_generated)
                user.save()
            elif reset_passwords:
                password_generated = generate_secure_password()
                user.set_password(password_generated)
                user.save()

            if doc.user_id != user.id:
                doc.user = user
                doc.save()

            credentials_records.append({
                'employeeId': doc.id,
                'name': doc.name,
                'role': 'DOCTOR',
                'department': doc.department.name if doc.department else 'Clinical',
                'specialization': doc.specialization,
                'roomNumber': doc.room_number,
                'username': user.username,
                'email': user.email,
                'password': password_generated if password_generated else '[PRESERVED_EXISTING]',
                'status': 'ACTIVE'
            })

        # 4. Write secure local-only credential handover file (unless --no-handover)
        if not no_handover:
            with open(output_file, 'w', encoding='utf-8') as f:
                json.dump({
                    'project': 'FlowCare Hospital Patient-Flow Decision Platform',
                    'generatedAt': '2026-11-29T05:30:00Z',
                    'totalEmployees': len(credentials_records),
                    'notice': 'CONFIDENTIAL CREDENTIAL HANDOVER FILE - STRICTLY PROHIBITED FROM GIT COMMIT',
                    'accounts': credentials_records
                }, f, indent=2)

            self.stdout.write(self.style.SUCCESS(
                f"Successfully provisioned individual accounts for {len(credentials_records)} employees!\n"
                f"Secure credential handover written locally to: {output_file}"
            ))
        else:
            self.stdout.write(self.style.SUCCESS(
                f"Successfully verified/provisioned {len(credentials_records)} individual employee accounts (handover file skipped)."
            ))
