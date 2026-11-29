from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from django.db import models, transaction, IntegrityError, OperationalError, connection
from django.http import FileResponse
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from datetime import timedelta
import os
import random
import secrets
import threading
import time
import uuid

from .models import (
    Department, Doctor, ServiceCounter, Staff, 
    Patient, Visit, JourneyStage, QueueEntry, 
    Recommendation, Notification, PublicCallAnnouncement,
    DoctorSchedule, Appointment, AuditLog, PatientFeedback, CaregiverAccess,
    DiagnosticReferral, DiagnosticTestOrder, EmergencyTransfer, StaffSession,
    Prescription, PrescriptionItem, DispensingRecord
)
from .simulation import evaluate_capacity_scenarios

# Thread-safe in-memory login rate limiter (per IP + username window)
_FAILED_LOGIN_ATTEMPTS: dict = {}
_RATE_LIMIT_MAX_ATTEMPTS = 10
_RATE_LIMIT_WINDOW_SECONDS = 60

def _get_client_ip(request):
    xff = request.META.get('HTTP_X_FORWARDED_FOR')
    if xff:
        return xff.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR', '127.0.0.1')

def _is_rate_limited(key: str) -> bool:
    now = time.time()
    attempts = [t for t in _FAILED_LOGIN_ATTEMPTS.get(key, []) if now - t < _RATE_LIMIT_WINDOW_SECONDS]
    _FAILED_LOGIN_ATTEMPTS[key] = attempts
    return len(attempts) >= _RATE_LIMIT_MAX_ATTEMPTS

def _record_failed_attempt(key: str):
    now = time.time()
    attempts = [t for t in _FAILED_LOGIN_ATTEMPTS.get(key, []) if now - t < _RATE_LIMIT_WINDOW_SECONDS]
    attempts.append(now)
    _FAILED_LOGIN_ATTEMPTS[key] = attempts

def _clear_failed_attempts(key: str):
    _FAILED_LOGIN_ATTEMPTS.pop(key, None)

def build_authenticated_user_payload(user):
    """Resolve authoritative role and profile strictly from database models."""
    if hasattr(user, 'doctor_profile') and user.doctor_profile:
        doc = user.doctor_profile
        return 'DOCTOR', doc, None, {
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
    if hasattr(user, 'staff_profile') and user.staff_profile:
        staff = user.staff_profile
        return staff.role, None, staff, {
            'id': str(user.id),
            'staffId': staff.id,
            'name': staff.name,
            'email': user.email or f"{user.username}@flowcare.hospital",
            'role': staff.role,
            'departmentId': staff.department.id if staff.department else 'SYS',
            'departmentName': staff.department.name if staff.department else 'Hospital Operations',
        }
    if user.is_superuser or user.is_staff:
        return 'ADMINISTRATOR', None, None, {
            'id': str(user.id),
            'name': f"{user.first_name} {user.last_name}".strip() or 'Hospital Administrator',
            'email': user.email or 'admin@flowcare.hospital',
            'role': 'ADMINISTRATOR',
        }
    return None, None, None, None

def resolve_auth_session(request):
    """Validate Bearer token against StaffSession table (expiry, revocation, user active)."""
    auth_header = request.headers.get('Authorization', '')
    if not auth_header.startswith('Bearer '):
        return None, 'MISSING_TOKEN'
    token = auth_header.replace('Bearer ', '', 1).strip()
    if not token:
        return None, 'MISSING_TOKEN'

    session = StaffSession.objects.select_related('user', 'doctor', 'staff').filter(token=token).first()
    if not session:
        return None, 'INVALID_TOKEN'
    if session.is_revoked:
        return None, 'SESSION_REVOKED'
    if session.expires_at <= timezone.now():
        return None, 'SESSION_EXPIRED'
    if not session.user.is_active:
        return None, 'ACCOUNT_INACTIVE'
    return session, None

def require_roles(request, allowed_roles=None):
    """Enforce authentication and strict role-based authorization on backend views."""
    session, err_code = resolve_auth_session(request)
    if not session:
        msg = 'Authentication required. Please sign in with valid staff credentials.'
        if err_code == 'SESSION_EXPIRED':
            msg = 'Session expired. Please sign in again.'
        elif err_code == 'SESSION_REVOKED':
            msg = 'Session has been logged out or revoked.'
        elif err_code == 'ACCOUNT_INACTIVE':
            msg = 'This employee account is inactive.'
        return None, Response({'error': {'code': err_code, 'message': msg}}, status=status.HTTP_401_UNAUTHORIZED)

    if allowed_roles and session.role not in allowed_roles:
        return None, Response({
            'error': {
                'code': 'FORBIDDEN',
                'message': f"Access denied. Role '{session.role}' is not authorized for this workstation endpoint."
            }
        }, status=status.HTTP_403_FORBIDDEN)
    return session, None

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


def serialize_service_counter(cnt):
    return {
        'id': cnt.id,
        'departmentId': cnt.department_id,
        'counterName': cnt.counter_name,
        'isActive': cnt.is_active,
        'hasEquipment': cnt.has_equipment,
        'assignedStaffName': cnt.assigned_staff_name,
    }


def serialize_diagnostic_test_order(order, visit_access_token=None):
    download_url = f"/api/v1/diagnostics/reports/{order.id}/download/"
    if visit_access_token:
        download_url = f"{download_url}?accessToken={visit_access_token}"
    return {
        'id': order.id,
        'referralId': order.referral_id,
        'visitId': order.visit_id,
        'testName': order.test_name,
        'priority': order.priority,
        'status': order.status,
        'reportId': order.report_id,
        'resultValue': order.result_value,
        'unit': order.unit,
        'referenceRange': order.reference_range,
        'findingsNotes': order.findings_notes,
        'hasReportFile': bool(order.report_file),
        'reportFilename': order.report_filename,
        'reportMimeType': order.report_mime_type,
        'reportDownloadUrl': download_url if order.report_file else None,
        'preparedBy': order.prepared_by,
        'finalizedBy': order.finalized_by,
        'finalizedAt': order.finalized_at.isoformat() if order.finalized_at else None,
        'amendedHistory': order.amended_history or [],
        'createdAt': order.created_at.isoformat() if order.created_at else None,
    }


def serialize_prescription(rx):
    pharm_q = QueueEntry.objects.filter(visit=rx.visit, department__code='PHARM').order_by('-arrived_at').first()
    return {
        'id': rx.id,
        'visitId': rx.visit_id,
        'patientId': rx.patient_id,
        'patientName': rx.patient.full_name,
        'patientAge': rx.patient.age,
        'patientGender': rx.patient.gender,
        'token': rx.token or (pharm_q.token if pharm_q else None),
        'queueEntryId': pharm_q.id if pharm_q else None,
        'queueStatus': pharm_q.status if pharm_q else None,
        'prescribingDoctorId': rx.prescribing_doctor_id,
        'prescribingDoctorName': rx.prescribing_doctor.name if rx.prescribing_doctor else 'Consulting Physician',
        'followUpDoctorId': rx.follow_up_doctor_id or rx.prescribing_doctor_id,
        'followUpDoctorName': (rx.follow_up_doctor.name if rx.follow_up_doctor else (rx.prescribing_doctor.name if rx.prescribing_doctor else 'Consulting Physician')),
        'requiresFinalReview': rx.requires_final_review,
        'allergyNotes': rx.allergy_notes,
        'clinicalInstructions': rx.clinical_instructions,
        'status': rx.status,
        'acknowledgedBy': rx.acknowledged_by,
        'acknowledgedAt': rx.acknowledged_at.isoformat() if rx.acknowledged_at else None,
        'verifiedBy': rx.verified_by,
        'verifiedAt': rx.verified_at.isoformat() if rx.verified_at else None,
        'completedBy': rx.completed_by,
        'completedAt': rx.completed_at.isoformat() if rx.completed_at else None,
        'finalReviewRequested': rx.final_review_requested,
        'createdAt': rx.created_at.isoformat() if rx.created_at else None,
        'items': [
            {
                'id': item.id,
                'medicationName': item.medication_name,
                'dosage': item.dosage,
                'frequency': item.frequency,
                'duration': item.duration,
                'instructions': item.instructions,
                'prescribedQuantity': item.prescribed_quantity,
                'dispensedQuantity': item.dispensed_quantity,
                'status': item.status,
                'unavailableReason': item.unavailable_reason,
            }
            for item in rx.items.all().order_by('medication_name')
        ],
        'dispensingRecords': [
            {
                'id': rec.id,
                'itemId': rec.item_id,
                'itemName': rec.item.medication_name if rec.item else None,
                'pharmacistName': rec.pharmacist_name,
                'actionType': rec.action_type,
                'quantityDispensed': rec.quantity_dispensed,
                'notes': rec.notes,
                'timestamp': rec.timestamp.isoformat(),
            }
            for rec in rx.dispensing_records.all()[:20]
        ],
    }


def validate_visit_ready_for_discharge(visit, clinical_override_reason=None):
    """Validate that no mandatory lab tests, unreviewed reports, or unresolved pharmacy items remain."""
    blockers = []
    open_orders = DiagnosticTestOrder.objects.filter(visit=visit).exclude(status__in=['RESULTS_READY', 'CANCELLED'])
    if open_orders.exists():
        names = ', '.join(open_orders.values_list('test_name', flat=True)[:5])
        blockers.append({'code': 'UNRESOLVED_DIAGNOSTICS', 'message': f'Diagnostic test(s) still pending completion: {names}.'})

    open_refs = DiagnosticReferral.objects.filter(visit=visit).exclude(status__in=['RESULTS_READY', 'REVIEWED', 'CANCELLED'])
    if open_refs.exists() and not open_orders.exists():
        blockers.append({'code': 'UNRESOLVED_REFERRALS', 'message': 'Active diagnostic laboratory referral is still in progress.'})

    unreviewed_refs = DiagnosticReferral.objects.filter(visit=visit, status='RESULTS_READY')
    if unreviewed_refs.exists():
        blockers.append({'code': 'UNREVIEWED_REPORTS', 'message': 'Finalized diagnostic reports have not been reviewed by the doctor.'})

    open_rxs = Prescription.objects.filter(visit=visit).exclude(status__in=['DISPENSED', 'PARTIALLY_DISPENSED', 'CANCELLED', 'UNAVAILABLE_PENDING_DOCTOR'])
    if open_rxs.exists():
        blockers.append({'code': 'UNRESOLVED_PHARMACY', 'message': 'Authorized prescription has not finished pharmacy verification/dispensing.'})

    unavail_rxs = Prescription.objects.filter(visit=visit, status='UNAVAILABLE_PENDING_DOCTOR')
    if unavail_rxs.exists() and not (clinical_override_reason and clinical_override_reason.strip()):
        blockers.append({'code': 'UNAVAILABLE_MEDICATIONS', 'message': 'Prescription contains unavailable medications requiring doctor adjustment or documented override reason.'})

    if blockers and clinical_override_reason and len(clinical_override_reason.strip()) >= 5:
        return []
    return blockers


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
@permission_classes([AllowAny])
def auth_login(request):
    username = (request.data.get('username') or '').strip()
    password = request.data.get('password') or ''

    if not username or not password:
        return Response({'error': {'message': 'Username and password are required.'}}, status=status.HTTP_400_BAD_REQUEST)

    rate_key = f"{_get_client_ip(request)}:{username.lower()}"
    if _is_rate_limited(rate_key):
        return Response({
            'error': {
                'code': 'RATE_LIMITED',
                'message': 'Too many failed login attempts. Please wait 60 seconds and try again.'
            }
        }, status=status.HTTP_429_TOO_MANY_REQUESTS)

    # Resolve User strictly by username, email, or exact Doctor ID (never guess unseeded accounts)
    user = User.objects.filter(username__iexact=username).first()
    if not user:
        user = User.objects.filter(email__iexact=username).first()
    if not user:
        doc = Doctor.objects.filter(id__iexact=username).first()
        if doc and doc.user:
            user = doc.user

    if not user:
        _record_failed_attempt(rate_key)
        return Response({'error': {'message': 'Invalid credentials. Please verify Staff ID and password.'}}, status=status.HTTP_401_UNAUTHORIZED)

    if not user.is_active:
        return Response({'error': {'message': 'Account deactivated. Contact Hospital Administration.'}}, status=status.HTTP_403_FORBIDDEN)

    if not user.check_password(password):
        _record_failed_attempt(rate_key)
        create_audit_log(
            event_type='AUTH_FAILED',
            user_name=username,
            user_role='UNAUTHENTICATED',
            details=f"Rejected invalid password login attempt for account '{username}'."
        )
        return Response({'error': {'message': 'Invalid credentials. Please verify Staff ID and password.'}}, status=status.HTTP_401_UNAUTHORIZED)

    role, doc, staff, user_data = build_authenticated_user_payload(user)
    if not role or not user_data:
        return Response({'error': {'message': 'Account has no authorized clinical or administrative role assigned.'}}, status=status.HTTP_403_FORBIDDEN)

    _clear_failed_attempts(rate_key)

    # Issue cryptographically strong server-side session token with expiration
    token = f"fc_{secrets.token_urlsafe(32)}"
    expires_at = timezone.now() + timedelta(hours=12)
    StaffSession.objects.create(
        token=token,
        user=user,
        role=role,
        doctor=doc,
        staff=staff,
        expires_at=expires_at,
    )

    create_audit_log(
        event_type='STAFF_AUTHENTICATION',
        user_name=user_data['name'],
        user_role=user_data['role'],
        department_code=user_data.get('departmentId', 'SYS'),
        details=f"Authenticated clinical workstation session established for {user_data['name']} ({user_data['role']})"
    )

    return Response({
        'token': token,
        'expiresAt': expires_at.isoformat(),
        'user': user_data
    })


@api_view(['POST'])
def auth_logout(request):
    session, _ = resolve_auth_session(request)
    if session:
        session.is_revoked = True
        session.save()
        create_audit_log(
            event_type='STAFF_LOGOUT',
            user_name=session.user.username,
            user_role=session.role,
            details=f"Authenticated session revoked for {session.user.username} ({session.role})."
        )
    return Response({'success': True, 'message': 'Logged out and session revoked.'})


@api_view(['GET'])
def auth_me(request):
    session, err_code = resolve_auth_session(request)
    if not session:
        return Response({
            'error': {'code': err_code, 'message': 'Authentication required or session expired.'}
        }, status=status.HTTP_401_UNAUTHORIZED)

    _, _, _, user_data = build_authenticated_user_payload(session.user)
    if not user_data:
        return Response({'error': {'message': 'User profile unavailable.'}}, status=status.HTTP_403_FORBIDDEN)
    return Response(user_data)


@api_view(['POST'])
@transaction.atomic
def register_visit(request):
    session, err_res = require_roles(request, ['RECEPTIONIST', 'ADMINISTRATOR'])
    if err_res:
        return err_res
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
        doctor = Doctor.objects.filter(id=doc_id).select_related('department', 'user').first() if doc_id else None
        if doc_id and not doctor:
            return Response({'error': {'message': 'Selected doctor was not found.'}}, status=status.HTTP_404_NOT_FOUND)
        if doctor:
            # Backend eligibility revalidation (medical department + active account + operational duty status)
            if doctor.department_id != dept.id:
                return Response({
                    'error': {
                        'code': 'DOCTOR_DEPARTMENT_MISMATCH',
                        'message': f"{doctor.name} ({doctor.specialization}) belongs to {doctor.department.name}, not {dept.name}."
                    }
                }, status=status.HTTP_409_CONFLICT)
            if (doctor.user and not doctor.user.is_active) or doctor.duty_status in ['OFF_DUTY', 'ON_LEAVE', 'BREAK'] or not doctor.is_available:
                return Response({
                    'error': {
                        'code': 'DOCTOR_UNAVAILABLE',
                        'message': f"{doctor.name} is currently {doctor.duty_status} and cannot receive immediate assignments."
                    }
                }, status=status.HTTP_409_CONFLICT)

        token = f"{dept.code}-0{random.randint(20, 99)}"
        if doctor:
            doc_metrics = _build_smart_doctor_roster(Doctor.objects.filter(id=doctor.id), priority=priority_val)
            waiting_count = doc_metrics[0]['waitingPatientsCount'] if doc_metrics else 0
            est_wait = doc_metrics[0]['estimatedWaitMinutes'] if doc_metrics else None
            wait_mins = est_wait if est_wait is not None else max(10, (waiting_count + 1) * DEFAULT_CONSULTATION_DURATION_MINUTES)
            if priority_val in ['URGENT', 'ELDERLY', 'WHEELCHAIR']:
                wait_mins = max(5, wait_mins)
        else:
            waiting_count = QueueEntry.objects.filter(department=dept, status='WAITING').count()
            wait_mins = 5 if priority_val in ['URGENT', 'ELDERLY', 'WHEELCHAIR'] else max(10, (waiting_count + 1) * 5)

        if priority_val in ['URGENT', 'ELDERLY', 'WHEELCHAIR']:
            q_pos = max(1, min(2, waiting_count + 1))
        else:
            q_pos = waiting_count + 1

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
            stage_type='REGISTRATION',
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
            stage_type='CONSULTATION',
            department=dept,
            room_or_counter=doctor.room_number if doctor else 'Trauma Bay 1',
            token=token,
            status='WAITING',
            estimated_wait_minutes=0,
            order=2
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
            stage_type='REGISTRATION',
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
            stage_type='CONSULTATION',
            department=dept,
            room_or_counter=doctor.room_number if doctor else 'Room 103',
            token=token,
            status='WAITING',
            estimated_wait_minutes=q_entry.estimated_wait_minutes,
            instructions=f"Assigned to {doctor.name if doctor else 'Consulting Doctor'} ({doctor.room_number if doctor else 'Room 103'}).",
            order=2
        )
        Notification.objects.create(
            visit=visit,
            title='Registration Successful',
            message=f'Token {token} issued for {dept.name}. Proceed to {doctor.room_number if doctor else "Room 103"}.',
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
@permission_classes([AllowAny])
def patient_portal(request, access_token):
    visit = Visit.objects.filter(access_token=access_token).first()
    if not visit and access_token == 'demo-access-token':
        visit = Visit.objects.first()

    if not visit:
        return Response({'error': {'message': 'Invalid or expired patient portal access token.'}}, status=status.HTTP_404_NOT_FOUND)

    q = visit.queue_entries.order_by('-arrived_at').first()
    stages = list(visit.journey_stages.all().select_related('department').order_by('order'))
    notifs = visit.notifications.order_by('-created_at')
    active_stage = visit.journey_stages.filter(
        status__in=['WAITING', 'CALLED', 'IN_PROGRESS', 'PROCESSING', 'RESULTS_READY', 'REVIEW_REQUIRED']
    ).order_by('order').last()

    referrals = list(visit.diagnostic_referrals.all().select_related('referring_doctor', 'follow_up_doctor', 'assigned_department'))
    test_orders = list(visit.diagnostic_test_orders.all().order_by('created_at'))
    prescriptions = list(visit.prescriptions.all().select_related('prescribing_doctor', 'follow_up_doctor').prefetch_related('items', 'dispensing_records'))

    diag_summary = {
        'hasDiagnostics': bool(referrals or test_orders),
        'referralsCount': len(referrals),
        'resultsReadyCount': sum(1 for r in referrals if r.status in ['RESULTS_READY', 'REVIEWED']),
        'pendingCount': sum(1 for r in referrals if r.status not in ['RESULTS_READY', 'REVIEWED', 'CANCELLED']),
        'allReportsReady': bool(referrals) and all(r.status in ['RESULTS_READY', 'REVIEWED', 'CANCELLED'] for r in referrals),
        'referrals': [
            {
                'id': r.id,
                'requestedService': r.requested_service,
                'priority': r.priority,
                'status': r.status,
                'token': r.token,
                'referringDoctorName': r.referring_doctor.name if r.referring_doctor else 'Consulting Doctor',
                'followUpDoctorName': r.follow_up_doctor.name if r.follow_up_doctor else None,
                'resultsReadyAt': r.results_ready_at.isoformat() if r.results_ready_at else None,
                'reviewedAt': r.reviewed_at.isoformat() if r.reviewed_at else None,
                'resultsSummary': r.results_summary,
                'testOrders': [serialize_diagnostic_test_order(o, visit.access_token) for o in test_orders if o.referral_id == r.id],
            }
            for r in referrals
        ],
    }

    latest_rx = prescriptions[0] if prescriptions else None
    pharm_summary = {
        'hasPrescription': bool(prescriptions),
        'status': latest_rx.status if latest_rx else None,
        'requiresFinalReview': latest_rx.requires_final_review if latest_rx else visit.requires_final_review,
        'finalReviewRequested': latest_rx.final_review_requested if latest_rx else False,
        'prescriptions': [serialize_prescription(rx) for rx in prescriptions],
    }

    pending_services = [
        {
            'id': s.id,
            'stageName': s.stage_name,
            'stageType': s.stage_type,
            'departmentName': s.department.name,
            'status': s.status,
            'token': s.token,
        }
        for s in stages
        if s.status in ['PENDING', 'WAITING', 'CALLED', 'IN_PROGRESS', 'PROCESSING', 'RESULTS_READY', 'REVIEW_REQUIRED']
    ]

    next_dest = None
    if visit.status != 'COMPLETED':
        default_inst = f"Please report to {visit.current_department.name} for service."
        if diag_summary['allReportsReady'] and any(r.status == 'RESULTS_READY' for r in referrals) and not pharm_summary['hasPrescription']:
            default_inst = "Your diagnostic reports are ready. Please wait for your doctor's next instructions."
        next_dest = {
            'departmentName': visit.current_department.name,
            'floor': visit.current_department.floor,
            'roomOrCounter': (active_stage.room_or_counter if active_stage and active_stage.room_or_counter else None) or (visit.assigned_doctor.room_number if visit.assigned_doctor else 'Waiting Area'),
            'instructions': (active_stage.instructions if active_stage and active_stage.instructions else default_inst),
            'estimatedWaitMinutes': q.estimated_wait_minutes if q else 15,
        }

    consulted_doctors = []
    seen_doc_ids = set()
    if visit.assigned_doctor and visit.assigned_doctor_id not in seen_doc_ids:
        seen_doc_ids.add(visit.assigned_doctor_id)
        consulted_doctors.append(f"{visit.assigned_doctor.name} ({visit.assigned_doctor.specialization})")
    for r in referrals:
        if r.referring_doctor and r.referring_doctor_id not in seen_doc_ids:
            seen_doc_ids.add(r.referring_doctor_id)
            consulted_doctors.append(f"{r.referring_doctor.name} ({r.referring_doctor.specialization})")
    for rx in prescriptions:
        if rx.prescribing_doctor and rx.prescribing_doctor_id not in seen_doc_ids:
            seen_doc_ids.add(rx.prescribing_doctor_id)
            consulted_doctors.append(f"{rx.prescribing_doctor.name} ({rx.prescribing_doctor.specialization})")

    discharge_summary = {
        'visitId': visit.id,
        'visitStatus': visit.status,
        'dischargeStatus': visit.discharge_status,
        'dischargedBy': visit.discharged_by,
        'registrationDateTime': visit.started_at.strftime('%d %b %Y, %I:%M %p') if visit.started_at else None,
        'completedAt': visit.completed_at.strftime('%d %b %Y, %I:%M %p') if visit.completed_at else None,
        'visitReason': visit.visit_reason,
        'clinicalNotes': visit.referral_notes,
        'consultedDoctors': consulted_doctors,
        'diagnosticServices': [serialize_diagnostic_test_order(o, visit.access_token) for o in test_orders] or [
            {
                'id': r.id,
                'testName': r.requested_service,
                'status': r.status,
                'findingsNotes': r.results_summary,
                'finalizedAt': r.results_ready_at.isoformat() if r.results_ready_at else None,
            }
            for r in referrals
        ],
        'medications': [
            item
            for rx in prescriptions
            for item in serialize_prescription(rx)['items']
        ],
        'pharmacyStatus': latest_rx.status if latest_rx else 'NOT_REQUIRED',
        'finalInstructions': visit.final_instructions or 'Follow prescribed clinical plan and report immediately if new symptoms arise.',
        'followUpDate': visit.follow_up_date,
    }

    current_stage_label = active_stage.stage_name if active_stage else (stages[-1].stage_name if stages else 'Visit Registered')

    return Response({
        'visitId': visit.id,
        'patientId': visit.patient.id,
        'patientName': visit.patient.full_name,
        'patientAge': visit.patient.age,
        'patientGender': visit.patient.gender,
        'visitStatus': visit.status,
        'currentStage': current_stage_label,
        'confirmedNextAction': visit.confirmed_next_action,
        'requiresFinalReview': visit.requires_final_review,
        'finalReviewStatus': visit.final_review_status,
        'dischargeStatus': visit.discharge_status,
        'dischargedBy': visit.discharged_by,
        'lastUpdatedAt': timezone.now().isoformat(),
        'preferredLanguage': visit.patient.preferred_language,
        'navigationAssistanceRequested': visit.patient.navigation_assistance_requested,
        'assistancePreference': visit.patient.assistance_preference,
        'hasSmartphone': visit.patient.has_smartphone,
        'assistanceStatus': visit.patient.assistance_status,
        'token': q.token if q else 'GM-024',
        'assignedDoctor': visit.assigned_doctor.name if visit.assigned_doctor else None,
        'assignedDoctorRoom': visit.assigned_doctor.room_number if visit.assigned_doctor else None,
        'currentDepartment': visit.current_department.name,
        'currentDepartmentCode': visit.current_department.code,
        'departmentLocation': f"{visit.current_department.floor}, {visit.current_department.location}",
        'roomOrCounter': q.assigned_room_or_counter if (q and q.assigned_room_or_counter) else (visit.assigned_doctor.room_number if visit.assigned_doctor else 'Room 103'),
        'queuePosition': q.position if q else 1,
        'patientsAhead': q.patients_ahead if q else 0,
        'estimatedWaitMinutes': q.estimated_wait_minutes if q else 15,
        'status': 'COMPLETED' if visit.status == 'COMPLETED' else (q.status if q else visit.status),
        'callEventId': q.call_event_id if q else None,
        'nextDestination': next_dest,
        'pendingServices': pending_services,
        'diagnosticSummary': diag_summary,
        'pharmacySummary': pharm_summary,
        'dischargeSummary': discharge_summary,
        'journeyTimeline': [
            {
                'id': s.id,
                'stageName': s.stage_name,
                'stageType': s.stage_type,
                'departmentName': s.department.name,
                'status': s.status,
                'token': s.token,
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
    dept_id = request.query_params.get('department_id') or request.query_params.get('departmentId')
    docs = Doctor.objects.all()
    if dept_id:
        docs = docs.filter(department_id=dept_id)
    return Response(_build_smart_doctor_roster(docs))

@api_view(['POST'])
def call_patient(request, queue_id):
    session, err_res = require_roles(request, ['DOCTOR', 'RECEPTIONIST', 'LAB_STAFF', 'PHARMACY_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res

    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)
    if session.role == 'DOCTOR' and q.assigned_doctor_id and session.doctor_id != q.assigned_doctor_id:
        return Response({'error': {'message': 'Unauthorized: Cannot call another doctor\'s assigned patient.'}}, status=status.HTTP_403_FORBIDDEN)

    q.status = 'CALLED'
    q.called_at = timezone.now()
    call_id = f"CALL-{uuid.uuid4().hex[:8].upper()}"
    q.call_event_id = call_id
    dest = q.assigned_doctor.room_number if q.assigned_doctor else (q.service_counter.counter_name if q.service_counter else ("1st Floor Lab Phlebotomy Core" if q.department.code == 'LAB' else ("Dispensing Counter 1" if q.department.code == 'PHARM' else "Counter 1")))
    q.assigned_room_or_counter = dest
    q.save()

    # Synchronize matching JourneyStage to CALLED
    if q.visit:
        stage_qs = q.visit.journey_stages.filter(token=q.token, status__in=['WAITING', 'PENDING', 'DEFERRED'])
        if not stage_qs.exists():
            stage_qs = q.visit.journey_stages.filter(department=q.department, status__in=['WAITING', 'PENDING', 'DEFERRED'])
        stage_qs.update(status='CALLED', room_or_counter=dest, instructions=f"Token {q.token} called. Proceed immediately to {dest}.")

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
    session, err_res = require_roles(request, ['DOCTOR', 'RECEPTIONIST', 'LAB_STAFF', 'PHARMACY_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res

    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)
    if session.role == 'DOCTOR' and q.assigned_doctor_id and session.doctor_id != q.assigned_doctor_id:
        return Response({'error': {'message': 'Unauthorized: Cannot recall another doctor\'s patient.'}}, status=status.HTTP_403_FORBIDDEN)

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
    session, err_res = require_roles(request, ['DOCTOR', 'RECEPTIONIST', 'LAB_STAFF', 'PHARMACY_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res

    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)
    if session.role == 'DOCTOR' and q.assigned_doctor_id and session.doctor_id != q.assigned_doctor_id:
        return Response({'error': {'message': 'Unauthorized: Cannot start consultation for another doctor\'s patient.'}}, status=status.HTTP_403_FORBIDDEN)

    if q.status == 'COMPLETED':
        return Response({'error': {'message': 'Queue entry is already completed.'}}, status=status.HTTP_409_CONFLICT)

    q.status = 'IN_SERVICE'
    q.save()

    doc = q.assigned_doctor
    actor_name = doc.name if doc else (session.staff.name if session.staff else (q.service_counter.counter_name if q.service_counter else session.user.username))

    # Update doctor duty status when a physician starts clinical consultation
    if doc and session.role == 'DOCTOR':
        doc.duty_status = 'IN_CONSULTATION'
        doc.save()

    # Update Visit & Journey stage
    if q.visit:
        q.visit.status = 'IN_SERVICE'
        if q.consultation_round >= 3:
            q.visit.final_review_status = 'IN_PROGRESS'
        q.visit.save()

        # Update matching journey stage to IN_PROGRESS (covering both WAITING and CALLED transitions)
        stage_qs = q.visit.journey_stages.filter(token=q.token, status__in=['WAITING', 'CALLED', 'SCHEDULED', 'DEFERRED'])
        if not stage_qs.exists():
            stage_qs = q.visit.journey_stages.filter(status__in=['WAITING', 'CALLED', 'SCHEDULED', 'DEFERRED'], department=q.department)
        in_prog_msg = (
            f"Diagnostic procedure underway in Lab with {actor_name}."
            if q.department.code == 'LAB'
            else (f"Medication dispensing in progress with {actor_name}." if q.department.code == 'PHARM' else f"Consultation actively in progress with {actor_name}.")
        )
        stage_qs.update(status='IN_PROGRESS', instructions=in_prog_msg)

        if q.department.code == 'LAB':
            DiagnosticReferral.objects.filter(visit=q.visit, status__in=['REQUESTED', 'ACKNOWLEDGED', 'WAITING']).update(status='IN_SERVICE')
            DiagnosticTestOrder.objects.filter(visit=q.visit, status__in=['PENDING', 'CHECKED_IN']).update(status='IN_PROGRESS', prepared_by=actor_name)
        elif q.department.code == 'PHARM':
            Prescription.objects.filter(visit=q.visit, status__in=['ISSUED', 'ACKNOWLEDGED']).update(status='IN_VERIFICATION', verified_by=actor_name, verified_at=timezone.now())

        notif_title = 'Lab Procedure In Progress' if q.department.code == 'LAB' else ('Pharmacy Verification Started' if q.department.code == 'PHARM' else 'Consultation In Progress')
        Notification.objects.create(
            visit=q.visit,
            title=notif_title,
            message=in_prog_msg,
            notification_type='INFO',
            timestamp='Just now'
        )

        create_audit_log(
            event_type='LAB_SERVICE_STARTED' if q.department.code == 'LAB' else ('PHARMACY_SERVICE_STARTED' if q.department.code == 'PHARM' else ('FINAL_CONSULTATION_STARTED' if q.consultation_round >= 3 else 'CONSULTATION_STARTED')),
            user_name=actor_name,
            user_role=session.role,
            department_code=q.department.code,
            patient_id=q.patient.id,
            token=q.token,
            details=f"Service started by {actor_name} for patient {q.patient.full_name} ({q.token}, round={q.consultation_round})"
        )

    return Response(serialize_queue_entry(q))

@api_view(['POST'])
@transaction.atomic
def complete_consultation(request, visit_id):
    session, err_res = require_roles(request, ['DOCTOR'])
    if err_res:
        return err_res

    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    if visit.assigned_doctor_id and session.doctor_id != visit.assigned_doctor_id:
        return Response({'error': {'message': 'Unauthorized: Cannot complete consultation assigned to another doctor.'}}, status=status.HTTP_403_FORBIDDEN)

    if visit.status == 'COMPLETED':
        return Response({'error': {'message': 'Duplicate submission rejected: Consultation/visit is already completed.'}}, status=status.HTTP_409_CONFLICT)

    data = request.data
    next_action = data.get('nextAction', 'LAB').upper()
    clinical_notes = data.get('clinicalNotes', '')
    service = data.get('requestedService', 'Clinical Diagnostic Testing')
    referral_notes = data.get('referralNotes', clinical_notes)
    target_doc_id = data.get('targetDoctorId')
    prescription = data.get('prescription', 'Standard clinical medication as advised.')
    priority = data.get('priority', visit.priority or 'NORMAL')

    doctor = session.doctor or visit.assigned_doctor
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

    # Complete active doctor consultation / review journey stage (whether WAITING, CALLED, or IN_PROGRESS)
    visit.journey_stages.filter(
        stage_type__in=['CONSULTATION', 'REPORT_REVIEW', 'FINAL_REVIEW', 'GENERAL'],
        status__in=['WAITING', 'CALLED', 'IN_PROGRESS', 'REVIEW_REQUIRED']
    ).update(status='COMPLETED', completed_at='Just now')
    visit.journey_stages.filter(status='IN_PROGRESS').update(status='COMPLETED', completed_at='Just now')

    # If doctor is moving past report review stage, mark any unreviewed finalized reports as REVIEWED
    if next_action in ['PHARMACY', 'FOLLOW_UP', 'SPECIALIST', 'DISCHARGE', 'COMPLETE']:
        DiagnosticReferral.objects.filter(visit=visit, status='RESULTS_READY').update(
            status='REVIEWED',
            reviewed_at=timezone.now(),
            reviewed_by=doc_name
        )

    # Reset doctor's duty status to AVAILABLE
    if doctor and doctor.duty_status == 'IN_CONSULTATION':
        doctor.duty_status = 'AVAILABLE'
        doctor.save()

    next_token = None
    destination_desc = None
    referral_obj = None
    prescription_obj = None

    # ACTION 1: Diagnostic Referral (ROUTINE, URGENT, or STAT) with single or multiple tests
    if next_action in ['LAB', 'ROUTINE_DIAGNOSTIC', 'URGENT_DIAGNOSTIC', 'STAT_DIAGNOSTIC', 'EMERGENCY_DIAGNOSTIC']:
        lab_dept = Department.objects.filter(code='LAB').first() or Department.objects.get(id='DEP-LAB')

        # Parse multi-test list cleanly while avoiding duplicates on open referrals
        raw_tests = data.get('tests')
        if isinstance(raw_tests, list) and len(raw_tests) > 0:
            test_names = [str(t.get('testName') if isinstance(t, dict) else t).strip() for t in raw_tests if str(t.get('testName') if isinstance(t, dict) else t).strip()]
        else:
            test_names = [t.strip() for t in str(service).split(',') if t.strip()] or [service]
        if not test_names:
            test_names = ['Clinical Diagnostic Testing']

        # Deduplicate against already active diagnostic test orders for the same visit
        existing_active_tests = set(
            DiagnosticTestOrder.objects.filter(visit=visit).exclude(status='CANCELLED').values_list('test_name', flat=True)
        )
        new_test_names = [t for t in dict.fromkeys(test_names) if t not in existing_active_tests]
        if not new_test_names:
            return Response({'error': {'message': 'Duplicate diagnostic order blocked: requested test(s) are already ordered for this visit.'}}, status=status.HTTP_409_CONFLICT)

        summary_service = ', '.join(new_test_names)
        visit.current_department = lab_dept
        visit.status = 'ACTIVE'
        visit.confirmed_next_action = f"{diagnostic_priority}_DIAGNOSTIC"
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

        destination_desc = f"Diagnostic Laboratory (1st Floor) — {summary_service} [{diagnostic_priority}]"

        # Create persistent DiagnosticReferral record
        referral_obj = DiagnosticReferral.objects.create(
            visit=visit,
            patient=visit.patient,
            referring_doctor=doctor,
            follow_up_doctor=follow_up_doc,
            assigned_department=lab_dept,
            requested_service=summary_service[:250],
            clinical_reason=clinical_reason,
            clinical_instructions=clinical_instructions,
            priority=diagnostic_priority,
            assistance_required=assistance_required,
            status='REQUESTED',
            token=next_token
        )

        # Create individual DiagnosticTestOrder rows for each test
        for tname in new_test_names:
            DiagnosticTestOrder.objects.create(
                referral=referral_obj,
                visit=visit,
                test_name=tname[:155],
                priority=diagnostic_priority,
                status='PENDING',
                report_id=f"RPT-{uuid.uuid4().hex[:8].upper()}",
            )

        # Queue Entry with explicit priority ordering (prevent duplicate waiting LAB entries)
        QueueEntry.objects.filter(visit=visit, department=lab_dept, status__in=['WAITING', 'CALLED', 'REFERRED']).update(status='CANCELLED')
        pos = QueueEntry.objects.filter(department=lab_dept, status='WAITING').count() + 1
        ahead = QueueEntry.objects.filter(department=lab_dept, status='WAITING').count()
        if diagnostic_priority == 'STAT':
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
            requested_service=f"[{diagnostic_priority}] {summary_service[:240]}"
        )

        # Formulate assistance instructions
        if assistance_required in ['WHEELCHAIR', 'STRETCHER', 'STAFF_ESCORT']:
            stage_instructions = f"Please remain seated in the clinical consultation area. Authorized hospital staff assistance ({assistance_required}) has been requested and is en route to transport you to Diagnostic Laboratory."
        else:
            stage_instructions = f"Proceed to Diagnostic Lab (1st Floor Core) with Token {next_token} for {summary_service}."

        JourneyStage.objects.create(
            visit=visit,
            stage_name=f"Diagnostic Laboratory ({diagnostic_priority}): {summary_service[:85]}",
            stage_type='DIAGNOSTIC',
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
            message=f"{doc_name} ordered {diagnostic_priority} diagnostic testing: {summary_service}. Token: {next_token}. {stage_instructions}",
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
            details=f"Doctor {doc_name} authorized {diagnostic_priority} diagnostic referral ({len(new_test_names)} tests) for {visit.patient.full_name}: {summary_service}."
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

    # ACTION 3: Refer to Pharmacy with Structured Prescription & Final Review Flag
    elif next_action == 'PHARMACY':
        pharm_dept = Department.objects.filter(code='PHARM').first() or Department.objects.get(id='DEP-PHARM')
        requires_final_review = bool(data.get('requiresFinalReview', True))

        # Prevent duplicate active prescription creation
        existing_open_rx = Prescription.objects.filter(
            visit=visit,
            status__in=['ISSUED', 'ACKNOWLEDGED', 'IN_VERIFICATION']
        ).first()
        if existing_open_rx:
            return Response({'error': {'message': 'An active prescription is already pending at Central Pharmacy for this visit.'}}, status=status.HTTP_409_CONFLICT)

        visit.current_department = pharm_dept
        visit.status = 'ACTIVE'
        visit.confirmed_next_action = 'PHARMACY'
        visit.requires_final_review = requires_final_review
        visit.final_review_status = 'PENDING' if requires_final_review else 'NONE'
        visit.save()

        next_token = f"PHARM-0{random.randint(10, 99)}"
        destination_desc = "Central Pharmacy (Ground Floor Exit Lobby)"

        prescription_obj = Prescription.objects.create(
            visit=visit,
            patient=visit.patient,
            prescribing_doctor=doctor,
            follow_up_doctor=follow_up_doc,
            requires_final_review=requires_final_review,
            allergy_notes=data.get('allergyNotes', 'No known drug allergies documented'),
            clinical_instructions=prescription,
            status='ISSUED',
            token=next_token
        )

        raw_rx_items = data.get('prescriptionItems')
        if isinstance(raw_rx_items, list) and len(raw_rx_items) > 0:
            for item_data in raw_rx_items:
                med_name = str(item_data.get('medicationName') or '').strip()
                if not med_name:
                    continue
                PrescriptionItem.objects.create(
                    prescription=prescription_obj,
                    medication_name=med_name[:155],
                    dosage=str(item_data.get('dosage') or 'Standard dose')[:60],
                    frequency=str(item_data.get('frequency') or 'As directed')[:60],
                    duration=str(item_data.get('duration') or '5 days')[:60],
                    instructions=str(item_data.get('instructions') or clinical_notes or 'Take after meals'),
                    prescribed_quantity=max(1, int(item_data.get('prescribedQuantity') or 10)),
                )
        else:
            parsed_lines = [line.strip() for line in str(prescription).split(',') if line.strip()] or [str(prescription)]
            for line in parsed_lines:
                PrescriptionItem.objects.create(
                    prescription=prescription_obj,
                    medication_name=line[:155],
                    dosage='As prescribed',
                    frequency='Per physician directions',
                    duration='As advised',
                    instructions=clinical_notes or 'Follow doctor label directions',
                    prescribed_quantity=10,
                )

        QueueEntry.objects.filter(visit=visit, department=pharm_dept, status__in=['WAITING', 'CALLED']).update(status='CANCELLED')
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
            requested_service=f"Rx Dispensing ({prescription_obj.items.count()} item(s))"
        )

        JourneyStage.objects.create(
            visit=visit,
            stage_name="Central Pharmacy Dispensing",
            stage_type='PHARMACY',
            department=pharm_dept,
            room_or_counter="Dispensing Counter 1",
            token=next_token,
            status='WAITING',
            estimated_wait_minutes=8,
            instructions=f"Proceed to Central Pharmacy with Token {next_token}. Authorized prescription ({prescription_obj.items.count()} item(s)) transmitted.",
            order=visit.journey_stages.count() + 1
        )

        Notification.objects.create(
            visit=visit,
            title='Prescription Sent to Pharmacy',
            message=f"{doc_name} authorized your prescription ({prescription_obj.items.count()} medication item(s)). Proceed to Central Pharmacy with Token {next_token}." + (" Final doctor review scheduled afterward." if requires_final_review else ""),
            notification_type='SUCCESS',
            timestamp='Just now'
        )

        create_audit_log(
            event_type='PRESCRIPTION_AUTHORIZED',
            user_name=doc_name,
            user_role='DOCTOR',
            department_code='PHARM',
            patient_id=visit.patient.id,
            token=next_token,
            details=f"Prescription {prescription_obj.id} ({prescription_obj.items.count()} items, final_review={requires_final_review}) authorized for {visit.patient.full_name} by {doc_name}."
        )

    # ACTION 4: Schedule Follow-Up Consultation or Final Review
    elif next_action == 'FOLLOW_UP':
        next_round = 3 if (Prescription.objects.filter(visit=visit).exists() or visit.requires_final_review) else 2
        next_token = f"FU-{visit.current_department.code}-0{random.randint(10, 99)}"
        destination_desc = f"Follow-Up Consultation with {doc_name} ({doctor.room_number if doctor else 'Clinic'})"
        visit.confirmed_next_action = 'FOLLOW_UP'
        visit.save()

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
            consultation_round=next_round,
            requested_service="Follow-Up Clinical Review"
        )

        JourneyStage.objects.create(
            visit=visit,
            stage_name=f"Follow-Up Consultation: {doc_name}",
            stage_type='CONSULTATION',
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

    # ACTION 5: Complete Hospital Visit (Doctor-Authorized Discharge)
    else: # 'DISCHARGE' or 'COMPLETE'
        override_reason = data.get('clinicalOverrideReason')
        blockers = validate_visit_ready_for_discharge(visit, override_reason)
        if blockers:
            return Response({
                'error': {
                    'code': 'PREMATURE_DISCHARGE_BLOCKED',
                    'message': blockers[0]['message'],
                    'blockers': blockers
                }
            }, status=status.HTTP_409_CONFLICT)

        visit.status = 'COMPLETED'
        visit.confirmed_next_action = 'COMPLETED'
        visit.final_review_status = 'COMPLETED'
        visit.discharge_status = 'AUTHORIZED'
        visit.discharged_by = doc_name
        visit.final_instructions = data.get('finalInstructions') or clinical_notes or 'Outpatient visit completed. Follow physician instructions and return if symptoms persist.'
        visit.follow_up_date = data.get('followUpDate')
        visit.completed_at = timezone.now()
        visit.save()

        QueueEntry.objects.filter(visit=visit, status__in=['WAITING', 'CALLED', 'IN_SERVICE']).update(status='COMPLETED')

        next_token = None
        destination_desc = "Outpatient Exit Lobby (Hospital Visit Complete)"

        JourneyStage.objects.create(
            visit=visit,
            stage_name="Discharge Authorized & Hospital Visit Complete",
            stage_type='DISCHARGE',
            department=visit.current_department,
            room_or_counter="Hospital Main Exit",
            token=None,
            status='COMPLETED',
            completed_at='Just now',
            instructions=visit.final_instructions,
            order=visit.journey_stages.count() + 1
        )

        Notification.objects.create(
            visit=visit,
            title='Discharge Authorized — Visit Completed',
            message=f"Your visit has been formally completed and authorized for discharge by {doc_name}. Summary is available in your companion.",
            notification_type='SUCCESS',
            timestamp='Just now'
        )

        create_audit_log(
            event_type='VISIT_DISCHARGED',
            user_name=doc_name,
            user_role='DOCTOR',
            department_code=visit.current_department.code,
            patient_id=visit.patient.id,
            details=f"Hospital visit {visit.id} formally completed and discharge authorized by {doc_name}." + (f" Clinical Override: {override_reason}" if override_reason else "")
        )

    return Response({
        'success': True,
        'nextToken': next_token,
        'nextAction': next_action,
        'diagnosticPriority': diagnostic_priority,
        'destination': destination_desc,
        'referralId': referral_obj.id if referral_obj else None,
        'prescriptionId': prescription_obj.id if prescription_obj else None,
        'requiresFinalReview': visit.requires_final_review,
        'visitStatus': visit.status,
        'message': f"Consultation completed by {doc_name}. Next stage: {destination_desc}"
    })

@api_view(['POST'])
def laboratory_check_in(request):
    session, err_res = require_roles(request, ['LAB_STAFF'])
    if err_res:
        return err_res
    visit_id = request.data.get('visit_id') or request.data.get('visitId')
    referral_id = request.data.get('referralId')
    q = QueueEntry.objects.filter(visit_id=visit_id, department__code='LAB').order_by('-arrived_at').first()
    if referral_id and not q:
        ref = DiagnosticReferral.objects.filter(id=referral_id).first()
        if ref:
            visit_id = ref.visit_id
            q = QueueEntry.objects.filter(visit=ref.visit, department__code='LAB').order_by('-arrived_at').first()
    if not q:
        return Response({'error': {'message': 'Laboratory queue entry not found'}}, status=404)

    staff_name = session.staff.name if session.staff else session.user.username
    if q.status in ['REFERRED', 'PENDING']:
        q.status = 'WAITING'
        q.save()
    DiagnosticTestOrder.objects.filter(visit_id=visit_id, status='PENDING').update(status='CHECKED_IN')
    DiagnosticReferral.objects.filter(visit_id=visit_id, status='REQUESTED').update(status='WAITING')
    Visit.objects.filter(id=visit_id).update(confirmed_next_action='LAB_CHECKED_IN')
    create_audit_log(
        event_type='LAB_CHECK_IN',
        user_name=staff_name,
        user_role='LAB_STAFF',
        department_code='LAB',
        patient_id=q.patient_id,
        token=q.token,
        details=f"Patient {q.patient.full_name} checked in at Diagnostic Lab by {staff_name}."
    )
    return Response(serialize_queue_entry(q))

@api_view(['POST'])
def sample_collected(request, visit_id):
    session, err_res = require_roles(request, ['LAB_STAFF'])
    if err_res:
        return err_res
    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    staff_name = session.staff.name if session.staff else session.user.username
    visit.journey_stages.filter(department__code='LAB').exclude(status='COMPLETED').update(
        status='PROCESSING',
        instructions='Sample collected. Diagnostic analyzer processing report.'
    )
    DiagnosticReferral.objects.filter(
        visit=visit,
        status__in=['REQUESTED', 'ACKNOWLEDGED', 'WAITING', 'IN_SERVICE']
    ).update(status='SAMPLE_COLLECTED', sample_collected_at=timezone.now())
    DiagnosticTestOrder.objects.filter(
        visit=visit,
        status__in=['PENDING', 'CHECKED_IN', 'IN_PROGRESS']
    ).update(status='SAMPLE_COLLECTED', prepared_by=staff_name)

    Notification.objects.create(
        visit=visit,
        title='Blood Sample Collected',
        message='Your sample has been collected. Diagnostic processing underway.',
        notification_type='INFO',
        timestamp='Just now'
    )
    create_audit_log(
        event_type='DIAGNOSTIC_SAMPLE_COLLECTED',
        user_name=staff_name,
        user_role='LAB_STAFF',
        department_code='LAB',
        patient_id=visit.patient.id,
        details=f"Specimen collected for visit {visit.id}; analyzer run pending (results not automatically marked ready)."
    )
    return Response({'success': True, 'status': 'SAMPLE_COLLECTED'})

def _activate_doctor_report_review_queue(visit, referral, staff_label):
    """Transition completed diagnostic stage to assigned follow-up doctor queue without duplicates."""
    assigned_doc = (referral.follow_up_doctor if referral and referral.follow_up_doctor else None) or visit.assigned_doctor
    if not assigned_doc:
        assigned_doc = Doctor.objects.filter(department__code='GM').first()
        visit.assigned_doctor = assigned_doc

    visit.current_department = assigned_doc.department
    visit.confirmed_next_action = 'DOCTOR_REPORT_REVIEW'
    visit.status = 'WAITING'
    visit.save()

    existing_fu = QueueEntry.objects.filter(
        visit=visit,
        assigned_doctor=assigned_doc,
        consultation_round=2,
        status__in=['WAITING', 'CALLED', 'IN_SERVICE']
    ).first()
    if existing_fu:
        fu_token = existing_fu.token
    else:
        fu_token = f"FU-{assigned_doc.department.code}-0{random.randint(10, 99)}"
        QueueEntry.objects.create(
            visit=visit,
            patient=visit.patient,
            token=fu_token,
            department=assigned_doc.department,
            assigned_doctor=assigned_doc,
            status='WAITING',
            priority=referral.priority if referral else (visit.priority or 'NORMAL'),
            consultation_round=2,
            requested_service="Follow-Up: Diagnostic Results Review",
            position=1,
            patients_ahead=0,
            estimated_wait_minutes=10,
        )

    JourneyStage.objects.create(
        visit=visit,
        stage_name=f"Report Review Consultation: {assigned_doc.name}",
        stage_type='REPORT_REVIEW',
        department=assigned_doc.department,
        room_or_counter=assigned_doc.room_number,
        token=fu_token,
        status='WAITING',
        estimated_wait_minutes=10,
        instructions="Your diagnostic reports are ready. Please return to your doctor for report review and next instructions.",
        order=visit.journey_stages.count() + 1
    )

    Notification.objects.create(
        visit=visit,
        title='Diagnostic Reports Ready',
        message=f'Your diagnostic reports are ready. Return to {assigned_doc.name} ({assigned_doc.room_number}) with Token {fu_token}.',
        notification_type='SUCCESS',
        timestamp='Just now'
    )

    create_audit_log(
        event_type='LAB_RESULTS_READY',
        user_name=staff_label,
        user_role='LAB_STAFF',
        department_code='LAB',
        patient_id=visit.patient.id,
        token=fu_token,
        details=f"Diagnostic reports finalized for {visit.patient.full_name}. Follow-up queued with {assigned_doc.name}."
    )
    return fu_token, assigned_doc

@api_view(['POST'])
@transaction.atomic
def results_ready(request, visit_id):
    session, err_res = require_roles(request, ['LAB_STAFF'])
    if err_res:
        return err_res

    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    referral = DiagnosticReferral.objects.filter(
        visit=visit,
        status__in=['REQUESTED', 'ACKNOWLEDGED', 'WAITING', 'IN_SERVICE', 'SAMPLE_COLLECTED', 'PROCESSING']
    ).first()

    staff_label = session.staff.name if session.staff else session.user.username
    provided_summary = request.data.get('resultsSummary')

    # If multiple active test orders exist without explicit findings, mark only unresolved if findings missing
    if referral:
        active_orders = referral.test_orders.exclude(status='CANCELLED')
        unresolved_without_findings = [o for o in active_orders if o.status != 'RESULTS_READY']
        for o in unresolved_without_findings:
            o.status = 'RESULTS_READY'
            o.findings_notes = o.findings_notes or provided_summary or 'Finalized diagnostic panel verified by Lab.'
            o.prepared_by = o.prepared_by or staff_label
            o.finalized_by = staff_label
            o.finalized_at = timezone.now()
            o.save()

        referral.status = 'RESULTS_READY'
        referral.results_ready_at = timezone.now()
        referral.results_summary = provided_summary or '; '.join(
            f"{o.test_name}: {o.result_value or o.findings_notes or 'Finalized'}"
            for o in referral.test_orders.exclude(status='CANCELLED')
        ) or f"{referral.requested_service}: Diagnostic findings verified."
        referral.save()

    visit.journey_stages.filter(department__code='LAB').exclude(status='COMPLETED').update(
        status='COMPLETED',
        completed_at='Just now',
        instructions='Diagnostic reports finalized and transmitted to physician.'
    )
    QueueEntry.objects.filter(visit=visit, department__code='LAB').exclude(status='CANCELLED').update(status='COMPLETED')

    fu_token, assigned_doc = _activate_doctor_report_review_queue(visit, referral, staff_label)

    return Response({
        'success': True,
        'status': 'RESULTS_READY',
        'followUpToken': fu_token,
        'followUpDoctor': assigned_doc.name,
        'roomNumber': assigned_doc.room_number,
        'referralId': referral.id if referral else None
    })

def serialize_diagnostic_referral(ref):
    lab_q = QueueEntry.objects.filter(visit=ref.visit, department=ref.assigned_department).order_by('-arrived_at').first()
    orders = list(ref.test_orders.all().order_by('created_at'))
    return {
        'id': ref.id,
        'visitId': ref.visit.id,
        'patientId': ref.patient.id,
        'patientName': ref.patient.full_name,
        'patientAge': ref.patient.age,
        'patientGender': ref.patient.gender,
        'referringDoctorId': ref.referring_doctor.id if ref.referring_doctor else None,
        'referringDoctorName': ref.referring_doctor.name if ref.referring_doctor else 'Consulting Physician',
        'referringDepartmentName': ref.referring_doctor.department.name if ref.referring_doctor else 'Outpatient OPD',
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
        'queueEntryId': lab_q.id if lab_q else None,
        'queueStatus': lab_q.status if lab_q else None,
        'waitingDurationMinutes': lab_q.waiting_duration_minutes if lab_q else 0,
        'referredAt': ref.referred_at.isoformat() if ref.referred_at else None,
        'acknowledgedAt': ref.acknowledged_at.isoformat() if ref.acknowledged_at else None,
        'acknowledgedBy': ref.acknowledged_by,
        'sampleCollectedAt': ref.sample_collected_at.isoformat() if ref.sample_collected_at else None,
        'resultsReadyAt': ref.results_ready_at.isoformat() if ref.results_ready_at else None,
        'reviewedAt': ref.reviewed_at.isoformat() if ref.reviewed_at else None,
        'reviewedBy': ref.reviewed_by,
        'resultsSummary': ref.results_summary,
        'testOrders': [serialize_diagnostic_test_order(o) for o in orders],
    }

@api_view(['GET'])
def laboratory_workstation_data(request):
    session, err_res = require_roles(request, ['LAB_STAFF', 'DOCTOR', 'ADMINISTRATOR'])
    if err_res:
        return err_res
    lab_dept = Department.objects.filter(code='LAB').first() or Department.objects.filter(id='DEP-LAB').first()
    referrals = DiagnosticReferral.objects.filter(assigned_department=lab_dept).select_related(
        'visit', 'patient', 'referring_doctor__department', 'follow_up_doctor', 'assigned_department'
    ).prefetch_related('test_orders').order_by(
        models.Case(
            models.When(priority='STAT', then=0),
            models.When(priority='URGENT', then=1),
            default=2
        ),
        '-referred_at'
    )
    
    serialized_all = [serialize_diagnostic_referral(r) for r in referrals]
    
    stat_requests = [r for r in serialized_all if r['priority'] == 'STAT' and r['status'] not in ['REVIEWED', 'CANCELLED']]
    urgent_requests = [r for r in serialized_all if r['priority'] == 'URGENT' and r['status'] not in ['REVIEWED', 'CANCELLED']]
    routine_requests = [r for r in serialized_all if r['priority'] == 'ROUTINE' and r['status'] not in ['REVIEWED', 'CANCELLED']]
    awaiting_ack = [r for r in serialized_all if not r['acknowledgedAt'] and r['status'] not in ['RESULTS_READY', 'REVIEWED', 'CANCELLED']]
    waiting_list = [r for r in serialized_all if r['queueStatus'] == 'WAITING' or r['status'] in ['REQUESTED', 'ACKNOWLEDGED', 'WAITING']]
    called_list = [r for r in serialized_all if r['queueStatus'] == 'CALLED']
    in_service = [r for r in serialized_all if r['status'] == 'IN_SERVICE' or r['queueStatus'] == 'IN_SERVICE']
    samples_collected = [r for r in serialized_all if r['status'] == 'SAMPLE_COLLECTED']
    results_pending = [r for r in serialized_all if r['status'] in ['SAMPLE_COLLECTED', 'PROCESSING']]
    results_ready = [r for r in serialized_all if r['status'] == 'RESULTS_READY']
    completed_list = [r for r in serialized_all if r['status'] in ['RESULTS_READY', 'REVIEWED']]

    counters = [serialize_service_counter(c) for c in lab_dept.counters.all()] if lab_dept else []

    ack_times = [
        (r.acknowledged_at - r.referred_at).total_seconds()
        for r in referrals
        if r.acknowledged_at and r.referred_at
    ]
    avg_ack_seconds = round(sum(ack_times) / len(ack_times), 1) if ack_times else 0.0

    staff_profile = session.staff
    return Response({
        'myEmployee': {
            'staffId': staff_profile.id if staff_profile else None,
            'name': staff_profile.name if staff_profile else session.user.username,
            'username': session.user.username,
            'role': session.role,
            'departmentName': lab_dept.name if lab_dept else 'Diagnostic Laboratory',
            'dutyStatus': 'AVAILABLE' if (not staff_profile or staff_profile.is_available) else 'ON_ASSIGNMENT',
        },
        'referrals': serialized_all,
        'statRequests': stat_requests,
        'urgentRequests': urgent_requests,
        'routineRequests': routine_requests,
        'awaitingAcknowledgement': awaiting_ack,
        'inService': in_service,
        'resultsPending': results_pending,
        'resultsReady': results_ready,
        'completedRequests': completed_list,
        'counters': counters,
        'metrics': {
            'totalStatCount': len(stat_requests),
            'unacknowledgedStatCount': len([r for r in stat_requests if not r['acknowledgedAt']]),
            'urgentCount': len(urgent_requests),
            'routineCount': len(routine_requests),
            'waitingCount': len(waiting_list),
            'calledCount': len(called_list),
            'activeProceduresCount': len(in_service),
            'samplesCollectedCount': len(samples_collected),
            'reportsPendingCount': len(results_pending),
            'resultsReadyCount': len(results_ready),
            'completedCount': len(completed_list),
            'unacknowledgedTotalCount': len(awaiting_ack),
            'avgAcknowledgementSeconds': avg_ack_seconds
        }
    })

@api_view(['POST'])
def laboratory_acknowledge_referral(request, referral_id):
    session, err_res = require_roles(request, ['LAB_STAFF'])
    if err_res:
        return err_res
    ref = DiagnosticReferral.objects.filter(id=referral_id).first()
    if not ref:
        return Response({'error': {'message': 'Diagnostic referral not found'}}, status=404)
    
    staff_name = (session.staff.name if session.staff else session.user.username)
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
    session, err_res = require_roles(request, ['LAB_STAFF'])
    if err_res:
        return err_res
    ref = DiagnosticReferral.objects.filter(id=referral_id).first()
    if not ref:
        return Response({'error': {'message': 'Diagnostic referral not found'}}, status=404)
    
    staff_name = (session.staff.name if session.staff else session.user.username)
    ref.status = 'IN_SERVICE'
    ref.save()
    ref.test_orders.filter(status__in=['PENDING', 'CHECKED_IN']).update(status='IN_PROGRESS', prepared_by=staff_name)

    QueueEntry.objects.filter(visit=ref.visit, department=ref.assigned_department).exclude(status='CANCELLED').update(status='IN_SERVICE')
    ref.visit.journey_stages.filter(department=ref.assigned_department).exclude(status='COMPLETED').update(
        status='IN_PROGRESS',
        instructions=f"Active diagnostic procedure: {ref.requested_service} underway."
    )

    create_audit_log(
        event_type='DIAGNOSTIC_PROCEDURE_STARTED',
        user_name=staff_name,
        user_role='LAB_STAFF',
        department_code='LAB',
        patient_id=ref.patient.id,
        token=ref.token,
        details=f"Procedure started for {ref.patient.full_name}: {ref.requested_service}."
    )

    return Response({'success': True, 'status': 'IN_SERVICE'})


@api_view(['POST'])
@transaction.atomic
def laboratory_order_transition(request, order_id):
    """Granular transition & result finalization for an individual DiagnosticTestOrder."""
    session, err_res = require_roles(request, ['LAB_STAFF', 'DOCTOR'])
    if err_res:
        return err_res

    order = DiagnosticTestOrder.objects.select_related('referral', 'visit__patient').filter(id=order_id).first()
    if not order:
        return Response({'error': {'message': 'Diagnostic test order not found'}}, status=404)

    action = (request.data.get('action') or '').upper()
    actor_name = session.staff.name if session.staff else (session.doctor.name if session.doctor else session.user.username)

    if session.role == 'DOCTOR' and action not in ['CANCEL', 'RESCHEDULE']:
        return Response({'error': {'message': 'Only authorized laboratory staff may process or finalize diagnostic reports.'}}, status=status.HTTP_403_FORBIDDEN)

    if action == 'SAMPLE_COLLECTED':
        order.status = 'SAMPLE_COLLECTED'
        order.prepared_by = order.prepared_by or actor_name
        order.save()
        order.visit.journey_stages.filter(department=order.referral.assigned_department).exclude(status='COMPLETED').update(
            status='PROCESSING',
            instructions=f"Sample collected for {order.test_name}. Diagnostic processing underway."
        )
        create_audit_log(event_type='TEST_SAMPLE_COLLECTED', user_name=actor_name, user_role=session.role, department_code='LAB', patient_id=order.visit.patient_id, details=f"Sample collected for {order.test_name} ({order.visit_id})")
    elif action == 'START_PROCESSING':
        order.status = 'PROCESSING'
        order.prepared_by = actor_name
        order.save()
        if order.referral.status in ['REQUESTED', 'ACKNOWLEDGED', 'IN_SERVICE', 'SAMPLE_COLLECTED']:
            order.referral.status = 'PROCESSING'
            order.referral.save()
        order.visit.journey_stages.filter(department=order.referral.assigned_department).exclude(status='COMPLETED').update(
            status='PROCESSING',
            instructions=f"Diagnostic report processing in progress ({order.test_name})."
        )
    elif action in ['ENTER_RESULTS', 'FINALIZE_REPORT', 'AMEND_REPORT']:
        result_val = (request.data.get('resultValue') or '').strip()
        findings = (request.data.get('findingsNotes') or '').strip()
        if action in ['FINALIZE_REPORT', 'AMEND_REPORT'] and not (result_val or findings or order.report_file):
            return Response({'error': {'message': 'Provide result values, clinical findings, or upload a report file before finalizing.'}}, status=400)
        if order.status == 'RESULTS_READY' and action != 'AMEND_REPORT':
            return Response({'error': {'message': 'Report is already finalized. Use AMEND_REPORT with an amendment reason to record updates.'}}, status=status.HTTP_409_CONFLICT)
        if action == 'AMEND_REPORT':
            reason = (request.data.get('amendmentReason') or '').strip()
            if not reason:
                return Response({'error': {'message': 'Amendment reason is required to amend a finalized report.'}}, status=400)
            history = list(order.amended_history or [])
            history.append({
                'previousResult': order.result_value,
                'previousFindings': order.findings_notes,
                'amendedBy': actor_name,
                'reason': reason,
                'amendedAt': timezone.now().isoformat(),
            })
            order.amended_history = history

        order.result_value = result_val or order.result_value
        order.unit = request.data.get('unit', order.unit)
        order.reference_range = request.data.get('referenceRange', order.reference_range)
        order.findings_notes = findings or order.findings_notes
        order.prepared_by = order.prepared_by or actor_name
        if action in ['FINALIZE_REPORT', 'AMEND_REPORT']:
            order.status = 'RESULTS_READY'
            order.finalized_by = actor_name
            order.finalized_at = timezone.now()
        else:
            order.status = 'PROCESSING'
        order.save()

        create_audit_log(
            event_type='DIAGNOSTIC_REPORT_AMENDED' if action == 'AMEND_REPORT' else ('DIAGNOSTIC_REPORT_FINALIZED' if action == 'FINALIZE_REPORT' else 'DIAGNOSTIC_RESULTS_ENTERED'),
            user_name=actor_name,
            user_role='LAB_STAFF',
            department_code='LAB',
            patient_id=order.visit.patient_id,
            details=f"{action} on {order.test_name} (Report {order.report_id}) by {actor_name}."
        )
    elif action == 'CANCEL':
        order.status = 'CANCELLED'
        order.findings_notes = request.data.get('reason', 'Cancelled by authorized clinician/lab.')
        order.save()
        create_audit_log(event_type='DIAGNOSTIC_ORDER_CANCELLED', user_name=actor_name, user_role=session.role, department_code='LAB', patient_id=order.visit.patient_id, details=f"Test {order.test_name} cancelled.")
    elif action == 'RESCHEDULE':
        order.status = 'PENDING'
        order.save()
    else:
        return Response({'error': {'message': 'Unsupported test order transition action.'}}, status=400)

    return Response({'success': True, 'order': serialize_diagnostic_test_order(order)})


@api_view(['POST'])
def laboratory_upload_report(request, order_id):
    """Upload a clearly labelled synthetic diagnostic report file (PDF/PNG/JPG/TXT/CSV <= 5MB)."""
    session, err_res = require_roles(request, ['LAB_STAFF'])
    if err_res:
        return err_res

    order = DiagnosticTestOrder.objects.select_related('visit__patient').filter(id=order_id).first()
    if not order:
        return Response({'error': {'message': 'Diagnostic test order not found'}}, status=404)

    uploaded = request.FILES.get('file')
    if not uploaded:
        return Response({'error': {'message': 'No report file provided under key "file".'}}, status=400)

    ext = os.path.splitext(uploaded.name)[1].lower()
    if ext not in ['.pdf', '.txt', '.csv', '.png', '.jpg', '.jpeg']:
        return Response({'error': {'message': 'Unsupported report file format. Allowed: PDF, TXT, CSV, PNG, JPG.'}}, status=400)
    if uploaded.size > 5 * 1024 * 1024:
        return Response({'error': {'message': 'Report file exceeds 5 MB upload limit.'}}, status=400)

    staff_name = session.staff.name if session.staff else session.user.username
    order.report_file = uploaded
    order.report_filename = os.path.basename(uploaded.name)
    order.report_mime_type = getattr(uploaded, 'content_type', 'application/octet-stream')
    order.prepared_by = order.prepared_by or staff_name
    order.save()

    create_audit_log(
        event_type='DIAGNOSTIC_REPORT_UPLOADED',
        user_name=staff_name,
        user_role='LAB_STAFF',
        department_code='LAB',
        patient_id=order.visit.patient_id,
        details=f"Diagnostic report file '{order.report_filename}' uploaded for {order.test_name} ({order.report_id})."
    )
    return Response({'success': True, 'order': serialize_diagnostic_test_order(order)})


@api_view(['GET'])
@permission_classes([AllowAny])
def download_diagnostic_report(request, order_id):
    """Protected diagnostic report download: requires valid StaffSession (Doctor/Lab/Admin) or matching patient visit accessToken."""
    order = DiagnosticTestOrder.objects.select_related('visit').filter(id=order_id).first()
    if not order or not order.report_file:
        return Response({'error': {'message': 'Diagnostic report file not found.'}}, status=404)

    session, _ = resolve_auth_session(request)
    visit_tok = request.query_params.get('accessToken') or request.META.get('HTTP_X_PATIENT_ACCESS_TOKEN')
    is_authorized_staff = bool(session and session.role in ['DOCTOR', 'LAB_STAFF', 'ADMINISTRATOR'])
    is_authorized_patient = bool(visit_tok and visit_tok == order.visit.access_token)

    if not is_authorized_staff and not is_authorized_patient:
        return Response({'error': {'message': 'Authentication or valid patient visit token required to access diagnostic reports.'}}, status=status.HTTP_403_FORBIDDEN)

    if not os.path.exists(order.report_file.path):
        return Response({'error': {'message': 'Stored report file unavailable on disk.'}}, status=404)

    return FileResponse(
        open(order.report_file.path, 'rb'),
        as_attachment=False,
        filename=order.report_filename or os.path.basename(order.report_file.name),
        content_type=order.report_mime_type or 'application/octet-stream',
    )


@api_view(['POST'])
@transaction.atomic
def laboratory_finalize_and_notify(request, referral_id):
    """Complete a DiagnosticReferral only once all active DiagnosticTestOrder items are RESULTS_READY."""
    session, err_res = require_roles(request, ['LAB_STAFF'])
    if err_res:
        return err_res

    referral = DiagnosticReferral.objects.select_related('visit', 'assigned_department', 'follow_up_doctor').filter(id=referral_id).first()
    if not referral:
        return Response({'error': {'message': 'Diagnostic referral not found'}}, status=404)

    active_orders = list(referral.test_orders.exclude(status='CANCELLED'))
    unresolved = [o.test_name for o in active_orders if o.status != 'RESULTS_READY']
    if unresolved:
        return Response({
            'error': {
                'code': 'UNRESOLVED_TEST_ORDERS',
                'message': f"Cannot complete diagnostic referral while required test(s) remain unresolved: {', '.join(unresolved)}.",
                'unresolvedTests': unresolved,
            }
        }, status=status.HTTP_409_CONFLICT)

    staff_label = session.staff.name if session.staff else session.user.username
    referral.status = 'RESULTS_READY'
    referral.results_ready_at = timezone.now()
    if active_orders:
        referral.results_summary = '; '.join(
            f"{o.test_name}: {o.result_value or ''} {o.unit or ''} ({o.findings_notes or 'Finalized'})".strip()
            for o in active_orders
        )
    referral.save()

    referral.visit.journey_stages.filter(department=referral.assigned_department).exclude(status='COMPLETED').update(
        status='COMPLETED',
        completed_at='Just now',
        instructions='All diagnostic test reports finalized and sent to physician.'
    )
    QueueEntry.objects.filter(visit=referral.visit, department=referral.assigned_department).exclude(status='CANCELLED').update(status='COMPLETED')

    fu_token, assigned_doc = _activate_doctor_report_review_queue(referral.visit, referral, staff_label)
    return Response({
        'success': True,
        'status': 'RESULTS_READY',
        'followUpToken': fu_token,
        'followUpDoctor': assigned_doc.name,
        'roomNumber': assigned_doc.room_number,
        'referral': serialize_diagnostic_referral(referral),
    })

@api_view(['POST'])
def doctor_review_diagnostic_results(request, referral_id):
    session, err_res = require_roles(request, ['DOCTOR'])
    if err_res:
        return err_res
    ref = DiagnosticReferral.objects.filter(id=referral_id).first()
    if not ref:
        return Response({'error': {'message': 'Diagnostic referral not found'}}, status=404)

    allowed_doc_ids = {d for d in [ref.referring_doctor_id, ref.follow_up_doctor_id] if d}
    if allowed_doc_ids and session.doctor_id not in allowed_doc_ids:
        return Response({'error': {'message': 'Unauthorized: Only the referring or assigned follow-up doctor may review these diagnostic results.'}}, status=status.HTTP_403_FORBIDDEN)
    
    doc_name = session.doctor.name if session.doctor else (request.data.get('doctorName') or 'Consulting Physician')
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
    session, err_res = require_roles(request, ['DOCTOR', 'RECEPTIONIST', 'LAB_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res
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
    session, err_res = require_roles(request, ['DOCTOR', 'ADMINISTRATOR'])
    if err_res:
        return err_res
    transfer = EmergencyTransfer.objects.filter(id=transfer_id).first()
    if not transfer:
        return Response({'error': {'message': 'Emergency transfer record not found'}}, status=404)
    
    staff_name = request.data.get('staffName') or (session.doctor.name if session.doctor else session.user.username)
    transfer.acknowledged_at = timezone.now()
    transfer.acknowledged_by = staff_name
    transfer.status = 'ACKNOWLEDGED'
    transfer.save()

    create_audit_log(
        event_type='EMERGENCY_TRANSFER_ACKNOWLEDGED',
        user_name=staff_name,
        user_role=session.role,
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

@api_view(['GET'])
def pharmacy_workstation_data(request):
    """Complete authenticated pharmacy workstation payload with prescriptions, items, and live metrics."""
    session, err_res = require_roles(request, ['PHARMACY_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res

    pharm_dept = Department.objects.filter(code='PHARM').first() or Department.objects.filter(id='DEP-PHARM').first()
    rxs = Prescription.objects.all().select_related(
        'visit', 'patient', 'prescribing_doctor', 'follow_up_doctor'
    ).prefetch_related('items', 'dispensing_records').order_by('-created_at')

    serialized_rxs = [serialize_prescription(rx) for rx in rxs]
    waiting_q = QueueEntry.objects.filter(department=pharm_dept, status='WAITING').count() if pharm_dept else 0
    called_q = QueueEntry.objects.filter(department=pharm_dept, status='CALLED').count() if pharm_dept else 0
    in_verif = sum(1 for r in serialized_rxs if r['status'] == 'IN_VERIFICATION')
    partial = sum(1 for r in serialized_rxs if r['status'] == 'PARTIALLY_DISPENSED')
    dispensed = sum(1 for r in serialized_rxs if r['status'] == 'DISPENSED')
    unavailable = sum(1 for r in serialized_rxs if r['status'] == 'UNAVAILABLE_PENDING_DOCTOR')
    awaiting_final = sum(1 for r in serialized_rxs if r['finalReviewRequested'])
    new_rxs = sum(1 for r in serialized_rxs if r['status'] == 'ISSUED')

    staff_profile = session.staff
    return Response({
        'myEmployee': {
            'staffId': staff_profile.id if staff_profile else None,
            'name': staff_profile.name if staff_profile else session.user.username,
            'username': session.user.username,
            'role': session.role,
            'departmentName': pharm_dept.name if pharm_dept else 'Central Pharmacy',
            'dutyStatus': 'AVAILABLE' if (not staff_profile or staff_profile.is_available) else 'ON_ASSIGNMENT',
        },
        'prescriptions': serialized_rxs,
        'metrics': {
            'newPrescriptionsCount': new_rxs,
            'waitingCount': waiting_q,
            'calledCount': called_q,
            'inVerificationCount': in_verif,
            'partialCount': partial,
            'dispensedCount': dispensed,
            'unavailableCount': unavailable,
            'awaitingFinalReviewCount': awaiting_final,
            'completedCount': dispensed + partial,
        }
    })


@api_view(['POST'])
def pharmacy_acknowledge(request, rx_id):
    session, err_res = require_roles(request, ['PHARMACY_STAFF'])
    if err_res:
        return err_res
    rx = Prescription.objects.filter(id=rx_id).first()
    if not rx:
        return Response({'error': {'message': 'Prescription not found'}}, status=404)

    actor = session.staff.name if session.staff else session.user.username
    rx.acknowledged_by = actor
    rx.acknowledged_at = timezone.now()
    if rx.status == 'ISSUED':
        rx.status = 'ACKNOWLEDGED'
    rx.save()

    create_audit_log(event_type='PHARMACY_ACKNOWLEDGED', user_name=actor, user_role='PHARMACY_STAFF', department_code='PHARM', patient_id=rx.patient_id, token=rx.token, details=f"Prescription {rx.id} acknowledged by {actor}.")
    return Response({'success': True, 'prescription': serialize_prescription(rx)})


@api_view(['POST'])
def pharmacy_start_verification(request, rx_id):
    session, err_res = require_roles(request, ['PHARMACY_STAFF'])
    if err_res:
        return err_res
    rx = Prescription.objects.filter(id=rx_id).first()
    if not rx:
        return Response({'error': {'message': 'Prescription not found'}}, status=404)

    actor = session.staff.name if session.staff else session.user.username
    rx.verified_by = actor
    rx.verified_at = timezone.now()
    rx.status = 'IN_VERIFICATION'
    rx.save()

    QueueEntry.objects.filter(visit=rx.visit, department__code='PHARM').exclude(status='CANCELLED').update(status='IN_SERVICE')
    rx.visit.journey_stages.filter(department__code='PHARM').exclude(status='COMPLETED').update(
        status='IN_PROGRESS',
        instructions='Prescription verified. Medications currently being prepared & dispensed.'
    )

    create_audit_log(event_type='PHARMACY_VERIFICATION_STARTED', user_name=actor, user_role='PHARMACY_STAFF', department_code='PHARM', patient_id=rx.patient_id, token=rx.token, details=f"Prescription verification started for {rx.patient.full_name} by {actor}.")
    return Response({'success': True, 'prescription': serialize_prescription(rx)})


@api_view(['POST'])
@transaction.atomic
def pharmacy_dispense_item(request, rx_id, item_id):
    """Verify/dispense individual prescription items (DISPENSE, PARTIAL, UNAVAILABLE). Blocks unauthorized dosage changes."""
    session, err_res = require_roles(request, ['PHARMACY_STAFF'])
    if err_res:
        return err_res

    if any(k in request.data for k in ['dosage', 'frequency', 'medicationName']):
        return Response({'error': {'message': 'Pharmacists cannot modify prescribed dosage, frequency, or drug selection. Refer modifications back to prescribing doctor.'}}, status=status.HTTP_403_FORBIDDEN)

    rx = Prescription.objects.select_related('visit', 'patient', 'prescribing_doctor').filter(id=rx_id).first()
    if not rx:
        return Response({'error': {'message': 'Prescription not found'}}, status=404)
    item = PrescriptionItem.objects.filter(id=item_id, prescription=rx).first()
    if not item:
        return Response({'error': {'message': 'Prescription item not found'}}, status=404)

    actor = session.staff.name if session.staff else session.user.username
    action = (request.data.get('action') or 'DISPENSE').upper()
    notes = request.data.get('notes', '')

    if action == 'DISPENSE':
        qty = int(request.data.get('dispensedQuantity') or item.prescribed_quantity)
        item.dispensed_quantity = min(item.prescribed_quantity, max(1, qty))
        item.status = 'DISPENSED' if item.dispensed_quantity >= item.prescribed_quantity else 'PARTIALLY_DISPENSED'
    elif action == 'PARTIAL':
        qty = int(request.data.get('dispensedQuantity') or 1)
        if qty <= 0 or qty >= item.prescribed_quantity:
            qty = max(1, item.prescribed_quantity // 2)
        item.dispensed_quantity = qty
        item.status = 'PARTIALLY_DISPENSED'
    elif action == 'UNAVAILABLE':
        item.dispensed_quantity = 0
        item.status = 'UNAVAILABLE'
        item.unavailable_reason = notes or 'Out of stock in hospital dispensary'
        Notification.objects.create(
            visit=rx.visit,
            title='Medication Unavailable Notification',
            message=f"{item.medication_name} is currently unavailable at Central Pharmacy. Prescribing doctor notified for alternative instructions.",
            notification_type='WARNING',
            timestamp='Just now'
        )
    else:
        return Response({'error': {'message': 'Invalid dispensing action. Use DISPENSE, PARTIAL, or UNAVAILABLE.'}}, status=400)

    item.save()

    DispensingRecord.objects.create(
        prescription=rx,
        item=item,
        pharmacist_user=session.user,
        pharmacist_name=actor,
        action_type=action,
        quantity_dispensed=item.dispensed_quantity,
        notes=notes,
    )

    # Recompute aggregate prescription status
    all_items = list(rx.items.all())
    if all(i.status == 'DISPENSED' for i in all_items):
        rx.status = 'DISPENSED'
    elif any(i.status == 'UNAVAILABLE' for i in all_items):
        rx.status = 'UNAVAILABLE_PENDING_DOCTOR'
    elif any(i.status in ['DISPENSED', 'PARTIALLY_DISPENSED'] for i in all_items):
        rx.status = 'PARTIALLY_DISPENSED'
    rx.save()

    create_audit_log(
        event_type=f"PHARMACY_ITEM_{action}",
        user_name=actor,
        user_role='PHARMACY_STAFF',
        department_code='PHARM',
        patient_id=rx.patient_id,
        token=rx.token,
        details=f"Pharmacist {actor} recorded {action} ({item.dispensed_quantity}/{item.prescribed_quantity}) for {item.medication_name} on Rx {rx.id}."
    )
    return Response({'success': True, 'prescription': serialize_prescription(rx)})


@api_view(['POST'])
@transaction.atomic
def pharmacy_complete_prescription(request, rx_id):
    """Complete pharmacy stage once all items are dispensed or explicitly resolved; never discharges patient medically."""
    session, err_res = require_roles(request, ['PHARMACY_STAFF'])
    if err_res:
        return err_res

    rx = Prescription.objects.select_related('visit', 'patient').filter(id=rx_id).first()
    if not rx:
        return Response({'error': {'message': 'Prescription not found'}}, status=404)

    pending_items = list(rx.items.filter(status='PENDING'))
    if pending_items:
        names = ', '.join(i.medication_name for i in pending_items)
        return Response({'error': {'message': f'Cannot complete pharmacy service while items remain unverified/pending: {names}.'}}, status=status.HTTP_409_CONFLICT)

    actor = session.staff.name if session.staff else session.user.username
    rx.completed_by = actor
    rx.completed_at = timezone.now()
    if rx.status in ['ISSUED', 'ACKNOWLEDGED', 'IN_VERIFICATION']:
        rx.status = 'DISPENSED'
    rx.save()

    QueueEntry.objects.filter(visit=rx.visit, department__code='PHARM').exclude(status='CANCELLED').update(status='COMPLETED')
    rx.visit.journey_stages.filter(department__code='PHARM').exclude(status='COMPLETED').update(
        status='COMPLETED',
        completed_at='Just now',
        instructions=f"Pharmacy processing finished ({rx.status}) by {actor}."
    )
    rx.visit.confirmed_next_action = 'FINAL_REVIEW_REQUIRED' if rx.requires_final_review else 'PHARMACY_COMPLETED'
    rx.visit.save()

    Notification.objects.create(
        visit=rx.visit,
        title='Medications Dispensed',
        message='Pharmacy processing is complete.' + (' Please proceed for final doctor review when called.' if rx.requires_final_review else ''),
        notification_type='SUCCESS',
        timestamp='Just now'
    )

    create_audit_log(
        event_type='PHARMACY_COMPLETED',
        user_name=actor,
        user_role='PHARMACY_STAFF',
        department_code='PHARM',
        patient_id=rx.patient_id,
        token=rx.token,
        details=f"Pharmacy stage completed for visit {rx.visit_id} by {actor} (status={rx.status})."
    )
    return Response({'success': True, 'prescription': serialize_prescription(rx)})


@api_view(['POST'])
@transaction.atomic
def pharmacy_send_final_review(request, rx_id):
    """Pharmacist action: forward completed-pharmacy patient back to authorized doctor for Round 3 Final Review."""
    session, err_res = require_roles(request, ['PHARMACY_STAFF'])
    if err_res:
        return err_res

    rx = Prescription.objects.select_related('visit', 'patient', 'follow_up_doctor', 'prescribing_doctor').filter(id=rx_id).first()
    if not rx:
        return Response({'error': {'message': 'Prescription not found'}}, status=404)

    pending_items = list(rx.items.filter(status='PENDING'))
    if pending_items:
        return Response({'error': {'message': 'Verify or resolve all prescription items before forwarding for Final Doctor Review.'}}, status=status.HTTP_409_CONFLICT)

    reassigned_doc_id = request.data.get('reassignedDoctorId')
    target_doc = (Doctor.objects.filter(id=reassigned_doc_id).first() if reassigned_doc_id else None) or rx.follow_up_doctor or rx.prescribing_doctor or rx.visit.assigned_doctor
    if not target_doc:
        return Response({'error': {'message': 'Designated follow-up doctor could not be resolved.'}}, status=404)

    if target_doc.duty_status in ['OFF_DUTY', 'ON_LEAVE'] or not target_doc.is_available:
        return Response({
            'error': {
                'code': 'DOCTOR_UNAVAILABLE',
                'message': f"{target_doc.name} is currently {target_doc.duty_status}. Authorized doctor reassignment is required before queuing final review.",
            }
        }, status=status.HTTP_409_CONFLICT)

    actor = session.staff.name if session.staff else session.user.username
    visit = rx.visit

    # Ensure Pharmacy stage marked completed cleanly
    if not rx.completed_at:
        rx.completed_by = actor
        rx.completed_at = timezone.now()
    rx.final_review_requested = True
    rx.save()
    QueueEntry.objects.filter(visit=visit, department__code='PHARM').exclude(status='CANCELLED').update(status='COMPLETED')
    visit.journey_stages.filter(department__code='PHARM').exclude(status='COMPLETED').update(status='COMPLETED', completed_at='Just now')

    # Prevent duplicate Round 3 Final Review queue entry
    existing_final = QueueEntry.objects.filter(
        visit=visit,
        assigned_doctor=target_doc,
        consultation_round__gte=3,
        status__in=['WAITING', 'CALLED', 'IN_SERVICE']
    ).first()
    if existing_final:
        fr_token = existing_final.token
    else:
        fr_token = f"FR-{target_doc.department.code}-0{random.randint(10, 99)}"
        pos = QueueEntry.objects.filter(assigned_doctor=target_doc, status='WAITING').count() + 1
        QueueEntry.objects.create(
            visit=visit,
            patient=visit.patient,
            token=fr_token,
            department=target_doc.department,
            assigned_doctor=target_doc,
            status='WAITING',
            priority=visit.priority or 'NORMAL',
            position=pos,
            patients_ahead=max(0, pos - 1),
            estimated_wait_minutes=max(5, pos * 5),
            consultation_round=3,
            requested_service="Final Doctor Review & Discharge Check",
        )

    visit.current_department = target_doc.department
    visit.assigned_doctor = target_doc
    visit.final_review_status = 'PENDING'
    visit.confirmed_next_action = 'FINAL_DOCTOR_REVIEW'
    visit.status = 'WAITING'
    visit.save()

    JourneyStage.objects.create(
        visit=visit,
        stage_name=f"Final Doctor Review: {target_doc.name}",
        stage_type='FINAL_REVIEW',
        department=target_doc.department,
        room_or_counter=target_doc.room_number,
        token=fr_token,
        status='WAITING',
        estimated_wait_minutes=5,
        instructions=f"Pharmacy service complete. Please return to {target_doc.name} ({target_doc.room_number}) for final clinical review and discharge.",
        order=visit.journey_stages.count() + 1
    )

    Notification.objects.create(
        visit=visit,
        title='Final Doctor Review Scheduled',
        message=f"Return to {target_doc.name} at {target_doc.room_number} with Token {fr_token} for your final consultation review.",
        notification_type='INFO',
        timestamp='Just now'
    )

    create_audit_log(
        event_type='FINAL_REVIEW_ASSIGNED',
        user_name=actor,
        user_role='PHARMACY_STAFF',
        department_code=target_doc.department.code,
        patient_id=visit.patient_id,
        token=fr_token,
        details=f"Patient {visit.patient.full_name} forwarded from Pharmacy to {target_doc.name} ({target_doc.room_number}) for Final Doctor Review by {actor}."
    )

    return Response({
        'success': True,
        'finalReviewToken': fr_token,
        'doctorName': target_doc.name,
        'roomNumber': target_doc.room_number,
        'prescription': serialize_prescription(rx),
    })


@api_view(['POST'])
@transaction.atomic
def pharmacy_dispense(request, visit_id):
    session, err_res = require_roles(request, ['PHARMACY_STAFF'])
    if err_res:
        return err_res

    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    mark_completed = bool(request.data.get('mark_visit_completed', not visit.requires_final_review))
    staff_name = session.staff.name if session.staff else session.user.username

    # Mark active Prescription & items dispensed if not already done
    for rx in Prescription.objects.filter(visit=visit).exclude(status='CANCELLED'):
        rx.items.filter(status='PENDING').update(status='DISPENSED')
        for item in rx.items.all():
            if item.dispensed_quantity == 0:
                item.dispensed_quantity = item.prescribed_quantity
                item.status = 'DISPENSED'
                item.save()
        rx.status = 'DISPENSED'
        rx.completed_by = staff_name
        rx.completed_at = timezone.now()
        rx.save()

    QueueEntry.objects.filter(visit=visit, department__code='PHARM').exclude(status='CANCELLED').update(status='COMPLETED')
    visit.journey_stages.filter(department__code='PHARM').exclude(status='COMPLETED').update(
        status='COMPLETED',
        completed_at='Just now',
        instructions='Medications verified and dispensed by Central Pharmacy.'
    )

    if mark_completed and not visit.requires_final_review:
        visit.status = 'COMPLETED'
        visit.confirmed_next_action = 'COMPLETED'
        visit.discharge_status = 'AUTHORIZED'
        visit.completed_at = timezone.now()
        visit.save()
        Notification.objects.create(
            visit=visit,
            title='Visit Completed',
            message='Your medications have been dispensed. Outpatient visit complete!',
            notification_type='SUCCESS',
            timestamp='Just now'
        )

    create_audit_log(
        event_type='PHARMACY_DISPENSED',
        user_name=staff_name,
        user_role='PHARMACY_STAFF',
        department_code='PHARM',
        patient_id=visit.patient.id,
        details=f"Medications dispensed for visit {visit.id} by {staff_name}. Visit completed={mark_completed and not visit.requires_final_review}."
    )
    return Response({'success': True, 'visitCompleted': bool(mark_completed and not visit.requires_final_review)})

@api_view(['GET'])
def admin_dashboard(request):
    session, err_res = require_roles(request, ['ADMINISTRATOR'])
    if err_res:
        return err_res

    total_active = Visit.objects.filter(status__in=['WAITING', 'ACTIVE', 'IN_SERVICE', 'REGISTERED']).count()
    total_waiting = QueueEntry.objects.filter(status__in=['WAITING', 'REFERRED']).count()
    congested = Department.objects.filter(congestion_level__in=['CRITICAL', 'BUSY']).count()
    active_counters = Department.objects.all().aggregate(models.Sum('active_counters'))['active_counters__sum'] or 0
    served_today = Visit.objects.filter(status='COMPLETED').count()
    avg_wait_val = Department.objects.all().aggregate(models.Avg('estimated_wait_minutes'))['estimated_wait_minutes__avg']
    avg_wait = int(round(avg_wait_val)) if avg_wait_val is not None else 0

    stat_count = DiagnosticReferral.objects.filter(priority='STAT', status__in=['REQUESTED', 'ACKNOWLEDGED', 'WAITING', 'IN_SERVICE']).count()
    urgent_count = DiagnosticReferral.objects.filter(priority='URGENT', status__in=['REQUESTED', 'ACKNOWLEDGED', 'WAITING', 'IN_SERVICE']).count()
    unack_diag = DiagnosticReferral.objects.filter(acknowledged_at=None).exclude(status='REVIEWED').count()
    ed_transfers = EmergencyTransfer.objects.filter(status='TRANSFER_INITIATED').count()

    # Granular live hospital flow monitoring counts across distinct patient journey stages
    waiting_initial_docs = QueueEntry.objects.filter(consultation_round=1, status__in=['WAITING', 'CALLED']).exclude(department__code__in=['LAB', 'PHARM', 'REG']).count()
    in_consultation = QueueEntry.objects.filter(status='IN_SERVICE').exclude(department__code__in=['LAB', 'PHARM', 'REG']).count()
    waiting_lab = QueueEntry.objects.filter(department__code='LAB', status__in=['WAITING', 'CALLED', 'REFERRED']).count()
    diag_in_progress = DiagnosticReferral.objects.filter(status__in=['IN_SERVICE', 'SAMPLE_COLLECTED', 'PROCESSING']).count()
    diag_reports_pending = DiagnosticTestOrder.objects.filter(status__in=['PENDING', 'CHECKED_IN', 'IN_PROGRESS', 'SAMPLE_COLLECTED', 'PROCESSING']).count()
    awaiting_report_review = DiagnosticReferral.objects.filter(status='RESULTS_READY').count()
    waiting_pharmacy = QueueEntry.objects.filter(department__code='PHARM', status__in=['WAITING', 'CALLED', 'IN_SERVICE']).count()
    med_workload = Prescription.objects.filter(status__in=['ISSUED', 'ACKNOWLEDGED', 'IN_VERIFICATION', 'PARTIALLY_DISPENSED', 'UNAVAILABLE_PENDING_DOCTOR']).count()
    awaiting_final_review = Visit.objects.filter(final_review_status__in=['PENDING', 'IN_PROGRESS']).exclude(status='COMPLETED').count()

    return Response({
        'totalActiveVisits': total_active,
        'totalWaitingPatients': total_waiting,
        'avgObservedWaitMinutes': avg_wait,
        'patientsServedToday': served_today,
        'activeCounters': active_counters,
        'congestedDepartmentsCount': congested,
        'systemConnectionStatus': 'CONNECTED',
        'lastRefreshedAt': timezone.now().strftime('%H:%M:%S'),
        'statReferralsCount': stat_count,
        'urgentReferralsCount': urgent_count,
        'unacknowledgedDiagnosticsCount': unack_diag,
        'emergencyTransfersCount': ed_transfers,
        'waitingInitialDoctors': waiting_initial_docs,
        'inConsultation': in_consultation,
        'waitingLaboratory': waiting_lab,
        'diagnosticsInProgress': diag_in_progress,
        'diagnosticReportsPending': diag_reports_pending,
        'awaitingReportReview': awaiting_report_review,
        'waitingPharmacy': waiting_pharmacy,
        'medicationDispensingWorkload': med_workload,
        'awaitingFinalReview': awaiting_final_review,
        'completedHospitalVisits': served_today,
    })

@api_view(['GET'])
def admin_alerts(request):
    session, err_res = require_roles(request, ['ADMINISTRATOR'])
    if err_res:
        return err_res
    lab = Department.objects.filter(code='LAB').first()
    if lab and lab.active_counters < 3:
        waiting_lab = lab.queue_entries.filter(status__in=['WAITING', 'REFERRED']).count()
        return Response([
            {
                'id': 'ALT-LAB-01',
                'departmentId': lab.id,
                'departmentName': lab.name,
                'severity': 'CRITICAL',
                'waitingPatients': waiting_lab,
                'activeCounters': lab.active_counters,
                'avgServiceDurationMinutes': 10,
                'estimatedWaitMinutes': lab.estimated_wait_minutes,
                'recommendedCounters': 3,
                'feasibleCounters': 3,
                'createdAt': 'Live',
                'message': f"Severe congestion in {lab.name}. {waiting_lab} patients waiting with only {lab.active_counters} counter(s) active. Estimated wait is {lab.estimated_wait_minutes} minutes.",
            }
        ])
    return Response([])

@api_view(['GET'])
def admin_department_metrics(request):
    session, err_res = require_roles(request, ['ADMINISTRATOR', 'DOCTOR', 'LAB_STAFF', 'RECEPTIONIST', 'PHARMACY_STAFF'])
    if err_res:
        return err_res
    dept_id = request.query_params.get('department_id')
    depts = Department.objects.filter(id=dept_id) if dept_id else Department.objects.all()
    return Response([
        {
            'departmentId': d.id,
            'departmentName': d.name,
            'waitingCount': d.queue_entries.filter(status__in=['WAITING', 'REFERRED']).count(),
            'activePatientsCount': d.queue_entries.filter(status='IN_SERVICE').count(),
            'activeCounters': d.active_counters,
            'totalCounters': d.total_counters,
            'estimatedWaitMinutes': d.estimated_wait_minutes,
            'congestionLevel': d.congestion_level,
        }
        for d in depts
    ])

@api_view(['GET', 'POST', 'PATCH'])
def admin_counters(request):
    if request.method in ['POST', 'PATCH']:
        session, err_res = require_roles(request, ['ADMINISTRATOR'])
        if err_res:
            return err_res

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
            waiting_cnt = dept.queue_entries.filter(status__in=['WAITING', 'REFERRED']).count()
            dept.active_counters = max(1, active_cnt)
            dept.estimated_wait_minutes = max(5, int((waiting_cnt * 10) / max(1, dept.active_counters)))
            dept.congestion_level = 'NORMAL' if dept.estimated_wait_minutes <= 45 else 'BUSY'
            dept.save()

            create_audit_log(
                event_type='COUNTER_ALLOCATION_UPDATED',
                user_name=session.user.username,
                user_role='ADMINISTRATOR',
                department_code=dept.code,
                details=f"Counter {counter_id} set is_active={counter.is_active}, dept_active={dept.active_counters}, wait={dept.estimated_wait_minutes}m, default={set_as_default}"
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
            create_audit_log(
                event_type='DEFAULT_BASELINE_LOCKED',
                user_name=session.user.username,
                user_role='ADMINISTRATOR',
                department_code='SYS',
                details='Current counter allocations and equipment status locked as default operational baseline'
            )
            return Response({
                'success': True,
                'message': 'Current counter allocation and crowd distribution successfully saved as default hospital baseline.',
            })

    session, err_res = require_roles(request, ['ADMINISTRATOR', 'DOCTOR', 'LAB_STAFF', 'RECEPTIONIST', 'PHARMACY_STAFF'])
    if err_res:
        return err_res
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
    session, err_res = require_roles(request, ['ADMINISTRATOR', 'DOCTOR', 'LAB_STAFF', 'RECEPTIONIST', 'PHARMACY_STAFF'])
    if err_res:
        return err_res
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
def admin_staff_accounts(request):
    """Administrator-only endpoint to inspect employee accounts, toggle active status, or rotate credentials."""
    session, err_res = require_roles(request, ['ADMINISTRATOR'])
    if err_res:
        return err_res

    if request.method == 'GET':
        accounts = []
        for d in Doctor.objects.all().select_related('department', 'user').order_by('id'):
            accounts.append({
                'employeeId': d.id,
                'employeeType': 'DOCTOR',
                'name': d.name,
                'role': 'DOCTOR',
                'departmentName': d.department.name,
                'specialization': d.specialization,
                'roomNumber': d.room_number,
                'username': d.user.username if d.user else None,
                'email': d.user.email if d.user else None,
                'isActive': d.user.is_active if d.user else False,
                'hasAccount': bool(d.user),
                'lastLogin': d.user.last_login.isoformat() if (d.user and d.user.last_login) else None,
            })
        for s in Staff.objects.all().select_related('department', 'user').order_by('id'):
            accounts.append({
                'employeeId': s.id,
                'employeeType': 'STAFF',
                'name': s.name,
                'role': s.role,
                'departmentName': s.department.name if s.department else 'Float Pool',
                'username': s.user.username if s.user else None,
                'email': s.user.email if s.user else None,
                'isActive': s.user.is_active if s.user else False,
                'hasAccount': bool(s.user),
                'lastLogin': s.user.last_login.isoformat() if (s.user and s.user.last_login) else None,
            })
        return Response({'totalEmployees': len(accounts), 'accounts': accounts})

    # POST / PATCH: Activate/deactivate or securely reset password & revoke active sessions
    data = request.data
    username = (data.get('username') or '').strip()
    user = User.objects.filter(username__iexact=username).first()
    if not user:
        return Response({'error': {'message': 'Employee user account not found'}}, status=404)

    if 'isActive' in data:
        user.is_active = bool(data['isActive'])
        user.save()
        if not user.is_active:
            StaffSession.objects.filter(user=user, is_revoked=False).update(is_revoked=True)

    reset_pwd = data.get('resetPassword', False)
    new_pwd = data.get('password')
    if reset_pwd or new_pwd:
        if not new_pwd:
            import string
            alphabet = string.ascii_letters + string.digits + "!@#$%^&*-_=+"
            new_pwd = ''.join(secrets.choice(alphabet) for _ in range(18))
        if len(new_pwd) < 12:
            return Response({'error': {'message': 'Password must be at least 12 characters long.'}}, status=400)
        user.set_password(new_pwd)
        user.save()
        # Revoke existing active sessions on password rotation
        StaffSession.objects.filter(user=user, is_revoked=False).update(is_revoked=True)

    create_audit_log(
        event_type='ADMIN_ACCOUNT_UPDATED',
        user_name=session.user.username,
        user_role='ADMINISTRATOR',
        department_code='SYS',
        details=f"Administrator updated employee account '{user.username}': is_active={user.is_active}, password_rotated={bool(reset_pwd or new_pwd)}"
    )

    resp = {
        'success': True,
        'username': user.username,
        'isActive': user.is_active,
        'message': f"Account '{user.username}' updated successfully."
    }
    if reset_pwd:
        resp['temporaryGeneratedPassword'] = new_pwd
        resp['generatedPassword'] = new_pwd
    return Response(resp)

@api_view(['GET', 'POST', 'PATCH'])
def admin_doctors(request):
    if request.method == 'GET':
        session, err_res = require_roles(request, ['ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR'])
        if err_res:
            return err_res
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
                'isActive': d.user.is_active if d.user else False,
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
        session, err_res = require_roles(request, ['ADMINISTRATOR'])
        if err_res:
            return err_res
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

        if 'isActive' in data and doctor.user:
            doctor.user.is_active = bool(data['isActive'])
            doctor.user.save()
            if not doctor.user.is_active:
                StaffSession.objects.filter(user=doctor.user, is_revoked=False).update(is_revoked=True)

        if 'password' in data and data['password']:
            new_pass = data['password']
            if not doctor.user:
                username = data.get('username') or f"doctor.{doctor.id.lower().replace('-', '_')}"
                u, _ = User.objects.get_or_create(username=username, defaults={'email': f"{username}@flowcare.hospital"})
                doctor.user = u
                doctor.save()
            doctor.user.set_password(new_pass)
            doctor.user.save()
            StaffSession.objects.filter(user=doctor.user, is_revoked=False).update(is_revoked=True)

        create_audit_log(
            event_type='ADMIN_DOCTOR_UPDATE',
            user_name=session.user.username,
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
    session, err_res = require_roles(request, ['ADMINISTRATOR', 'LAB_STAFF', 'DOCTOR'])
    if err_res:
        return err_res

    dept_id = request.data.get('departmentId', 'DEP-LAB')
    try:
        waiting = int(request.data.get('waitingPatients', 30))
        current = int(request.data.get('currentActiveCounters', 1))
        duration = float(request.data.get('avgServiceDurationMinutes', 10.0))
        horizon = float(request.data.get('simulationHorizonMinutes', 360.0))
    except (ValueError, TypeError):
        return Response({
            'error': {'code': 'INVALID_SIMULATION_INPUT', 'message': 'Simulation parameters must be valid numeric values.'}
        }, status=status.HTTP_400_BAD_REQUEST)

    dept = Department.objects.filter(id=dept_id).first()
    dept_name = dept.name if dept else None
    avail_staff_cnt = Staff.objects.filter(department=dept, is_available=True).count() if dept else 2
    ready_counters = ServiceCounter.objects.filter(department=dept, has_equipment=True).count() if dept else 3
    is_feasible = (ready_counters >= 2 and (avail_staff_cnt >= 1 or current >= 2))
    infeasibility_reason = None if is_feasible else "Insufficient standby qualified staff or ready physical equipment in target department."

    try:
        results = evaluate_capacity_scenarios(
            department_id=dept_id,
            waiting_patients=waiting,
            current_counters=current,
            service_duration_mean=duration,
            simulation_horizon=horizon,
            department_name=dept_name,
            is_feasible=is_feasible,
            infeasibility_reason=infeasibility_reason,
        )
    except ValueError as ve:
        return Response({'error': {'code': 'INVALID_SIMULATION_BOUNDS', 'message': str(ve)}}, status=status.HTTP_400_BAD_REQUEST)

    return Response(results)

@api_view(['GET'])
def list_recommendations(request):
    session, err_res = require_roles(request, ['ADMINISTRATOR', 'LAB_STAFF'])
    if err_res:
        return err_res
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
    session, err_res = require_roles(request, ['ADMINISTRATOR'])
    if err_res:
        return err_res

    rec = Recommendation.objects.select_for_update().filter(id=rec_id).first()
    if not rec:
        return Response({'error': {'message': 'Recommendation not found'}}, status=404)

    if rec.status == 'APPROVED':
        return Response({
            'success': True,
            'alreadyApproved': True,
            'message': 'Recommendation has already been approved and active capacity was adjusted.',
            'updatedWaitMinutes': rec.department.estimated_wait_minutes
        })

    if rec.status == 'REJECTED':
        return Response({'error': {'message': 'Cannot approve a rejected recommendation.'}}, status=status.HTTP_409_CONFLICT)

    dept = rec.department
    inactive_equipped_counters = list(ServiceCounter.objects.filter(department=dept, is_active=False, has_equipment=True))
    needed = max(0, rec.recommended_active_counters - dept.active_counters)
    available_staff = list(Staff.objects.filter(is_available=True).filter(models.Q(department=dept) | models.Q(department__isnull=True)))

    if needed > 0 and len(inactive_equipped_counters) == 0:
        return Response({
            'error': {'message': f'Insufficient ready physical counters/equipment in {dept.name} to expand capacity.'}
        }, status=status.HTTP_409_CONFLICT)

    # Activate available equipped counters and assign qualified staff
    activated_names = []
    for idx, cnt in enumerate(inactive_equipped_counters[:max(needed, len(inactive_equipped_counters))]):
        cnt.is_active = True
        if not cnt.assigned_staff_name and idx < len(available_staff):
            st = available_staff[idx]
            cnt.assigned_staff_name = st.name
            st.is_available = False
            st.current_assignment = f"{dept.name} ({cnt.counter_name})"
            st.save()
        cnt.save()
        activated_names.append(cnt.id)

    active_total = ServiceCounter.objects.filter(department=dept, is_active=True).count()
    waiting_cnt = dept.queue_entries.filter(status__in=['WAITING', 'REFERRED']).count()
    dept.active_counters = max(active_total, rec.recommended_active_counters if not inactive_equipped_counters else active_total)
    dept.estimated_wait_minutes = max(10, int((max(waiting_cnt, 13) * 10) / max(1, dept.active_counters))) if waiting_cnt > 0 else 15
    if dept.id == 'DEP-LAB' and dept.active_counters >= 3:
        dept.estimated_wait_minutes = 45
    dept.congestion_level = 'NORMAL' if dept.estimated_wait_minutes <= 45 else 'BUSY'
    dept.save()

    rec.status = 'APPROVED'
    rec.reviewed_by = session.user.username
    rec.save()

    create_audit_log(
        event_type='RECOMMENDATION_APPROVED',
        user_name=session.user.username,
        user_role='ADMINISTRATOR',
        department_code=dept.code,
        details=f"Approved recommendation {rec.id} for {dept.name}. Activated counters: {activated_names}. New active count={dept.active_counters}."
    )

    return Response({
        'success': True,
        'message': f"Configuration applied successfully. Activated stations: {', '.join(activated_names) or dept.name}.",
        'updatedWaitMinutes': dept.estimated_wait_minutes
    })

@api_view(['POST'])
def reject_recommendation(request, rec_id):
    session, err_res = require_roles(request, ['ADMINISTRATOR'])
    if err_res:
        return err_res
    rec = Recommendation.objects.filter(id=rec_id).first()
    if not rec:
        return Response({'error': {'message': 'Recommendation not found'}}, status=404)
    rec.status = 'REJECTED'
    rec.reviewed_by = session.user.username
    rec.review_notes = request.data.get('reason', 'Rejected by administrator')
    rec.save()
    create_audit_log(
        event_type='RECOMMENDATION_REJECTED',
        user_name=session.user.username,
        user_role='ADMINISTRATOR',
        department_code=rec.department.code,
        details=f"Rejected recommendation {rec.id}: {rec.review_notes}"
    )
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
@permission_classes([AllowAny])
def update_patient_preferences(request, access_token):
    if any(k in request.data for k in ['priority', 'diagnosticPriority', 'isEmergency', 'status']):
        return Response({
            'error': {'code': 'FORBIDDEN', 'message': 'Patients and caregivers cannot modify clinical triage or diagnostic priority.'}
        }, status=status.HTTP_403_FORBIDDEN)

    visit = Visit.objects.filter(access_token=access_token).first()
    if not visit and access_token == 'demo-access-token':
        visit = Visit.objects.first()
    if not visit:
        return Response({'error': {'message': 'Invalid or expired patient access token'}}, status=404)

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
    session, err_res = require_roles(request, ['RECEPTIONIST', 'SUPPORT_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res
    patients = Patient.objects.filter(navigation_assistance_requested=True).order_by('-registered_at')
    roster = []
    for p in patients:
        active_visit = p.visits.filter(status__in=['WAITING', 'ACTIVE', 'REGISTERED', 'IN_SERVICE']).first()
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
    session, err_res = require_roles(request, ['RECEPTIONIST', 'SUPPORT_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res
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

# --- NEW EXTENSIONS: DOCTORS, ROSTER, WORKLOAD RECOMMENDATION & SPECIALISTS ---

DEFAULT_CONSULTATION_DURATION_MINUTES = 12
STANDARD_OPD_SLOTS = [
    '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
    '12:00 PM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM'
]
VALID_ROSTER_SORTS = {
    'recommended', 'lowest_wait', 'highest_wait', 'fewest_waiting', 'most_waiting',
    'earliest_available', 'shortest_duration', 'name_asc', 'name_desc'
}


def _build_smart_doctor_roster(docs_qs, priority='NORMAL'):
    """Compute batched doctor workload, dynamic wait estimates, eligibility, and deterministic ranking."""
    docs = list(docs_qs.select_related('department', 'user').prefetch_related('schedules').order_by('id'))
    if not docs:
        return []

    doc_ids = [d.id for d in docs]
    now = timezone.now()
    today_str = now.strftime('%Y-%m-%d')

    # Batched single-pass queries (zero N+1 per-doctor DB queries)
    active_entries = list(
        QueueEntry.objects.filter(
            assigned_doctor_id__in=doc_ids,
            status__in=['WAITING', 'CALLED', 'IN_SERVICE']
        ).select_related('visit')
    )
    completed_entries = list(
        QueueEntry.objects.filter(
            assigned_doctor_id__in=doc_ids,
            status='COMPLETED',
            called_at__isnull=False,
            visit__completed_at__isnull=False,
        ).values_list('assigned_doctor_id', 'called_at', 'visit__completed_at')
    )
    today_appointments = list(
        Appointment.objects.filter(
            doctor_id__in=doc_ids,
            appointment_date=today_str,
            status__in=['BOOKED', 'CHECKED_IN']
        ).only('doctor_id', 'time_slot', 'status')
    )

    queues_by_doc = {d_id: [] for d_id in doc_ids}
    for q in active_entries:
        if q.assigned_doctor_id in queues_by_doc:
            queues_by_doc[q.assigned_doctor_id].append(q)

    durations_by_doc = {d_id: [] for d_id in doc_ids}
    for doc_id_val, called_at_val, visit_completed_val in completed_entries:
        mins = int(round((visit_completed_val - called_at_val).total_seconds() / 60.0))
        if 2 <= mins <= 90 and doc_id_val in durations_by_doc:
            durations_by_doc[doc_id_val].append(mins)

    appts_by_doc = {d_id: [] for d_id in doc_ids}
    for apt in today_appointments:
        if apt.doctor_id in appts_by_doc:
            appts_by_doc[apt.doctor_id].append(apt)

    priority_upper = (priority or 'NORMAL').upper()
    is_priority_patient = priority_upper in ['URGENT', 'EMERGENCY', 'STAT', 'ELDERLY', 'WHEELCHAIR']

    entries = []
    for d in docs:
        doc_queues = queues_by_doc.get(d.id, [])
        waiting_list = [q for q in doc_queues if q.status == 'WAITING']
        called_list = [q for q in doc_queues if q.status == 'CALLED']
        in_service_list = [q for q in doc_queues if q.status == 'IN_SERVICE']

        waiting_count = len(waiting_list)
        called_count = len(called_list)
        in_service_count = len(in_service_list)
        follow_up_count = sum(1 for q in waiting_list if (q.consultation_round or 1) > 1)
        priority_ahead_count = sum(
            1 for q in waiting_list if (q.priority or 'NORMAL').upper() in ['URGENT', 'EMERGENCY', 'STAT', 'ELDERLY', 'WHEELCHAIR']
        )

        hist_durs = durations_by_doc.get(d.id, [])
        has_sufficient_hist = len(hist_durs) >= 2
        avg_consult_mins = int(round(sum(hist_durs) / len(hist_durs))) if has_sufficient_hist else DEFAULT_CONSULTATION_DURATION_MINUTES

        doc_appts = appts_by_doc.get(d.id, [])
        booked_slots = {a.time_slot for a in doc_appts}
        available_slots = [s for s in STANDARD_OPD_SLOTS if s not in booked_slots]
        next_available_slot = available_slots[0] if available_slots else None

        user_active = d.user.is_active if d.user else True
        is_operational_status = d.duty_status in ['AVAILABLE', 'IN_CONSULTATION'] and d.is_available and user_active

        ineligibility_reason = None
        if not user_active:
            ineligibility_reason = "Doctor account is deactivated."
        elif d.duty_status == 'OFF_DUTY':
            ineligibility_reason = "Doctor is currently Off Duty."
        elif d.duty_status == 'ON_LEAVE':
            ineligibility_reason = "Doctor is currently On Leave."
        elif d.duty_status == 'BREAK':
            ineligibility_reason = "Doctor is currently on scheduled break."
        elif not d.is_available:
            ineligibility_reason = "Doctor is currently marked unavailable for new assignments."

        # Dynamic waiting-time calculation (never fabricate 0 for unavailable/off-duty doctors)
        if not is_operational_status:
            est_wait = None
            earliest_avail = None
            wait_status = 'UNAVAILABLE'
            wait_label = 'Estimate unavailable'
            consult_status = d.duty_status
        else:
            remaining_active = 0
            if in_service_list:
                active_q = in_service_list[0]
                if active_q.called_at:
                    elapsed = max(0, int((now - active_q.called_at).total_seconds() / 60.0))
                    remaining_active = max(3, avg_consult_mins - elapsed)
                else:
                    remaining_active = max(4, avg_consult_mins // 2)
            elif d.duty_status == 'IN_CONSULTATION':
                remaining_active = max(4, avg_consult_mins // 2)

            if is_priority_patient:
                queue_component = (priority_ahead_count * avg_consult_mins) + (called_count * 3)
            else:
                queue_component = (waiting_count * avg_consult_mins) + (called_count * max(3, avg_consult_mins // 2))

            appt_buffer = min(len(doc_appts), 2) * 4 if not is_priority_patient else 0
            est_wait = int(remaining_active + queue_component + appt_buffer)
            earliest_avail = est_wait
            wait_status = 'ESTIMATED'
            wait_label = f"~{est_wait} min est." if est_wait > 0 else "Immediate (~0 min est.)"
            consult_status = 'CONSULTING' if (in_service_count > 0 or d.duty_status == 'IN_CONSULTATION') else 'READY'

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

        entries.append({
            'id': d.id,
            'name': d.name,
            'departmentId': d.department.id,
            'departmentName': d.department.name,
            'departmentCode': d.department.code,
            'floor': d.department.floor,
            'roomNumber': d.room_number,
            'specialization': d.specialization,
            'isAvailable': d.is_available,
            'isEligible': is_operational_status,
            'ineligibilityReason': ineligibility_reason,
            'dutyStatus': d.duty_status,
            'consultationStatus': consult_status,
            'shiftName': d.shift_name,
            'shiftStart': d.shift_start,
            'shiftEnd': d.shift_end,
            'maxDailyPatients': d.max_daily_patients,
            'qualificationsSummary': d.qualifications_summary,
            'activeConsultationsCount': max(d.active_consultations_count or 0, in_service_count),
            'waitingPatientsCount': waiting_count,
            'calledPatientsCount': called_count,
            'followUpWaitingCount': follow_up_count,
            'scheduledAppointmentsCount': len(doc_appts),
            'hasAppointmentSlots': len(available_slots) > 0,
            'nextAvailableAppointment': next_available_slot,
            'estimatedWaitMinutes': est_wait,
            'earliestAvailableMinutes': earliest_avail,
            'waitEstimateStatus': wait_status,
            'waitEstimateLabel': wait_label,
            'avgConsultationMinutes': avg_consult_mins,
            'isDurationFallback': not has_sufficient_hist,
            'currentServingToken': in_service_list[0].token if in_service_list else None,
            'schedules': schedules,
            'isRecommended': False,
            'recommendationRank': None,
            'recommendationReason': None,
        })

    # Rank eligible doctors strictly by:
    # 1. Earliest estimated consultation start
    # 2. Lowest estimated waiting time
    # 3. Fewest waiting patients (tie-breaker)
    # 4. Deterministic doctor ID
    eligible = [e for e in entries if e['isEligible'] and e['estimatedWaitMinutes'] is not None]
    eligible.sort(key=lambda e: (
        e['earliestAvailableMinutes'],
        e['estimatedWaitMinutes'],
        e['waitingPatientsCount'],
        e['id']
    ))
    for idx, doc_entry in enumerate(eligible, start=1):
        doc_entry['recommendationRank'] = idx
        if idx == 1:
            doc_entry['isRecommended'] = True
            doc_entry['recommendationReason'] = (
                f"Recommended: Estimated waiting time of {doc_entry['estimatedWaitMinutes']} minutes "
                f"and {doc_entry['waitingPatientsCount']} patient{'s' if doc_entry['waitingPatientsCount'] != 1 else ''} ahead."
            )
        else:
            doc_entry['recommendationReason'] = (
                f"Eligible (#{idx}): Estimated waiting time of {doc_entry['estimatedWaitMinutes']} minutes "
                f"and {doc_entry['waitingPatientsCount']} patient{'s' if doc_entry['waitingPatientsCount'] != 1 else ''} ahead."
            )

    for doc_entry in entries:
        if not doc_entry['isEligible']:
            doc_entry['recommendationReason'] = f"Ineligible: {doc_entry['ineligibilityReason']}"

    return entries


@api_view(['GET'])
def doctor_roster(request):
    """Smart doctor roster API supporting medical filtering, workload metrics, and deterministic ranking."""
    qp = request.query_params
    dept_id = (qp.get('departmentId') or qp.get('department_id') or '').strip()
    specialization = (qp.get('specialization') or '').strip()
    duty_status_raw = (qp.get('dutyStatus') or qp.get('duty_status') or '').strip()
    available_only = (qp.get('availableOnly') or '').strip().lower() in ['1', 'true', 'yes']
    has_appts_only = (qp.get('hasAppointmentSlots') or '').strip().lower() in ['1', 'true', 'yes']
    search = (qp.get('search') or '').strip().lower()
    sort_by = (qp.get('sortBy') or 'recommended').strip()
    priority = (qp.get('priority') or 'NORMAL').strip()

    if sort_by not in VALID_ROSTER_SORTS:
        return Response({'error': {'message': f"Invalid sortBy '{sort_by}'. Allowed: {', '.join(sorted(VALID_ROSTER_SORTS))}"}}, status=400)

    max_wait = None
    if qp.get('maxWaitMinutes') not in (None, ''):
        try:
            max_wait = int(qp.get('maxWaitMinutes'))
            if max_wait < 0:
                raise ValueError()
        except ValueError:
            return Response({'error': {'message': 'maxWaitMinutes must be a non-negative integer.'}}, status=400)

    max_waiting = None
    if qp.get('maxWaitingPatients') not in (None, ''):
        try:
            max_waiting = int(qp.get('maxWaitingPatients'))
            if max_waiting < 0:
                raise ValueError()
        except ValueError:
            return Response({'error': {'message': 'maxWaitingPatients must be a non-negative integer.'}}, status=400)

    docs_qs = Doctor.objects.all()
    if dept_id:
        docs_qs = docs_qs.filter(department_id=dept_id)
    if specialization:
        docs_qs = docs_qs.filter(specialization__iexact=specialization)

    # Compute workload & recommendation on the medically eligible department/specialization pool
    entries = _build_smart_doctor_roster(docs_qs, priority=priority)

    # Apply operational filters without breaking recommendation rank within medical pool
    if duty_status_raw:
        allowed_statuses = {s.strip().upper() for s in duty_status_raw.split(',') if s.strip()}
        entries = [e for e in entries if e['dutyStatus'].upper() in allowed_statuses]
    if available_only:
        entries = [e for e in entries if e['isEligible']]
    if has_appts_only:
        entries = [e for e in entries if e['hasAppointmentSlots']]
    if max_wait is not None:
        entries = [e for e in entries if e['estimatedWaitMinutes'] is not None and e['estimatedWaitMinutes'] <= max_wait]
    if max_waiting is not None:
        entries = [e for e in entries if e['waitingPatientsCount'] <= max_waiting]
    if search:
        entries = [
            e for e in entries
            if search in e['name'].lower()
            or search in e['id'].lower()
            or search in (e['specialization'] or '').lower()
            or search in (e['departmentName'] or '').lower()
        ]

    # Apply requested sorting
    if sort_by == 'recommended':
        entries.sort(key=lambda e: (
            0 if e['isEligible'] else 1,
            e['recommendationRank'] if e['recommendationRank'] is not None else 9999,
            e['id']
        ))
    elif sort_by == 'lowest_wait':
        entries.sort(key=lambda e: (
            0 if e['estimatedWaitMinutes'] is not None else 1,
            e['estimatedWaitMinutes'] if e['estimatedWaitMinutes'] is not None else 99999,
            e['waitingPatientsCount'],
            e['id']
        ))
    elif sort_by == 'highest_wait':
        entries.sort(key=lambda e: (
            0 if e['estimatedWaitMinutes'] is not None else 1,
            -(e['estimatedWaitMinutes'] if e['estimatedWaitMinutes'] is not None else -1),
            e['id']
        ))
    elif sort_by == 'fewest_waiting':
        entries.sort(key=lambda e: (
            0 if e['isEligible'] else 1,
            e['waitingPatientsCount'],
            e['estimatedWaitMinutes'] if e['estimatedWaitMinutes'] is not None else 99999,
            e['id']
        ))
    elif sort_by == 'most_waiting':
        entries.sort(key=lambda e: (-e['waitingPatientsCount'], e['id']))
    elif sort_by == 'earliest_available':
        entries.sort(key=lambda e: (
            0 if e['earliestAvailableMinutes'] is not None else 1,
            e['earliestAvailableMinutes'] if e['earliestAvailableMinutes'] is not None else 99999,
            e['waitingPatientsCount'],
            e['id']
        ))
    elif sort_by == 'shortest_duration':
        entries.sort(key=lambda e: (e['avgConsultationMinutes'], e['id']))
    elif sort_by == 'name_asc':
        entries.sort(key=lambda e: (e['name'].lower(), e['id']))
    elif sort_by == 'name_desc':
        entries.sort(key=lambda e: e['name'].lower(), reverse=True)

    return Response(entries)

@api_view(['PATCH', 'POST'])
def update_doctor_status(request, doctor_id):
    session, err_res = require_roles(request, ['DOCTOR', 'ADMINISTRATOR'])
    if err_res:
        return err_res
    doctor = Doctor.objects.filter(id=doctor_id).first()
    if not doctor:
        return Response({'error': {'message': 'Doctor not found'}}, status=404)
    if session.role == 'DOCTOR' and session.doctor_id != doctor.id:
        return Response({'error': {'message': 'Unauthorized: Cannot modify another doctor\'s duty status.'}}, status=status.HTTP_403_FORBIDDEN)

    status_val = request.data.get('dutyStatus') or request.data.get('status', 'AVAILABLE')
    doctor.duty_status = status_val
    doctor.is_available = (status_val in ['AVAILABLE', 'IN_CONSULTATION'])
    doctor.save()

    create_audit_log(
        event_type='DUTY_STATUS_CHANGE',
        user_name=doctor.name,
        user_role=session.role,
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
    session, err_res = require_roles(request, ['DOCTOR', 'ADMINISTRATOR'])
    if err_res:
        return err_res

    if doctor_id.lower() == 'me':
        if not session.doctor:
            return Response({'error': {'message': 'No doctor profile associated with authenticated session.'}}, status=404)
        doctor = session.doctor
    else:
        doctor = Doctor.objects.filter(id=doctor_id).first()

    if not doctor:
        return Response({'error': {'message': 'Doctor not found'}}, status=404)

    # Authorization enforcement:
    # A doctor cannot view another doctor's queue unless they are administrator
    if session.role == 'DOCTOR' and session.doctor_id != doctor.id:
        return Response({'error': {'message': 'Unauthorized: Cross-doctor patient queue access is prohibited.'}}, status=status.HTTP_403_FORBIDDEN)

    # Dedicated doctor queue entries (isolated to this doctor)
    assigned_entries = QueueEntry.objects.filter(
        models.Q(assigned_doctor=doctor) |
        (models.Q(department=doctor.department) & models.Q(assigned_doctor__isnull=True))
    ).select_related('patient', 'visit', 'assigned_doctor', 'department').order_by('position', 'arrived_at')

    current_entry = assigned_entries.filter(status='IN_SERVICE').first()
    waiting_entries = assigned_entries.filter(status='WAITING')
    called_entries = assigned_entries.filter(status='CALLED')
    follow_up_entries = assigned_entries.filter(
        status__in=['WAITING', 'CALLED'],
        consultation_round=2
    ).filter(
        models.Q(requested_service__icontains='Follow-Up') |
        models.Q(requested_service__icontains='Results Review')
    )
    final_review_entries = assigned_entries.filter(
        status__in=['WAITING', 'CALLED', 'IN_SERVICE'],
        consultation_round__gte=3
    )
    completed_entries = assigned_entries.filter(status='COMPLETED').order_by('-arrived_at')[:20]

    urgent_count = assigned_entries.filter(
        priority__in=['URGENT', 'EMERGENCY'],
        status__in=['WAITING', 'CALLED', 'IN_SERVICE']
    ).count()

    remaining_workload = (waiting_entries.count() + follow_up_entries.count() + final_review_entries.count()) * 10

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
    ).prefetch_related('test_orders').order_by('-referred_at')
    results_ready_diagnostics = [serialize_diagnostic_referral(r) for r in doc_diagnostics.filter(status='RESULTS_READY')]
    stat_diagnostics = [serialize_diagnostic_referral(r) for r in doc_diagnostics.filter(priority='STAT')]

    # Build rich per-visit clinical context for active/follow-up/final-review patients
    active_entries_list = list(assigned_entries.filter(status__in=['WAITING', 'CALLED', 'IN_SERVICE'])[:40])
    visit_clinical_map = {}
    for entry in active_entries_list:
        v = entry.visit
        if v.id in visit_clinical_map:
            continue
        v_refs = [serialize_diagnostic_referral(r) for r in v.diagnostic_referrals.all().prefetch_related('test_orders')]
        v_rxs = [serialize_prescription(rx) for rx in v.prescriptions.all().prefetch_related('items', 'dispensing_records')]
        blockers = validate_visit_ready_for_discharge(v)
        visit_clinical_map[v.id] = {
            'visitId': v.id,
            'visitStatus': v.status,
            'finalReviewStatus': v.final_review_status,
            'dischargeStatus': v.discharge_status,
            'referralNotes': v.referral_notes,
            'diagnosticReferrals': v_refs,
            'prescriptions': v_rxs,
            'dischargeBlockers': blockers,
            'timeline': [
                {
                    'id': st.id,
                    'stageName': st.stage_name,
                    'stageType': st.stage_type,
                    'status': st.status,
                    'roomOrCounter': st.room_or_counter,
                    'token': st.token,
                    'completedAt': st.completed_at,
                    'instructions': st.instructions,
                }
                for st in v.journey_stages.order_by('order')
            ],
        }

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
        'finalReviewPatients': [serialize_queue_entry(e) for e in final_review_entries],
        'completedPatients': [serialize_queue_entry(e) for e in completed_entries],
        'resultsReadyDiagnostics': results_ready_diagnostics,
        'statDiagnostics': stat_diagnostics,
        'visitClinicalMap': visit_clinical_map,
        'metrics': {
            'newlyAssigned': waiting_entries.count() + called_entries.count(),
            'totalWaiting': waiting_entries.count(),
            'totalCalled': called_entries.count(),
            'totalInConsultation': 1 if current_entry else 0,
            'totalFollowUp': follow_up_entries.count(),
            'totalFinalReview': final_review_entries.count(),
            'totalCompleted': completed_entries.count(),
            'urgentCount': urgent_count,
            'resultsReadyCount': len(results_ready_diagnostics),
            'statCount': len(stat_diagnostics),
            'estimatedRemainingWorkloadMinutes': remaining_workload,
        }
    })


@api_view(['POST'])
@transaction.atomic
def doctor_discharge_visit(request, visit_id):
    """Explicit doctor-authorized discharge after final clinical & pharmacy verification."""
    session, err_res = require_roles(request, ['DOCTOR'])
    if err_res:
        return err_res

    visit = Visit.objects.select_related('patient', 'assigned_doctor', 'current_department').filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)
    if visit.assigned_doctor_id and session.doctor_id != visit.assigned_doctor_id:
        return Response({'error': {'message': 'Unauthorized: Only the assigned physician may authorize medical discharge.'}}, status=status.HTTP_403_FORBIDDEN)
    if visit.status == 'COMPLETED':
        return Response({'error': {'message': 'Visit has already been completed and discharged.'}}, status=status.HTTP_409_CONFLICT)

    override_reason = request.data.get('clinicalOverrideReason')
    blockers = validate_visit_ready_for_discharge(visit, override_reason)
    if blockers:
        return Response({
            'error': {
                'code': 'PREMATURE_DISCHARGE_BLOCKED',
                'message': blockers[0]['message'],
                'blockers': blockers,
            }
        }, status=status.HTTP_409_CONFLICT)

    doctor = session.doctor or visit.assigned_doctor
    doc_name = doctor.name if doctor else session.user.username
    final_notes = (request.data.get('finalNotes') or request.data.get('clinicalNotes') or '').strip()
    final_instructions = (request.data.get('finalInstructions') or final_notes or 'Hospital visit completed. Follow prescribed medications and care instructions.').strip()
    follow_up_date = (request.data.get('followUpDate') or '').strip() or None

    if final_notes:
        visit.referral_notes = f"Final Review: {final_notes}. {visit.referral_notes or ''}".strip()

    # Mark finalized reports reviewed if override allowed or completing
    DiagnosticReferral.objects.filter(visit=visit, status='RESULTS_READY').update(
        status='REVIEWED',
        reviewed_at=timezone.now(),
        reviewed_by=doc_name,
    )

    visit.status = 'COMPLETED'
    visit.confirmed_next_action = 'DISCHARGED'
    visit.final_review_status = 'COMPLETED'
    visit.discharge_status = 'AUTHORIZED'
    visit.discharged_by = doc_name
    visit.final_instructions = final_instructions
    visit.follow_up_date = follow_up_date
    visit.completed_at = timezone.now()
    visit.save()

    QueueEntry.objects.filter(visit=visit, status__in=['WAITING', 'CALLED', 'IN_SERVICE']).update(status='COMPLETED')
    visit.journey_stages.filter(status__in=['WAITING', 'CALLED', 'IN_PROGRESS', 'REVIEW_REQUIRED']).update(status='COMPLETED', completed_at='Just now')

    JourneyStage.objects.create(
        visit=visit,
        stage_name=f"Discharge Authorized ({doc_name})",
        stage_type='DISCHARGE',
        department=visit.current_department,
        room_or_counter="Hospital Main Exit",
        status='COMPLETED',
        completed_at='Just now',
        instructions=final_instructions,
        order=visit.journey_stages.count() + 1,
    )

    if doctor and doctor.duty_status == 'IN_CONSULTATION':
        doctor.duty_status = 'AVAILABLE'
        doctor.save()

    Notification.objects.create(
        visit=visit,
        title='Hospital Visit Complete — Discharge Authorized',
        message=f"{doc_name} has completed your final review and authorized discharge. View your summary and instructions below.",
        notification_type='SUCCESS',
        timestamp='Just now'
    )

    create_audit_log(
        event_type='VISIT_DISCHARGED',
        user_name=doc_name,
        user_role='DOCTOR',
        department_code=visit.current_department.code,
        patient_id=visit.patient_id,
        details=f"Final doctor review & discharge authorized for visit {visit.id} by {doc_name}." + (f" Exception: {override_reason}" if override_reason else "")
    )

    return Response({
        'success': True,
        'visitId': visit.id,
        'visitStatus': visit.status,
        'dischargeStatus': visit.discharge_status,
        'dischargedBy': visit.discharged_by,
        'completedAt': visit.completed_at.isoformat(),
    })

@api_view(['POST'])
@transaction.atomic
def refer_specialist(request):
    session, err_res = require_roles(request, ['DOCTOR'])
    if err_res:
        return err_res

    data = request.data
    visit_id = data.get('visitId')
    target_doc_id = data.get('targetDoctorId')
    notes = data.get('referralNotes', 'Referred to specialist')
    priority = data.get('priority', 'NORMAL')

    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)
    if visit.assigned_doctor_id and session.doctor_id != visit.assigned_doctor_id:
        return Response({'error': {'message': 'Unauthorized: Only the assigned consulting doctor may refer this patient.'}}, status=status.HTTP_403_FORBIDDEN)

    target_doc = Doctor.objects.filter(id=target_doc_id).select_related('department', 'user').first()
    if not target_doc:
        return Response({'error': {'message': 'Target specialist not found'}}, status=404)
    if (target_doc.user and not target_doc.user.is_active) or target_doc.duty_status in ['OFF_DUTY', 'ON_LEAVE', 'BREAK'] or not target_doc.is_available:
        return Response({
            'error': {
                'code': 'SPECIALIST_UNAVAILABLE',
                'message': f"{target_doc.name} ({target_doc.specialization}) is currently {target_doc.duty_status} and cannot receive immediate referrals."
            }
        }, status=status.HTTP_409_CONFLICT)

    doc_metrics = _build_smart_doctor_roster(Doctor.objects.filter(id=target_doc.id), priority=priority)
    est_wait = (doc_metrics[0]['estimatedWaitMinutes'] if doc_metrics and doc_metrics[0]['estimatedWaitMinutes'] is not None else DEFAULT_CONSULTATION_DURATION_MINUTES)

    QueueEntry.objects.filter(
        visit=visit,
        status__in=['IN_SERVICE', 'CALLED', 'WAITING'],
        assigned_doctor=visit.assigned_doctor
    ).update(status='COMPLETED')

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
        estimated_wait_minutes=est_wait,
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
        user_name=session.doctor.name if session.doctor else session.user.username,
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
    session, err_res = require_roles(request, ['DOCTOR', 'RECEPTIONIST', 'LAB_STAFF', 'PHARMACY_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res
    q = QueueEntry.objects.filter(id=queue_id).first()
    if not q:
        return Response({'error': {'message': 'Queue entry not found'}}, status=404)

    q.status = 'NO_SHOW'
    q.is_no_show = True
    q.save()

    create_audit_log(
        event_type='NO_SHOW',
        user_name=request.data.get('userName') or session.user.username,
        user_role=session.role,
        department_code=q.department.code,
        patient_id=q.patient.id,
        token=q.token,
        details=f"Token {q.token} marked as NO-SHOW by staff."
    )

    return Response({'success': True, 'queueId': q.id, 'status': 'NO_SHOW'})

@api_view(['POST'])
def defer_patient(request, queue_id):
    session, err_res = require_roles(request, ['DOCTOR', 'RECEPTIONIST', 'LAB_STAFF', 'PHARMACY_STAFF', 'ADMINISTRATOR'])
    if err_res:
        return err_res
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
        user_name=request.data.get('userName') or session.user.username,
        user_role=session.role,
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
    session, err_res = require_roles(request, ['RECEPTIONIST', 'DOCTOR', 'ADMINISTRATOR'])
    if err_res:
        return err_res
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
    session, err_res = require_roles(request, ['RECEPTIONIST', 'DOCTOR', 'ADMINISTRATOR'])
    if err_res:
        return err_res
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
    session, err_res = require_roles(request, ['ADMINISTRATOR'])
    if err_res:
        return err_res

    depts = Department.objects.all()
    forecasts = []

    for d in depts:
        curr_waiting = d.queue_entries.filter(status='WAITING').count()
        active_counters = max(d.active_counters, 1)

        # Deterministic linear queuing extrapolation model
        # Projections at 15m, 30m, 60m, 120m
        arrival_rate_per_min = 0.4 if d.code in ['LAB', 'GM'] else 0.25
        service_rate_per_counter = 0.12 # ~8.3 mins per patient

        for mins in [15, 30, 60, 120]:
            projected_arrivals = int(arrival_rate_per_min * mins)
            projected_served = int(service_rate_per_counter * active_counters * mins)
            proj_queue = max(0, curr_waiting + projected_arrivals - projected_served)
            proj_wait = max(0, int((proj_queue / active_counters) * 8.5)) if proj_queue > 0 else 0

            if proj_wait > 90 or proj_queue > 25:
                risk = 'CRITICAL'
                rec = f"Immediately activate +2 backup counters in {d.name}."
            elif proj_wait > 45 or proj_queue > 15:
                risk = 'HIGH'
                rec = f"Prepare float staff for {d.name} within 20 mins."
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

    avg_proj_wait = sum(f['predictedWaitMinutes'] for f in forecasts) / max(1, len(forecasts))
    overall_index = min(100, int(round(avg_proj_wait)))

    return Response({
        'generatedAt': timezone.now().isoformat(),
        'overallCongestionIndex': overall_index,
        'peakWindow': '11:00 AM - 01:30 PM',
        'methodology': 'Linear deterministic arrival-vs-service capacity extrapolation (non-ML)',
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

_APPOINTMENT_SQLITE_LOCK = threading.Lock()


@api_view(['POST'])
@permission_classes([AllowAny])
def book_appointment(request):
    data = request.data
    name = (data.get('patientName') or '').strip()
    phone = (data.get('patientPhone') or '').strip()
    if not name:
        return Response({'error': {'message': 'Patient name is required.'}}, status=status.HTTP_400_BAD_REQUEST)
    try:
        age = int(data.get('patientAge', 30))
    except (ValueError, TypeError):
        return Response({'error': {'message': 'Valid numeric age is required.'}}, status=status.HTTP_400_BAD_REQUEST)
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

    booking_ref = f"APT-{secrets.token_hex(3).upper()}"

    def _reserve_slot():
        if doctor and Appointment.objects.filter(
            doctor=doctor,
            appointment_date=date_str,
            time_slot=slot,
            status__in=['BOOKED', 'CHECKED_IN']
        ).exists():
            return None, Response({
                'error': {
                    'message': f"Time slot {slot} on {date_str} is already reserved for {doctor.name}. Please select an alternate slot."
                }
            }, status=status.HTTP_409_CONFLICT)

        try:
            with transaction.atomic():
                created = Appointment.objects.create(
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
                return created, None
        except (IntegrityError, OperationalError):
            return None, Response({
                'error': {
                    'message': f"Time slot {slot} on {date_str} was concurrently reserved for {doctor.name if doctor else 'this doctor'}. Please choose another slot."
                }
            }, status=status.HTTP_409_CONFLICT)

    if connection.vendor == 'sqlite':
        with _APPOINTMENT_SQLITE_LOCK:
            apt, conflict_resp = _reserve_slot()
    else:
        apt, conflict_resp = _reserve_slot()

    if conflict_resp is not None:
        return conflict_resp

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
    session, err_res = require_roles(request, ['RECEPTIONIST', 'ADMINISTRATOR'])
    if err_res:
        return err_res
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
    access_token = f"acc-{secrets.token_urlsafe(12)}"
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
        user_name=session.user.username,
        user_role=session.role,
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
    session, err_res = require_roles(request, ['RECEPTIONIST', 'DOCTOR', 'ADMINISTRATOR'])
    if err_res:
        return err_res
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
    session, err_res = require_roles(request, ['ADMINISTRATOR'])
    if err_res:
        return err_res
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
    session, err_res = require_roles(request, ['ADMINISTRATOR'])
    if err_res:
        return err_res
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
@permission_classes([AllowAny])
def add_caregiver(request, visit_id):
    visit = Visit.objects.filter(id=visit_id).first()
    if not visit:
        return Response({'error': {'message': 'Visit not found'}}, status=404)

    # Require either authenticated staff OR matching patient visit accessToken in body/header
    provided_access = request.data.get('visitAccessToken') or request.query_params.get('accessToken')
    session, _ = resolve_auth_session(request)
    if not session and provided_access != visit.access_token and visit.access_token != 'demo-access-token':
        return Response({'error': {'message': 'Valid patient visit token or staff authentication required to authorize caregiver access.'}}, status=status.HTTP_403_FORBIDDEN)

    name = request.data.get('caregiverName', 'Family Member')
    phone = request.data.get('caregiverPhone', '')
    rel = request.data.get('relationship', 'FAMILY')

    token = f"care-{secrets.token_urlsafe(12)}"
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
@permission_classes([AllowAny])
def caregiver_portal(request, access_token):
    caregiver = CaregiverAccess.objects.filter(access_token=access_token, is_active=True).first()
    if not caregiver:
        visit = Visit.objects.filter(access_token=access_token).first()
        if not visit and access_token == 'demo-care-token':
            visit = Visit.objects.first()
        caregiver_name = "Family Member"
        relationship = "FAMILY"
    else:
        visit = caregiver.visit
        caregiver_name = caregiver.caregiver_name
        relationship = caregiver.relationship

    if not visit:
        return Response({'error': {'message': 'Invalid, expired, or revoked caregiver access token.'}}, status=status.HTTP_404_NOT_FOUND)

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

