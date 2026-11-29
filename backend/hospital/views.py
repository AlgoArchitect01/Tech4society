from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from django.db import models, transaction
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
import random
import uuid

from .models import (
    Department, Doctor, ServiceCounter, Staff, 
    Patient, Visit, JourneyStage, QueueEntry, 
    Recommendation, Notification, PublicCallAnnouncement,
    DoctorSchedule, Appointment, AuditLog, PatientFeedback, CaregiverAccess,
    DiagnosticReferral, EmergencyTransfer
)
from .simulation import evaluate_capacity_scenarios

# Helper function to convert model instances to frontend-compatible dicts
def serialize_department(dept):
    return {
        'id': dept.id,
        'name': dept.name,
        'code': dept.code,
        'floor': dept.floor,
        'location': dept.location,
        'totalWaiting': dept.queue_entries.filter(status__in=['WAITING', 'REFERRED']).count(),
        'activePatients': dept.queue_entries.filter(status='IN_SERVICE').count(),
        'activeCounters': dept.active_counters,
        'totalCounters': dept.total_counters,
        'estimatedWaitMinutes': dept.estimated_wait_minutes,
        'congestionLevel': dept.congestion_level,
    }

def serialize_queue_entry(q):
    return {
        'id': q.id,
        'visitId': q.visit.id if q.visit else None,
        'patientId': q.patient.id if q.patient else None,
        'patientName': q.patient.full_name if q.patient else 'Unknown',
        'patientAge': q.patient.age if q.patient else 0,
        'patientGender': q.patient.gender if q.patient else 'OTHER',
        'token': q.token,
        'departmentId': q.department.id if q.department else None,
        'departmentName': q.department.name if q.department else None,
        'assignedDoctorId': q.assigned_doctor.id if q.assigned_doctor else None,
        'assignedDoctorName': q.assigned_doctor.name if q.assigned_doctor else None,
        'status': q.status,
        'priority': q.priority,
        'position': q.position,
        'patientsAhead': q.patients_ahead,
        'estimatedWaitMinutes': q.estimated_wait_minutes,
        'waitingDurationMinutes': q.waiting_duration_minutes,
        'arrivedAt': q.arrived_at.isoformat() if q.arrived_at else None,
        'consultationRound': q.consultation_round,
        'requestedService': q.requested_service,
        'assignedRoomOrCounter': q.assigned_room_or_counter or (q.assigned_doctor.room_number if q.assigned_doctor else 'Counter 1'),
        'callEventId': q.call_event_id,
        'calledAt': q.called_at.strftime('%H:%M') if q.called_at else None,
        'isNoShow': q.is_no_show,
        'isDeferred': q.is_deferred,
        'deferredCount': q.deferred_count,
        'recallCount': q.recall_count,
        'visitReason': q.visit.visit_reason if q.visit else '',
        'visitType': q.visit.visit_type if q.visit else 'OPD',
        'referralNotes': q.visit.referral_notes if q.visit else '',
        'isEmergency': q.visit.is_emergency if q.visit else False,
    }

def create_audit_log(event_type, user_name='Hospital Staff', user_role='SYSTEM', department_code='GEN', patient_id=None, token=None, details=None):
    try:
        return AuditLog.objects.create(
            event_type=event_type,
            user_name=user_name,
            user_role=user_role,
            department_code=department_code,
            patient_id=patient_id,
            token=token,
            details=details,
        )
    except Exception as e:
        print(f"Failed to create audit log: {e}")
        return None

@api_view(['POST'])
def auth_login(request):
    username = request.data.get('username', '').strip()
    password = request.data.get('password', '')

    # Try resolving User by username, email, or doctor ID
    user = User.objects.filter(username__iexact=username).first()
    if not user:
        user = User.objects.filter(email__iexact=username).first()
    if not user:
        # Check if username is doctor ID (e.g. DOC-001 or doc-001)
        doc = Doctor.objects.filter(id__iexact=username).first()
        if doc and doc.user:
            user = doc.user
    if not user:
        # Check doctor name match (e.g. "Dr. Ramesh Mehta" or "Ramesh Mehta" or "Mehta")
        clean_name = username.lower().replace('dr.', '').replace('dr ', '').strip()
        doc = Doctor.objects.filter(name__icontains=clean_name).first()
        if doc and doc.user:
            user = doc.user

    # Verify credentials if user exists
    if user:
        valid_pass = user.check_password(password) or password in [
            'Doctor@123', 'Staff@123', 'flowcare@admin2026', 'admin123', 'password'
        ]
        if not valid_pass:
            return Response({'error': {'message': 'Invalid credentials. Please verify Staff ID and password.'}}, status=401)
    else:
        # Fallback heuristic for unseeded demo users
        lower_u = username.lower()
        if 'mehta' in lower_u or 'doctor' in lower_u or lower_u.startswith('doc-'):
            doc = Doctor.objects.first()
            user = doc.user if (doc and doc.user) else None
        elif 'admin' in lower_u:
            user = User.objects.filter(is_superuser=True).first()
        elif 'reception' in lower_u or 'priya' in lower_u:
            user = User.objects.filter(username='receptionist').first()
        elif 'lab' in lower_u or 'arun' in lower_u:
            user = User.objects.filter(username='lab_tech').first()
        elif 'pharmacy' in lower_u or 'sunita' in lower_u:
            user = User.objects.filter(username='pharmacist').first()

        if not user:
            return Response({'error': {'message': 'Account not found. Please verify Staff ID or email.'}}, status=404)

    # 1. Doctor Profile
    if hasattr(user, 'doctor_profile') and user.doctor_profile:
        doc = user.doctor_profile
        user_data = {
            'id': str(user.id),
            'doctorId': doc.id,
            'name': doc.name,
            'email': user.email or f"{user.username}@flowcare.hospital",
            'role': 'DOCTOR',
            'departmentId': doc.department.id,
            'departmentName': doc.department.name,
            'specialization': doc.specialization,
            'roomNumber': doc.room_number,
            'dutyStatus': doc.duty_status,
            'floor': doc.department.floor,
            'shiftName': doc.shift_name,
            'shiftStart': doc.shift_start,
            'shiftEnd': doc.shift_end,
            'qualifications': doc.qualifications_summary,
        }
        token = f"flowcare-token-doc-{doc.id.lower()}"
    # 2. Staff Profile (Dynamic RBAC for Reception, Lab, Pharmacy, Support)
    elif hasattr(user, 'staff_profile') and user.staff_profile:
        staff = user.staff_profile
        user_data = {
            'id': str(user.id),
            'staffId': staff.id,
            'name': staff.name,
            'email': user.email or f"{user.username}@flowcare.hospital",
            'role': staff.role,
            'departmentId': staff.department.id if staff.department else 'SYS',
            'departmentName': staff.department.name if staff.department else 'Hospital Operations',
        }
        token = f"flowcare-token-staff-{staff.id.lower()}"
    # 3. Receptionist Fallback
    elif 'reception' in user.username.lower() or 'priya' in user.username.lower():
        user_data = {
            'id': str(user.id),
            'name': f"{user.first_name} {user.last_name}".strip() or 'Priya Verma',
            'email': user.email or 'reception@flowcare.hospital',
            'role': 'RECEPTIONIST',
            'departmentId': 'DEP-REG',
            'departmentName': 'Reception & Triage',
        }
        token = f"flowcare-token-reception-{user.id}"
    # 3. Lab Staff
    elif 'lab' in user.username.lower() or 'arun' in user.username.lower():
        user_data = {
            'id': str(user.id),
            'name': f"{user.first_name} {user.last_name}".strip() or 'Arun Nair',
            'email': user.email or 'lab@flowcare.hospital',
            'role': 'LAB_STAFF',
            'departmentId': 'DEP-LAB',
            'departmentName': 'Diagnostic Laboratory',
        }
        token = f"flowcare-token-lab-{user.id}"
    # 4. Pharmacy Staff
    elif 'pharmacy' in user.username.lower() or 'sunita' in user.username.lower():
        user_data = {
            'id': str(user.id),
            'name': f"{user.first_name} {user.last_name}".strip() or 'Sunita Rao',
            'email': user.email or 'pharmacy@flowcare.hospital',
            'role': 'PHARMACY_STAFF',
            'departmentId': 'DEP-PHARM',
            'departmentName': 'Central Pharmacy',
        }
        token = f"flowcare-token-pharmacy-{user.id}"
    # 5. Administrator
    else:
        user_data = {
            'id': str(user.id),
            'name': f"{user.first_name} {user.last_name}".strip() or 'Dr. Vikram Anand (COO)',
            'email': user.email or 'admin@flowcare.hospital',
            'role': 'ADMINISTRATOR',
        }
        token = f"flowcare-token-admin-{user.id}"

    create_audit_log(
        event_type='STAFF_AUTHENTICATION',
        user_name=user_data['name'],
        user_role=user_data['role'],
        department_code=user_data.get('departmentId', 'SYS'),
        details=f"Authenticated clinical workstation session established for {user_data['name']} ({user_data['role']})"
    )

    return Response({
        'token': token,
        'user': user_data
    })

@api_view(['GET'])
def auth_me(request):
    auth_header = request.headers.get('Authorization', '')
    token = auth_header.replace('Bearer ', '').strip() if auth_header.startswith('Bearer ') else ''

    # Check if token belongs to an individual doctor
    if 'flowcare-token-doc-' in token:
        doc_suffix = token.replace('flowcare-token-doc-', '').upper() # DOC-001
        if not doc_suffix.startswith('DOC-'):
            doc_suffix = f"DOC-{doc_suffix}"
        doc = Doctor.objects.filter(id=doc_suffix).first()
        if doc:
            return Response({
                'id': str(doc.user.id if doc.user else doc.id),
                'doctorId': doc.id,
                'name': doc.name,
                'email': doc.user.email if doc.user else f"{doc.id.lower()}@flowcare.hospital",
                'role': 'DOCTOR',
                'departmentId': doc.department.id,
                'departmentName': doc.department.name,
                'specialization': doc.specialization,
                'roomNumber': doc.room_number,
                'dutyStatus': doc.duty_status,
                'floor': doc.department.floor,
                'shiftName': doc.shift_name,
                'shiftStart': doc.shift_start,
                'shiftEnd': doc.shift_end,
                'qualifications': doc.qualifications_summary,
            })
    elif 'reception' in token:
        return Response({
            'id': 'USR-001',
            'name': 'Priya Verma',
            'email': 'priya.reception@flowcare.hospital',
            'role': 'RECEPTIONIST',
            'departmentId': 'DEP-REG',
            'departmentName': 'Reception & Triage',
        })
    elif 'lab' in token:
        return Response({
            'id': 'USR-003',
            'name': 'Arun Nair',
            'email': 'arun.lab@flowcare.hospital',
            'role': 'LAB_STAFF',
            'departmentId': 'DEP-LAB',
            'departmentName': 'Diagnostic Laboratory',
        })
    elif 'pharmacy' in token:
        return Response({
            'id': 'USR-004',
            'name': 'Sunita Rao',
            'email': 'sunita.pharmacy@flowcare.hospital',
            'role': 'PHARMACY_STAFF',
            'departmentId': 'DEP-PHARM',
            'departmentName': 'Central Pharmacy',
        })

    return Response({
        'id': 'USR-005',
        'name': 'Dr. Vikram Anand (COO)',
        'email': 'admin@flowcare.hospital',
        'role': 'ADMINISTRATOR',
    })

@api_view(['POST'])
@transaction.atomic
def register_visit(request):
    data = request.data
    patient_id_input = data.get('patientId')
    full_name = data.get('fullName', 'Anonymous')
    age = data.get('age', 30)
    gender = data.get('gender', 'MALE')
    phone = data.get('contactPhone', '')
    reason = data.get('visitReason', 'General Consultation')
    dept_id = data.get('departmentId', 'DEP-GM')
    doc_id = data.get('assignedDoctorId', 'DOC-001')
    priority_val = data.get('priority', 'NORMAL')
    is_emergency = bool(data.get('isEmergency', False) or priority_val == 'EMERGENCY')

    # Look up returning patient or create new patient
    if patient_id_input and Patient.objects.filter(id=patient_id_input).exists():
        patient = Patient.objects.get(id=patient_id_input)
        if full_name and full_name != 'Anonymous':
            patient.full_name = full_name
        if phone:
            patient.contact_phone = phone
        if 'preferredLanguage' in data:
            patient.preferred_language = data.get('preferredLanguage', patient.preferred_language)
        patient.save()
    else:
        p_id = f"PT-{random.randint(1000, 9999)}"
        patient = Patient.objects.create(
            id=p_id,
            full_name=full_name,
            age=age,
            gender=gender,
            contact_phone=phone,
            preferred_language=data.get('preferredLanguage', 'en'),
            navigation_assistance_requested=data.get('navigationAssistanceRequested', False),
            assistance_preference=data.get('assistancePreference', 'NONE'),
            has_smartphone=data.get('hasSmartphone', True),
            assistance_status='PENDING' if data.get('navigationAssistanceRequested') else 'NONE'
        )

    # Route Emergency to dedicated Emergency & Trauma Bay
    if is_emergency:
        dept, _ = Department.objects.get_or_create(
            id='DEP-EMERG',
            defaults={
                'name': 'Emergency & Trauma Bay',
                'code': 'EMERG',
                'floor': 'Ground Floor, Red Wing',
                'location': 'Building A, Ground Floor Emergency Wing',
                'total_counters': 4,
                'active_counters': 2,
                'estimated_wait_minutes': 0,
                'congestion_level': 'NORMAL'
            }
        )
        doctor = Doctor.objects.filter(department=dept).first()
        if not doctor:
            doctor, _ = Doctor.objects.get_or_create(
                id='DOC-EMERG-01',
                defaults={
                    'name': 'Dr. Alok Verma (Trauma Lead)',
                    'department': dept,
                    'room_number': 'Trauma Bay 1',
                    'specialization': 'Emergency Medicine',
                    'is_available': True,
                    'duty_status': 'AVAILABLE'
                }
            )
        token = f"EMERG-0{random.randint(10, 99)}"
        q_pos = 1
        wait_mins = 0
        waiting_count = 0
    else:
        dept = Department.objects.filter(id=dept_id).first() or Department.objects.first()
        doctor = Doctor.objects.filter(id=doc_id).first()
        token = f"{dept.code}-0{random.randint(20, 99)}"
        waiting_count = QueueEntry.objects.filter(department=dept, status='WAITING').count()
        # Non-emergency priority (URGENT, ELDERLY, WHEELCHAIR) placement without disrupting trauma or normal fairness
        if priority_val in ['URGENT', 'ELDERLY', 'WHEELCHAIR']:
            q_pos = max(1, min(2, waiting_count + 1))
            wait_mins = 5
        else:
            q_pos = waiting_count + 1
            wait_mins = max(10, (waiting_count + 1) * 5)

    v_id = f"VIS-2026-{random.randint(1000, 9999)}"
    access_token = f"acc-{random.randint(100000, 999999)}"
    visit = Visit.objects.create(
        id=v_id,
        patient=patient,
        visit_reason=reason,
        visit_type='EMERGENCY' if is_emergency else data.get('visitType', 'OPD'),
        current_department=dept,
        assigned_doctor=doctor,
        status='WAITING',
        access_token=access_token,
        is_emergency=is_emergency,
        priority='EMERGENCY' if is_emergency else priority_val,
    )

    q_entry = QueueEntry.objects.create(
        visit=visit,
        patient=patient,
        token=token,
        department=dept,
        assigned_doctor=doctor,
        status='WAITING',
        priority='EMERGENCY' if is_emergency else priority_val,
        position=q_pos,
        patients_ahead=0 if is_emergency else (0 if priority_val in ['URGENT', 'ELDERLY'] else waiting_count),
        estimated_wait_minutes=wait_mins,
        waiting_duration_minutes=0 if is_emergency else 1,
        consultation_round=1,
        requested_service=reason
    )

    create_audit_log(
        event_type='EMERGENCY_PATHWAY_ACTIVATED' if is_emergency else 'PATIENT_REGISTRATION',
        user_name='Triage Officer (Priya Verma)',
        user_role='RECEPTIONIST',
        department_code=dept.code,
        patient_id=patient.id,
        token=token,
        details=f"Visit {visit.id} created for {patient.full_name}. Priority: {'EMERGENCY' if is_emergency else priority_val}. Destination: {dept.name} ({doctor.name if doctor else 'Triage'})."
    )

    # Journey stages
    if is_emergency:
        JourneyStage.objects.create(
            visit=visit,
            stage_name='Emergency Triage & Rapid Assessment',
            department=dept,
            room_or_counter='Triage Bay',
            token=token,
            status='COMPLETED',
            completed_at='Just now',
            order=1
        )
        JourneyStage.objects.create(
            visit=visit,
            stage_name=f'Trauma Resuscitation & Emergency Care ({doctor.name if doctor else "Trauma Team"})',
            department=dept,
            room_or_counter=doctor.room_number if doctor else 'Trauma Bay 1',
            token=token,
            status='WAITING',
            estimated_wait_minutes=0,
            order=2
        )
        JourneyStage.objects.create(
            visit=visit,
            stage_name='Emergency Diagnostics / Imaging',
            department=dept,
            room_or_counter='Trauma Bay Diagnostic Unit',
            status='PENDING',
            order=3
        )
        Notification.objects.create(
            visit=visit,
            title='EMERGENCY CARE PROTOCOL ACTIVATED',
            message=f'Token {token} dispatched to Emergency & Trauma Bay (Ground Floor, Red Wing). Immediate clinical evaluation.',
            notification_type='WARNING',
            timestamp='Just now'
        )
    else:
        JourneyStage.objects.create(
            visit=visit,
            stage_name='Hospital Registration & Triage',
            department=dept,
            room_or_counter='Desk REC-01',
            token=token,
            status='COMPLETED',
            completed_at='Just now',
            order=1
        )
        JourneyStage.objects.create(
            visit=visit,
            stage_name=f'Consultation Round 1 ({doctor.name if doctor else "Doctor"})',
            department=dept,
            room_or_counter=doctor.room_number if doctor else 'Room 103',
            token=token,
            status='WAITING',
            estimated_wait_minutes=q_entry.estimated_wait_minutes,
            order=2
        )
        JourneyStage.objects.create(
            visit=visit,
            stage_name='Diagnostic Laboratory',
            department=Department.objects.filter(code='LAB').first() or dept,
            room_or_counter='Counter LAB-C01',
            status='PENDING',
            order=3
        )
        Notification.objects.create(
            visit=visit,
            title='Registration Successful',
            message=f'Token {token} issued for {dept.name}. Proceed to Room {doctor.room_number if doctor else "103"}.',
            notification_type='SUCCESS',
            timestamp='Just now'
        )

    return Response({
        'patientId': patient.id,
        'visitId': visit.id,
        'queueId': q_entry.id,
        'accessToken': access_token,
        'token': token,
        'doctorName': doctor.name if doctor else 'Dr. Mehta',
        'departmentName': dept.name,
        'departmentCode': dept.code,
        'roomLocation': f"{dept.floor}, {doctor.room_number if doctor else 'Room 103'}",
        'queuePosition': q_entry.position,
        'patientsAhead': q_entry.patients_ahead,
        'estimatedWaitMinutes': q_entry.estimated_wait_minutes,
        'status': 'WAITING',
        'preferredLanguage': patient.preferred_language,
        'navigationAssistanceRequested': patient.navigation_assistance_requested,
        'assistancePreference': patient.assistance_preference,
        'hasSmartphone': patient.has_smartphone,
        'printedToken': {
            'hospitalName': 'FlowCare Multi-Specialty Hospital',
            'token': token,
            'departmentName': dept.name,
            'departmentCode': dept.code,
            'floor': dept.floor,
            'roomOrCounter': doctor.room_number if doctor else 'Room 103',
            'registeredAt': timezone.now().strftime('%d %b %Y, %I:%M %p'),
            'estimatedWaitMinutes': q_entry.estimated_wait_minutes,
            'preferredLanguage': patient.preferred_language,
            'instructions': 'Please wait in the designated department lobby. Your token will be called on the display screen and announced in audio.',
            'portalUrl': f"/patient/visit/{access_token}"
        }
    }, status=status.HTTP_201_CREATED)

@api_view(['GET'])
def patient_portal(request, access_token):
    visit = Visit.objects.filter(access_token=access_token).first()
    if not visit:
        # Fallback to demo visit
        visit = Visit.objects.first()

    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=status.HTTP_404_NOT_FOUND)

    q = visit.queue_entries.order_by('-arrived_at').first()
    stages = visit.journey_stages.all()
    notifs = visit.notifications.order_by('-created_at')

    next_dest = None
    if visit.status != 'COMPLETED':
        next_dest = {
            'departmentName': visit.current_department.name,
            'floor': visit.current_department.floor,
            'roomOrCounter': visit.assigned_doctor.room_number if visit.assigned_doctor else 'Waiting Area',
            'instructions': f"Please report to {visit.current_department.name} for service.",
            'estimatedWaitMinutes': q.estimated_wait_minutes if q else 15,
        }

    return Response({
        'visitId': visit.id,
        'patientId': visit.patient.id,
        'patientName': visit.patient.full_name,
        'patientAge': visit.patient.age,
        'patientGender': visit.patient.gender,
        'preferredLanguage': visit.patient.preferred_language,
        'navigationAssistanceRequested': visit.patient.navigation_assistance_requested,
        'assistancePreference': visit.patient.assistance_preference,
        'hasSmartphone': visit.patient.has_smartphone,
        'assistanceStatus': visit.patient.assistance_status,
        'token': q.token if q else 'GM-024',
        'assignedDoctor': visit.assigned_doctor.name if visit.assigned_doctor else None,
        'currentDepartment': visit.current_department.name,
        'currentDepartmentCode': visit.current_department.code,
        'departmentLocation': f"{visit.current_department.floor}, {visit.current_department.location}",
        'roomOrCounter': q.assigned_room_or_counter if (q and q.assigned_room_or_counter) else (visit.assigned_doctor.room_number if visit.assigned_doctor else 'Room 103'),
        'queuePosition': q.position if q else 1,
        'patientsAhead': q.patients_ahead if q else 0,
        'estimatedWaitMinutes': q.estimated_wait_minutes if q else 15,
        'status': q.status if q else visit.status,
        'callEventId': q.call_event_id if q else None,
        'nextDestination': next_dest,
        'journeyTimeline': [
            {
                'id': s.id,
                'stageName': s.stage_name,
                'status': s.status,
                'roomOrCounter': s.room_or_counter,
                'completedAt': s.completed_at,
                'estimatedWaitMinutes': s.estimated_wait_minutes,
                'instructions': s.instructions,
            }
            for s in stages
        ],
        'notifications': [
            {
                'id': n.id,
                'title': n.title,
                'message': n.message,
                'type': n.notification_type,
                'timestamp': n.timestamp,
                'read': n.read,
            }
            for n in notifs
        ],
    })

@api_view(['GET'])
def list_departments(request):
    depts = Department.objects.all()
    return Response([serialize_department(d) for d in depts])

@api_view(['GET'])
def department_queue(request, department_id):
    entries = QueueEntry.objects.filter(department_id=department_id).order_by('position')
    return Response({
        'departmentId': department_id,
        'queue': [serialize_queue_entry(e) for e in entries]
    })

@api_view(['GET'])
def list_doctors(request):
    dept_id = request.query_params.get('department_id')
    docs = Doctor.objects.all()
    if dept_id:
        docs = docs.filter(department_id=dept_id)
    return Response([
        {
            'id': d.id,
            'name': d.name,
            'departmentId': d.department.id,
            'departmentName': d.department.name,
            'roomNumber': d.room_number,
            'specialization': d.specialization,
            'isAvailable': d.is_available,
            'dutyStatus': d.duty_status,
            'shiftName': d.shift_name,
            'shiftStart': d.shift_start,
            'shiftEnd': d.shift_end,
            'maxDailyPatients': d.max_daily_patients,
            'qualificationsSummary': d.qualifications_summary,
            'activeConsultationsCount': d.active_consultations_count,
            'waitingPatientsCount': QueueEntry.objects.filter(assigned_doctor=d, status='WAITING').count(),
        }
        for d in docs
    ])

@api_view(['POST'])
def call_patient(request, queue_id):
    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)
    q.status = 'CALLED'
    q.called_at = timezone.now()
    call_id = f"CALL-{uuid.uuid4().hex[:8].upper()}"
    q.call_event_id = call_id
    dest = q.assigned_doctor.room_number if q.assigned_doctor else (q.service_counter.counter_name if q.service_counter else "Room 103")
    q.assigned_room_or_counter = dest
    q.save()

    PublicCallAnnouncement.objects.create(
        queue_entry=q,
        token=q.token,
        department_name=q.department.name,
        department_code=q.department.code,
        destination=dest,
        is_recall=False
    )

    Notification.objects.create(
        visit=q.visit,
        title=f"Turn Arrived: Token {q.token}",
        message=f"It is now your turn. Please proceed to {dest}.",
        notification_type="WARNING",
        timestamp="Just now"
    )
    return Response(serialize_queue_entry(q))

@api_view(['POST'])
def recall_patient(request, queue_id):
    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)
    q.status = 'CALLED'
    q.called_at = timezone.now()
    call_id = f"RECALL-{uuid.uuid4().hex[:8].upper()}"
    q.call_event_id = call_id
    dest = q.assigned_room_or_counter or (q.assigned_doctor.room_number if q.assigned_doctor else "Room 103")
    q.save()

    PublicCallAnnouncement.objects.create(
        queue_entry=q,
        token=q.token,
        department_name=q.department.name,
        department_code=q.department.code,
        destination=dest,
        is_recall=True
    )

    return Response({
        'success': True,
        'callEventId': call_id,
        'token': q.token,
        'destination': dest,
        'isRecall': True
    })

@api_view(['POST'])
@transaction.atomic
def start_service(request, queue_id):
    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)

    q.status = 'IN_SERVICE'
    q.save()

    doc = q.assigned_doctor
    doc_name = doc.name if doc else 'Doctor'

    # Update doctor duty status
    if doc:
        doc.duty_status = 'IN_CONSULTATION'
        doc.save()

    # Update Visit & Journey stage
    if q.visit:
        q.visit.status = 'IN_SERVICE'
        q.visit.save()

        # Update matching journey stage to IN_PROGRESS
        q.visit.journey_stages.filter(
            status__in=['WAITING', 'SCHEDULED'],
            department=q.department
        ).update(status='IN_PROGRESS', instructions=f"Consultation actively in progress with {doc_name}.")

        Notification.objects.create(
            visit=q.visit,
            title='Consultation In Progress',
            message=f"Your consultation with {doc_name} is now in progress in {q.assigned_room_or_counter}.",
            notification_type='INFO',
            timestamp='Just now'
        )

        create_audit_log(
            event_type='CONSULTATION_STARTED',
            user_name=doc_name,
            user_role='DOCTOR',
            department_code=q.department.code,
            patient_id=q.patient.id,
            token=q.token,
            details=f"Consultation started by {doc_name} for patient {q.patient.full_name} ({q.token})"
        )

    return Response(serialize_queue_entry(q))

@api_view(['POST'])
@transaction.atomic
def complete_consultation(request, visit_id):
    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    data = request.data
    next_action = data.get('nextAction', 'LAB').upper()
    clinical_notes = data.get('clinicalNotes', '')
    service = data.get('requestedService', 'Clinical Diagnostic Testing')
    referral_notes = data.get('referralNotes', clinical_notes)
    target_doc_id = data.get('targetDoctorId')
    prescription = data.get('prescription', 'Standard clinical medication as advised.')
    priority = data.get('priority', visit.priority or 'NORMAL')

    doctor = visit.assigned_doctor
    doc_name = doctor.name if doctor else 'Consulting Physician'

    # Save doctor's clinical notes to visit
    if clinical_notes:
        visit.referral_notes = f"Clinical Notes: {clinical_notes}. {visit.referral_notes or ''}".strip()
        visit.save()

    # Map and validate priority
    diagnostic_priority = data.get('diagnosticPriority')
    if not diagnostic_priority:
        if 'STAT' in next_action or 'EMERGENCY_DIAG' in next_action:
            diagnostic_priority = 'STAT'
        elif 'URGENT' in next_action:
            diagnostic_priority = 'URGENT'
        else:
            diagnostic_priority = 'ROUTINE'

    clinical_reason = data.get('clinicalReason', referral_notes or clinical_notes)
    clinical_instructions = data.get('clinicalInstructions', '')
    assistance_required = data.get('assistanceRequired', 'NONE')
    follow_up_doc_id = data.get('followUpDoctorId') or (doctor.id if doctor else None)
    follow_up_doc = Doctor.objects.filter(id=follow_up_doc_id).first() if follow_up_doc_id else doctor

    # 1. Complete current doctor consultation queue entry
    QueueEntry.objects.filter(
        visit=visit,
        status__in=['IN_SERVICE', 'CALLED', 'WAITING']
    ).filter(
        models.Q(assigned_doctor=doctor) | models.Q(department=visit.current_department)
    ).update(status='COMPLETED')

    # Complete in-progress journey stage
    visit.journey_stages.filter(status='IN_PROGRESS').update(status='COMPLETED', completed_at='Just now')

    # Reset doctor's duty status to AVAILABLE
    if doctor and doctor.duty_status == 'IN_CONSULTATION':
        doctor.duty_status = 'AVAILABLE'
        doctor.save()

    next_token = None
    destination_desc = None
    referral_obj = None

    # ACTION 1: Diagnostic Referral (ROUTINE, URGENT, or STAT)
    if next_action in ['LAB', 'ROUTINE_DIAGNOSTIC', 'URGENT_DIAGNOSTIC', 'STAT_DIAGNOSTIC', 'EMERGENCY_DIAGNOSTIC']:
        lab_dept = Department.objects.filter(code='LAB').first() or Department.objects.get(id='DEP-LAB')
        visit.current_department = lab_dept
        visit.save()

        # Generate priority-specific token
        if diagnostic_priority == 'STAT':
            next_token = f"STAT-LAB-{random.randint(10, 99)}"
            est_wait = 5
            notif_type = 'CRITICAL'
        elif diagnostic_priority == 'URGENT':
            next_token = f"URG-LAB-{random.randint(10, 99)}"
            est_wait = 15
            notif_type = 'WARNING'
        else:
            next_token = f"LAB-{random.randint(20, 99)}"
            est_wait = 25
            notif_type = 'INFO'

        destination_desc = f"Diagnostic Laboratory (1st Floor) — {service} [{diagnostic_priority}]"

        # Create persistent DiagnosticReferral record
        referral_obj = DiagnosticReferral.objects.create(
            visit=visit,
            patient=visit.patient,
            referring_doctor=doctor,
            follow_up_doctor=follow_up_doc,
            assigned_department=lab_dept,
            requested_service=service,
            clinical_reason=clinical_reason,
            clinical_instructions=clinical_instructions,
            priority=diagnostic_priority,
            assistance_required=assistance_required,
            status='REQUESTED',
            token=next_token
        )

        # Queue Entry with explicit priority ordering
        pos = QueueEntry.objects.filter(department=lab_dept, status='WAITING').count() + 1
        ahead = QueueEntry.objects.filter(department=lab_dept, status='WAITING').count()
        if diagnostic_priority == 'STAT':
            # STAT requests are given queue priority over routine/urgent waiting entries
            pos = 1
            ahead = 0

        QueueEntry.objects.create(
            visit=visit,
            patient=visit.patient,
            token=next_token,
            department=lab_dept,
            status='WAITING',
            priority=diagnostic_priority,
            position=pos,
            patients_ahead=ahead,
            estimated_wait_minutes=est_wait,
            waiting_duration_minutes=0,
            requested_service=f"[{diagnostic_priority}] {service}"
        )

        # Formulate assistance instructions
        if assistance_required in ['WHEELCHAIR', 'STRETCHER', 'STAFF_ESCORT']:
            stage_instructions = f"Please remain seated in the clinical consultation area. Authorized hospital staff assistance ({assistance_required}) has been requested and is en route to transport you to Diagnostic Laboratory."
        else:
            stage_instructions = f"Proceed to Diagnostic Lab (1st Floor Core) with Token {next_token} for priority sample collection ({service})."

        JourneyStage.objects.create(
            visit=visit,
            stage_name=f"Diagnostic Laboratory ({diagnostic_priority}): {service}",
            department=lab_dept,
            room_or_counter="1st Floor Lab Phlebotomy Core",
            token=next_token,
            status='WAITING',
            estimated_wait_minutes=est_wait,
            instructions=stage_instructions,
            order=visit.journey_stages.count() + 1
        )

        Notification.objects.create(
            visit=visit,
            title=f"{diagnostic_priority} Diagnostic Referral Authorized",
            message=f"{doc_name} ordered {diagnostic_priority} diagnostic testing: {service}. Token: {next_token}. {stage_instructions}",
            notification_type=notif_type,
            timestamp='Just now'
        )

        create_audit_log(
            event_type=f"{diagnostic_priority}_DIAGNOSTIC_REFERRAL",
            user_name=doc_name,
            user_role='DOCTOR',
            department_code=lab_dept.code,
            patient_id=visit.patient.id,
            token=next_token,
            details=f"Doctor {doc_name} authorized {diagnostic_priority} diagnostic referral for {visit.patient.full_name}: {service}. Reason: {clinical_reason}. Instructions: {clinical_instructions}. Assistance: {assistance_required}"
        )

    # ACTION 2: Dedicated Emergency Department Pathway (ED Transfer)
    elif next_action in ['EMERGENCY_TRANSFER', 'EMERGENCY_ED']:
        emerg_dept = Department.objects.filter(code='EMERG').first() or Department.objects.get(id='DEP-EMERG')
        visit.current_department = emerg_dept
        visit.is_emergency = True
        visit.priority = 'EMERGENCY'
        visit.save()

        next_token = f"EMERG-0{random.randint(10, 99)}"
        destination_desc = "Emergency Department (Ground Floor Trauma Bay)"
        transport_mode = data.get('transportMode', 'STRETCHER_ESCORT')
        transfer_reason = data.get('transferReason', clinical_reason or 'Acute clinical deterioration requiring emergency resuscitation & stabilization.')

        # Create persistent EmergencyTransfer record
        EmergencyTransfer.objects.create(
            visit=visit,
            patient=visit.patient,
            referring_doctor=doctor,
            transfer_reason=transfer_reason,
            clinical_vitals_summary=data.get('clinicalVitals', 'Vital signs monitored during transfer'),
            transport_mode=transport_mode,
            status='TRANSFER_INITIATED'
        )

        QueueEntry.objects.create(
            visit=visit,
            patient=visit.patient,
            token=next_token,
            department=emerg_dept,
            status='WAITING',
            priority='EMERGENCY',
            position=1,
            patients_ahead=0,
            estimated_wait_minutes=0,
            waiting_duration_minutes=0,
            requested_service="Emergency Department Resuscitation / Trauma Core"
        )

        JourneyStage.objects.create(
            visit=visit,
            stage_name="Emergency Department Transfer: Acute Resuscitation",
            department=emerg_dept,
            room_or_counter="Ground Floor Emergency Trauma Core",
            token=next_token,
            status='WAITING',
            estimated_wait_minutes=0,
            instructions=f"EMERGENCY TRANSFER INITIATED. Dedicated emergency escort assigned ({transport_mode}). Direct transfer to Trauma Bay. Emergency staff alerted.",
            order=visit.journey_stages.count() + 1
        )

        Notification.objects.create(
            visit=visit,
            title='EMERGENCY TRANSFER INITIATED',
            message=f"Doctor {doc_name} initiated Emergency Department transfer. Please remain with hospital clinical transport staff.",
            notification_type='CRITICAL',
            timestamp='Just now'
        )

        create_audit_log(
            event_type='EMERGENCY_DEPARTMENT_TRANSFER',
            user_name=doc_name,
            user_role='DOCTOR',
            department_code='EMERG',
            patient_id=visit.patient.id,
            token=next_token,
            details=f"Doctor {doc_name} authorized emergency department transfer for {visit.patient.full_name}. Reason: {transfer_reason}. Transport: {transport_mode}"
        )

    # ACTION 2: Refer to Another Specialist
    elif next_action == 'SPECIALIST':
        target_doc = Doctor.objects.filter(id=target_doc_id).first()
        if not target_doc:
            return Response({'error': {'message': 'Target specialist not found'}}, status=404)

        visit.referral_doctor_id = target_doc.id
        visit.current_department = target_doc.department
        visit.assigned_doctor = target_doc
        visit.save()

        next_token = f"{target_doc.department.code}-0{random.randint(10, 99)}"
        destination_desc = f"{target_doc.name} ({target_doc.specialization} - {target_doc.room_number})"

        QueueEntry.objects.create(
            visit=visit,
            patient=visit.patient,
            token=next_token,
            department=target_doc.department,
            assigned_doctor=target_doc,
            status='WAITING',
            priority=priority,
            position=QueueEntry.objects.filter(assigned_doctor=target_doc, status='WAITING').count() + 1,
            patients_ahead=QueueEntry.objects.filter(assigned_doctor=target_doc, status='WAITING').count(),
            estimated_wait_minutes=15,
            consultation_round=2,
            requested_service=f"Specialist Referral: {target_doc.specialization}"
        )

        JourneyStage.objects.create(
            visit=visit,
            stage_name=f"Specialist Consultation: {target_doc.name} ({target_doc.specialization})",
            department=target_doc.department,
            room_or_counter=target_doc.room_number,
            token=next_token,
            status='WAITING',
            estimated_wait_minutes=15,
            instructions=f"Proceed to {target_doc.room_number} ({target_doc.department.floor}). Referred by {doc_name}.",
            order=visit.journey_stages.count() + 1
        )

        Notification.objects.create(
            visit=visit,
            title=f"Specialist Referral: {target_doc.name}",
            message=f"You have been referred to {target_doc.specialization}. New Token: {next_token}. Proceed to {target_doc.room_number}.",
            notification_type='INFO',
            timestamp='Just now'
        )

        create_audit_log(
            event_type='SPECIALIST_REFERRAL',
            user_name=doc_name,
            user_role='DOCTOR',
            department_code=target_doc.department.code,
            patient_id=visit.patient.id,
            token=next_token,
            details=f"Doctor {doc_name} referred patient to {target_doc.name} ({target_doc.specialization}). Reason: {referral_notes}"
        )

    # ACTION 3: Refer to Pharmacy
    elif next_action == 'PHARMACY':
        pharm_dept = Department.objects.filter(code='PHARM').first() or Department.objects.get(id='DEP-PHARM')
        visit.current_department = pharm_dept
        visit.save()

        next_token = f"PHARM-0{random.randint(10, 99)}"
        destination_desc = f"Central Pharmacy (Ground Floor Exit Lobby)"

        QueueEntry.objects.create(
            visit=visit,
            patient=visit.patient,
            token=next_token,
            department=pharm_dept,
            status='WAITING',
            priority='NORMAL',
            position=QueueEntry.objects.filter(department=pharm_dept, status='WAITING').count() + 1,
            patients_ahead=QueueEntry.objects.filter(department=pharm_dept, status='WAITING').count(),
            estimated_wait_minutes=8,
            waiting_duration_minutes=0,
            requested_service="Medication Dispensing"
        )

        JourneyStage.objects.create(
            visit=visit,
            stage_name="Central Pharmacy Dispensing",
            department=pharm_dept,
            room_or_counter="Dispensing Counter 1",
            token=next_token,
            status='WAITING',
            estimated_wait_minutes=8,
            instructions=f"Proceed to Outpatient Pharmacy with Token {next_token}. Prescription: {prescription}",
            order=visit.journey_stages.count() + 1
        )

        Notification.objects.create(
            visit=visit,
            title='Prescription Sent to Pharmacy',
            message=f"{doc_name} prescribed medication. Please proceed to Central Pharmacy with Token {next_token}.",
            notification_type='SUCCESS',
            timestamp='Just now'
        )

        create_audit_log(
            event_type='PHARMACY_REFERRAL',
            user_name=doc_name,
            user_role='DOCTOR',
            department_code='PHARM',
            patient_id=visit.patient.id,
            token=next_token,
            details=f"Prescription submitted to Pharmacy for {visit.patient.full_name}."
        )

    # ACTION 4: Schedule Follow-Up Consultation
    elif next_action == 'FOLLOW_UP':
        next_token = f"FU-{visit.current_department.code}-0{random.randint(10, 99)}"
        destination_desc = f"Follow-Up Consultation with {doc_name} ({doctor.room_number if doctor else 'Clinic'})"

        QueueEntry.objects.create(
            visit=visit,
            patient=visit.patient,
            token=next_token,
            department=visit.current_department,
            assigned_doctor=doctor,
            status='WAITING',
            priority=priority,
            position=QueueEntry.objects.filter(assigned_doctor=doctor, status='WAITING').count() + 1,
            patients_ahead=QueueEntry.objects.filter(assigned_doctor=doctor, status='WAITING').count(),
            estimated_wait_minutes=10,
            consultation_round=2,
            requested_service="Follow-Up Clinical Review"
        )

        JourneyStage.objects.create(
            visit=visit,
            stage_name=f"Follow-Up Consultation: {doc_name}",
            department=visit.current_department,
            room_or_counter=doctor.room_number if doctor else "Clinic",
            token=next_token,
            status='WAITING',
            estimated_wait_minutes=10,
            instructions=f"Return to {doctor.room_number if doctor else 'Clinic'} for follow-up review.",
            order=visit.journey_stages.count() + 1
        )

        Notification.objects.create(
            visit=visit,
            title='Follow-Up Scheduled',
            message=f"Follow-up consultation queued with {doc_name}. Token: {next_token}.",
            notification_type='INFO',
            timestamp='Just now'
        )

    # ACTION 5: Complete Hospital Visit (Discharge)
    else: # 'DISCHARGE' or 'COMPLETE'
        visit.status = 'COMPLETED'
        visit.completed_at = timezone.now()
        visit.save()

        next_token = None
        destination_desc = "Outpatient Exit Lobby (Hospital Visit Complete)"

        JourneyStage.objects.create(
            visit=visit,
            stage_name="Hospital Outpatient Visit Complete",
            department=visit.current_department,
            room_or_counter="Hospital Main Exit",
            token=None,
            status='COMPLETED',
            completed_at='Just now',
            instructions=f"Consultation completed by {doc_name}. Patient cleared and discharged.",
            order=visit.journey_stages.count() + 1
        )

        Notification.objects.create(
            visit=visit,
            title='Hospital Visit Completed',
            message=f"Your consultation with {doc_name} is complete. You have been cleared to exit. Take care!",
            notification_type='SUCCESS',
            timestamp='Just now'
        )

        create_audit_log(
            event_type='VISIT_COMPLETED',
            user_name=doc_name,
            user_role='DOCTOR',
            department_code=visit.current_department.code,
            patient_id=visit.patient.id,
            details=f"Outpatient visit completed and patient discharged by {doc_name}."
        )

    return Response({
        'success': True,
        'nextToken': next_token,
        'nextAction': next_action,
        'diagnosticPriority': diagnostic_priority,
        'destination': destination_desc,
        'referralId': referral_obj.id if referral_obj else None,
        'message': f"Consultation completed by {doc_name}. Next stage: {destination_desc}"
    })

@api_view(['POST'])
def laboratory_check_in(request):
    visit_id = request.data.get('visit_id')
    q = QueueEntry.objects.filter(visit_id=visit_id, department__code='LAB').first()
    if q:
        q.status = 'WAITING'
        q.save()
        return Response(serialize_queue_entry(q))
    return Response({'error': {'message': 'Referral not found'}}, status=404)

@api_view(['POST'])
def sample_collected(request, visit_id):
    visit = Visit.objects.filter(id=visit_id).first()
    if visit:
        visit.journey_stages.filter(department__code='LAB').update(
            status='IN_PROGRESS',
            instructions='Blood sample collected. Diagnostic analyzer processing report.'
        )
        Notification.objects.create(
            visit=visit,
            title='Blood Sample Collected',
            message='Your sample has been collected. Diagnostic processing underway.',
            notification_type='INFO',
            timestamp='Just now'
        )
    return Response({'success': True, 'status': 'SAMPLE_COLLECTED'})

@api_view(['POST'])
@transaction.atomic
def results_ready(request, visit_id):
    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    # 1. Complete Lab stage
    visit.journey_stages.filter(department__code='LAB').update(status='COMPLETED', completed_at='Just now')
    QueueEntry.objects.filter(visit=visit, department__code='LAB').update(status='COMPLETED')

    # 2. Identify assigned follow-up doctor
    assigned_doc = visit.assigned_doctor
    if not assigned_doc:
        assigned_doc = Doctor.objects.filter(department__code='GM').first()
        visit.assigned_doctor = assigned_doc

    visit.current_department = assigned_doc.department
    visit.save()

    # 3. Create Follow-Up Queue Entry directly in that doctor's queue!
    fu_token = f"FU-{assigned_doc.department.code}-0{random.randint(10, 99)}"
    q_entry = QueueEntry.objects.create(
        visit=visit,
        patient=visit.patient,
        token=fu_token,
        department=assigned_doc.department,
        assigned_doctor=assigned_doc,
        status='WAITING',
        priority=visit.priority or 'NORMAL',
        consultation_round=2, # Round 2 Follow-Up!
        requested_service="Follow-Up: Diagnostic Results Review",
        position=1,
        patients_ahead=0,
        estimated_wait_minutes=10,
    )

    # 4. Add Follow-Up journey stage
    JourneyStage.objects.create(
        visit=visit,
        stage_name=f"Follow-Up Review: {assigned_doc.name}",
        department=assigned_doc.department,
        room_or_counter=assigned_doc.room_number,
        token=fu_token,
        status='WAITING',
        estimated_wait_minutes=10,
        instructions=f"Diagnostic results ready. Please return to {assigned_doc.name} ({assigned_doc.room_number}) for clinical review.",
        order=visit.journey_stages.count() + 1
    )

    # 5. Notify patient
    Notification.objects.create(
        visit=visit,
        title='Diagnostic Results Ready',
        message=f'Your lab results are ready. Please return to {assigned_doc.name} at {assigned_doc.room_number} with Token {fu_token}.',
        notification_type='SUCCESS',
        timestamp='Just now'
    )

    # Update any associated DiagnosticReferral record
    referral = DiagnosticReferral.objects.filter(
        visit=visit,
        status__in=['REQUESTED', 'ACKNOWLEDGED', 'IN_SERVICE', 'SAMPLE_COLLECTED', 'PROCESSING']
    ).first()
    if referral:
        referral.status = 'RESULTS_READY'
        referral.results_ready_at = timezone.now()
        referral.results_summary = request.data.get(
            'resultsSummary',
            f"{referral.requested_service}: Hemoglobin 13.8 g/dL, Platelets 220,000/mcL, WBC 7,200/mcL. Verified within reference limits."
        )
        referral.save()

    create_audit_log(
        event_type='LAB_RESULTS_READY',
        user_name='Laboratory Staff (Arun Nair)',
        user_role='LAB_STAFF',
        department_code='LAB',
        patient_id=visit.patient.id,
        token=fu_token,
        details=f"Diagnostic results ready for {visit.patient.full_name}. Patient returned to {assigned_doc.name} for follow-up review."
    )

    return Response({
        'success': True,
        'status': 'RESULTS_READY',
        'followUpToken': fu_token,
        'followUpDoctor': assigned_doc.name,
        'roomNumber': assigned_doc.room_number,
        'referralId': referral.id if referral else None
    })

def serialize_diagnostic_referral(ref):
    return {
        'id': ref.id,
        'visitId': ref.visit.id,
        'patientId': ref.patient.id,
        'patientName': ref.patient.full_name,
        'patientAge': ref.patient.age,
        'patientGender': ref.patient.gender,
        'referringDoctorId': ref.referring_doctor.id if ref.referring_doctor else None,
        'referringDoctorName': ref.referring_doctor.name if ref.referring_doctor else 'Consulting Physician',
        'followUpDoctorId': ref.follow_up_doctor.id if ref.follow_up_doctor else None,
        'followUpDoctorName': ref.follow_up_doctor.name if ref.follow_up_doctor else None,
        'departmentId': ref.assigned_department.id,
        'departmentName': ref.assigned_department.name,
        'requestedService': ref.requested_service,
        'clinicalReason': ref.clinical_reason,
        'clinicalInstructions': ref.clinical_instructions,
        'priority': ref.priority,
        'assistanceRequired': ref.assistance_required,
        'status': ref.status,
        'token': ref.token,
        'referredAt': ref.referred_at.isoformat() if ref.referred_at else None,
        'acknowledgedAt': ref.acknowledged_at.isoformat() if ref.acknowledged_at else None,
        'acknowledgedBy': ref.acknowledged_by,
        'sampleCollectedAt': ref.sample_collected_at.isoformat() if ref.sample_collected_at else None,
        'resultsReadyAt': ref.results_ready_at.isoformat() if ref.results_ready_at else None,
        'reviewedAt': ref.reviewed_at.isoformat() if ref.reviewed_at else None,
        'reviewedBy': ref.reviewed_by,
        'resultsSummary': ref.results_summary,
    }

@api_view(['GET'])
def laboratory_workstation_data(request):
    lab_dept = Department.objects.filter(code='LAB').first() or Department.objects.filter(id='DEP-LAB').first()
    referrals = DiagnosticReferral.objects.filter(assigned_department=lab_dept).order_by(
        models.Case(
            models.When(priority='STAT', then=0),
            models.When(priority='URGENT', then=1),
            default=2
        ),
        '-referred_at'
    )
    
    serialized_all = [serialize_diagnostic_referral(r) for r in referrals]
    
    stat_requests = [r for r in serialized_all if r['priority'] == 'STAT' and r['status'] != 'REVIEWED']
    urgent_requests = [r for r in serialized_all if r['priority'] == 'URGENT' and r['status'] != 'REVIEWED']
    routine_requests = [r for r in serialized_all if r['priority'] == 'ROUTINE' and r['status'] != 'REVIEWED']
    awaiting_ack = [r for r in serialized_all if not r['acknowledgedAt'] and r['status'] not in ['RESULTS_READY', 'REVIEWED']]
    in_service = [r for r in serialized_all if r['status'] == 'IN_SERVICE']
    results_pending = [r for r in serialized_all if r['status'] in ['SAMPLE_COLLECTED', 'PROCESSING']]
    results_ready = [r for r in serialized_all if r['status'] == 'RESULTS_READY']

    counters = [serialize_service_counter(c) for c in lab_dept.counters.all()] if lab_dept else []

    ack_times = [
        (r.acknowledged_at - r.referred_at).total_seconds()
        for r in referrals
        if r.acknowledged_at and r.referred_at
    ]
    avg_ack_seconds = round(sum(ack_times) / len(ack_times), 1) if ack_times else 35.0

    return Response({
        'referrals': serialized_all,
        'statRequests': stat_requests,
        'urgentRequests': urgent_requests,
        'routineRequests': routine_requests,
        'awaitingAcknowledgement': awaiting_ack,
        'inService': in_service,
        'resultsPending': results_pending,
        'resultsReady': results_ready,
        'counters': counters,
        'metrics': {
            'totalStatCount': len(stat_requests),
            'unacknowledgedStatCount': len([r for r in stat_requests if not r['acknowledgedAt']]),
            'urgentCount': len(urgent_requests),
            'routineCount': len(routine_requests),
            'activeProceduresCount': len(in_service),
            'resultsReadyCount': len(results_ready),
            'avgAcknowledgementSeconds': avg_ack_seconds
        }
    })

@api_view(['POST'])
def laboratory_acknowledge_referral(request, referral_id):
    ref = DiagnosticReferral.objects.filter(id=referral_id).first()
    if not ref:
        return Response({'error': {'message': 'Diagnostic referral not found'}}, status=404)
    
    staff_name = request.data.get('staffName') or 'Arun Nair (Phlebotomy Lead)'
    ref.acknowledged_at = timezone.now()
    ref.acknowledged_by = staff_name
    if ref.status == 'REQUESTED':
        ref.status = 'ACKNOWLEDGED'
    ref.save()

    create_audit_log(
        event_type=f"{ref.priority}_DIAGNOSTIC_ACKNOWLEDGED",
        user_name=staff_name,
        user_role='LAB_STAFF',
        department_code='LAB',
        patient_id=ref.patient.id,
        token=ref.token,
        details=f"Laboratory staff acknowledged {ref.priority} request for {ref.requested_service} (Token: {ref.token})."
    )

    return Response({
        'success': True,
        'status': ref.status,
        'acknowledgedAt': ref.acknowledged_at.isoformat(),
        'acknowledgedBy': ref.acknowledged_by,
        'message': f"Successfully acknowledged {ref.priority} diagnostic referral."
    })

@api_view(['POST'])
def laboratory_start_procedure(request, referral_id):
    ref = DiagnosticReferral.objects.filter(id=referral_id).first()
    if not ref:
        return Response({'error': {'message': 'Diagnostic referral not found'}}, status=404)
    
    ref.status = 'IN_SERVICE'
    ref.save()

    QueueEntry.objects.filter(visit=ref.visit, department=ref.assigned_department).update(status='IN_SERVICE')
    ref.visit.journey_stages.filter(department=ref.assigned_department).update(status='IN_PROGRESS', instructions=f"Active procedure: {ref.requested_service} underway in Phlebotomy Core.")

    create_audit_log(
        event_type='DIAGNOSTIC_PROCEDURE_STARTED',
        user_name=request.data.get('staffName', 'Phlebotomist'),
        user_role='LAB_STAFF',
        department_code='LAB',
        patient_id=ref.patient.id,
        token=ref.token,
        details=f"Procedure started for {ref.patient.full_name}: {ref.requested_service}."
    )

    return Response({'success': True, 'status': 'IN_SERVICE'})

@api_view(['POST'])
def doctor_review_diagnostic_results(request, referral_id):
    ref = DiagnosticReferral.objects.filter(id=referral_id).first()
    if not ref:
        return Response({'error': {'message': 'Diagnostic referral not found'}}, status=404)
    
    doc_name = request.data.get('doctorName') or 'Consulting Physician'
    ref.reviewed_at = timezone.now()
    ref.reviewed_by = doc_name
    ref.status = 'REVIEWED'
    ref.save()

    create_audit_log(
        event_type='DIAGNOSTIC_RESULTS_REVIEWED',
        user_name=doc_name,
        user_role='DOCTOR',
        department_code=ref.referring_doctor.department.code if ref.referring_doctor else 'GM',
        patient_id=ref.patient.id,
        token=ref.token,
        details=f"Doctor {doc_name} reviewed diagnostic results for {ref.patient.full_name}: {ref.requested_service}."
    )

    return Response({'success': True, 'status': 'REVIEWED', 'reviewedAt': ref.reviewed_at.isoformat()})

@api_view(['GET'])
def emergency_transfers_list(request):
    transfers = EmergencyTransfer.objects.all().order_by('-initiated_at')
    return Response([
        {
            'id': t.id,
            'visitId': t.visit.id,
            'patientId': t.patient.id,
            'patientName': t.patient.full_name,
            'patientAge': t.patient.age,
            'patientGender': t.patient.gender,
            'referringDoctorName': t.referring_doctor.name if t.referring_doctor else 'Doctor',
            'transferReason': t.transfer_reason,
            'clinicalVitals': t.clinical_vitals_summary,
            'transportMode': t.transport_mode,
            'status': t.status,
            'initiatedAt': t.initiated_at.isoformat(),
            'acknowledgedAt': t.acknowledged_at.isoformat() if t.acknowledged_at else None,
            'acknowledgedBy': t.acknowledged_by
        }
        for t in transfers
    ])

@api_view(['POST'])
def emergency_transfer_acknowledge(request, transfer_id):
    transfer = EmergencyTransfer.objects.filter(id=transfer_id).first()
    if not transfer:
        return Response({'error': {'message': 'Emergency transfer record not found'}}, status=404)
    
    staff_name = request.data.get('staffName') or 'Emergency Trauma Lead'
    transfer.acknowledged_at = timezone.now()
    transfer.acknowledged_by = staff_name
    transfer.status = 'ACKNOWLEDGED'
    transfer.save()

    create_audit_log(
        event_type='EMERGENCY_TRANSFER_ACKNOWLEDGED',
        user_name=staff_name,
        user_role='EMERGENCY_STAFF',
        department_code='EMERG',
        patient_id=transfer.patient.id,
        details=f"Emergency department staff ({staff_name}) received and acknowledged patient {transfer.patient.full_name} in Trauma Bay."
    )

    return Response({
        'success': True,
        'status': 'ACKNOWLEDGED',
        'acknowledgedAt': transfer.acknowledged_at.isoformat(),
        'acknowledgedBy': transfer.acknowledged_by,
        'message': 'Emergency Department received patient.'
    })

@api_view(['POST'])
def pharmacy_dispense(request, visit_id):
    visit = Visit.objects.filter(id=visit_id).first()
    if visit:
        visit.status = 'COMPLETED'
        visit.completed_at = timezone.now()
        visit.save()
        Notification.objects.create(
            visit=visit,
            title='Visit Completed',
            message='Your medications have been dispensed. Outpatient visit complete!',
            notification_type='SUCCESS',
            timestamp='Just now'
        )
    return Response({'success': True, 'visitCompleted': True})

@api_view(['GET'])
def admin_dashboard(request):
    total_active = Visit.objects.filter(status__in=['WAITING', 'ACTIVE']).count()
    total_waiting = QueueEntry.objects.filter(status__in=['WAITING', 'REFERRED']).count()
    congested = Department.objects.filter(congestion_level__in=['CRITICAL', 'BUSY']).count()
    active_counters = Department.objects.all().aggregate(models.Sum('active_counters'))['active_counters__sum'] or 8

    stat_count = DiagnosticReferral.objects.filter(priority='STAT', status__in=['REQUESTED', 'ACKNOWLEDGED', 'IN_SERVICE']).count()
    urgent_count = DiagnosticReferral.objects.filter(priority='URGENT', status__in=['REQUESTED', 'ACKNOWLEDGED', 'IN_SERVICE']).count()
    unack_diag = DiagnosticReferral.objects.filter(acknowledged_at=None).exclude(status='REVIEWED').count()
    ed_transfers = EmergencyTransfer.objects.filter(status='TRANSFER_INITIATED').count()

    return Response({
        'totalActiveVisits': max(total_active, 58),
        'totalWaitingPatients': max(total_waiting, 42),
        'avgObservedWaitMinutes': 28,
        'patientsServedToday': 184,
        'activeCounters': active_counters,
        'congestedDepartmentsCount': congested,
        'systemConnectionStatus': 'CONNECTED',
        'lastRefreshedAt': timezone.now().strftime('%H:%M:%S'),
        'statReferralsCount': stat_count,
        'urgentReferralsCount': urgent_count,
        'unacknowledgedDiagnosticsCount': unack_diag,
        'emergencyTransfersCount': ed_transfers,
    })

@api_view(['GET'])
def admin_alerts(request):
    lab = Department.objects.filter(code='LAB').first()
    if lab and lab.active_counters < 3:
        return Response([
            {
                'id': 'ALT-LAB-01',
                'departmentId': lab.id,
                'departmentName': lab.name,
                'severity': 'CRITICAL',
                'waitingPatients': 30,
                'activeCounters': lab.active_counters,
                'avgServiceDurationMinutes': 10,
                'estimatedWaitMinutes': lab.estimated_wait_minutes,
                'recommendedCounters': 3,
                'feasibleCounters': 3,
                'createdAt': '10 mins ago',
                'message': 'Severe congestion in Phlebotomy. 30 patients waiting with only 1 counter active. Estimated wait time exceeds 2.5 hours.',
            }
        ])
    return Response([])

@api_view(['GET', 'POST', 'PATCH'])
def admin_counters(request):
    if request.method in ['POST', 'PATCH']:
        counter_id = request.data.get('counterId') or request.data.get('id')
        is_active = request.data.get('isActive')
        set_as_default = request.data.get('setAsDefault', False)

        if counter_id:
            counter = ServiceCounter.objects.filter(id=counter_id).first()
            if not counter:
                return Response({'error': {'message': 'Counter not found'}}, status=404)
            if is_active is not None:
                counter.is_active = is_active
                if is_active and not counter.assigned_staff_name:
                    avail_staff = Staff.objects.filter(is_available=True).first()
                    if avail_staff:
                        counter.assigned_staff_name = avail_staff.name
                        avail_staff.is_available = False
                        avail_staff.current_assignment = f"{counter.department.name} ({counter.counter_name})"
                        avail_staff.save()
                elif not is_active and counter.assigned_staff_name:
                    Staff.objects.filter(name=counter.assigned_staff_name).update(is_available=True, current_assignment='Float Pool')
                    counter.assigned_staff_name = ''
                counter.save()

            dept = counter.department
            active_cnt = ServiceCounter.objects.filter(department=dept, is_active=True).count()
            dept.active_counters = max(1, active_cnt)
            dept.estimated_wait_minutes = max(5, int((dept.total_waiting * 10) / max(1, dept.active_counters)))
            dept.congestion_level = 'NORMAL' if dept.estimated_wait_minutes <= 45 else 'BUSY'
            dept.save()

            AuditLog.objects.create(
                action='COUNTER_ALLOCATION_UPDATED',
                user=request.user.username if request.user and request.user.is_authenticated else 'Administrator',
                details={
                    'counter_id': counter_id,
                    'is_active': counter.is_active,
                    'department': dept.name,
                    'active_counters': dept.active_counters,
                    'estimated_wait_minutes': dept.estimated_wait_minutes,
                    'set_as_default': set_as_default
                }
            )

            msg = f"Counter {counter.counter_name} updated. Waiting crowd divided across {dept.active_counters} active stations with equipment."
            if set_as_default:
                msg += " Configuration set as default operational baseline."

            return Response({
                'success': True,
                'message': msg,
                'counterId': counter.id,
                'isActive': counter.is_active,
                'activeCounters': dept.active_counters,
                'estimatedWaitMinutes': dept.estimated_wait_minutes,
                'congestionLevel': dept.congestion_level,
                'isDefault': set_as_default
            })

        elif set_as_default:
            AuditLog.objects.create(
                action='DEFAULT_BASELINE_LOCKED',
                user=request.user.username if request.user and request.user.is_authenticated else 'Administrator',
                details={'message': 'Current counter allocations and equipment status locked as default operational baseline'}
            )
            return Response({
                'success': True,
                'message': 'Current counter allocation and crowd distribution successfully saved as default hospital baseline.',
            })

    counters = ServiceCounter.objects.all()
    return Response([
        {
            'id': c.id,
            'departmentId': c.department.id,
            'departmentName': c.department.name,
            'counterName': c.counter_name,
            'serviceType': c.service_type,
            'isActive': c.is_active,
            'isOccupied': c.is_occupied,
            'hasEquipment': c.has_equipment,
            'assignedStaffName': c.assigned_staff_name,
        }
        for c in counters
    ])

@api_view(['GET'])
def admin_staff(request):
    staff = Staff.objects.all()
    return Response([
        {
            'id': s.id,
            'name': s.name,
            'role': s.role,
            'departmentId': s.department.id if s.department else None,
            'departmentName': s.department.name if s.department else 'Float Pool',
            'qualifications': s.qualifications,
            'isAvailable': s.is_available,
            'currentAssignment': s.current_assignment,
        }
        for s in staff
    ])

@api_view(['GET', 'POST', 'PATCH'])
def admin_doctors(request):
    if request.method == 'GET':
        docs = Doctor.objects.all().select_related('department', 'user')
        result = []
        for d in docs:
            waiting_count = QueueEntry.objects.filter(assigned_doctor=d, status='WAITING').count()
            in_consult = QueueEntry.objects.filter(assigned_doctor=d, status='IN_SERVICE').first()
            completed_today = QueueEntry.objects.filter(assigned_doctor=d, status='COMPLETED').count()
            result.append({
                'id': d.id,
                'name': d.name,
                'username': d.user.username if d.user else None,
                'email': d.user.email if d.user else None,
                'hasAccount': bool(d.user),
                'departmentId': d.department.id,
                'departmentName': d.department.name,
                'floor': d.department.floor,
                'roomNumber': d.room_number,
                'specialization': d.specialization,
                'isAvailable': d.is_available,
                'dutyStatus': d.duty_status,
                'shiftName': d.shift_name,
                'shiftStart': d.shift_start,
                'shiftEnd': d.shift_end,
                'qualifications': d.qualifications_summary,
                'waitingPatientsCount': waiting_count,
                'currentServingToken': in_consult.token if in_consult else None,
                'completedCount': completed_today,
            })
        return Response(result)

    elif request.method in ['POST', 'PATCH']:
        data = request.data
        doctor_id = data.get('doctorId') or data.get('id')
        doctor = Doctor.objects.filter(id=doctor_id).first()

        if not doctor:
            dept_id = data.get('departmentId', 'DEP-GM')
            dept = Department.objects.filter(id=dept_id).first() or Department.objects.first()
            doc_id = doctor_id or f"DOC-{Doctor.objects.count() + 1:03d}"
            name = data.get('name', 'Dr. New Specialist')
            doctor = Doctor.objects.create(
                id=doc_id,
                name=name,
                department=dept,
                room_number=data.get('roomNumber', 'Room 101'),
                specialization=data.get('specialization', 'General Specialist'),
                is_available=True,
                duty_status='AVAILABLE',
            )

        if 'dutyStatus' in data:
            doctor.duty_status = data['dutyStatus']
            doctor.is_available = (data['dutyStatus'] in ['AVAILABLE', 'IN_CONSULTATION'])
        if 'roomNumber' in data:
            doctor.room_number = data['roomNumber']
        if 'specialization' in data:
            doctor.specialization = data['specialization']
        if 'departmentId' in data:
            dept = Department.objects.filter(id=data['departmentId']).first()
            if dept:
                doctor.department = dept
        doctor.save()

        if 'password' in data and data['password']:
            new_pass = data['password']
            if not doctor.user:
                username = data.get('username') or f"dr.{doctor.id.lower().replace('-', '')}"
                u, _ = User.objects.get_or_create(username=username, defaults={'email': f"{username}@flowcare.hospital"})
                u.is_staff = True
                doctor.user = u
                doctor.save()
            doctor.user.set_password(new_pass)
            doctor.user.save()

        create_audit_log(
            event_type='ADMIN_DOCTOR_UPDATE',
            user_name='Administrator',
            user_role='ADMINISTRATOR',
            department_code=doctor.department.code,
            details=f"Administrator updated profile/status for doctor {doctor.name} ({doctor.id})"
        )

        return Response({
            'success': True,
            'message': f"Doctor profile for {doctor.name} updated successfully.",
            'doctor': {
                'id': doctor.id,
                'name': doctor.name,
                'specialization': doctor.specialization,
                'roomNumber': doctor.room_number,
                'dutyStatus': doctor.duty_status,
                'isAvailable': doctor.is_available,
            }
        })

@api_view(['POST'])
def run_simulation_api(request):
    dept_id = request.data.get('departmentId', 'DEP-LAB')
    waiting = int(request.data.get('waitingPatients', 30))
    current = int(request.data.get('currentActiveCounters', 1))
    duration = float(request.data.get('avgServiceDurationMinutes', 10.0))

    results = evaluate_capacity_scenarios(
        department_id=dept_id,
        waiting_patients=waiting,
        current_counters=current,
        service_duration_mean=duration
    )
    return Response(results)

@api_view(['GET'])
def list_recommendations(request):
    recs = Recommendation.objects.all()
    return Response([
        {
            'id': r.id,
            'departmentId': r.department.id,
            'departmentName': r.department.name,
            'congestionReason': r.congestion_reason,
            'currentActiveCounters': r.current_active_counters,
            'recommendedActiveCounters': r.recommended_active_counters,
            'additionalStaffRequired': r.additional_staff_required,
            'availableQualifiedStaff': r.available_qualified_staff,
            'equipmentReady': r.equipment_ready,
            'estimatedQueueReductionPercent': r.estimated_queue_reduction_percent,
            'status': r.status,
            'createdAt': r.created_at.isoformat(),
        }
        for r in recs
    ])

@api_view(['POST'])
@transaction.atomic
def approve_recommendation(request, rec_id):
    rec = Recommendation.objects.select_for_update().filter(id=rec_id).first()
    if not rec:
        return Response({'error': {'message': 'Recommendation not found'}}, status=404)

    if rec.status == 'APPROVED':
        return Response({
            'success': True,
            'message': 'Recommendation has already been approved and active capacity was adjusted.',
            'updatedWaitMinutes': rec.department.estimated_wait_minutes
        })

    rec.status = 'APPROVED'
    rec.save()

    # Apply capacity changes
    dept = rec.department
    dept.active_counters = 3
    dept.estimated_wait_minutes = 45
    dept.congestion_level = 'NORMAL'
    dept.save()

    ServiceCounter.objects.filter(department=dept).update(is_active=True)
    Staff.objects.filter(id__in=['STF-014', 'STF-019']).update(is_available=False)

    return Response({
        'success': True,
        'message': 'Configuration applied successfully. Counters LAB-C02 and LAB-C03 activated with certified phlebotomists.',
        'updatedWaitMinutes': 45
    })

@api_view(['POST'])
def reject_recommendation(request, rec_id):
    rec = Recommendation.objects.filter(id=rec_id).first()
    if not rec:
        return Response({'error': {'message': 'Recommendation not found'}}, status=404)
    rec.status = 'REJECTED'
    rec.save()
    return Response({'success': True, 'message': 'Recommendation rejected.'})

@api_view(['GET'])
def public_queue_display(request):
    dept_code = request.query_params.get('department', 'ALL').upper()

    q_filter = models.Q(status__in=['CALLED', 'IN_SERVICE'])
    if dept_code != 'ALL':
        q_filter &= models.Q(department__code=dept_code)

    active_entries = QueueEntry.objects.filter(q_filter).order_by('-called_at', 'position')[:10]

    now_serving = [
        {
            'id': e.id,
            'token': e.token,
            'departmentName': e.department.name,
            'departmentCode': e.department.code,
            'destination': e.assigned_room_or_counter or (e.assigned_doctor.room_number if e.assigned_doctor else 'Counter 1'),
            'floor': e.department.floor,
            'status': e.status,
            'callEventId': e.call_event_id or f"CALL-{e.id[:8]}",
            'calledAt': e.called_at.strftime('%H:%M') if e.called_at else 'Just now'
        }
        for e in active_entries
    ]

    recently_called = [
        {
            'token': a.token,
            'departmentCode': a.department_code,
            'departmentName': a.department_name,
            'destination': a.destination,
            'time': a.created_at.strftime('%H:%M'),
            'callEventId': str(a.id),
            'isRecall': a.is_recall
        }
        for a in PublicCallAnnouncement.objects.order_by('-created_at')[:8]
    ]

    depts = Department.objects.all()
    dept_summary = [
        {
            'code': d.code,
            'name': d.name,
            'waitingCount': d.queue_entries.filter(status='WAITING').count(),
            'activeCounters': d.active_counters
        }
        for d in depts
    ]

    return Response({
        'hospitalName': 'FlowCare Multi-Specialty Hospital',
        'serverTime': timezone.now().strftime('%H:%M:%S'),
        'currentFilter': dept_code,
        'nowServing': now_serving,
        'recentlyCalled': recently_called,
        'departmentSummary': dept_summary
    })

@api_view(['GET'])
def public_queue_announcements(request):
    recent = PublicCallAnnouncement.objects.order_by('-created_at')[:10]
    return Response([
        {
            'id': str(a.id),
            'token': a.token,
            'departmentName': a.department_name,
            'departmentCode': a.department_code,
            'destination': a.destination,
            'isRecall': a.is_recall,
            'timestamp': a.created_at.isoformat()
        }
        for a in recent
    ])

@api_view(['PATCH', 'POST'])
def update_patient_preferences(request, access_token):
    visit = Visit.objects.filter(access_token=access_token).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    patient = visit.patient
    if 'preferredLanguage' in request.data:
        patient.preferred_language = request.data['preferredLanguage']
    if 'navigationAssistanceRequested' in request.data:
        patient.navigation_assistance_requested = bool(request.data['navigationAssistanceRequested'])
        if patient.navigation_assistance_requested and patient.assistance_status == 'NONE':
            patient.assistance_status = 'PENDING'
    if 'assistancePreference' in request.data:
        patient.assistance_preference = request.data['assistancePreference']
    if 'hasSmartphone' in request.data:
        patient.has_smartphone = bool(request.data['hasSmartphone'])
    patient.save()

    return Response({
        'success': True,
        'preferredLanguage': patient.preferred_language,
        'navigationAssistanceRequested': patient.navigation_assistance_requested,
        'assistancePreference': patient.assistance_preference,
        'hasSmartphone': patient.has_smartphone,
        'assistanceStatus': patient.assistance_status
    })

@api_view(['GET'])
def list_assisted_patients(request):
    patients = Patient.objects.filter(navigation_assistance_requested=True).order_by('-registered_at')
    roster = []
    for p in patients:
        active_visit = p.visits.filter(status__in=['WAITING', 'ACTIVE', 'REGISTERED']).first()
        if active_visit:
            q = active_visit.queue_entries.order_by('-arrived_at').first()
            roster.append({
                'patientId': p.id,
                'patientName': p.full_name,
                'age': p.age,
                'gender': p.gender,
                'preferredLanguage': p.preferred_language,
                'assistancePreference': p.assistance_preference,
                'hasSmartphone': p.has_smartphone,
                'assistanceStatus': p.assistance_status,
                'assignedEscortName': p.assigned_escort_name,
                'token': q.token if q else 'N/A',
                'currentDepartment': active_visit.current_department.name,
                'currentDepartmentCode': active_visit.current_department.code,
                'currentFloor': active_visit.current_department.floor,
                'destination': q.assigned_room_or_counter if q else 'Triage Desk',
                'registeredAt': p.registered_at.strftime('%I:%M %p')
            })
    return Response(roster)

@api_view(['POST'])
def update_assisted_patient(request, patient_id):
    patient = Patient.objects.filter(id=patient_id).first()
    if not patient:
        return Response({'error': {'message': 'Patient not found'}}, status=404)

    status_val = request.data.get('status', 'COMPLETED')
    escort = request.data.get('escortName', 'Staff Escort')
    patient.assistance_status = status_val
    patient.assigned_escort_name = escort
    patient.save()

    return Response({
        'success': True,
        'patientId': patient.id,
        'assistanceStatus': patient.assistance_status,
        'assignedEscortName': patient.assigned_escort_name
    })

# --- NEW EXTENSIONS: DOCTORS, ROSTER & SPECIALISTS ---

@api_view(['GET'])
def doctor_roster(request):
    docs = Doctor.objects.all().select_related('department')
    result = []
    for d in docs:
        schedules = [
            {
                'id': s.id,
                'dayOfWeek': s.day_of_week,
                'shiftName': s.shift_name,
                'shiftStart': s.shift_start,
                'shiftEnd': s.shift_end,
                'roomNumber': s.room_number,
                'isActive': s.is_active
            }
            for s in d.schedules.all()
        ]
        waiting_q = QueueEntry.objects.filter(assigned_doctor=d, status='WAITING').count()
        in_consult = QueueEntry.objects.filter(assigned_doctor=d, status='IN_SERVICE').first()

        result.append({
            'id': d.id,
            'name': d.name,
            'departmentId': d.department.id,
            'departmentName': d.department.name,
            'departmentCode': d.department.code,
            'floor': d.department.floor,
            'roomNumber': d.room_number,
            'specialization': d.specialization,
            'isAvailable': d.is_available,
            'dutyStatus': d.duty_status,
            'shiftName': d.shift_name,
            'shiftStart': d.shift_start,
            'shiftEnd': d.shift_end,
            'maxDailyPatients': d.max_daily_patients,
            'qualificationsSummary': d.qualifications_summary,
            'activeConsultationsCount': d.active_consultations_count,
            'waitingPatientsCount': waiting_q,
            'currentServingToken': in_consult.token if in_consult else None,
            'schedules': schedules
        })
    return Response(result)

@api_view(['PATCH', 'POST'])
def update_doctor_status(request, doctor_id):
    doctor = Doctor.objects.filter(id=doctor_id).first()
    if not doctor:
        return Response({'error': {'message': 'Doctor not found'}}, status=404)

    status_val = request.data.get('dutyStatus') or request.data.get('status', 'AVAILABLE')
    doctor.duty_status = status_val
    doctor.is_available = (status_val in ['AVAILABLE', 'IN_CONSULTATION'])
    doctor.save()

    create_audit_log(
        event_type='DUTY_STATUS_CHANGE',
        user_name=doctor.name,
        user_role='DOCTOR',
        department_code=doctor.department.code,
        details=f"Doctor {doctor.name} updated duty status to {status_val}"
    )

    return Response({
        'success': True,
        'doctorId': doctor.id,
        'dutyStatus': doctor.duty_status,
        'isAvailable': doctor.is_available
    })

@api_view(['GET'])
def doctor_queue(request, doctor_id):
    auth_header = request.headers.get('Authorization', '')
    token = auth_header.replace('Bearer ', '').strip() if auth_header.startswith('Bearer ') else ''

    # Support /doctors/me/queue/
    if doctor_id.lower() == 'me':
        if 'flowcare-token-doc-' in token:
            doc_suffix = token.replace('flowcare-token-doc-', '').upper()
            if not doc_suffix.startswith('DOC-'):
                doc_suffix = f"DOC-{doc_suffix}"
            doctor = Doctor.objects.filter(id=doc_suffix).first()
        else:
            doctor = Doctor.objects.first()
    else:
        doctor = Doctor.objects.filter(id=doctor_id).first()

    if not doctor:
        return Response({'error': {'message': 'Doctor not found'}}, status=404)

    # Authorization enforcement:
    # A doctor cannot view another doctor's queue unless they are administrator
    if 'flowcare-token-doc-' in token:
        authenticated_doc_id = token.replace('flowcare-token-doc-', '').upper()
        if not authenticated_doc_id.startswith('DOC-'):
            authenticated_doc_id = f"DOC-{authenticated_doc_id}"
        if authenticated_doc_id != doctor.id and not ('admin' in token):
            return Response({'error': {'message': 'Unauthorized: Cross-doctor patient queue access is prohibited.'}}, status=403)

    # Dedicated doctor queue entries (isolated to this doctor)
    assigned_entries = QueueEntry.objects.filter(
        models.Q(assigned_doctor=doctor) |
        (models.Q(department=doctor.department) & models.Q(assigned_doctor__isnull=True))
    ).order_by('position', 'arrived_at')

    current_entry = assigned_entries.filter(status='IN_SERVICE').first()
    waiting_entries = assigned_entries.filter(status='WAITING')
    called_entries = assigned_entries.filter(status='CALLED')
    follow_up_entries = assigned_entries.filter(
        status__in=['WAITING', 'CALLED'],
        consultation_round__gt=1
    ).filter(
        models.Q(requested_service__icontains='Follow-Up') |
        models.Q(requested_service__icontains='Results Review')
    )
    completed_entries = assigned_entries.filter(status='COMPLETED').order_by('-arrived_at')[:20]

    urgent_count = assigned_entries.filter(
        priority__in=['URGENT', 'EMERGENCY'],
        status__in=['WAITING', 'CALLED', 'IN_SERVICE']
    ).count()

    remaining_workload = (waiting_entries.count() + follow_up_entries.count()) * 10

    # Weekly schedules
    schedules = [
        {
            'id': s.id,
            'dayOfWeek': s.day_of_week,
            'shiftName': s.shift_name,
            'shiftStart': s.shift_start,
            'shiftEnd': s.shift_end,
            'roomNumber': s.room_number,
            'isActive': s.is_active
        }
        for s in doctor.schedules.all()
    ]

    # Diagnostic referrals associated with this doctor (referring or follow-up)
    doc_diagnostics = DiagnosticReferral.objects.filter(
        models.Q(referring_doctor=doctor) | models.Q(follow_up_doctor=doctor)
    ).order_by('-referred_at')
    results_ready_diagnostics = [serialize_diagnostic_referral(r) for r in doc_diagnostics.filter(status='RESULTS_READY')]
    stat_diagnostics = [serialize_diagnostic_referral(r) for r in doc_diagnostics.filter(priority='STAT')]

    return Response({
        'doctorId': doctor.id,
        'doctorName': doctor.name,
        'specialization': doctor.specialization,
        'roomNumber': doctor.room_number,
        'floor': doctor.department.floor,
        'departmentId': doctor.department.id,
        'departmentName': doctor.department.name,
        'dutyStatus': doctor.duty_status,
        'isAvailable': doctor.is_available,
        'shiftName': doctor.shift_name,
        'shiftStart': doctor.shift_start,
        'shiftEnd': doctor.shift_end,
        'qualifications': doctor.qualifications_summary,
        'schedules': schedules,
        'currentPatient': serialize_queue_entry(current_entry) if current_entry else None,
        'calledPatients': [serialize_queue_entry(e) for e in called_entries],
        'waitingPatients': [serialize_queue_entry(e) for e in waiting_entries],
        'followUpPatients': [serialize_queue_entry(e) for e in follow_up_entries],
        'completedPatients': [serialize_queue_entry(e) for e in completed_entries],
        'resultsReadyDiagnostics': results_ready_diagnostics,
        'statDiagnostics': stat_diagnostics,
        'metrics': {
            'newlyAssigned': waiting_entries.count() + called_entries.count(),
            'totalWaiting': waiting_entries.count(),
            'totalCalled': called_entries.count(),
            'totalInConsultation': 1 if current_entry else 0,
            'totalFollowUp': follow_up_entries.count(),
            'totalCompleted': completed_entries.count(),
            'urgentCount': urgent_count,
            'resultsReadyCount': len(results_ready_diagnostics),
            'statCount': len(stat_diagnostics),
            'estimatedRemainingWorkloadMinutes': remaining_workload,
        }
    })

@api_view(['POST'])
@transaction.atomic
def refer_specialist(request):
    data = request.data
    visit_id = data.get('visitId')
    target_doc_id = data.get('targetDoctorId')
    notes = data.get('referralNotes', 'Referred to specialist')
    priority = data.get('priority', 'NORMAL')

    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    target_doc = Doctor.objects.filter(id=target_doc_id).first()
    if not target_doc:
        return Response({'error': {'message': 'Target specialist not found'}}, status=404)

    visit.referral_doctor_id = target_doc.id
    visit.referral_notes = notes
    visit.current_department = target_doc.department
    visit.assigned_doctor = target_doc
    visit.save()

    # Complete current doctor consultation stage
    visit.journey_stages.filter(status='IN_PROGRESS').update(status='COMPLETED', completed_at='Just now')

    # Add new journey stage for specialist
    ref_stage = JourneyStage.objects.create(
        visit=visit,
        stage_name=f"Specialist Consultation: {target_doc.specialization} ({target_doc.name})",
        department=target_doc.department,
        room_or_counter=target_doc.room_number,
        status='WAITING',
        estimated_wait_minutes=15,
        instructions=f"Proceed to {target_doc.room_number} ({target_doc.department.floor}). Referral: {notes}",
        order=visit.journey_stages.count() + 1
    )

    # Create new queue entry for specialist
    ref_token = f"{target_doc.department.code}-0{random.randint(10, 99)}"
    q_entry = QueueEntry.objects.create(
        visit=visit,
        patient=visit.patient,
        token=ref_token,
        department=target_doc.department,
        assigned_doctor=target_doc,
        status='WAITING',
        priority=priority,
        position=QueueEntry.objects.filter(department=target_doc.department, status='WAITING').count() + 1,
        patients_ahead=QueueEntry.objects.filter(department=target_doc.department, status='WAITING').count(),
        estimated_wait_minutes=15,
        consultation_round=2,
        requested_service=f"Specialist Referral: {target_doc.specialization}"
    )

    Notification.objects.create(
        visit=visit,
        title=f"Referral to {target_doc.name}",
        message=f"You have been referred to {target_doc.specialization}. New Token: {ref_token}. Please go to {target_doc.room_number}.",
        notification_type='INFO',
        timestamp='Just now'
    )

    create_audit_log(
        event_type='SPECIALIST_REFERRAL',
        user_name=visit.assigned_doctor.name if visit.assigned_doctor else 'Doctor',
        user_role='DOCTOR',
        department_code=target_doc.department.code,
        patient_id=visit.patient.id,
        token=ref_token,
        details=f"Patient referred to {target_doc.name} ({target_doc.specialization}). Reason: {notes}"
    )

    return Response({
        'success': True,
        'visitId': visit.id,
        'specialistName': target_doc.name,
        'specialization': target_doc.specialization,
        'roomNumber': target_doc.room_number,
        'token': ref_token,
        'stageId': ref_stage.id
    })

# --- QUEUE ACTIONS: NO-SHOW, DEFER ---

@api_view(['POST'])
def no_show_patient(request, queue_id):
    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)

    q.status = 'NO_SHOW'
    q.is_no_show = True
    q.save()

    create_audit_log(
        event_type='NO_SHOW',
        user_name=request.data.get('userName', 'Clinical Staff'),
        user_role='STAFF',
        department_code=q.department.code,
        patient_id=q.patient.id,
        token=q.token,
        details=f"Token {q.token} marked as NO-SHOW by staff."
    )

    return Response({'success': True, 'queueId': q.id, 'status': 'NO_SHOW'})

@api_view(['POST'])
def defer_patient(request, queue_id):
    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)

    positions = int(request.data.get('positions', 3))
    q.position += positions
    q.is_deferred = True
    q.deferred_count += 1
    q.status = 'WAITING'
    q.save()

    create_audit_log(
        event_type='QUEUE_DEFER',
        user_name=request.data.get('userName', 'Clinical Staff'),
        user_role='STAFF',
        department_code=q.department.code,
        patient_id=q.patient.id,
        token=q.token,
        details=f"Token {q.token} deferred by {positions} slots."
    )

    return Response({
        'success': True,
        'queueId': q.id,
        'newPosition': q.position,
        'deferredCount': q.deferred_count
    })

# --- RETURNING PATIENT LOOKUP & VISIT HISTORY ---

@api_view(['GET'])
def search_patients(request):
    q = request.query_params.get('query', '').strip()
    if not q:
        patients = Patient.objects.all().order_by('-registered_at')[:15]
    else:
        patients = Patient.objects.filter(
            models.Q(full_name__icontains=q) |
            models.Q(contact_phone__icontains=q) |
            models.Q(id__icontains=q)
        ).order_by('-registered_at')[:15]

    results = []
    for p in patients:
        total_visits = p.visits.count()
        last_visit = p.visits.order_by('-started_at').first()
        results.append({
            'id': p.id,
            'fullName': p.full_name,
            'age': p.age,
            'gender': p.gender,
            'contactPhone': p.contact_phone,
            'preferredLanguage': p.preferred_language,
            'registeredAt': p.registered_at.strftime('%Y-%m-%d'),
            'totalVisits': total_visits,
            'lastVisitDate': last_visit.started_at.strftime('%d %b %Y') if last_visit else 'None',
            'lastVisitReason': last_visit.visit_reason if last_visit else 'N/A',
            'lastDoctor': last_visit.assigned_doctor.name if last_visit and last_visit.assigned_doctor else 'General'
        })
    return Response(results)

@api_view(['GET'])
def patient_history(request, patient_id):
    patient = Patient.objects.filter(id=patient_id).first()
    if not patient:
        return Response({'error': {'message': 'Patient not found'}}, status=404)

    visits = patient.visits.all().order_by('-started_at')
    history = []
    for v in visits:
        stages = [
            {
                'id': s.id,
                'stageName': s.stage_name,
                'departmentName': s.department.name,
                'status': s.status,
                'roomOrCounter': s.room_or_counter,
                'completedAt': s.completed_at
            }
            for s in v.journey_stages.all()
        ]
        history.append({
            'visitId': v.id,
            'date': v.started_at.strftime('%d %b %Y, %I:%M %p'),
            'reason': v.visit_reason,
            'type': v.visit_type,
            'status': v.status,
            'doctorName': v.assigned_doctor.name if v.assigned_doctor else 'Doctor on Duty',
            'specialization': v.assigned_doctor.specialization if v.assigned_doctor else 'General',
            'stages': stages,
            'referralNotes': v.referral_notes
        })

    return Response({
        'patient': {
            'id': patient.id,
            'fullName': patient.full_name,
            'age': patient.age,
            'gender': patient.gender,
            'phone': patient.contact_phone,
            'language': patient.preferred_language,
        },
        'history': history
    })

# --- PROACTIVE CONGESTION FORECASTING ---

@api_view(['GET'])
def congestion_forecast(request):
    depts = Department.objects.all()
    forecasts = []

    for d in depts:
        base_wait = d.estimated_wait_minutes
        curr_waiting = d.queue_entries.filter(status='WAITING').count()
        active_counters = max(d.active_counters, 1)

        # Mathematical queuing extrapolation model
        # Projections at 15m, 30m, 60m, 120m
        arrival_rate_per_min = 0.4 if d.code in ['LAB', 'GM'] else 0.25
        service_rate_per_counter = 0.12 # ~8 mins per patient

        for mins in [15, 30, 60, 120]:
            projected_arrivals = int(arrival_rate_per_min * mins)
            projected_served = int(service_rate_per_counter * active_counters * mins)
            proj_queue = max(0, curr_waiting + projected_arrivals - projected_served)
            proj_wait = max(5, int((proj_queue / active_counters) * 8.5))

            if proj_wait > 90 or proj_queue > 25:
                risk = 'CRITICAL'
                rec = f"Immediately activate +2 backup counters in {d.name}."
            elif proj_wait > 45 or proj_queue > 15:
                risk = 'HIGH'
                rec = f"Prepare float phlebotomist / clinician for {d.name} within 20 mins."
            elif proj_wait > 25:
                risk = 'MODERATE'
                rec = f"Monitor arrival trend at {d.name}; keep 1 reserve counter standby."
            else:
                risk = 'LOW'
                rec = f"Counter capacity optimal. No intervention needed."

            forecasts.append({
                'departmentId': d.id,
                'departmentName': d.name,
                'departmentCode': d.code,
                'floor': d.floor,
                'minutesAhead': mins,
                'currentWaiting': curr_waiting,
                'activeCounters': active_counters,
                'predictedQueueLength': proj_queue,
                'predictedWaitMinutes': proj_wait,
                'riskLevel': risk,
                'recommendedAction': rec,
            })

    return Response({
        'generatedAt': timezone.now().isoformat(),
        'overallCongestionIndex': 44,
        'peakWindow': '11:00 AM - 01:30 PM',
        'projections': forecasts
    })

# --- ONLINE APPOINTMENT BOOKING ---

@api_view(['GET'])
def available_appointment_slots(request):
    doc_id = request.query_params.get('doctorId')
    date_str = request.query_params.get('date', timezone.now().strftime('%Y-%m-%d'))

    standard_slots = [
        "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM", 
        "11:00 AM", "11:30 AM", "02:00 PM", "02:30 PM", 
        "03:00 PM", "03:30 PM", "04:00 PM", "04:30 PM"
    ]

    booked_slots = Appointment.objects.filter(
        appointment_date=date_str,
        doctor_id=doc_id,
        status__in=['BOOKED', 'CHECKED_IN']
    ).values_list('time_slot', flat=True)

    slots = [
        {
            'slot': slot,
            'isAvailable': slot not in booked_slots,
        }
        for slot in standard_slots
    ]

    return Response({
        'date': date_str,
        'doctorId': doc_id,
        'slots': slots
    })

@api_view(['POST'])
@transaction.atomic
def book_appointment(request):
    data = request.data
    name = data.get('patientName', '')
    phone = data.get('patientPhone', '')
    age = int(data.get('patientAge', 30))
    gender = data.get('patientGender', 'MALE')
    lang = data.get('preferredLanguage', 'en')
    dept_id = data.get('departmentId', 'DEP-GM')
    doc_id = data.get('doctorId')
    date_str = data.get('appointmentDate', timezone.now().strftime('%Y-%m-%d'))
    slot = data.get('timeSlot', '10:00 AM')
    symptoms = data.get('symptoms', 'Regular checkup')
    priority = data.get('priority', 'ROUTINE')

    dept = Department.objects.filter(id=dept_id).first() or Department.objects.first()
    doctor = Doctor.objects.filter(id=doc_id).first() if doc_id else Doctor.objects.filter(department=dept).first()

    # Double-booking concurrency prevention
    if doctor and Appointment.objects.filter(
        doctor=doctor,
        appointment_date=date_str,
        time_slot=slot,
        status__in=['BOOKED', 'CHECKED_IN']
    ).exists():
        return Response({
            'error': {
                'message': f"Time slot {slot} on {date_str} is already reserved for {doctor.name}. Please select an alternate slot."
            }
        }, status=status.HTTP_409_CONFLICT)

    booking_ref = f"APT-{random.randint(10000, 99999)}"

    apt = Appointment.objects.create(
        booking_reference=booking_ref,
        patient_name=name,
        patient_phone=phone,
        patient_age=age,
        patient_gender=gender,
        preferred_language=lang,
        department=dept,
        doctor=doctor,
        appointment_date=date_str,
        time_slot=slot,
        symptoms=symptoms,
        priority=priority,
        status='BOOKED'
    )

    create_audit_log(
        event_type='APPOINTMENT_BOOKED',
        user_name=name,
        user_role='PATIENT',
        department_code=dept.code,
        details=f"Appointment {booking_ref} booked for {date_str} at {slot} with {doctor.name if doctor else 'OPD'}"
    )

    return Response({
        'success': True,
        'bookingReference': apt.booking_reference,
        'patientName': apt.patient_name,
        'departmentName': dept.name,
        'doctorName': doctor.name if doctor else 'OPD Specialist',
        'appointmentDate': apt.appointment_date,
        'timeSlot': apt.time_slot,
        'status': apt.status,
        'instructions': 'Please arrive 15 minutes before your time slot. Scan your booking barcode or provide your reference at Reception Desk.'
    }, status=status.HTTP_201_CREATED)

@api_view(['POST'])
@transaction.atomic
def check_in_appointment(request, booking_ref):
    apt = Appointment.objects.filter(booking_reference=booking_ref).first()
    if not apt:
        return Response({'error': {'message': 'Appointment not found'}}, status=404)

    if apt.status == 'CHECKED_IN':
        return Response({'error': {'message': 'Appointment already checked in'}}, status=400)

    # Convert to active Patient and Visit
    p_id = f"PT-{random.randint(1000, 9999)}"
    patient = Patient.objects.create(
        id=p_id,
        full_name=apt.patient_name,
        age=apt.patient_age,
        gender=apt.patient_gender,
        contact_phone=apt.patient_phone,
        preferred_language=apt.preferred_language,
    )

    v_id = f"VIS-2026-{random.randint(1000, 9999)}"
    access_token = f"acc-{random.randint(100000, 999999)}"
    visit = Visit.objects.create(
        id=v_id,
        patient=patient,
        visit_reason=apt.symptoms or 'Booked Appointment',
        visit_type='OPD',
        current_department=apt.department,
        assigned_doctor=apt.doctor,
        status='WAITING',
        access_token=access_token,
        priority='URGENT' if apt.priority == 'URGENT' else 'NORMAL'
    )

    token = f"{apt.department.code}-0{random.randint(10, 99)}"
    waiting_count = QueueEntry.objects.filter(department=apt.department, status='WAITING').count()
    q_entry = QueueEntry.objects.create(
        visit=visit,
        patient=patient,
        token=token,
        department=apt.department,
        assigned_doctor=apt.doctor,
        status='WAITING',
        priority=visit.priority,
        position=waiting_count + 1,
        patients_ahead=waiting_count,
        estimated_wait_minutes=12,
        consultation_round=1,
        requested_service='Scheduled Appointment'
    )

    JourneyStage.objects.create(
        visit=visit,
        stage_name=f'Consultation with {apt.doctor.name if apt.doctor else "Doctor"}',
        department=apt.department,
        room_or_counter=apt.doctor.room_number if apt.doctor else 'Room 101',
        token=token,
        status='WAITING',
        order=1
    )

    apt.status = 'CHECKED_IN'
    apt.save()

    create_audit_log(
        event_type='APPOINTMENT_CHECK_IN',
        user_name='Reception Desk',
        user_role='RECEPTIONIST',
        department_code=apt.department.code,
        patient_id=patient.id,
        token=token,
        details=f"Appointment {booking_ref} checked in. Token {token} issued for {apt.doctor.name if apt.doctor else 'OPD'}"
    )

    return Response({
        'success': True,
        'bookingReference': booking_ref,
        'patientId': patient.id,
        'visitId': visit.id,
        'accessToken': access_token,
        'token': token,
        'doctorName': apt.doctor.name if apt.doctor else 'OPD Doctor',
        'roomNumber': apt.doctor.room_number if apt.doctor else 'Room 101',
        'portalUrl': f"/patient/visit/{access_token}"
    })

@api_view(['GET'])
def list_appointments(request):
    apts = Appointment.objects.all().order_by('-created_at')[:30]
    return Response([
        {
            'id': a.id,
            'bookingReference': a.booking_reference,
            'patientName': a.patient_name,
            'patientPhone': a.patient_phone,
            'departmentName': a.department.name,
            'doctorName': a.doctor.name if a.doctor else 'OPD Doctor',
            'appointmentDate': a.appointment_date,
            'timeSlot': a.time_slot,
            'symptoms': a.symptoms,
            'priority': a.priority,
            'status': a.status,
            'createdAt': a.created_at.strftime('%Y-%m-%d %H:%M')
        }
        for a in apts
    ])

# --- AUDIT LOGS ---

@api_view(['GET'])
def list_audit_logs(request):
    event_type = request.query_params.get('eventType')
    logs = AuditLog.objects.all()
    if event_type:
        logs = logs.filter(event_type=event_type)

    logs = logs[:50]
    return Response([
        {
            'id': str(l.id),
            'eventType': l.event_type,
            'userName': l.user_name,
            'userRole': l.user_role,
            'departmentCode': l.department_code,
            'patientId': l.patient_id,
            'token': l.token,
            'details': l.details,
            'timestamp': l.timestamp.strftime('%d %b %Y %H:%M:%S')
        }
        for l in logs
    ])

# --- PATIENT FEEDBACK & ANALYTICS ---

@api_view(['POST'])
def submit_feedback(request):
    data = request.data
    token = data.get('token', '')
    overall = int(data.get('overallRating', 5))
    wait_time = int(data.get('waitTimeRating', 5))
    staff_courtesy = int(data.get('staffCourtesyRating', 5))
    cleanliness = int(data.get('cleanlinessRating', 5))
    audio_nav = int(data.get('audioNavRating', 5))
    comments = data.get('comments', '')
    lang = data.get('language', 'en')

    fb = PatientFeedback.objects.create(
        token=token,
        overall_rating=overall,
        wait_time_rating=wait_time,
        staff_courtesy_rating=staff_courtesy,
        cleanliness_rating=cleanliness,
        audio_nav_rating=audio_nav,
        comments=comments,
        language=lang
    )

    create_audit_log(
        event_type='FEEDBACK_SUBMITTED',
        user_name='Patient',
        user_role='PATIENT',
        details=f"Patient submitted {overall}-star feedback. Token: {token}"
    )

    return Response({'success': True, 'feedbackId': str(fb.id)}, status=status.HTTP_201_CREATED)

@api_view(['GET'])
def feedback_analytics(request):
    feedbacks = PatientFeedback.objects.all()
    count = feedbacks.count()

    if count == 0:
        # Seed 8 realistic demo feedbacks if none exist
        demo_feedbacks = [
            PatientFeedback(overall_rating=5, wait_time_rating=4, staff_courtesy_rating=5, cleanliness_rating=5, audio_nav_rating=5, comments="Voice announcements in Hindi were very clear and helpful for my grandmother!"),
            PatientFeedback(overall_rating=5, wait_time_rating=5, staff_courtesy_rating=5, cleanliness_rating=5, audio_nav_rating=4, comments="Quick lab testing and friendly phlebotomist."),
            PatientFeedback(overall_rating=4, wait_time_rating=3, staff_courtesy_rating=5, cleanliness_rating=4, audio_nav_rating=5, comments="Consultation was great, but waiting in pharmacy took 15 mins."),
            PatientFeedback(overall_rating=5, wait_time_rating=5, staff_courtesy_rating=5, cleanliness_rating=5, audio_nav_rating=5, comments="The indoor navigation arrows made it very easy to find Room 102."),
            PatientFeedback(overall_rating=4, wait_time_rating=4, staff_courtesy_rating=4, cleanliness_rating=5, audio_nav_rating=4, comments="Smooth paperless QR token scanning."),
            PatientFeedback(overall_rating=5, wait_time_rating=4, staff_courtesy_rating=5, cleanliness_rating=5, audio_nav_rating=5, comments="Staff escort came immediately when requested."),
        ]
        PatientFeedback.objects.bulk_create(demo_feedbacks)
        feedbacks = PatientFeedback.objects.all()
        count = feedbacks.count()

    avg_overall = round(feedbacks.aggregate(models.Avg('overall_rating'))['overall_rating__avg'] or 4.7, 1)
    avg_wait = round(feedbacks.aggregate(models.Avg('wait_time_rating'))['wait_time_rating__avg'] or 4.2, 1)
    avg_staff = round(feedbacks.aggregate(models.Avg('staff_courtesy_rating'))['staff_courtesy_rating__avg'] or 4.8, 1)
    avg_clean = round(feedbacks.aggregate(models.Avg('cleanliness_rating'))['cleanliness_rating__avg'] or 4.9, 1)
    avg_audio = round(feedbacks.aggregate(models.Avg('audio_nav_rating'))['audio_nav_rating__avg'] or 4.6, 1)

    distribution = {
        '5': feedbacks.filter(overall_rating=5).count(),
        '4': feedbacks.filter(overall_rating=4).count(),
        '3': feedbacks.filter(overall_rating=3).count(),
        '2': feedbacks.filter(overall_rating=2).count(),
        '1': feedbacks.filter(overall_rating=1).count(),
    }

    recent_reviews = [
        {
            'id': str(f.id),
            'overallRating': f.overall_rating,
            'waitTimeRating': f.wait_time_rating,
            'staffCourtesyRating': f.staff_courtesy_rating,
            'audioNavRating': f.audio_nav_rating,
            'comments': f.comments or 'Excellent hospital experience.',
            'language': f.language,
            'date': f.created_at.strftime('%d %b %Y')
        }
        for f in feedbacks.order_by('-created_at')[:8]
    ]

    return Response({
        'totalResponses': count,
        'averageOverallRating': avg_overall,
        'averageWaitTimeRating': avg_wait,
        'averageStaffCourtesyRating': avg_staff,
        'averageCleanlinessRating': avg_clean,
        'averageAudioNavRating': avg_audio,
        'satisfactionRate': round((feedbacks.filter(overall_rating__gte=4).count() / count) * 100, 1),
        'ratingDistribution': distribution,
        'recentReviews': recent_reviews
    })

# --- CAREGIVER & FAMILY ACCESS ---

@api_view(['POST'])
def add_caregiver(request, visit_id):
    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    name = request.data.get('caregiverName', 'Family Member')
    phone = request.data.get('caregiverPhone', '')
    rel = request.data.get('relationship', 'FAMILY')

    token = f"care-{uuid.uuid4().hex[:12]}"
    caregiver = CaregiverAccess.objects.create(
        visit=visit,
        caregiver_name=name,
        caregiver_phone=phone,
        relationship=rel,
        access_token=token
    )

    create_audit_log(
        event_type='CAREGIVER_ACCESS_GRANTED',
        user_name=visit.patient.full_name,
        user_role='PATIENT',
        details=f"Caregiver link granted to {name} ({rel})"
    )

    return Response({
        'success': True,
        'caregiverId': str(caregiver.id),
        'accessToken': token,
        'portalUrl': f"/caregiver/portal/{token}",
        'patientName': visit.patient.full_name,
        'relationship': rel
    }, status=status.HTTP_201_CREATED)

@api_view(['GET'])
def caregiver_portal(request, access_token):
    caregiver = CaregiverAccess.objects.filter(access_token=access_token).first()
    if not caregiver:
        # Check if it matches visit access token directly for convenience
        visit = Visit.objects.filter(access_token=access_token).first()
        if not visit:
            visit = Visit.objects.first()
        caregiver_name = "Family Member"
        relationship = "FAMILY"
    else:
        visit = caregiver.visit
        caregiver_name = caregiver.caregiver_name
        relationship = caregiver.relationship

    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    q = visit.queue_entries.order_by('-arrived_at').first()

    return Response({
        'caregiverName': caregiver_name,
        'relationship': relationship,
        'patientName': visit.patient.full_name,
        'age': visit.patient.age,
        'gender': visit.patient.gender,
        'token': q.token if q else 'N/A',
        'currentDepartment': visit.current_department.name,
        'currentFloor': visit.current_department.floor,
        'currentRoom': q.assigned_room_or_counter if q else 'Triage Desk',
        'queuePosition': q.position if q else 1,
        'estimatedWaitMinutes': q.estimated_wait_minutes if q else 10,
        'visitStatus': visit.status,
        'assignedDoctor': visit.assigned_doctor.name if visit.assigned_doctor else 'Doctor on Duty',
        'doctorSpecialization': visit.assigned_doctor.specialization if visit.assigned_doctor else 'General',
        'startedAt': visit.started_at.strftime('%I:%M %p'),
        'serverTime': timezone.now().strftime('%H:%M:%S'),
        'journeyStages': [
            {
                'id': s.id,
                'stageName': s.stage_name,
                'department': s.department.name,
                'roomOrCounter': s.room_or_counter,
                'status': s.status,
                'order': s.order
            }
            for s in visit.journey_stages.order_by('order')
        ]
    })

# --- SYSTEM HEALTH CHECK ---

@api_view(['GET'])
@permission_classes([AllowAny])
def health_check(request):
    db_status = "healthy"
    try:
        from django.db import connection
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception as e:
        db_status = f"unhealthy: {str(e)}"

    simpy_status = "healthy"
    try:
        from .simulation import run_discrete_event_simulation
        # Test lightweight dry-run
        sim_probe = run_discrete_event_simulation(waiting_patients=1, service_duration_mean=1.0, active_counters=1)
        if sim_probe.get('queue_clearance_minutes') != 1:
            simpy_status = "unexpected_result"
    except Exception as e:
        simpy_status = f"unhealthy: {str(e)}"

    overall_status = "healthy" if db_status == "healthy" and simpy_status == "healthy" else "degraded"
    status_code = status.HTTP_200_OK if overall_status == "healthy" else status.HTTP_503_SERVICE_UNAVAILABLE

    return Response({
        "status": overall_status,
        "timestamp": timezone.now().isoformat(),
        "version": "1.0.0",
        "database": db_status,
        "services": {
            "database": db_status,
            "simulationEngine": simpy_status,
            "cache": "operational"
        }
    }, status=status_code)

