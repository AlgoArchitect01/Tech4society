import random
import secrets
import threading
from django.test import TestCase, TransactionTestCase
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.conf import settings
from django.db import connections

from hospital.models import (
    Department, Doctor, ServiceCounter, Staff,
    Patient, Visit, JourneyStage, QueueEntry,
    Recommendation, Notification, PublicCallAnnouncement,
    Appointment, AuditLog, PatientFeedback, CaregiverAccess,
    StaffSession, DiagnosticReferral, DiagnosticTestOrder,
    Prescription, PrescriptionItem, DispensingRecord
)
from hospital.simulation import run_discrete_event_simulation, evaluate_capacity_scenarios


def _provision_test_accounts(test_case):
    """Create individual authenticated Django accounts & StaffSession Bearer headers for every role."""
    pw = {
        'rec': f'Rec-{secrets.token_urlsafe(10)}',
        'doc_gm': f'Doc1-{secrets.token_urlsafe(10)}',
        'doc_card': f'Doc2-{secrets.token_urlsafe(10)}',
        'doc_emerg': f'Doc3-{secrets.token_urlsafe(10)}',
        'lab': f'Lab-{secrets.token_urlsafe(10)}',
        'pharm': f'Pharm-{secrets.token_urlsafe(10)}',
        'admin': f'Adm-{secrets.token_urlsafe(10)}',
    }
    test_case.test_passwords = pw

    u_rec = User.objects.create_user(username='test.rec.priya', password=pw['rec'], email='rec@flowcare.test')
    Staff.objects.create(
        id='STF-REC-TEST', user=u_rec, name='Priya Verma', role='RECEPTIONIST',
        department=test_case.dept_reg, is_available=True
    )

    u_lab = User.objects.create_user(username='test.lab.arun', password=pw['lab'], email='lab@flowcare.test')
    Staff.objects.create(
        id='STF-LAB-TEST', user=u_lab, name='Arun Nair', role='LAB_STAFF',
        department=test_case.dept_lab, is_available=True
    )
    Staff.objects.create(
        id='STF-LAB-SPARE1', name='Meera Joshi', role='LAB_STAFF',
        department=test_case.dept_lab, is_available=True
    )
    Staff.objects.create(
        id='STF-LAB-SPARE2', name='Karthik Rao', role='LAB_STAFF',
        department=test_case.dept_lab, is_available=True
    )

    u_pharm = User.objects.create_user(username='test.pharm.kavita', password=pw['pharm'], email='pharm@flowcare.test')
    Staff.objects.create(
        id='STF-PHARM-TEST', user=u_pharm, name='Kavita Nair', role='PHARMACY_STAFF',
        is_available=True
    )

    u_adm = User.objects.create_user(username='test.admin.meera', password=pw['admin'], email='admin@flowcare.test', is_staff=True)
    Staff.objects.create(
        id='STF-ADM-TEST', user=u_adm, name='Dr. Meera Krishnan (Ops Admin)', role='ADMINISTRATOR',
        is_available=True
    )

    u_doc_gm = User.objects.create_user(username='test.doc.mehta', password=pw['doc_gm'], email='mehta@flowcare.test')
    test_case.doc_gm.user = u_doc_gm
    test_case.doc_gm.save()

    u_doc_card = User.objects.create_user(username='test.doc.iyer', password=pw['doc_card'], email='iyer@flowcare.test')
    test_case.doc_card.user = u_doc_card
    test_case.doc_card.save()

    u_doc_emerg = User.objects.create_user(username='test.doc.verma', password=pw['doc_emerg'], email='verma@flowcare.test')
    test_case.doc_emerg.user = u_doc_emerg
    test_case.doc_emerg.save()

    test_case.rec_headers = test_case._login_headers('test.rec.priya', pw['rec'])
    test_case.doc_gm_headers = test_case._login_headers('test.doc.mehta', pw['doc_gm'])
    test_case.doc_card_headers = test_case._login_headers('test.doc.iyer', pw['doc_card'])
    test_case.doc_emerg_headers = test_case._login_headers('test.doc.verma', pw['doc_emerg'])
    test_case.lab_headers = test_case._login_headers('test.lab.arun', pw['lab'])
    test_case.pharm_headers = test_case._login_headers('test.pharm.kavita', pw['pharm'])
    test_case.admin_headers = test_case._login_headers('test.admin.meera', pw['admin'])


class FlowCareCorePlatformTests(TestCase):
    @classmethod
    def _login_headers(cls, username, password):
        client = APIClient()
        res = client.post('/api/v1/auth/login/', {'username': username, 'password': password}, format='json')
        assert res.status_code == status.HTTP_200_OK, f"Login failed for {username}: {res.content}"
        return {'HTTP_AUTHORIZATION': f"Bearer {res.json()['token']}"}

    @classmethod
    def setUpTestData(cls):
        # Setup base departments
        cls.dept_reg = Department.objects.create(
            id='DEP-REG', name='Reception & Triage', code='REG',
            floor='Ground Floor', location='Building A Main Entrance',
            total_counters=4, active_counters=2, estimated_wait_minutes=5
        )
        cls.dept_gm = Department.objects.create(
            id='DEP-GM', name='General Medicine', code='GM',
            floor='Ground Floor', location='Wing A Rooms 101-105',
            total_counters=5, active_counters=2, estimated_wait_minutes=15
        )
        cls.dept_card = Department.objects.create(
            id='DEP-CARD', name='Cardiology OPD', code='CARD',
            floor='1st Floor', location='Wing B Rooms 201-205',
            total_counters=4, active_counters=1, estimated_wait_minutes=25
        )
        cls.dept_lab = Department.objects.create(
            id='DEP-LAB', name='Diagnostic Laboratory', code='LAB',
            floor='1st Floor', location='Wing C Counters C01-C03',
            total_counters=3, active_counters=1, estimated_wait_minutes=150,
            congestion_level='CRITICAL'
        )
        cls.dept_emerg = Department.objects.create(
            id='DEP-EMERG', name='Emergency & Trauma Bay', code='EMERG',
            floor='Ground Floor, Red Wing', location='Building A Ground Floor Emergency Wing',
            total_counters=4, active_counters=2, estimated_wait_minutes=0
        )
        cls.dept_pharm = Department.objects.create(
            id='DEP-PHARM', name='Central Pharmacy', code='PHARM',
            floor='Ground Floor', location='West Exit Lobby',
            total_counters=2, active_counters=2, estimated_wait_minutes=5
        )

        # Physical counters for Lab so counter-activation recommendations verify real resources
        ServiceCounter.objects.create(
            id='LAB-C01', department=cls.dept_lab, counter_name='Counter C01',
            is_active=True, has_equipment=True, assigned_staff_name='Arun Nair'
        )
        ServiceCounter.objects.create(
            id='LAB-C02', department=cls.dept_lab, counter_name='Counter C02',
            is_active=False, has_equipment=True
        )
        ServiceCounter.objects.create(
            id='LAB-C03', department=cls.dept_lab, counter_name='Counter C03',
            is_active=False, has_equipment=True
        )

        # Setup doctors
        cls.doc_gm = Doctor.objects.create(
            id='DOC-001', name='Dr. Ramesh Mehta', department=cls.dept_gm,
            room_number='Room 103', specialization='Internal Medicine',
            is_available=True, duty_status='AVAILABLE'
        )
        cls.doc_card = Doctor.objects.create(
            id='DOC-002', name='Dr. Ananya Iyer', department=cls.dept_card,
            room_number='Room 201', specialization='Cardiology',
            is_available=True, duty_status='AVAILABLE'
        )
        cls.doc_emerg = Doctor.objects.create(
            id='DOC-EMERG-01', name='Dr. Alok Verma (Trauma Lead)', department=cls.dept_emerg,
            room_number='Trauma Bay 1', specialization='Emergency Medicine',
            is_available=True, duty_status='AVAILABLE'
        )

        _provision_test_accounts(cls)

    def setUp(self):
        self.client = APIClient()
        self.doc_gm.refresh_from_db()
        self.doc_card.refresh_from_db()
        self.doc_emerg.refresh_from_db()
        self.dept_lab.refresh_from_db()

    def test_security_settings_configuration(self):
        """Verify environment-aware security settings."""
        self.assertTrue(hasattr(settings, 'SECRET_KEY'))
        self.assertTrue(hasattr(settings, 'ALLOWED_HOSTS'))
        self.assertTrue(hasattr(settings, 'CORS_ALLOW_CREDENTIALS'))
        self.assertTrue(settings.CORS_ALLOW_CREDENTIALS)
        self.assertTrue(hasattr(settings, 'CSRF_TRUSTED_ORIGINS'))

    def test_health_check_endpoint(self):
        """Verify minimal backend health-check returns 200 OK and healthy status."""
        res = self.client.get('/api/v1/health/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertEqual(data['status'], 'healthy')
        self.assertEqual(data['database'], 'healthy')
        self.assertEqual(data['services']['simulationEngine'], 'healthy')

    def test_openapi_and_swagger_documentation(self):
        """Verify OpenAPI 3.0 schema and Swagger UI / ReDoc endpoints."""
        res_spec = self.client.get('/api/v1/openapi.json')
        self.assertEqual(res_spec.status_code, status.HTTP_200_OK)
        spec = res_spec.json()
        self.assertEqual(spec['openapi'], '3.0.3')
        self.assertIn('/health/', spec['paths'])
        self.assertIn('/visits/register/', spec['paths'])

        res_swag = self.client.get('/api/v1/docs/swagger/')
        self.assertEqual(res_swag.status_code, status.HTTP_200_OK)
        self.assertIn(b'SwaggerUIBundle', res_swag.content)

        res_redoc = self.client.get('/api/v1/docs/redoc/')
        self.assertEqual(res_redoc.status_code, status.HTTP_200_OK)
        self.assertIn(b'redoc', res_redoc.content)

    def test_routine_opd_patient_registration(self):
        """Verify standard OPD registration generates token, journey stages, and audit log."""
        payload = {
            'fullName': 'Suresh Kumar',
            'age': 45,
            'gender': 'MALE',
            'contactPhone': '+91 98765 43210',
            'visitReason': 'Routine checkup for hypertension',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'NORMAL',
            'preferredLanguage': 'hi'
        }
        response = self.client.post('/api/v1/visits/register/', payload, format='json', **self.rec_headers)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertTrue(data['token'].startswith('GM-'))
        self.assertEqual(data['departmentName'], 'General Medicine')
        self.assertEqual(data['preferredLanguage'], 'hi')
        
        # Verify visit and journey stages in DB (no stale PENDING lab placeholder on OPD registration)
        visit = Visit.objects.get(id=data['visitId'])
        self.assertEqual(visit.patient.full_name, 'Suresh Kumar')
        self.assertEqual(visit.journey_stages.count(), 2)
        self.assertEqual(visit.priority, 'NORMAL')
        self.assertFalse(visit.is_emergency)
        
        # Verify audit log
        log = AuditLog.objects.filter(patient_id=visit.patient.id).first()
        self.assertIsNotNone(log)
        self.assertEqual(log.event_type, 'PATIENT_REGISTRATION')

    def test_emergency_pathway_routing(self):
        """Verify emergency cases are routed to Emergency & Trauma Bay, not routine OPD."""
        payload = {
            'fullName': 'Rajesh Sharma',
            'age': 58,
            'gender': 'MALE',
            'contactPhone': '+91 91234 56789',
            'visitReason': 'Acute chest pain with severe shortness of breath',
            'departmentId': 'DEP-GM', # Requested OPD
            'isEmergency': True,       # Triage identified emergency
            'priority': 'EMERGENCY'
        }
        response = self.client.post('/api/v1/visits/register/', payload, format='json', **self.rec_headers)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        
        # Must be routed to Emergency & Trauma Bay, NOT General Medicine
        self.assertEqual(data['departmentCode'], 'EMERG')
        self.assertEqual(data['departmentName'], 'Emergency & Trauma Bay')
        self.assertTrue(data['token'].startswith('EMERG-'))
        self.assertEqual(data['estimatedWaitMinutes'], 0)
        self.assertIn('Trauma Bay', data['roomLocation'])
        
        # Verify audit log records emergency activation
        log = AuditLog.objects.filter(token=data['token']).first()
        self.assertIsNotNone(log)
        self.assertEqual(log.event_type, 'EMERGENCY_PATHWAY_ACTIVATED')

    def test_non_emergency_priority_queueing(self):
        """Verify non-emergency priority (URGENT, ELDERLY) stays in OPD with safe prioritization."""
        payload = {
            'fullName': 'Kamla Devi',
            'age': 76,
            'gender': 'FEMALE',
            'contactPhone': '+91 99887 76655',
            'visitReason': 'Severe arthritis knee pain',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'ELDERLY'
        }
        response = self.client.post('/api/v1/visits/register/', payload, format='json', **self.rec_headers)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        
        self.assertEqual(data['departmentCode'], 'GM')
        self.assertEqual(data['queuePosition'], 1)
        self.assertEqual(data['estimatedWaitMinutes'], 5)

    def test_appointment_booking_and_conflict_prevention(self):
        """Verify double-booking prevention on identical doctor, date, and slot."""
        date_str = '2026-12-01'
        slot = '10:00 AM'
        payload1 = {
            'patientName': 'Amit Roy',
            'patientPhone': '+91 98111 22334',
            'patientAge': 35,
            'patientGender': 'MALE',
            'preferredLanguage': 'en',
            'departmentId': 'DEP-GM',
            'doctorId': 'DOC-001',
            'appointmentDate': date_str,
            'timeSlot': slot,
            'symptoms': 'Fever and fatigue',
            'priority': 'ROUTINE'
        }
        
        # Booking 1: should succeed
        res1 = self.client.post('/api/v1/appointments/book/', payload1, format='json')
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)
        ref1 = res1.json()['bookingReference']
        self.assertTrue(ref1.startswith('APT-'))
        
        # Booking 2: identical slot and doctor -> should return 409 Conflict
        payload2 = dict(payload1, patientName='Pooja Singh', patientPhone='+91 98222 33445')
        res2 = self.client.post('/api/v1/appointments/book/', payload2, format='json')
        self.assertEqual(res2.status_code, status.HTTP_409_CONFLICT)
        self.assertIn('already reserved', res2.json()['error']['message'])
        
        # Check-in appointment 1 at reception
        checkin_res = self.client.post(f'/api/v1/appointments/check-in/{ref1}/', **self.rec_headers)
        self.assertEqual(checkin_res.status_code, status.HTTP_200_OK)
        checkin_data = checkin_res.json()
        self.assertTrue(checkin_data['success'])
        self.assertIn('token', checkin_data)

        # Ensure checked-in appointment cannot be checked in twice
        checkin_repeat = self.client.post(f'/api/v1/appointments/check-in/{ref1}/', **self.rec_headers)
        self.assertEqual(checkin_repeat.status_code, status.HTTP_400_BAD_REQUEST)

    def test_public_queue_display_privacy(self):
        """Verify public display APIs do NOT leak patient names, phones, or sensitive medical info."""
        p = Patient.objects.create(
            id='PT-PRIVACY-01', full_name='Confidential Patient',
            age=45, gender='FEMALE', contact_phone='+91 99999 00000'
        )
        v = Visit.objects.create(
            id='VIS-PRIVACY-01', patient=p, current_department=self.dept_gm, status='WAITING'
        )
        q = QueueEntry.objects.create(
            visit=v, patient=p, token='GM-99', department=self.dept_gm,
            assigned_doctor=self.doc_gm, status='CALLED', position=1
        )
        
        # Call public queue display endpoint
        res = self.client.get('/api/v1/display/queue/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        display_data = res.json()
        
        # Stringify entire response to ensure patient name and phone NEVER appear
        serialized_text = str(display_data)
        self.assertNotIn('Confidential Patient', serialized_text)
        self.assertNotIn('99999', serialized_text)
        self.assertIn('GM-99', serialized_text)
        self.assertIn('General Medicine', serialized_text)

    def test_doctor_queue_and_duty_status(self):
        """Verify doctor workstation queue retrieval and duty status toggling."""
        # Query doctor queue
        res = self.client.get(f'/api/v1/doctors/{self.doc_gm.id}/queue/', **self.doc_gm_headers)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertEqual(data['doctorId'], self.doc_gm.id)
        self.assertEqual(data['dutyStatus'], 'AVAILABLE')

        # Update duty status to ON_BREAK
        toggle_res = self.client.post(
            f'/api/v1/doctors/{self.doc_gm.id}/status/',
            {'dutyStatus': 'ON_BREAK'},
            format='json',
            **self.doc_gm_headers,
        )
        self.assertEqual(toggle_res.status_code, status.HTTP_200_OK)
        self.assertEqual(toggle_res.json()['dutyStatus'], 'ON_BREAK')

        # Verify persistence
        self.doc_gm.refresh_from_db()
        self.assertEqual(self.doc_gm.duty_status, 'ON_BREAK')

    def test_specialist_referral_workflow(self):
        """Verify GP can refer patient to specialist, creating new journey stage and queue entry."""
        # Register patient in General Medicine
        reg_res = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Vikram Rathore',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'visitReason': 'Suspected angina'
        }, format='json', **self.rec_headers)
        visit_id = reg_res.json()['visitId']

        # Refer to Cardiology specialist (by Doctor A)
        ref_payload = {
            'visitId': visit_id,
            'targetDoctorId': 'DOC-002',
            'referralNotes': 'Abnormal ECG, urgent cardiology evaluation requested',
            'priority': 'URGENT'
        }
        ref_res = self.client.post('/api/v1/doctor/refer-specialist/', ref_payload, format='json', **self.doc_gm_headers)
        self.assertEqual(ref_res.status_code, status.HTTP_200_OK)
        ref_data = ref_res.json()
        self.assertTrue(ref_data['success'])
        self.assertEqual(ref_data['specialistName'], 'Dr. Ananya Iyer')
        
        # Verify visit was updated in DB
        visit = Visit.objects.get(id=visit_id)
        self.assertEqual(visit.assigned_doctor, self.doc_card)
        self.assertEqual(visit.current_department, self.dept_card)

    def test_caregiver_access_and_isolation(self):
        """Verify caregiver access creation and read-only visit tracking."""
        reg_res = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Meena Sundaram',
            'departmentId': 'DEP-GM',
            'visitReason': 'Health checkup'
        }, format='json', **self.rec_headers)
        visit_id = reg_res.json()['visitId']
        visit_token = reg_res.json()['accessToken']

        # Create caregiver pass authorized by patient visit token
        cg_res = self.client.post(f'/api/v1/visits/{visit_id}/caregivers/', {
            'caregiverName': 'Arjun Sundaram (Son)',
            'relationship': 'Son',
            'caregiverPhone': '+91 97777 88888',
            'visitAccessToken': visit_token
        }, format='json')
        self.assertEqual(cg_res.status_code, status.HTTP_201_CREATED)
        cg_token = cg_res.json()['accessToken']
        
        # Access caregiver portal
        portal_res = self.client.get(f'/api/v1/caregiver/portal/{cg_token}/')
        self.assertEqual(portal_res.status_code, status.HTTP_200_OK)
        portal_data = portal_res.json()
        self.assertEqual(portal_data['patientName'], 'Meena Sundaram')
        self.assertEqual(portal_data['caregiverName'], 'Arjun Sundaram (Son)')
        self.assertTrue(len(portal_data['journeyStages']) >= 2)

    def test_recommendation_approval_idempotency(self):
        """Verify AI recommendation approval adjusts capacity and is safe to execute idempotently."""
        rec = Recommendation.objects.create(
            id='REC-TEST-001',
            department=self.dept_lab,
            congestion_reason='High Phlebotomy Queue',
            current_active_counters=1,
            recommended_active_counters=3,
            additional_staff_required=2,
            available_qualified_staff=2,
            equipment_ready=True,
            estimated_queue_reduction_percent=70,
            status='PENDING'
        )
        
        # Approval 1
        app_res1 = self.client.post(f'/api/v1/admin/recommendations/{rec.id}/approve/', **self.admin_headers)
        self.assertEqual(app_res1.status_code, status.HTTP_200_OK)
        self.assertTrue(app_res1.json()['success'])

        self.dept_lab.refresh_from_db()
        self.assertEqual(self.dept_lab.active_counters, 3)
        self.assertEqual(self.dept_lab.estimated_wait_minutes, 45)

        # Approval 2: idempotent
        app_res2 = self.client.post(f'/api/v1/admin/recommendations/{rec.id}/approve/', **self.admin_headers)
        self.assertEqual(app_res2.status_code, status.HTTP_200_OK)
        self.assertTrue(app_res2.json()['success'])

    def test_simpy_deterministic_reference_scenario(self):
        """
        Verify the SimPy discrete-event simulation reproduces the exact deterministic reference scenario:
        30 patients, 10 min service time:
        - 1 counter: clearance = 300 min, avg wait = 145 min, max wait = 290 min
        - 2 counters: clearance = 150 min, avg wait = 70 min, max wait = 140 min
        - 3 counters: clearance = 100 min, avg wait = 45 min, max wait = 90 min
        """
        # 1 Counter
        sim1 = run_discrete_event_simulation(waiting_patients=30, service_duration_mean=10.0, active_counters=1)
        self.assertEqual(sim1['queue_clearance_minutes'], 300)
        self.assertEqual(sim1['avg_wait_time_minutes'], 145)
        self.assertEqual(sim1['max_wait_time_minutes'], 290)
        
        # 2 Counters
        sim2 = run_discrete_event_simulation(waiting_patients=30, service_duration_mean=10.0, active_counters=2)
        self.assertEqual(sim2['queue_clearance_minutes'], 150)
        self.assertEqual(sim2['avg_wait_time_minutes'], 70)
        self.assertEqual(sim2['max_wait_time_minutes'], 140)
        
        # 3 Counters
        sim3 = run_discrete_event_simulation(waiting_patients=30, service_duration_mean=10.0, active_counters=3)
        self.assertEqual(sim3['queue_clearance_minutes'], 100)
        self.assertEqual(sim3['avg_wait_time_minutes'], 45)
        self.assertEqual(sim3['max_wait_time_minutes'], 90)
        
        # Verify evaluate_capacity_scenarios integration
        eval_result = evaluate_capacity_scenarios(
            department_id='DEP-LAB', waiting_patients=30, current_counters=1, service_duration_mean=10.0
        )
        self.assertIn('baseline', eval_result)
        self.assertIn('proposed_scenarios', eval_result)
        self.assertEqual(eval_result['baseline']['queue_clearance_minutes'], 300)
        self.assertEqual(eval_result['proposed_scenarios'][0]['queue_clearance_minutes'], 150)
        self.assertEqual(eval_result['proposed_scenarios'][1]['queue_clearance_minutes'], 100)

    def test_individual_doctor_authentication_and_profile_resolution(self):
        """Verify each doctor authenticates with an individual hashed account and receives their specific profile."""
        pw_a = self.test_passwords['doc_gm']
        pw_b = self.test_passwords['doc_card']

        # Login Doctor A
        res_a = self.client.post('/api/v1/auth/login/', {'username': 'test.doc.mehta', 'password': pw_a}, format='json')
        self.assertEqual(res_a.status_code, status.HTTP_200_OK)
        user_a = res_a.json()['user']
        self.assertEqual(user_a['doctorId'], 'DOC-001')
        self.assertEqual(user_a['name'], 'Dr. Ramesh Mehta')
        self.assertEqual(user_a['role'], 'DOCTOR')
        self.assertEqual(user_a['departmentId'], 'DEP-GM')
        self.assertEqual(user_a['roomNumber'], 'Room 103')

        # Login Doctor B
        res_b = self.client.post('/api/v1/auth/login/', {'username': 'test.doc.iyer', 'password': pw_b}, format='json')
        self.assertEqual(res_b.status_code, status.HTTP_200_OK)
        user_b = res_b.json()['user']
        self.assertEqual(user_b['doctorId'], 'DOC-002')
        self.assertEqual(user_b['name'], 'Dr. Ananya Iyer')
        self.assertEqual(user_b['role'], 'DOCTOR')
        self.assertEqual(user_b['departmentId'], 'DEP-CARD')
        self.assertEqual(user_b['roomNumber'], 'Room 201')

    def test_multi_doctor_queue_isolation_and_live_assignment(self):
        """Verify Reception patient assignment isolates queues across distinct doctors."""
        # Register Patient 1 -> Doctor A (General Medicine)
        reg1 = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Aarav Patel',
            'age': 45,
            'gender': 'MALE',
            'visitReason': 'Acute persistent fever',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'NORMAL',
            'isEmergency': False,
            'preferredLanguage': 'en',
            'hasSmartphone': True
        }, format='json', **self.rec_headers)
        self.assertEqual(reg1.status_code, status.HTTP_201_CREATED)
        token1 = reg1.json()['token']

        # Register Patient 2 -> Doctor B (Cardiology)
        reg2 = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Kavita Sen',
            'age': 62,
            'gender': 'FEMALE',
            'visitReason': 'Exertional chest tightness',
            'departmentId': 'DEP-CARD',
            'assignedDoctorId': 'DOC-002',
            'priority': 'URGENT',
            'isEmergency': False,
            'preferredLanguage': 'en',
            'hasSmartphone': True
        }, format='json', **self.rec_headers)
        self.assertEqual(reg2.status_code, status.HTTP_201_CREATED)
        token2 = reg2.json()['token']

        # Fetch Doctor A queue -> Must only see Aarav Patel (token1), NOT Kavita Sen (token2)
        q_doc_a = self.client.get('/api/v1/doctors/DOC-001/queue/', **self.doc_gm_headers)
        self.assertEqual(q_doc_a.status_code, status.HTTP_200_OK)
        tokens_a = [p['token'] for p in q_doc_a.json()['waitingPatients']]
        self.assertIn(token1, tokens_a)
        self.assertNotIn(token2, tokens_a)

        # Fetch Doctor B queue -> Must only see Kavita Sen (token2), NOT Aarav Patel (token1)
        q_doc_b = self.client.get('/api/v1/doctors/DOC-002/queue/', **self.doc_card_headers)
        self.assertEqual(q_doc_b.status_code, status.HTTP_200_OK)
        tokens_b = [p['token'] for p in q_doc_b.json()['waitingPatients']]
        self.assertIn(token2, tokens_b)
        self.assertNotIn(token1, tokens_b)

    def test_consultation_lifecycle_state_machine_and_next_actions(self):
        """Verify strict lifecycle: WAITING -> CALLED -> IN_SERVICE -> COMPLETED with Lab referral."""
        # 1. Register patient
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Vikram Seth',
            'age': 38,
            'gender': 'MALE',
            'visitReason': 'Suspected dengue fever',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'NORMAL'
        }, format='json', **self.rec_headers)
        v_data = reg.json()
        visit_id = v_data['visitId']
        q_id = v_data['queueId']

        # 2. Call patient (WAITING -> CALLED)
        call_res = self.client.post(f'/api/v1/queues/{q_id}/call/', **self.doc_gm_headers)
        self.assertEqual(call_res.status_code, status.HTTP_200_OK)
        self.assertEqual(call_res.json()['status'], 'CALLED')

        # 3. Start consultation (CALLED -> IN_SERVICE)
        start_res = self.client.post(f'/api/v1/queues/{q_id}/start/', **self.doc_gm_headers)
        self.assertEqual(start_res.status_code, status.HTTP_200_OK)
        self.assertEqual(start_res.json()['status'], 'IN_SERVICE')
        self.doc_gm.refresh_from_db()
        self.assertEqual(self.doc_gm.duty_status, 'IN_CONSULTATION')

        # 4. Complete consultation with Lab Referral
        comp_res = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'LAB',
            'clinicalNotes': 'Acute fever and myalgia. Platelet count check required.',
            'requestedService': 'Complete Blood Count & Serology',
            'requiresFollowUp': True
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(comp_res.status_code, status.HTTP_200_OK)
        c_data = comp_res.json()
        self.assertTrue(c_data['success'])
        self.assertIn('LAB', c_data['nextToken'])

        # Doctor duty status restored to AVAILABLE
        self.doc_gm.refresh_from_db()
        self.assertEqual(self.doc_gm.duty_status, 'AVAILABLE')

    def test_specialist_referral_transfer(self):
        """Verify Doctor A completes consultation and transfers patient directly to Doctor B (Cardiologist)."""
        # Register patient with Doctor A
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Anand Verma',
            'age': 55,
            'gender': 'MALE',
            'visitReason': 'High BP and palpitations',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'URGENT'
        }, format='json', **self.rec_headers)
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        # Start and Complete with Specialist Referral
        self.client.post(f'/api/v1/queues/{q_id}/start/', **self.doc_gm_headers)
        ref_res = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'SPECIALIST',
            'targetDoctorId': 'DOC-002',
            'referralNotes': 'Suspected arrhythmia and hypertensive crisis.',
            'priority': 'URGENT'
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(ref_res.status_code, status.HTTP_200_OK)
        r_data = ref_res.json()
        self.assertTrue(r_data['success'])
        self.assertEqual(r_data['nextAction'], 'SPECIALIST')

        # Verify receiving specialist's queue immediately receives patient
        q_doc_b = self.client.get('/api/v1/doctors/DOC-002/queue/', **self.doc_card_headers)
        self.assertEqual(q_doc_b.status_code, status.HTTP_200_OK)
        spec_waiting = q_doc_b.json()['waitingPatients']
        referred_patient = next((p for p in spec_waiting if p['patientName'] == 'Anand Verma'), None)
        self.assertIsNotNone(referred_patient)
        self.assertEqual(referred_patient['assignedDoctorId'], 'DOC-002')

    def test_laboratory_results_ready_returns_patient_to_follow_up_queue(self):
        """Verify when Lab marks results ready, patient is automatically queued in referring doctor's follow-up queue."""
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Suman Rao',
            'age': 40,
            'gender': 'FEMALE',
            'visitReason': 'Suspected anemia',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'NORMAL'
        }, format='json', **self.rec_headers)
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        # Complete consultation with Lab referral
        self.client.post(f'/api/v1/queues/{q_id}/start/', **self.doc_gm_headers)
        self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'LAB',
            'requestedService': 'CBC & Hemoglobin Profile',
            'requiresFollowUp': True
        }, format='json', **self.doc_gm_headers)

        # Lab marks results ready
        res_ready = self.client.post(f'/api/v1/diagnostics/{visit_id}/results-ready/', **self.lab_headers)
        self.assertEqual(res_ready.status_code, status.HTTP_200_OK)
        r_data = res_ready.json()
        self.assertTrue(r_data['success'])
        self.assertEqual(r_data['status'], 'RESULTS_READY')
        self.assertIn('FU-', r_data['followUpToken'])

        # Verify patient is now in Doctor A's follow-up queue
        q_doc_a = self.client.get('/api/v1/doctors/DOC-001/queue/', **self.doc_gm_headers)
        self.assertEqual(q_doc_a.status_code, status.HTTP_200_OK)
        follow_ups = q_doc_a.json()['followUpPatients']
        fu_patient = next((p for p in follow_ups if p['patientName'] == 'Suman Rao'), None)
        self.assertIsNotNone(fu_patient)
        self.assertEqual(fu_patient['consultationRound'], 2)

    def test_cross_doctor_access_authorization_boundary(self):
        """Verify Doctor A cannot access Doctor B's private queue without administrator privileges."""
        # Doctor A requests their own queue with Doctor A session token -> HTTP 200 OK
        res_own = self.client.get('/api/v1/doctors/DOC-001/queue/', **self.doc_gm_headers)
        self.assertEqual(res_own.status_code, status.HTTP_200_OK)

        # Doctor A attempts to inspect Doctor B's queue -> HTTP 403 FORBIDDEN
        res_cross = self.client.get('/api/v1/doctors/DOC-002/queue/', **self.doc_gm_headers)
        self.assertEqual(res_cross.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('Unauthorized', res_cross.json()['error']['message'])

        # Administrator can inspect any doctor queue for supervision -> HTTP 200 OK
        res_admin = self.client.get('/api/v1/doctors/DOC-002/queue/', **self.admin_headers)
        self.assertEqual(res_admin.status_code, status.HTTP_200_OK)

    def test_simulation_api_camelcase_contract(self):
        """Verify simulation API returns camelCase aliases required by frontend client without breaking snake_case."""
        res = self.client.post('/api/v1/simulations/run/', {
            'departmentId': 'DEP-LAB',
            'waitingPatients': 30,
            'currentActiveCounters': 1,
            'avgServiceDurationMinutes': 10.0
        }, format='json', **self.admin_headers)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertIn('proposedScenarios', data)
        self.assertIn('proposed_scenarios', data)
        self.assertIn('queueClearanceMinutes', data['baseline'])
        self.assertEqual(data['baseline']['queueClearanceMinutes'], 300)
        self.assertEqual(data['proposedScenarios'][0]['queueClearanceMinutes'], 150)
        self.assertEqual(data['proposedScenarios'][1]['queueClearanceMinutes'], 100)

    def test_provision_staff_accounts_and_individual_authentication(self):
        """Verify provision_staff_accounts creates individual secure accounts for all staff members."""
        import os
        import json
        from django.core.management import call_command
        import tempfile

        with tempfile.NamedTemporaryFile(suffix='.json', delete=False) as tf:
            temp_path = tf.name

        try:
            call_command('provision_staff_accounts', output=temp_path, reset_passwords=True)
            self.assertTrue(os.path.exists(temp_path))
            with open(temp_path, 'r', encoding='utf-8') as f:
                provisioned = json.load(f)
            accounts = provisioned.get('accounts', []) if isinstance(provisioned, dict) else provisioned
            self.assertTrue(len(accounts) >= 1)
            sample = accounts[0]
            res_ok = self.client.post('/api/v1/auth/login/', {
                'username': sample['username'],
                'password': sample['password']
            }, format='json')
            self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        finally:
            if os.path.exists(temp_path):
                os.remove(temp_path)

    def test_doctor_stat_diagnostic_referral_and_lab_handshake_lifecycle(self):
        """Verify doctor-authorized STAT emergency diagnostic lifecycle: Referral -> Ack -> In-Service -> Results -> Doctor Round 2 -> Review."""
        from hospital.models import DiagnosticReferral

        # Register patient with Doctor Mehta
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Sunil Gavaskar',
            'age': 62,
            'gender': 'MALE',
            'visitReason': 'Acute chest pressure and shortness of breath',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'URGENT'
        }, format='json', **self.rec_headers)
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        # Start consultation
        self.client.post(f'/api/v1/queues/{q_id}/call/', **self.doc_gm_headers)
        self.client.post(f'/api/v1/queues/{q_id}/start/', **self.doc_gm_headers)

        # 1. Doctor orders STAT diagnostic referral
        res_comp = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'STAT_DIAGNOSTIC',
            'requestedService': 'Cardiac Troponin-I & ABG (STAT)',
            'clinicalReason': 'Acute chest pain radiating to left arm with diaphoresis',
            'clinicalInstructions': 'Immediate stat phlebotomy; notify Dr. Mehta on completion',
            'assistanceRequired': 'WHEELCHAIR',
            'requiresFollowUp': True,
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(res_comp.status_code, status.HTTP_200_OK)
        c_data = res_comp.json()
        self.assertTrue(c_data['success'])
        self.assertEqual(c_data['diagnosticPriority'], 'STAT')
        self.assertIn('STAT-LAB-', c_data['nextToken'])

        # Verify persistent DiagnosticReferral
        ref = DiagnosticReferral.objects.filter(visit_id=visit_id).first()
        self.assertIsNotNone(ref)
        self.assertEqual(ref.priority, 'STAT')
        self.assertEqual(ref.status, 'REQUESTED')
        self.assertEqual(ref.assistance_required, 'WHEELCHAIR')

        # 2. Laboratory workstation displays STAT referral
        res_lab = self.client.get('/api/v1/laboratory/workstation/', **self.lab_headers)
        self.assertEqual(res_lab.status_code, status.HTTP_200_OK)
        lab_json = res_lab.json()
        self.assertTrue(any(r['id'] == ref.id for r in lab_json['statRequests']))
        self.assertTrue(any(r['id'] == ref.id for r in lab_json['awaitingAcknowledgement']))

        # 3. Laboratory staff acknowledges STAT referral
        res_ack = self.client.post(f'/api/v1/laboratory/referrals/{ref.id}/acknowledge/', {
            'staffName': 'Arun Nair (Senior Phlebotomist)'
        }, format='json', **self.lab_headers)
        self.assertEqual(res_ack.status_code, status.HTTP_200_OK)
        ref.refresh_from_db()
        self.assertEqual(ref.status, 'ACKNOWLEDGED')
        self.assertIsNotNone(ref.acknowledged_at)
        self.assertEqual(ref.acknowledged_by, 'Arun Nair')

        # 4. Laboratory starts procedure
        res_start = self.client.post(f'/api/v1/laboratory/referrals/{ref.id}/start-service/', format='json', **self.lab_headers)
        self.assertEqual(res_start.status_code, status.HTTP_200_OK)
        ref.refresh_from_db()
        self.assertEqual(ref.status, 'IN_SERVICE')

        # 5. Laboratory completes sample collection
        res_sample = self.client.post(f'/api/v1/diagnostics/{visit_id}/sample-collected/', format='json', **self.lab_headers)
        self.assertEqual(res_sample.status_code, status.HTTP_200_OK)

        # 6. Laboratory publishes verified results -> automatically schedules Doctor Round 2 follow-up!
        res_ready = self.client.post(f'/api/v1/diagnostics/{visit_id}/results-ready/', {
            'resultsSummary': 'Cardiac Troponin-I: 0.85 ng/mL (ELEVATED - Positive for NSTEMI/Infarction)'
        }, format='json', **self.lab_headers)
        self.assertEqual(res_ready.status_code, status.HTTP_200_OK)
        ref.refresh_from_db()
        self.assertEqual(ref.status, 'RESULTS_READY')
        self.assertIn('ELEVATED', ref.results_summary)

        # Verify Round 2 follow-up queue entry exists in Dr. Mehta's queue
        q_doc = self.client.get(f'/api/v1/doctors/{self.doc_gm.id}/queue/', **self.doc_gm_headers)
        self.assertEqual(q_doc.status_code, status.HTTP_200_OK)
        doc_json = q_doc.json()
        self.assertTrue(any(p['visitId'] == visit_id for p in doc_json['followUpPatients']))

        # 7. Doctor reviews diagnostic results
        res_review = self.client.post(f'/api/v1/doctor/referrals/{ref.id}/review/', {
            'doctorName': 'Dr. Ramesh Mehta'
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(res_review.status_code, status.HTTP_200_OK)
        ref.refresh_from_db()
        self.assertEqual(ref.status, 'REVIEWED')
        self.assertEqual(ref.reviewed_by, 'Dr. Ramesh Mehta')

    def test_emergency_department_transfer_pathway(self):
        """Verify dedicated Emergency Department transfer activates emergency pathway and records transfer."""
        from hospital.models import EmergencyTransfer

        # Register OPD patient with Dr. Mehta who subsequently deteriorates during consultation
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Kapil Dev',
            'age': 65,
            'gender': 'MALE',
            'visitReason': 'Dizziness and worsening chest tightness',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'URGENT'
        }, format='json', **self.rec_headers)
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        # Start consultation
        self.client.post(f'/api/v1/queues/{q_id}/call/', **self.doc_gm_headers)
        self.client.post(f'/api/v1/queues/{q_id}/start/', **self.doc_gm_headers)

        res_ed = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'EMERGENCY_TRANSFER',
            'transferReason': 'Acute hemodynamic collapse; urgent trauma bay resuscitation required',
            'transportMode': 'STRETCHER_ESCORT',
            'clinicalVitals': 'BP 80/50, HR 135 bpm, SpO2 88%'
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(res_ed.status_code, status.HTTP_200_OK)
        
        # Verify EmergencyTransfer model record
        transfer = EmergencyTransfer.objects.filter(visit_id=visit_id).first()
        self.assertIsNotNone(transfer)
        self.assertEqual(transfer.status, 'TRANSFER_INITIATED')
        self.assertEqual(transfer.transport_mode, 'STRETCHER_ESCORT')

        # Verify emergency transfer list endpoint
        res_list = self.client.get('/api/v1/emergency/transfers/', **self.doc_emerg_headers)
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)
        self.assertTrue(any(t['id'] == transfer.id for t in res_list.json()))

        # Verify receiving emergency staff acknowledgement
        res_ack = self.client.post(f'/api/v1/emergency/transfers/{transfer.id}/acknowledge/', {
            'staffName': 'Dr. Alok Verma (Trauma Lead)'
        }, format='json', **self.doc_emerg_headers)
        self.assertEqual(res_ack.status_code, status.HTTP_200_OK)
        transfer.refresh_from_db()
        self.assertEqual(transfer.status, 'ACKNOWLEDGED')
        self.assertEqual(transfer.acknowledged_by, 'Dr. Alok Verma (Trauma Lead)')

    def test_authentication_failures_session_lifecycle_and_rate_limiting(self):
        """Verify invalid credentials, inactive accounts, session revocation/expiry, and rate limits."""
        from datetime import timedelta
        from hospital.views import _FAILED_LOGIN_ATTEMPTS
        _FAILED_LOGIN_ATTEMPTS.clear()

        # 1. Missing/invalid bearer on /auth/me/ -> 401 (no silent admin fallback)
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            self.client.get('/api/v1/auth/me/', HTTP_AUTHORIZATION='Bearer forged-token-xyz').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # 2. Valid session works on /auth/me/, then logout revokes it
        res_login = self.client.post('/api/v1/auth/login/', {
            'username': 'test.rec.priya',
            'password': self.test_passwords['rec'],
        }, format='json')
        self.assertEqual(res_login.status_code, status.HTTP_200_OK)
        tok = res_login.json()['token']
        hdr = {'HTTP_AUTHORIZATION': f'Bearer {tok}'}
        self.assertEqual(self.client.get('/api/v1/auth/me/', **hdr).status_code, status.HTTP_200_OK)

        res_logout = self.client.post('/api/v1/auth/logout/', **hdr)
        self.assertEqual(res_logout.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get('/api/v1/auth/me/', **hdr).status_code, status.HTTP_401_UNAUTHORIZED)

        # 3. Expired session returns 401
        u = User.objects.get(username='test.rec.priya')
        expired_tok = 'fc_expired_' + secrets.token_hex(8)
        StaffSession.objects.create(
            token=expired_tok,
            user=u,
            role='RECEPTIONIST',
            expires_at=timezone.now() - timedelta(minutes=5),
        )
        self.assertEqual(
            self.client.get('/api/v1/auth/me/', HTTP_AUTHORIZATION=f'Bearer {expired_tok}').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # 4. Deactivated user cannot log in (403)
        u.is_active = False
        u.save()
        res_inactive = self.client.post('/api/v1/auth/login/', {
            'username': 'test.rec.priya',
            'password': self.test_passwords['rec'],
        }, format='json')
        self.assertEqual(res_inactive.status_code, status.HTTP_403_FORBIDDEN)
        u.is_active = True
        u.save()

        # 5. Rate limiter blocks after 10 wrong password attempts
        for _ in range(10):
            res_bad = self.client.post('/api/v1/auth/login/', {
                'username': 'test.rec.priya',
                'password': 'definitely-wrong-password',
            }, format='json')
            self.assertEqual(res_bad.status_code, status.HTTP_401_UNAUTHORIZED)
        res_limited = self.client.post('/api/v1/auth/login/', {
            'username': 'test.rec.priya',
            'password': self.test_passwords['rec'],
        }, format='json')
        self.assertEqual(res_limited.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        _FAILED_LOGIN_ATTEMPTS.clear()

    def test_strict_role_based_access_control_boundaries(self):
        """Verify unauthenticated and cross-role requests are rejected with 401/403."""
        # Register a visit with DOC-001 as Receptionist
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'RBAC Patient',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'visitReason': 'RBAC check'
        }, format='json', **self.rec_headers)
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        visit_id = reg.json()['visitId']
        queue_id = reg.json()['queueId']

        # Unauthenticated clinical / admin actions -> 401
        self.assertEqual(self.client.post('/api/v1/visits/register/', {}, format='json').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get('/api/v1/admin/staff-accounts/').status_code, status.HTTP_401_UNAUTHORIZED)

        # Receptionist cannot run admin actions, lab actions, or complete consultations -> 403
        self.assertEqual(self.client.get('/api/v1/admin/staff-accounts/', **self.rec_headers).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {'nextAction': 'COMPLETE'}, format='json', **self.rec_headers).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.post(f'/api/v1/diagnostics/{visit_id}/results-ready/', **self.rec_headers).status_code, status.HTTP_403_FORBIDDEN)

        # Doctor B (Cardiology) cannot hijack Doctor A's queue item -> 403
        self.assertEqual(self.client.post(f'/api/v1/queues/{queue_id}/call/', **self.doc_card_headers).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {'nextAction': 'COMPLETE'}, format='json', **self.doc_card_headers).status_code, status.HTTP_403_FORBIDDEN)

        # Lab Staff and Admin cannot sign off clinical doctor completion -> 403
        self.assertEqual(self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {'nextAction': 'COMPLETE'}, format='json', **self.lab_headers).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {'nextAction': 'COMPLETE'}, format='json', **self.admin_headers).status_code, status.HTTP_403_FORBIDDEN)

    def test_portal_privacy_and_priority_tampering_protection(self):
        """Verify invalid portal/caregiver tokens return 404 and patients cannot tamper priority."""
        self.assertEqual(self.client.get('/api/v1/patient/portal/invalid-nonexistent-token/').status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.get('/api/v1/caregiver/portal/invalid-care-token/').status_code, status.HTTP_404_NOT_FOUND)

        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Portal Guard Patient',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'visitReason': 'Routine check'
        }, format='json', **self.rec_headers)
        token = reg.json()['accessToken']

        # Attempting to inject clinical priority via patient preferences must return 403
        tamper = self.client.post(f'/api/v1/patient/preferences/{token}/', {'priority': 'EMERGENCY'}, format='json')
        self.assertEqual(tamper.status_code, status.HTTP_403_FORBIDDEN)

    def test_simulation_validation_and_edge_cases(self):
        """Verify SimPy handles 0 waiting patients cleanly and rejects invalid bounds with 400."""
        sim_zero = run_discrete_event_simulation(waiting_patients=0, service_duration_mean=10.0, active_counters=1)
        self.assertEqual(sim_zero['queue_clearance_minutes'], 0)
        self.assertEqual(sim_zero['avg_wait_time_minutes'], 0)

        eval_zero = evaluate_capacity_scenarios('DEP-LAB', waiting_patients=0, current_counters=1, service_duration_mean=10.0)
        self.assertEqual(eval_zero['baseline']['queueClearanceMinutes'], 0)
        self.assertEqual(eval_zero['estimatedWaitReductionPercent'], 0.0)

        # Invalid API inputs -> 400
        res_bad = self.client.post('/api/v1/simulations/run/', {
            'departmentId': 'DEP-LAB',
            'waitingPatients': -5,
            'currentActiveCounters': 0,
            'avgServiceDurationMinutes': 0,
        }, format='json', **self.admin_headers)
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)

    def test_pharmacy_dispense_and_admin_staff_management(self):
        """Verify end-to-end pharmacy dispensing closure and admin account rotation/deactivation."""
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Pharm Flow Patient',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'visitReason': 'Fever'
        }, format='json', **self.rec_headers)
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        self.client.post(f'/api/v1/queues/{q_id}/call/', **self.doc_gm_headers)
        self.client.post(f'/api/v1/queues/{q_id}/start/', **self.doc_gm_headers)
        comp = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'PHARMACY',
            'clinicalNotes': 'Paracetamol 650mg TDS',
            'requiresFinalReview': False
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(comp.status_code, status.HTTP_200_OK)

        disp = self.client.post(f'/api/v1/pharmacy/dispense/{visit_id}/', {'medicationDispensed': True}, format='json', **self.pharm_headers)
        self.assertEqual(disp.status_code, status.HTTP_200_OK)
        v = Visit.objects.get(id=visit_id)
        self.assertEqual(v.status, 'COMPLETED')

        # Admin lists and rotates a doctor password
        res_list = self.client.get('/api/v1/admin/staff-accounts/', **self.admin_headers)
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)
        self.assertTrue(res_list.json()['totalEmployees'] >= 5)

        res_rot = self.client.post('/api/v1/admin/staff-accounts/', {
            'username': 'test.doc.iyer',
            'resetPassword': True
        }, format='json', **self.admin_headers)
        self.assertEqual(res_rot.status_code, status.HTTP_200_OK)
        new_pw = res_rot.json().get('generatedPassword')
        self.assertTrue(new_pw and len(new_pw) >= 12)
        res_new_login = self.client.post('/api/v1/auth/login/', {'username': 'test.doc.iyer', 'password': new_pw}, format='json')
        self.assertEqual(res_new_login.status_code, status.HTTP_200_OK)

    def test_canonical_complete_patient_lifecycle_and_qr_sync(self):
        """
        Verify complete canonical 16-step hospital lifecycle on single persistent visit identity:
        Registration -> Initial Doctor -> Multi-Test Lab + Report Upload -> Protected Download ->
        Doctor Report Review + Rx -> Pharmacy Verification/Item Dispense -> Final Doctor Review ->
        Authorized Discharge -> Patient Companion & Admin Flow Consistency.
        """
        from django.core.files.uploadedfile import SimpleUploadedFile

        # 1. Register patient (must NOT create stale PENDING Diagnostic Laboratory placeholder stage)
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Canonical Lifecycle Patient',
            'age': 52,
            'gender': 'FEMALE',
            'contactPhone': '+91 98888 12345',
            'visitReason': 'Persistent fever & weakness',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'NORMAL',
            'preferredLanguage': 'hi',
        }, format='json', **self.rec_headers)
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        visit_id = reg.json()['visitId']
        q1_id = reg.json()['queueId']
        access_tok = reg.json()['accessToken']

        portal_0 = self.client.get(f'/api/v1/patient/portal/{access_tok}/').json()
        self.assertEqual(len(portal_0['journeyTimeline']), 2)
        self.assertEqual(portal_0['journeyTimeline'][0]['status'], 'COMPLETED')
        self.assertEqual(portal_0['journeyTimeline'][1]['status'], 'WAITING')

        # 2. Initial doctor call -> start -> complete ordering MULTIPLE diagnostic tests
        self.assertEqual(self.client.post(f'/api/v1/queues/{q1_id}/call/', **self.doc_gm_headers).status_code, 200)
        self.assertEqual(self.client.post(f'/api/v1/queues/{q1_id}/start/', **self.doc_gm_headers).status_code, 200)
        comp_lab = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'ROUTINE_DIAGNOSTIC',
            'tests': ['Complete Blood Count (CBC)', 'Random Blood Glucose'],
            'clinicalNotes': 'Rule out typhoid & anemia',
            'requiresFollowUp': True,
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(comp_lab.status_code, status.HTTP_200_OK)
        ref_id = comp_lab.json()['referralId']

        # Duplicate order of same test must return 409 Conflict
        dup_lab = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'ROUTINE_DIAGNOSTIC',
            'tests': ['Complete Blood Count (CBC)'],
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(dup_lab.status_code, status.HTTP_409_CONFLICT)

        # 3. Laboratory workstation sees both test orders; premature finalize blocked while tests pending
        ws = self.client.get('/api/v1/laboratory/workstation/', **self.lab_headers).json()
        ref_data = next(r for r in ws['referrals'] if r['id'] == ref_id)
        self.assertEqual(len(ref_data['testOrders']), 2)
        ord_cbc, ord_glucose = ref_data['testOrders'][0], ref_data['testOrders'][1]

        self.assertEqual(self.client.post(f'/api/v1/laboratory/referrals/{ref_id}/acknowledge/', **self.lab_headers).status_code, 200)
        self.assertEqual(self.client.post('/api/v1/laboratory/check-in/', {'visitId': visit_id}, format='json', **self.lab_headers).status_code, 200)
        self.assertEqual(self.client.post(f'/api/v1/laboratory/referrals/{ref_id}/start-service/', **self.lab_headers).status_code, 200)

        # Complete only test 1 + upload synthetic report file
        self.assertEqual(self.client.post(
            f"/api/v1/laboratory/orders/{ord_cbc['id']}/transition/",
            {'action': 'FINALIZE_REPORT', 'resultValue': '13.4', 'unit': 'g/dL', 'findingsNotes': 'Normal CBC'},
            format='json', **self.lab_headers
        ).status_code, 200)
        report_file = SimpleUploadedFile('synthetic_cbc.txt', b'FlowCare Synthetic Hematology Report: WBC 7100, Hb 13.4 g/dL', content_type='text/plain')
        up_res = self.client.post(f"/api/v1/laboratory/orders/{ord_cbc['id']}/upload-report/", {'file': report_file}, **self.lab_headers)
        self.assertEqual(up_res.status_code, 200)

        # Protected report download: anonymous 403, doctor 200, patient accessToken 200
        self.assertEqual(self.client.get(f"/api/v1/diagnostics/reports/{ord_cbc['id']}/download/").status_code, 403)
        self.assertEqual(self.client.get(f"/api/v1/diagnostics/reports/{ord_cbc['id']}/download/", **self.doc_gm_headers).status_code, 200)
        self.assertEqual(self.client.get(f"/api/v1/diagnostics/reports/{ord_cbc['id']}/download/?accessToken={access_tok}").status_code, 200)

        # Partial completion guard: cannot finalize referral while Glucose is still pending -> 409!
        premature_fin = self.client.post(f'/api/v1/laboratory/referrals/{ref_id}/finalize/', **self.lab_headers)
        self.assertEqual(premature_fin.status_code, 409)

        # Complete test 2 -> finalize referral -> Patient returns to Doctor Round 2
        self.assertEqual(self.client.post(
            f"/api/v1/laboratory/orders/{ord_glucose['id']}/transition/",
            {'action': 'FINALIZE_REPORT', 'resultValue': '98', 'unit': 'mg/dL', 'findingsNotes': 'Normal fasting glucose'},
            format='json', **self.lab_headers
        ).status_code, 200)
        fin_res = self.client.post(f'/api/v1/laboratory/referrals/{ref_id}/finalize/', **self.lab_headers)
        self.assertEqual(fin_res.status_code, 200)

        # Premature discharge MUST fail (409) because reports haven't been reviewed yet!
        premature_dc = self.client.post(f'/api/v1/doctor/visits/{visit_id}/discharge/', {}, format='json', **self.doc_gm_headers)
        self.assertEqual(premature_dc.status_code, 409)

        # 4. Doctor Round 2 reviews reports & prescribes structured medications with requiresFinalReview=True
        dq2 = self.client.get('/api/v1/doctors/DOC-001/queue/', **self.doc_gm_headers).json()
        fu_entry = next(p for p in dq2['followUpPatients'] if p['visitId'] == visit_id)
        self.assertEqual(self.client.post(f'/api/v1/doctor/referrals/{ref_id}/review/', **self.doc_gm_headers).status_code, 200)
        self.assertEqual(self.client.post(f"/api/v1/queues/{fu_entry['id']}/call/", **self.doc_gm_headers).status_code, 200)
        self.assertEqual(self.client.post(f"/api/v1/queues/{fu_entry['id']}/start/", **self.doc_gm_headers).status_code, 200)

        rx_res = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'PHARMACY',
            'clinicalNotes': 'Antipyretic therapy',
            'requiresFinalReview': True,
            'prescriptionItems': [
                {'medicationName': 'Tab Paracetamol 650mg', 'dosage': '650mg', 'frequency': 'TDS', 'duration': '3 days', 'prescribedQuantity': 9},
                {'medicationName': 'ORS Sachet', 'dosage': '1 pack', 'frequency': 'PRN', 'duration': '3 days', 'prescribedQuantity': 3},
            ],
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(rx_res.status_code, 200)
        rx_id = rx_res.json()['prescriptionId']

        # 5. Pharmacy workstation verifies & dispenses items; pharmacist CANNOT edit dosage
        p_ws = self.client.get('/api/v1/pharmacy/workstation/', **self.pharm_headers).json()
        rx_data = next(r for r in p_ws['prescriptions'] if r['id'] == rx_id)
        item_para = next(i for i in rx_data['items'] if 'Paracetamol' in i['medicationName'])
        item_ors = next(i for i in rx_data['items'] if 'ORS' in i['medicationName'])

        self.assertEqual(self.client.post(f'/api/v1/pharmacy/prescriptions/{rx_id}/acknowledge/', **self.pharm_headers).status_code, 200)
        self.assertEqual(self.client.post(f'/api/v1/pharmacy/prescriptions/{rx_id}/start-verification/', **self.pharm_headers).status_code, 200)

        # Dosage modification by pharmacist must be 403 Forbidden
        self.assertEqual(self.client.post(
            f"/api/v1/pharmacy/prescriptions/{rx_id}/items/{item_para['id']}/dispense/",
            {'action': 'DISPENSE', 'dosage': '1000mg'}, format='json', **self.pharm_headers
        ).status_code, 403)

        # Cannot complete pharmacy while item2 is still PENDING -> 409
        self.assertEqual(self.client.post(
            f"/api/v1/pharmacy/prescriptions/{rx_id}/items/{item_para['id']}/dispense/",
            {'action': 'DISPENSE', 'dispensedQuantity': 9}, format='json', **self.pharm_headers
        ).status_code, 200)
        self.assertEqual(self.client.post(f'/api/v1/pharmacy/prescriptions/{rx_id}/complete/', **self.pharm_headers).status_code, 409)

        # Dispense item2 -> complete pharmacy -> forward for Final Doctor Review
        self.assertEqual(self.client.post(
            f"/api/v1/pharmacy/prescriptions/{rx_id}/items/{item_ors['id']}/dispense/",
            {'action': 'DISPENSE', 'dispensedQuantity': 3}, format='json', **self.pharm_headers
        ).status_code, 200)
        self.assertEqual(self.client.post(f'/api/v1/pharmacy/prescriptions/{rx_id}/complete/', **self.pharm_headers).status_code, 200)

        # Visit MUST NOT be marked COMPLETED before final doctor review!
        self.assertNotEqual(Visit.objects.get(id=visit_id).status, 'COMPLETED')

        fr_res = self.client.post(f'/api/v1/pharmacy/prescriptions/{rx_id}/send-final-review/', {}, format='json', **self.pharm_headers)
        self.assertEqual(fr_res.status_code, 200)

        # 6. Final Doctor Review Round 3 & Doctor-Authorized Discharge
        dq3 = self.client.get('/api/v1/doctors/DOC-001/queue/', **self.doc_gm_headers).json()
        fr_entry = next(p for p in dq3['finalReviewPatients'] if p['visitId'] == visit_id)
        self.assertEqual(self.client.post(f"/api/v1/queues/{fr_entry['id']}/call/", **self.doc_gm_headers).status_code, 200)
        self.assertEqual(self.client.post(f"/api/v1/queues/{fr_entry['id']}/start/", **self.doc_gm_headers).status_code, 200)

        # Non-doctor cannot discharge -> 403
        self.assertEqual(self.client.post(f'/api/v1/doctor/visits/{visit_id}/discharge/', {}, format='json', **self.pharm_headers).status_code, 403)
        self.assertEqual(self.client.post(f'/api/v1/doctor/visits/{visit_id}/discharge/', {}, format='json', **self.admin_headers).status_code, 403)

        dc_res = self.client.post(f'/api/v1/doctor/visits/{visit_id}/discharge/', {
            'finalInstructions': 'Hydrate well and complete 3-day paracetamol course.',
            'followUpDate': 'After 7 days if fever persists',
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(dc_res.status_code, 200)

        # 7. Verify QR Companion reflects 100% completed canonical journey & zero stuck stages
        portal_final = self.client.get(f'/api/v1/patient/portal/{access_tok}/').json()
        self.assertEqual(portal_final['visitStatus'], 'COMPLETED')
        self.assertEqual(portal_final['dischargeStatus'], 'AUTHORIZED')
        self.assertTrue(all(st['status'] == 'COMPLETED' for st in portal_final['journeyTimeline']))
        self.assertEqual(len(portal_final['pendingServices']), 0)
        self.assertEqual(portal_final['dischargeSummary']['pharmacyStatus'], 'DISPENSED')
        self.assertEqual(len(portal_final['dischargeSummary']['medications']), 2)
        self.assertEqual(len(portal_final['dischargeSummary']['diagnosticServices']), 2)

        # Admin operational dashboard reflects completed visit cleanly
        dash = self.client.get('/api/v1/admin/dashboard/', **self.admin_headers).json()
        self.assertGreaterEqual(dash['completedHospitalVisits'], 1)
        self.assertIn('awaitingFinalReview', dash)

    def test_pharmacy_partial_unavailable_and_doctor_unavailable_guard(self):
        """Verify partial fill, unavailable medication notification, unavailable doctor guard, and clinical override."""
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Edge Pharmacy Patient',
            'age': 60, 'gender': 'MALE', 'visitReason': 'Joint pain',
            'departmentId': 'DEP-GM', 'assignedDoctorId': 'DOC-001', 'priority': 'NORMAL',
        }, format='json', **self.rec_headers)
        visit_id, q_id = reg.json()['visitId'], reg.json()['queueId']

        self.client.post(f'/api/v1/queues/{q_id}/start/', **self.doc_gm_headers)
        rx_res = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'PHARMACY',
            'requiresFinalReview': True,
            'prescriptionItems': [
                {'medicationName': 'Tab Aceclofenac', 'dosage': '100mg', 'frequency': 'BID', 'duration': '5 days', 'prescribedQuantity': 10},
                {'medicationName': 'Cap Pantoprazole', 'dosage': '40mg', 'frequency': 'OD', 'duration': '5 days', 'prescribedQuantity': 5},
            ],
        }, format='json', **self.doc_gm_headers)
        rx_id = rx_res.json()['prescriptionId']
        ws = self.client.get('/api/v1/pharmacy/workstation/', **self.pharm_headers).json()
        rx_obj = next(r for r in ws['prescriptions'] if r['id'] == rx_id)
        it1, it2 = rx_obj['items'][0], rx_obj['items'][1]

        # Partial on item1, Unavailable on item2
        self.assertEqual(self.client.post(
            f"/api/v1/pharmacy/prescriptions/{rx_id}/items/{it1['id']}/dispense/",
            {'action': 'PARTIAL', 'dispensedQuantity': 4, 'notes': 'Only 4 tablets left in bin'},
            format='json', **self.pharm_headers
        ).status_code, 200)
        self.assertEqual(self.client.post(
            f"/api/v1/pharmacy/prescriptions/{rx_id}/items/{it2['id']}/dispense/",
            {'action': 'UNAVAILABLE', 'notes': 'Out of stock'},
            format='json', **self.pharm_headers
        ).status_code, 200)
        rx_after = Prescription.objects.get(id=rx_id)
        self.assertEqual(rx_after.status, 'UNAVAILABLE_PENDING_DOCTOR')

        self.assertEqual(self.client.post(f'/api/v1/pharmacy/prescriptions/{rx_id}/complete/', **self.pharm_headers).status_code, 200)

        # Mark DOC-001 OFF_DUTY -> send-final-review must reject 409 until reassigned!
        self.client.post('/api/v1/doctors/DOC-001/status/', {'dutyStatus': 'OFF_DUTY'}, format='json', **self.doc_gm_headers)
        fr_fail = self.client.post(f'/api/v1/pharmacy/prescriptions/{rx_id}/send-final-review/', {}, format='json', **self.pharm_headers)
        self.assertEqual(fr_fail.status_code, 409)

        # Restore DOC-001 AVAILABLE -> send-final-review succeeds; discharge blocked until clinical override for unavailable med
        self.client.post('/api/v1/doctors/DOC-001/status/', {'dutyStatus': 'AVAILABLE'}, format='json', **self.doc_gm_headers)
        self.assertEqual(self.client.post(f'/api/v1/pharmacy/prescriptions/{rx_id}/send-final-review/', {}, format='json', **self.pharm_headers).status_code, 200)

        dc_blocked = self.client.post(f'/api/v1/doctor/visits/{visit_id}/discharge/', {}, format='json', **self.doc_gm_headers)
        self.assertEqual(dc_blocked.status_code, 409)
        dc_override = self.client.post(f'/api/v1/doctor/visits/{visit_id}/discharge/', {
            'clinicalOverrideReason': 'Prescribed external generic substitute for Pantoprazole; patient educated.',
            'finalInstructions': 'Collect Pantoprazole outside with Rx slip.',
        }, format='json', **self.doc_gm_headers)
        self.assertEqual(dc_override.status_code, 200)

    def test_smart_doctor_sorting_filtering_recommendation_and_eligibility_guard(self):
        """Verify smart doctor roster sorting, multi-filtering, wait-time recommendation, and backend eligibility revalidation."""
        # Create second GM doctor (DOC-GM-2) with shorter avg consult duration (5 min)
        doc_gm2 = Doctor.objects.create(
            id='DOC-GM-2',
            name='Dr. Aarav Kulkarni',
            department=self.dept_gm,
            room_number='Room 104',
            specialization='Internal Medicine',
            is_available=True,
            duty_status='AVAILABLE',
        )
        # Create an OFF_DUTY doctor in GM
        doc_off = Doctor.objects.create(
            id='DOC-GM-OFF',
            name='Dr. Zoya Khan',
            department=self.dept_gm,
            room_number='Room 105',
            specialization='Internal Medicine',
            is_available=False,
            duty_status='OFF_DUTY',
        )
        # Seed historical consultation durations: DOC-001 = 25 min avg, DOC-GM-2 = 5 min avg
        now = timezone.now()
        pt_hist = Patient.objects.create(id='PT-HIST-1', full_name='Hist Patient', age=40, gender='MALE')
        v_hist1 = Visit.objects.create(id='VIS-HIST-1', patient=pt_hist, current_department=self.dept_gm, access_token='acc-hist-1', completed_at=now - timezone.timedelta(minutes=5))
        v_hist2 = Visit.objects.create(id='VIS-HIST-2', patient=pt_hist, current_department=self.dept_gm, access_token='acc-hist-2', completed_at=now - timezone.timedelta(minutes=5))
        for idx in range(2):
            QueueEntry.objects.create(
                visit=v_hist1, patient=pt_hist, token=f'H1-{idx}', department=self.dept_gm,
                assigned_doctor=self.doc_gm, status='COMPLETED',
                called_at=now - timezone.timedelta(minutes=30)
            )
            QueueEntry.objects.create(
                visit=v_hist2, patient=pt_hist, token=f'H2-{idx}', department=self.dept_gm,
                assigned_doctor=doc_gm2, status='COMPLETED',
                called_at=now - timezone.timedelta(minutes=10)
            )

        # DOC-001 has 1 waiting patient (1 * 25 = 25m wait); DOC-GM-2 has 2 waiting patients (2 * 5 = 10m wait)
        # Fewer patients (DOC-001) still has LONGER wait than DOC-GM-2!
        v_hist = v_hist1
        QueueEntry.objects.create(visit=v_hist, patient=pt_hist, token='W1-1', department=self.dept_gm, assigned_doctor=self.doc_gm, status='WAITING')
        QueueEntry.objects.create(visit=v_hist, patient=pt_hist, token='W2-1', department=self.dept_gm, assigned_doctor=doc_gm2, status='WAITING')
        QueueEntry.objects.create(visit=v_hist, patient=pt_hist, token='W2-2', department=self.dept_gm, assigned_doctor=doc_gm2, status='WAITING')

        # 1. Recommended must pick DOC-GM-2 (10m wait) over DOC-001 (25m wait), NOT DOC-GM-OFF
        res_rec = self.client.get('/api/v1/doctors/roster/?departmentId=DEP-GM&sortBy=recommended')
        self.assertEqual(res_rec.status_code, 200)
        ids_rec = [d['id'] for d in res_rec.data]
        self.assertEqual(ids_rec[0], 'DOC-GM-2')
        self.assertTrue(res_rec.data[0]['isRecommended'])
        self.assertIn('Recommended:', res_rec.data[0]['recommendationReason'])
        off_entry = next(d for d in res_rec.data if d['id'] == 'DOC-GM-OFF')
        self.assertFalse(off_entry['isEligible'])
        self.assertIsNone(off_entry['estimatedWaitMinutes'])
        self.assertEqual(off_entry['waitEstimateLabel'], 'Estimate unavailable')

        # 2. Fewest waiting sort puts DOC-GM-OFF (0) or DOC-001 (1) before DOC-GM-2 (2)
        res_few = self.client.get('/api/v1/doctors/roster/?departmentId=DEP-GM&availableOnly=true&sortBy=fewest_waiting')
        self.assertEqual([d['id'] for d in res_few.data], ['DOC-001', 'DOC-GM-2'])

        # 3. Name A-Z & Z-A sorting + invalid sort validation
        res_az = self.client.get('/api/v1/doctors/roster/?departmentId=DEP-GM&sortBy=name_asc')
        self.assertEqual(res_az.data[0]['name'], 'Dr. Aarav Kulkarni')
        res_bad = self.client.get('/api/v1/doctors/roster/?sortBy=bogus_sort')
        self.assertEqual(res_bad.status_code, 400)

        # 4. Specialization isolation: Cardiology doctor never mixed into Internal Medicine filter
        res_spec = self.client.get('/api/v1/doctors/roster/?specialization=Cardiology')
        self.assertTrue(all(d['specialization'] == 'Cardiology' for d in res_spec.data))
        self.assertFalse(any(d['id'] == 'DOC-GM-2' for d in res_spec.data))

        # 5. Empty filter result
        res_empty = self.client.get('/api/v1/doctors/roster/?search=NONEXISTENT_XYZ')
        self.assertEqual(res_empty.status_code, 200)
        self.assertEqual(res_empty.data, [])

        # 6. Backend eligibility revalidation blocks assigning OFF_DUTY or department-mismatched doctor
        res_off_reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Blocked OffDuty', 'age': 30, 'gender': 'MALE',
            'visitReason': 'Fever', 'departmentId': 'DEP-GM', 'assignedDoctorId': 'DOC-GM-OFF'
        }, format='json', **self.rec_headers)
        self.assertEqual(res_off_reg.status_code, 409)

        res_mismatch_reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Blocked Mismatch', 'age': 30, 'gender': 'MALE',
            'visitReason': 'Chest check', 'departmentId': 'DEP-GM', 'assignedDoctorId': 'DOC-002'
        }, format='json', **self.rec_headers)
        self.assertEqual(res_mismatch_reg.status_code, 409)

        # 7. Valid assignment succeeds and uses calculated waiting estimate
        res_ok_reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Valid Smart Assign', 'age': 30, 'gender': 'FEMALE',
            'visitReason': 'Fever', 'departmentId': 'DEP-GM', 'assignedDoctorId': 'DOC-GM-2'
        }, format='json', **self.rec_headers)
        self.assertEqual(res_ok_reg.status_code, 201)
        self.assertEqual(res_ok_reg.data['estimatedWaitMinutes'], 10)


class FlowCareConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.dept_gm = Department.objects.create(
            id='DEP-GM', name='General Medicine', code='GM',
            floor='Ground Floor', location='Wing A Rooms 101-105',
            total_counters=5, active_counters=2, estimated_wait_minutes=15
        )
        self.doc_gm = Doctor.objects.create(
            id='DOC-001', name='Dr. Ramesh Mehta', department=self.dept_gm,
            room_number='Room 103', specialization='Internal Medicine',
            is_available=True, duty_status='AVAILABLE'
        )

    def test_concurrent_appointment_double_booking_prevented(self):
        """Simultaneous requests for identical doctor/date/slot allow at most one active booking."""
        results = []
        barrier = threading.Barrier(2)

        def _book(idx):
            client = APIClient()
            try:
                barrier.wait(timeout=5)
                res = client.post('/api/v1/appointments/book/', {
                    'patientName': f'Concurrent Patient {idx}',
                    'patientPhone': f'+91 90000 0000{idx}',
                    'patientAge': 30 + idx,
                    'patientGender': 'MALE',
                    'departmentId': 'DEP-GM',
                    'doctorId': 'DOC-001',
                    'appointmentDate': '2026-12-15',
                    'timeSlot': '11:00 AM',
                    'symptoms': 'Concurrency test',
                    'priority': 'ROUTINE'
                }, format='json')
                results.append(res.status_code)
            finally:
                connections.close_all()

        t1 = threading.Thread(target=_book, args=(1,))
        t2 = threading.Thread(target=_book, args=(2,))
        t1.start()
        t2.start()
        t1.join(timeout=10)
        t2.join(timeout=10)

        self.assertEqual(len(results), 2)
        self.assertEqual(results.count(status.HTTP_201_CREATED), 1)
        self.assertEqual(results.count(status.HTTP_409_CONFLICT), 1)
        self.assertEqual(Appointment.objects.filter(doctor=self.doc_gm, appointment_date='2026-12-15', time_slot='11:00 AM').count(), 1)
