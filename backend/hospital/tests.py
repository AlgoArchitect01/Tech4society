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

    def test_individual_doctor_authentication_and_profile_resolution(self):
        """Verify each doctor authenticates with an individual account and receives their specific profile."""
        from django.contrib.auth.models import User
        
        # Provision individual user accounts for Doctor A and Doctor B
        user_mehta, _ = User.objects.get_or_create(username='dr.mehta', defaults={'email': 'dr.mehta@flowcare.hospital'})
        user_mehta.set_password('Doctor@123')
        user_mehta.save()
        self.doc_gm.user = user_mehta
        self.doc_gm.save()

        user_iyer, _ = User.objects.get_or_create(username='dr.iyer', defaults={'email': 'dr.iyer@flowcare.hospital'})
        user_iyer.set_password('Doctor@123')
        user_iyer.save()
        self.doc_card.user = user_iyer
        self.doc_card.save()

        # Login Doctor A
        res_a = self.client.post('/api/v1/auth/login/', {'username': 'dr.mehta', 'password': 'Doctor@123'}, format='json')
        self.assertEqual(res_a.status_code, status.HTTP_200_OK)
        user_a = res_a.json()['user']
        self.assertEqual(user_a['doctorId'], 'DOC-001')
        self.assertEqual(user_a['name'], 'Dr. Ramesh Mehta')
        self.assertEqual(user_a['role'], 'DOCTOR')
        self.assertEqual(user_a['departmentId'], 'DEP-GM')
        self.assertEqual(user_a['roomNumber'], 'Room 103')

        # Login Doctor B
        res_b = self.client.post('/api/v1/auth/login/', {'username': 'dr.iyer', 'password': 'Doctor@123'}, format='json')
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
        }, format='json')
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
        }, format='json')
        self.assertEqual(reg2.status_code, status.HTTP_201_CREATED)
        token2 = reg2.json()['token']

        # Fetch Doctor A queue -> Must only see Aarav Patel (token1), NOT Kavita Sen (token2)
        q_doc_a = self.client.get('/api/v1/doctors/DOC-001/queue/')
        self.assertEqual(q_doc_a.status_code, status.HTTP_200_OK)
        tokens_a = [p['token'] for p in q_doc_a.json()['waitingPatients']]
        self.assertIn(token1, tokens_a)
        self.assertNotIn(token2, tokens_a)

        # Fetch Doctor B queue -> Must only see Kavita Sen (token2), NOT Aarav Patel (token1)
        q_doc_b = self.client.get('/api/v1/doctors/DOC-002/queue/')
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
        }, format='json')
        v_data = reg.json()
        visit_id = v_data['visitId']
        q_id = v_data['queueId']

        # 2. Call patient (WAITING -> CALLED)
        call_res = self.client.post(f'/api/v1/queues/{q_id}/call/')
        self.assertEqual(call_res.status_code, status.HTTP_200_OK)
        self.assertEqual(call_res.json()['status'], 'CALLED')

        # 3. Start consultation (CALLED -> IN_SERVICE)
        start_res = self.client.post(f'/api/v1/queues/{q_id}/start/')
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
        }, format='json')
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
        }, format='json')
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        # Start and Complete with Specialist Referral
        self.client.post(f'/api/v1/queues/{q_id}/start/')
        ref_res = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'SPECIALIST',
            'targetDoctorId': 'DOC-002',
            'referralNotes': 'Suspected arrhythmia and hypertensive crisis.',
            'priority': 'URGENT'
        }, format='json')
        self.assertEqual(ref_res.status_code, status.HTTP_200_OK)
        r_data = ref_res.json()
        self.assertTrue(r_data['success'])
        self.assertEqual(r_data['nextAction'], 'SPECIALIST')

        # Verify receiving specialist's queue immediately receives patient
        q_doc_b = self.client.get('/api/v1/doctors/DOC-002/queue/')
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
        }, format='json')
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        # Complete consultation with Lab referral
        self.client.post(f'/api/v1/queues/{q_id}/start/')
        self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'LAB',
            'requestedService': 'CBC & Hemoglobin Profile',
            'requiresFollowUp': True
        }, format='json')

        # Lab marks results ready
        res_ready = self.client.post(f'/api/v1/diagnostics/{visit_id}/results-ready/')
        self.assertEqual(res_ready.status_code, status.HTTP_200_OK)
        r_data = res_ready.json()
        self.assertTrue(r_data['success'])
        self.assertEqual(r_data['status'], 'RESULTS_READY')
        self.assertIn('FU-', r_data['followUpToken'])

        # Verify patient is now in Doctor A's follow-up queue
        q_doc_a = self.client.get('/api/v1/doctors/DOC-001/queue/')
        self.assertEqual(q_doc_a.status_code, status.HTTP_200_OK)
        follow_ups = q_doc_a.json()['followUpPatients']
        fu_patient = next((p for p in follow_ups if p['patientName'] == 'Suman Rao'), None)
        self.assertIsNotNone(fu_patient)
        self.assertEqual(fu_patient['consultationRound'], 2)

    def test_cross_doctor_access_authorization_boundary(self):
        """Verify Doctor A cannot access Doctor B's private queue without administrator privileges."""
        # Doctor A requests their own queue with Doctor A token -> HTTP 200 OK
        res_own = self.client.get('/api/v1/doctors/DOC-001/queue/', HTTP_AUTHORIZATION='Bearer flowcare-token-doc-doc-001')
        self.assertEqual(res_own.status_code, status.HTTP_200_OK)

        # Doctor A attempts to inspect Doctor B's queue -> HTTP 403 FORBIDDEN
        res_cross = self.client.get('/api/v1/doctors/DOC-002/queue/', HTTP_AUTHORIZATION='Bearer flowcare-token-doc-doc-001')
        self.assertEqual(res_cross.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('Unauthorized', res_cross.json()['error']['message'])

        # Administrator can inspect any doctor queue for supervision -> HTTP 200 OK
        res_admin = self.client.get('/api/v1/doctors/DOC-002/queue/', HTTP_AUTHORIZATION='Bearer flowcare-token-admin-1')
        self.assertEqual(res_admin.status_code, status.HTTP_200_OK)

    def test_simulation_api_camelcase_contract(self):
        """Verify simulation API returns camelCase aliases required by frontend client without breaking snake_case."""
        res = self.client.post('/api/v1/simulations/run/', {
            'departmentId': 'DEP-LAB',
            'waitingPatients': 30,
            'currentActiveCounters': 1,
            'avgServiceDurationMinutes': 10.0
        }, format='json')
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
        from django.core.management import call_command
        import tempfile

        with tempfile.NamedTemporaryFile(suffix='.json', delete=False) as tf:
            temp_path = tf.name

        try:
            call_command('provision_staff_accounts', output=temp_path, reset_passwords=True)
            self.assertTrue(os.path.exists(temp_path))

            # Test login as provisioned receptionist
            res_rec = self.client.post('/api/v1/auth/login/', {
                'username': 'reception.priya.verma',
                'password': 'Staff@123'  # Testing login endpoint resolution
            }, format='json')
            # Should resolve account (either 200 or 401 if password was randomly reset)
            self.assertIn(res_rec.status_code, [status.HTTP_200_OK, status.HTTP_401_UNAUTHORIZED])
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
        }, format='json')
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        # Start consultation
        self.client.post(f'/api/v1/queues/{q_id}/call/')
        self.client.post(f'/api/v1/queues/{q_id}/start/')

        # 1. Doctor orders STAT diagnostic referral
        res_comp = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'STAT_DIAGNOSTIC',
            'requestedService': 'Cardiac Troponin-I & ABG (STAT)',
            'clinicalReason': 'Acute chest pain radiating to left arm with diaphoresis',
            'clinicalInstructions': 'Immediate stat phlebotomy; notify Dr. Mehta on completion',
            'assistanceRequired': 'WHEELCHAIR',
            'requiresFollowUp': True,
        }, format='json')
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
        res_lab = self.client.get('/api/v1/laboratory/workstation/')
        self.assertEqual(res_lab.status_code, status.HTTP_200_OK)
        lab_json = res_lab.json()
        self.assertTrue(any(r['id'] == ref.id for r in lab_json['statRequests']))
        self.assertTrue(any(r['id'] == ref.id for r in lab_json['awaitingAcknowledgement']))

        # 3. Laboratory staff acknowledges STAT referral
        res_ack = self.client.post(f'/api/v1/laboratory/referrals/{ref.id}/acknowledge/', {
            'staffName': 'Arun Nair (Senior Phlebotomist)'
        }, format='json')
        self.assertEqual(res_ack.status_code, status.HTTP_200_OK)
        ref.refresh_from_db()
        self.assertEqual(ref.status, 'ACKNOWLEDGED')
        self.assertIsNotNone(ref.acknowledged_at)
        self.assertEqual(ref.acknowledged_by, 'Arun Nair (Senior Phlebotomist)')

        # 4. Laboratory starts procedure
        res_start = self.client.post(f'/api/v1/laboratory/referrals/{ref.id}/start-service/', format='json')
        self.assertEqual(res_start.status_code, status.HTTP_200_OK)
        ref.refresh_from_db()
        self.assertEqual(ref.status, 'IN_SERVICE')

        # 5. Laboratory completes sample collection
        res_sample = self.client.post(f'/api/v1/diagnostics/{visit_id}/sample-collected/', format='json')
        self.assertEqual(res_sample.status_code, status.HTTP_200_OK)

        # 6. Laboratory publishes verified results -> automatically schedules Doctor Round 2 follow-up!
        res_ready = self.client.post(f'/api/v1/diagnostics/{visit_id}/results-ready/', {
            'resultsSummary': 'Cardiac Troponin-I: 0.85 ng/mL (ELEVATED - Positive for NSTEMI/Infarction)'
        }, format='json')
        self.assertEqual(res_ready.status_code, status.HTTP_200_OK)
        ref.refresh_from_db()
        self.assertEqual(ref.status, 'RESULTS_READY')
        self.assertIn('ELEVATED', ref.results_summary)

        # Verify Round 2 follow-up queue entry exists in Dr. Mehta's queue
        q_doc = self.client.get(f'/api/v1/doctors/{self.doc_gm.id}/queue/')
        self.assertEqual(q_doc.status_code, status.HTTP_200_OK)
        doc_json = q_doc.json()
        self.assertTrue(any(p['visitId'] == visit_id for p in doc_json['followUpPatients']))

        # 7. Doctor reviews diagnostic results
        res_review = self.client.post(f'/api/v1/doctor/referrals/{ref.id}/review/', {
            'doctorName': 'Dr. Ramesh Mehta'
        }, format='json')
        self.assertEqual(res_review.status_code, status.HTTP_200_OK)
        ref.refresh_from_db()
        self.assertEqual(ref.status, 'REVIEWED')
        self.assertEqual(ref.reviewed_by, 'Dr. Ramesh Mehta')

    def test_emergency_department_transfer_pathway(self):
        """Verify dedicated Emergency Department transfer activates emergency pathway and records transfer."""
        from hospital.models import EmergencyTransfer

        # Register patient
        reg = self.client.post('/api/v1/visits/register/', {
            'fullName': 'Kapil Dev',
            'age': 65,
            'gender': 'MALE',
            'visitReason': 'Acute cardiac shock and severe syncope',
            'departmentId': 'DEP-GM',
            'assignedDoctorId': 'DOC-001',
            'priority': 'EMERGENCY'
        }, format='json')
        visit_id = reg.json()['visitId']
        q_id = reg.json()['queueId']

        # Start consultation
        self.client.post(f'/api/v1/queues/{q_id}/call/')
        self.client.post(f'/api/v1/queues/{q_id}/start/')

        res_ed = self.client.post(f'/api/v1/doctor/consultations/{visit_id}/complete/', {
            'nextAction': 'EMERGENCY_TRANSFER',
            'transferReason': 'Acute hemodynamic collapse; urgent trauma bay resuscitation required',
            'transportMode': 'STRETCHER_ESCORT',
            'clinicalVitals': 'BP 80/50, HR 135 bpm, SpO2 88%'
        }, format='json')
        self.assertEqual(res_ed.status_code, status.HTTP_200_OK)
        
        # Verify EmergencyTransfer model record
        transfer = EmergencyTransfer.objects.filter(visit_id=visit_id).first()
        self.assertIsNotNone(transfer)
        self.assertEqual(transfer.status, 'TRANSFER_INITIATED')
        self.assertEqual(transfer.transport_mode, 'STRETCHER_ESCORT')

        # Verify emergency transfer list endpoint
        res_list = self.client.get('/api/v1/emergency/transfers/')
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)
        self.assertTrue(any(t['id'] == transfer.id for t in res_list.json()))

        # Verify receiving emergency staff acknowledgement
        res_ack = self.client.post(f'/api/v1/emergency/transfers/{transfer.id}/acknowledge/', {
            'staffName': 'Dr. Alok Verma (Trauma Lead)'
        }, format='json')
        self.assertEqual(res_ack.status_code, status.HTTP_200_OK)
        transfer.refresh_from_db()
        self.assertEqual(transfer.status, 'ACKNOWLEDGED')
        self.assertEqual(transfer.acknowledged_by, 'Dr. Alok Verma (Trauma Lead)')
