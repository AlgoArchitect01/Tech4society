from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.utils import timezone
import os
import secrets

from hospital.models import (
    Department, Doctor, ServiceCounter, Staff,
    Patient, Visit, JourneyStage, QueueEntry,
    Recommendation, Notification, DoctorSchedule,
    PublicCallAnnouncement, Appointment, AuditLog, PatientFeedback
)

User = get_user_model()


class Command(BaseCommand):
    help = "Idempotently seed FlowCare demonstration data (departments, doctors, schedules, queues, and synthetic patients)"

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("Initializing FlowCare demonstration data..."))

        # 1. Departments (12 Total: 10 OPD/Clinical + Lab + Pharmacy + Emergency)
        departments_data = [
            {
                "id": "DEP-REG",
                "name": "Reception & Triage",
                "code": "REG",
                "floor": "Ground Floor",
                "location": "Building A Main Entrance",
                "total_counters": 4,
                "active_counters": 2,
                "estimated_wait_minutes": 5,
                "congestion_level": "NORMAL",
            },
            {
                "id": "DEP-GM",
                "name": "General Medicine",
                "code": "GM",
                "floor": "Ground Floor",
                "location": "Wing A, Rooms 101-105",
                "total_counters": 4,
                "active_counters": 3,
                "estimated_wait_minutes": 25,
                "congestion_level": "BUSY",
            },
            {
                "id": "DEP-LAB",
                "name": "Diagnostic Laboratory",
                "code": "LAB",
                "floor": "1st Floor",
                "location": "Wing B, Diagnostics Core",
                "total_counters": 3,
                "active_counters": 1,
                "estimated_wait_minutes": 150,
                "congestion_level": "CRITICAL",
            },
            {
                "id": "DEP-PHARM",
                "name": "Central Pharmacy",
                "code": "PHARM",
                "floor": "Ground Floor",
                "location": "Outpatient Exit Lobby",
                "total_counters": 3,
                "active_counters": 2,
                "estimated_wait_minutes": 6,
                "congestion_level": "NORMAL",
            },
            {
                "id": "DEP-CARD",
                "name": "Cardiology OPD",
                "code": "CARD",
                "floor": "1st Floor",
                "location": "Wing C, Rooms 201-204",
                "total_counters": 3,
                "active_counters": 2,
                "estimated_wait_minutes": 18,
                "congestion_level": "NORMAL",
            },
            {
                "id": "DEP-ORTHO",
                "name": "Orthopedics OPD",
                "code": "ORTHO",
                "floor": "Ground Floor",
                "location": "Wing B, Rooms 108-111",
                "total_counters": 3,
                "active_counters": 2,
                "estimated_wait_minutes": 22,
                "congestion_level": "BUSY",
            },
            {
                "id": "DEP-PED",
                "name": "Pediatrics OPD",
                "code": "PED",
                "floor": "Ground Floor",
                "location": "Wing C, Rooms 112-115",
                "total_counters": 2,
                "active_counters": 2,
                "estimated_wait_minutes": 12,
                "congestion_level": "NORMAL",
            },
            {
                "id": "DEP-DERM",
                "name": "Dermatology OPD",
                "code": "DERM",
                "floor": "1st Floor",
                "location": "Wing A, Rooms 205-208",
                "total_counters": 2,
                "active_counters": 2,
                "estimated_wait_minutes": 15,
                "congestion_level": "NORMAL",
            },
            {
                "id": "DEP-ENT",
                "name": "ENT (Ear, Nose & Throat)",
                "code": "ENT",
                "floor": "1st Floor",
                "location": "Wing B, Rooms 210-213",
                "total_counters": 2,
                "active_counters": 1,
                "estimated_wait_minutes": 20,
                "congestion_level": "NORMAL",
            },
            {
                "id": "DEP-EYE",
                "name": "Ophthalmology OPD",
                "code": "EYE",
                "floor": "2nd Floor",
                "location": "Wing A, Rooms 301-304",
                "total_counters": 2,
                "active_counters": 1,
                "estimated_wait_minutes": 25,
                "congestion_level": "BUSY",
            },
            {
                "id": "DEP-OBG",
                "name": "Obstetrics & Gynecology",
                "code": "OBG",
                "floor": "2nd Floor",
                "location": "Wing B, Rooms 308-312",
                "total_counters": 3,
                "active_counters": 2,
                "estimated_wait_minutes": 15,
                "congestion_level": "NORMAL",
            },
            {
                "id": "DEP-EMERG",
                "name": "Emergency & Trauma Bay",
                "code": "EMERG",
                "floor": "Ground Floor, Red Wing",
                "location": "Building A Ground Floor Emergency Wing",
                "total_counters": 4,
                "active_counters": 2,
                "estimated_wait_minutes": 0,
                "congestion_level": "NORMAL",
            },
        ]

        depts = {}
        for d in departments_data:
            dept_obj, _ = Department.objects.update_or_create(
                id=d["id"],
                defaults={
                    "name": d["name"],
                    "code": d["code"],
                    "floor": d["floor"],
                    "location": d["location"],
                    "total_counters": d["total_counters"],
                    "active_counters": d["active_counters"],
                    "estimated_wait_minutes": d["estimated_wait_minutes"],
                    "congestion_level": d["congestion_level"],
                }
            )
            depts[d["id"]] = dept_obj
        self.stdout.write(f"  [OK] Seeded {len(depts)} departments.")

        # 2. Doctors (16 Specialists across all departments)
        doctors_data = [
            ("DOC-001", "Dr. Ramesh Mehta", "DEP-GM", "Room 103", "Internal Medicine", "MBBS, MD (Medicine)", "Morning (08:00 - 14:00)", "08:00", "14:00", 35),
            ("DOC-002", "Dr. Ananya Iyer", "DEP-CARD", "Room 201", "Cardiology", "MBBS, MD, DM (Cardiology)", "Morning (08:30 - 14:30)", "08:30", "14:30", 30),
            ("DOC-003", "Dr. Rajesh Kulkarni", "DEP-CARD", "Room 202", "Interventional Cardiology", "MBBS, MD, DNB (Cardiology)", "Afternoon (14:00 - 20:00)", "14:00", "20:00", 25),
            ("DOC-004", "Dr. Vikram Rathore", "DEP-ORTHO", "Room 108", "Orthopedics & Joint Replacement", "MBBS, MS (Ortho), M.Ch", "Morning (08:00 - 14:00)", "08:00", "14:00", 30),
            ("DOC-005", "Dr. Sneha Pillai", "DEP-ORTHO", "Room 109", "Sports Medicine & Arthroscopy", "MBBS, MS (Ortho), Fellowship", "Afternoon (13:00 - 19:00)", "13:00", "19:00", 25),
            ("DOC-006", "Dr. Pooja Sharma", "DEP-PED", "Room 112", "Pediatrics & Child Care", "MBBS, MD (Pediatrics)", "Morning (08:30 - 14:30)", "08:30", "14:30", 35),
            ("DOC-007", "Dr. Manoj Deshmukh", "DEP-PED", "Room 114", "Neonatology & Adolescent Medicine", "MBBS, DCH, DNB (Pediatrics)", "Afternoon (14:00 - 20:00)", "14:00", "20:00", 30),
            ("DOC-008", "Dr. Ritu Bannerjee", "DEP-DERM", "Room 205", "Dermatology & Cosmetology", "MBBS, MD (Dermatology, Venereology)", "Morning (09:00 - 15:00)", "09:00", "15:00", 30),
            ("DOC-009", "Dr. Farhan Qureshi", "DEP-DERM", "Room 206", "Clinical Dermatology & Allergy", "MBBS, DVD, DNB", "Evening (15:00 - 21:00)", "15:00", "21:00", 25),
            ("DOC-010", "Dr. Sanjay Bhatt", "DEP-ENT", "Room 210", "Otolaryngology (ENT Specialist)", "MBBS, MS (ENT), FICS", "Morning (08:00 - 14:00)", "08:00", "14:00", 30),
            ("DOC-011", "Dr. Neha Kapoor", "DEP-ENT", "Room 211", "Head & Neck Surgery / Audiology", "MBBS, DLO, DNB (ENT)", "Afternoon (14:00 - 20:00)", "14:00", "20:00", 25),
            ("DOC-012", "Dr. Arvind Swaminathan", "DEP-EYE", "Room 301", "Ophthalmology & Cataract Surgery", "MBBS, MS (Ophthalmology), DO", "Morning (08:30 - 14:30)", "08:30", "14:30", 35),
            ("DOC-013", "Dr. Meenakshi Sundaram", "DEP-EYE", "Room 302", "Glaucoma & Vitreo-Retinal Services", "MBBS, DO, DNB (Ophthal)", "Afternoon (13:30 - 19:30)", "13:30", "19:30", 25),
            ("DOC-014", "Dr. Shalini Gupta", "DEP-OBG", "Room 308", "Obstetrics & High-Risk Pregnancy", "MBBS, MS (OBG), FICOG", "Morning (08:00 - 14:00)", "08:00", "14:00", 30),
            ("DOC-015", "Dr. Sunita Rao", "DEP-OBG", "Room 310", "Gynecological Oncology & Infertility", "MBBS, DGO, DNB (OBG)", "Afternoon (14:00 - 20:00)", "14:00", "20:00", 25),
            ("DOC-EMERG-01", "Dr. Alok Verma (Trauma Lead)", "DEP-EMERG", "Trauma Bay 1", "Emergency Medicine", "MBBS, MD (Emergency Medicine)", "24/7 Emergency Rotation", "00:00", "23:59", 50),
        ]

        docs = {}
        days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
        schedules_created = 0
        env_doc_pass = os.environ.get('DEFAULT_DOCTOR_PASSWORD')

        doctor_usernames = {
            "DOC-001": "dr.mehta",
            "DOC-002": "dr.iyer",
            "DOC-003": "dr.kulkarni",
            "DOC-004": "dr.rathore",
            "DOC-005": "dr.pillai",
            "DOC-006": "dr.sharma",
            "DOC-007": "dr.deshmukh",
            "DOC-008": "dr.bannerjee",
            "DOC-009": "dr.qureshi",
            "DOC-010": "dr.bhatt",
            "DOC-011": "dr.kapoor",
            "DOC-012": "dr.swaminathan",
            "DOC-013": "dr.sundaram",
            "DOC-014": "dr.gupta",
            "DOC-015": "dr.rao",
            "DOC-EMERG-01": "dr.verma",
        }

        for doc_tuple in doctors_data:
            doc_id, name, dept_id, room, spec, quals, shift_name, s_start, s_end, max_pts = doc_tuple
            uname = doctor_usernames.get(doc_id, f"dr.{doc_id.lower().replace('-', '')}")
            email = f"{uname}@flowcare.hospital"
            user_obj, created = User.objects.get_or_create(username=uname, defaults={'email': email})
            user_obj.email = email
            if created or env_doc_pass:
                user_obj.set_password(env_doc_pass or secrets.token_urlsafe(18))
            user_obj.is_staff = True
            name_parts = name.replace('Dr. ', '').split()
            user_obj.first_name = name_parts[0] if name_parts else 'Doctor'
            user_obj.last_name = name_parts[-1] if len(name_parts) > 1 else ''
            user_obj.save()

            doc_obj, _ = Doctor.objects.update_or_create(
                id=doc_id,
                defaults={
                    "user": user_obj,
                    "name": name,
                    "department": depts[dept_id],
                    "room_number": room,
                    "specialization": spec,
                    "qualifications_summary": quals,
                    "shift_name": shift_name,
                    "shift_start": s_start,
                    "shift_end": s_end,
                    "max_daily_patients": max_pts,
                    "is_available": True,
                    "duty_status": "AVAILABLE",
                }
            )
            docs[doc_id] = doc_obj

            # Seed 6 weekly shifts per doctor
            for day in days:
                DoctorSchedule.objects.update_or_create(
                    doctor=doc_obj,
                    day_of_week=day,
                    defaults={
                        "shift_name": shift_name,
                        "shift_start": s_start,
                        "shift_end": s_end,
                        "room_number": room,
                        "is_active": True,
                    }
                )
                schedules_created += 1

        self.stdout.write(f"  [OK] Seeded {len(docs)} doctors across all specializations.")
        self.stdout.write(f"  [OK] Seeded {schedules_created} doctor duty schedule records.")

        # 3. Service Counters
        counters_data = [
            ("LAB-C01", "DEP-LAB", "Counter 1 (Phlebotomy)", "Blood Sample Collection", True, True, "Sunita Verma"),
            ("LAB-C02", "DEP-LAB", "Counter 2 (Phlebotomy)", "Blood Sample Collection", False, False, None),
            ("LAB-C03", "DEP-LAB", "Counter 3 (Special Tests)", "Urine & Swab Testing", False, False, None),
            ("PHARM-C01", "DEP-PHARM", "Dispensing Counter 1", "Medication Dispensing", True, True, "Arun Kumar"),
            ("PHARM-C02", "DEP-PHARM", "Dispensing Counter 2", "Medication Dispensing", True, False, "Priya Sharma"),
            ("PHARM-C03", "DEP-PHARM", "Express Pickup Desk", "Refill Pickup", False, False, None),
        ]
        for c_id, dept_id, name, stype, active, occupied, staff_name in counters_data:
            ServiceCounter.objects.update_or_create(
                id=c_id,
                defaults={
                    "department": depts[dept_id],
                    "counter_name": name,
                    "service_type": stype,
                    "is_active": active,
                    "is_occupied": occupied,
                    "assigned_staff_name": staff_name,
                }
            )
        self.stdout.write(f"  [OK] Seeded {len(counters_data)} service counters.")

        # 4. AI Capacity Recommendation
        Recommendation.objects.update_or_create(
            id="REC-001",
            defaults={
                "department": depts["DEP-LAB"],
                "congestion_reason": "High Phlebotomy Queue (30 waiting patients, 150m estimated wait)",
                "current_active_counters": 1,
                "recommended_active_counters": 3,
                "additional_staff_required": 2,
                "available_qualified_staff": 2,
                "equipment_ready": True,
                "estimated_queue_reduction_percent": 66.7,
                "status": "PENDING",
            }
        )
        self.stdout.write("  [OK] Seeded AI Capacity Recommendation REC-001.")

        # 5. Demonstration Patients & Live Journey Scenarios
        demo_patients = [
            ("PT-1001", "Ramesh Chandra", 54, "MALE", "+91 98765 11001", "hi", "GM-012", "DEP-GM", "DOC-001", "IN_SERVICE", "Hypertension & fatigue"),
            ("PT-1002", "Sunita Sharma", 42, "FEMALE", "+91 98765 11002", "en", "GM-014", "DEP-GM", "DOC-001", "CALLED", "Chest discomfort"),
            ("PT-1003", "Gurpreet Singh", 67, "MALE", "+91 98765 11003", "pa", "GM-015", "DEP-GM", "DOC-001", "WAITING", "Routine diabetes checkup"),
            ("PT-1004", "Kamla Bai", 73, "FEMALE", "+91 98765 11004", "mr", "GM-016", "DEP-GM", "DOC-001", "WAITING", "Joint stiffness"),
            ("PT-1005", "Prakash Das", 38, "MALE", "+91 98765 11005", "or", "LAB-021", "DEP-LAB", None, "WAITING", "Complete blood count test"),
            ("PT-1006", "Srinivas Rao", 49, "MALE", "+91 98765 11006", "te", "PHARM-008", "DEP-PHARM", None, "WAITING", "Prescription medicine dispensing"),
            ("PT-1007", "Ananya Mukherjee", 29, "FEMALE", "+91 98765 11007", "bn", "CARD-005", "DEP-CARD", "DOC-002", "WAITING", "Palpitations evaluation"),
            ("PT-EMERG-01", "Vikram Malhotra", 59, "MALE", "+91 98765 99999", "en", "EMERG-001", "DEP-EMERG", "DOC-EMERG-01", "WAITING", "Acute myocardial infarction"),
        ]

        for p_id, name, age, gender, phone, lang, token, dept_id, doc_id, q_status, reason in demo_patients:
            patient_obj, _ = Patient.objects.update_or_create(
                id=p_id,
                defaults={
                    "full_name": name,
                    "age": age,
                    "gender": gender,
                    "contact_phone": phone,
                    "preferred_language": lang,
                    "has_smartphone": True,
                }
            )
            is_emerg = (dept_id == "DEP-EMERG")
            v_id = f"VIS-{p_id.replace('PT-', '')}"
            visit_obj, _ = Visit.objects.update_or_create(
                id=v_id,
                defaults={
                    "patient": patient_obj,
                    "visit_reason": reason,
                    "visit_type": "EMERGENCY" if is_emerg else "OPD",
                    "current_department": depts[dept_id],
                    "assigned_doctor": docs[doc_id] if doc_id else None,
                    "status": q_status,
                    "access_token": f"acc-{p_id.lower()}",
                    "is_emergency": is_emerg,
                    "priority": "EMERGENCY" if is_emerg else "NORMAL",
                }
            )
            QueueEntry.objects.update_or_create(
                visit=visit_obj,
                token=token,
                defaults={
                    "patient": patient_obj,
                    "department": depts[dept_id],
                    "assigned_doctor": docs[doc_id] if doc_id else None,
                    "status": q_status,
                    "priority": "EMERGENCY" if is_emerg else "NORMAL",
                    "position": 1 if is_emerg else 2,
                    "patients_ahead": 0 if is_emerg else 1,
                    "estimated_wait_minutes": 0 if is_emerg else 10,
                    "requested_service": reason,
                }
            )
            # Seed journey stages
            JourneyStage.objects.update_or_create(
                visit=visit_obj,
                order=1,
                defaults={
                    "stage_name": "Emergency Triage & Intake" if is_emerg else "Hospital Registration & Triage",
                    "department": depts["DEP-EMERG"] if is_emerg else depts["DEP-REG"],
                    "room_or_counter": "Triage Bay" if is_emerg else "Desk REC-01",
                    "token": token,
                    "status": "COMPLETED",
                }
            )
            JourneyStage.objects.update_or_create(
                visit=visit_obj,
                order=2,
                defaults={
                    "stage_name": f"Clinical Evaluation ({docs[doc_id].name if doc_id else depts[dept_id].name})",
                    "department": depts[dept_id],
                    "room_or_counter": docs[doc_id].room_number if doc_id else "Counter 1",
                    "token": token,
                    "status": q_status,
                    "estimated_wait_minutes": 0 if is_emerg else 10,
                }
            )

        self.stdout.write(f"  [OK] Seeded {len(demo_patients)} demonstration patient scenarios across all workflows.")

        # 6. Staff & Administrator Accounts Provisioning
        admin_user = os.environ.get("DJANGO_ADMIN_USERNAME", "admin")
        env_admin_pass = os.environ.get("DJANGO_ADMIN_PASSWORD")
        admin_email = os.environ.get("DJANGO_ADMIN_EMAIL", "admin@flowcare.hospital")

        admin_obj, admin_created = User.objects.get_or_create(username=admin_user, defaults={"email": admin_email, "is_superuser": True, "is_staff": True})
        if admin_created or env_admin_pass:
            admin_obj.set_password(env_admin_pass or secrets.token_urlsafe(18))
        admin_obj.is_superuser = True
        admin_obj.is_staff = True
        admin_obj.save()
        self.stdout.write(self.style.SUCCESS(f"  [OK] Provisioned administrator user '{admin_user}'."))

        # Non-clinical workstation profiles (individual accounts without hardcoded default passwords)
        env_staff_pass = os.environ.get('DEFAULT_STAFF_PASSWORD')
        staff_accounts = [
            ("STF-REC-001", "reception.priya.verma", "priya.reception@flowcare.hospital", "Priya", "Verma", "RECEPTIONIST", "DEP-REG"),
            ("STF-011", "lab.arun.nair", "arun.lab@flowcare.hospital", "Arun", "Nair", "LAB_STAFF", "DEP-LAB"),
            ("STF-PHARM-001", "pharmacy.sunita.rao", "sunita.pharmacy@flowcare.hospital", "Sunita", "Rao", "PHARMACY_STAFF", "DEP-PHARM"),
        ]
        for stf_id, s_user, s_email, s_fname, s_lname, s_role, s_dept_id in staff_accounts:
            stf_u, s_created = User.objects.get_or_create(username=s_user, defaults={"email": s_email})
            if s_created or env_staff_pass:
                stf_u.set_password(env_staff_pass or secrets.token_urlsafe(18))
            stf_u.first_name = s_fname
            stf_u.last_name = s_lname
            stf_u.is_staff = True
            stf_u.save()
            s_dept = Department.objects.filter(id=s_dept_id).first()
            Staff.objects.update_or_create(
                id=stf_id,
                defaults={
                    "user": stf_u,
                    "name": f"{s_fname} {s_lname}",
                    "role": s_role,
                    "department": s_dept,
                    "is_available": True,
                }
            )

        self.stdout.write(self.style.SUCCESS("  [OK] Provisioned operational workstation staff accounts and Staff profiles."))
        self.stdout.write(self.style.SUCCESS("\nFlowCare synthetic demonstration database initialized successfully!"))
