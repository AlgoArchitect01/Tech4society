from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from django.conf import settings
import random

from hospital.models import (
    Department, Doctor, ServiceCounter, Staff,
    Patient, Visit, JourneyStage, QueueEntry,
    Recommendation, Notification, PublicCallAnnouncement,
    Appointment, AuditLog, PatientFeedback, CaregiverAccess
)
from hospital.simulation import run_discrete_event_simulation, evaluate_capacity_scenarios


class FlowCareCorePlatformTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        
        # Setup base departments
        self.dept_reg = Department.objects.create(
            id='DEP-REG', name='Reception & Triage', code='REG',
            floor='Ground Floor', location='Building A Main Entrance',
            total_counters=4, active_counters=2, estimated_wait_minutes=5
        )
        self.dept_gm = Department.objects.create(
            id='DEP-GM', name='General Medicine', code='GM',
            floor='Ground Floor', location='Wing A Rooms 101-105',
            total_counters=5, active_counters=2, estimated_wait_minutes=15
        )
        self.dept_card = Department.objects.create(
            id='DEP-CARD', name='Cardiology OPD', code='CARD',
            floor='1st Floor', location='Wing B Rooms 201-205',
            total_counters=4, active_counters=1, estimated_wait_minutes=25
        )
        self.dept_lab = Department.objects.create(
            id='DEP-LAB', name='Diagnostic Laboratory', code='LAB',
            floor='1st Floor', location='Wing C Counters C01-C03',
            total_counters=3, active_counters=1, estimated_wait_minutes=150,
            congestion_level='CRITICAL'
        )
        self.dept_emerg = Department.objects.create(
            id='DEP-EMERG', name='Emergency & Trauma Bay', code='EMERG',
            floor='Ground Floor, Red Wing', location='Building A Ground Floor Emergency Wing',
            total_counters=4, active_counters=2, estimated_wait_minutes=0
        )
        
        # Setup doctors
        self.doc_gm = Doctor.objects.create(
            id='DOC-001', name='Dr. Ramesh Mehta', department=self.dept_gm,
            room_number='Room 103', specialization='Internal Medicine',
            is_available=True, duty_status='AVAILABLE'
        )
        self.doc_card = Doctor.objects.create(
            id='DOC-002', name='Dr. Ananya Iyer', department=self.dept_card,
            room_number='Room 201', specialization='Cardiology',
            is_available=True, duty_status='AVAILABLE'
        )
        self.doc_emerg = Doctor.objects.create(
            id='DOC-EMERG-01', name='Dr. Alok Verma (Trauma Lead)', department=self.dept_emerg,
            room_number='Trauma Bay 1', specialization='Emergency Medicine',
            is_available=True, duty_status='AVAILABLE'
        )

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
        response = self.client.post('/api/v1/visits/register/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertTrue(data['token'].startswith('GM-'))
        self.assertEqual(data['departmentName'], 'General Medicine')
        self.assertEqual(data['preferredLanguage'], 'hi')
        
        # Verify visit and journey stages in DB
        visit = Visit.objects.get(id=data['visitId'])
        self.assertEqual(visit.patient.full_name, 'Suresh Kumar')
        self.assertEqual(visit.journey_stages.count(), 3)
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
        response = self.client.post('/api/v1/visits/register/', payload, format='json')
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
        response = self.client.post('/api/v1/visits/register/', payload, format='json')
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
        checkin_res = self.client.post(f'/api/v1/appointments/check-in/{ref1}/')
        self.assertEqual(checkin_res.status_code, status.HTTP_200_OK)
        checkin_data = checkin_res.json()
        self.assertTrue(checkin_data['success'])
        self.assertIn('token', checkin_data)
        
        # Ensure checked-in appointment cannot be checked in twice
        checkin_repeat = self.client.post(f'/api/v1/appointments/check-in/{ref1}/')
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
        res = self.client.get(f'/api/v1/doctors/{self.doc_gm.id}/queue/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertEqual(data['doctorId'], self.doc_gm.id)
        self.assertEqual(data['dutyStatus'], 'AVAILABLE')
        
        # Update duty status to ON_BREAK
        toggle_res = self.client.post(f'/api/v1/doctors/{self.doc_gm.id}/status/', {'dutyStatus': 'ON_BREAK'}, format='json')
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
        }, format='json')
        visit_id = reg_res.json()['visitId']
        
        # Refer to Cardiology specialist
        ref_payload = {
            'visitId': visit_id,
            'targetDoctorId': 'DOC-002',
            'referralNotes': 'Abnormal ECG, urgent cardiology evaluation requested',
            'priority': 'URGENT'
        }
        ref_res = self.client.post('/api/v1/doctor/refer-specialist/', ref_payload, format='json')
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
        }, format='json')
        visit_id = reg_res.json()['visitId']
        
        # Create caregiver pass
        cg_res = self.client.post(f'/api/v1/visits/{visit_id}/caregivers/', {
            'caregiverName': 'Arjun Sundaram (Son)',
            'relationship': 'Son',
            'caregiverPhone': '+91 97777 88888'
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
        app_res1 = self.client.post(f'/api/v1/admin/recommendations/{rec.id}/approve/')
        self.assertEqual(app_res1.status_code, status.HTTP_200_OK)
        self.assertTrue(app_res1.json()['success'])
        
        self.dept_lab.refresh_from_db()
        self.assertEqual(self.dept_lab.active_counters, 3)
        self.assertEqual(self.dept_lab.estimated_wait_minutes, 45)
        
        # Approval 2: idempotent
        app_res2 = self.client.post(f'/api/v1/admin/recommendations/{rec.id}/approve/')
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
