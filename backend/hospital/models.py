from django.db import models
from django.contrib.auth.models import User
import uuid

class Department(models.Model):
    id = models.CharField(max_length=32, primary_key=True) # e.g. DEP-REG, DEP-GM, DEP-LAB, DEP-PHARM
    name = models.CharField(max_length=128)
    code = models.CharField(max_length=16) # e.g. REG, GM, LAB, PHARM
    floor = models.CharField(max_length=64)
    location = models.CharField(max_length=128)
    total_counters = models.IntegerField(default=3)
    active_counters = models.IntegerField(default=1)
    estimated_wait_minutes = models.IntegerField(default=15)
    congestion_level = models.CharField(max_length=32, default='NORMAL') # NORMAL, BUSY, CRITICAL, UNAVAILABLE

    def __str__(self):
        return f"{self.name} ({self.code})"

class Doctor(models.Model):
    id = models.CharField(max_length=32, primary_key=True) # DOC-001
    user = models.OneToOneField(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='doctor_profile')
    name = models.CharField(max_length=128)
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='doctors')
    room_number = models.CharField(max_length=64)
    specialization = models.CharField(max_length=128)
    is_available = models.BooleanField(default=True)
    duty_status = models.CharField(max_length=32, default='AVAILABLE') # AVAILABLE, IN_CONSULTATION, ON_BREAK, OFF_DUTY, ON_LEAVE
    shift_name = models.CharField(max_length=64, default='Morning (08:00 - 14:00)')
    shift_start = models.CharField(max_length=16, default='08:00')
    shift_end = models.CharField(max_length=16, default='14:00')
    max_daily_patients = models.IntegerField(default=35)
    qualifications_summary = models.CharField(max_length=256, default='MBBS, MD')
    active_consultations_count = models.IntegerField(default=0)

    def __str__(self):
        return f"{self.name} - {self.specialization} ({self.duty_status})"

class DoctorSchedule(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name='schedules')
    day_of_week = models.CharField(max_length=32) # Monday, Tuesday, Wednesday...
    shift_name = models.CharField(max_length=64, default='Morning Shift')
    shift_start = models.CharField(max_length=16, default='08:00')
    shift_end = models.CharField(max_length=16, default='14:00')
    room_number = models.CharField(max_length=64)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.doctor.name} - {self.day_of_week} ({self.shift_name})"

class ServiceCounter(models.Model):
    id = models.CharField(max_length=32, primary_key=True) # LAB-C01
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='counters')
    counter_name = models.CharField(max_length=128)
    service_type = models.CharField(max_length=128)
    is_active = models.BooleanField(default=False)
    is_occupied = models.BooleanField(default=False)
    has_equipment = models.BooleanField(default=True)
    assigned_staff_name = models.CharField(max_length=128, blank=True, null=True)

    def __str__(self):
        return f"{self.id} - {self.counter_name}"

class Staff(models.Model):
    id = models.CharField(max_length=32, primary_key=True) # STF-011
    user = models.OneToOneField(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='staff_profile')
    name = models.CharField(max_length=128)
    role = models.CharField(max_length=64) # RECEPTIONIST, DOCTOR, LAB_STAFF, PHARMACY_STAFF, ADMINISTRATOR
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True)
    qualifications = models.JSONField(default=list)
    is_available = models.BooleanField(default=True)
    current_assignment = models.CharField(max_length=128, blank=True, null=True)

    def __str__(self):
        return f"{self.name} ({self.role})"

class Patient(models.Model):
    id = models.CharField(max_length=32, primary_key=True) # PT-1001
    full_name = models.CharField(max_length=128)
    age = models.IntegerField()
    gender = models.CharField(max_length=16) # MALE, FEMALE, OTHER
    contact_phone = models.CharField(max_length=32, blank=True, null=True)
    registered_at = models.DateTimeField(auto_now_add=True)
    preferred_language = models.CharField(max_length=16, default='en') # en, hi, pa, mr
    navigation_assistance_requested = models.BooleanField(default=False)
    assistance_preference = models.CharField(max_length=64, default='NONE') # NONE, VOICE, PHYSICAL_TOKEN, STAFF_ESCORT, LARGE_TEXT, NO_SMARTPHONE
    has_smartphone = models.BooleanField(default=True)
    assistance_status = models.CharField(max_length=32, default='NONE') # NONE, PENDING, IN_PROGRESS, COMPLETED
    assigned_escort_name = models.CharField(max_length=128, blank=True, null=True)

    def __str__(self):
        return f"{self.id}: {self.full_name}"

class Visit(models.Model):
    id = models.CharField(max_length=32, primary_key=True) # VIS-2026-0001
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name='visits')
    visit_reason = models.TextField()
    visit_type = models.CharField(max_length=32, default='OPD') # OPD, EMERGENCY, FOLLOW_UP
    current_department = models.ForeignKey(Department, on_delete=models.CASCADE)
    assigned_doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=32, default='WAITING') # REGISTERED, ACTIVE, WAITING, COMPLETED, CANCELLED
    access_token = models.CharField(max_length=64, unique=True, default=uuid.uuid4)
    is_emergency = models.BooleanField(default=False)
    priority = models.CharField(max_length=16, default='NORMAL') # NORMAL, URGENT, EMERGENCY
    referral_doctor_id = models.CharField(max_length=32, blank=True, null=True)
    referral_notes = models.TextField(blank=True, null=True)
    confirmed_next_action = models.CharField(max_length=64, blank=True, null=True)
    requires_final_review = models.BooleanField(default=False)
    final_review_status = models.CharField(max_length=32, default='NONE') # NONE, PENDING, IN_PROGRESS, COMPLETED
    discharge_status = models.CharField(max_length=32, default='NONE') # NONE, AUTHORIZED
    discharged_by = models.CharField(max_length=128, blank=True, null=True)
    final_instructions = models.TextField(blank=True, null=True)
    follow_up_date = models.CharField(max_length=64, blank=True, null=True)
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.id} ({self.patient.full_name})"

class JourneyStage(models.Model):
    id = models.CharField(max_length=32, primary_key=True, default=uuid.uuid4)
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='journey_stages')
    stage_name = models.CharField(max_length=128)
    stage_type = models.CharField(max_length=48, default='GENERAL') # REGISTRATION, CONSULTATION, DIAGNOSTIC, REPORT_REVIEW, PHARMACY, FINAL_REVIEW, DISCHARGE
    department = models.ForeignKey(Department, on_delete=models.CASCADE)
    room_or_counter = models.CharField(max_length=64, blank=True, null=True)
    token = models.CharField(max_length=32, blank=True, null=True)
    status = models.CharField(max_length=32, default='PENDING') # NOT_REQUIRED, PENDING, WAITING, CALLED, IN_PROGRESS, PROCESSING, RESULTS_READY, REVIEW_REQUIRED, COMPLETED, CANCELLED, DEFERRED
    estimated_wait_minutes = models.IntegerField(default=0)
    instructions = models.TextField(blank=True, null=True)
    completed_at = models.CharField(max_length=64, blank=True, null=True)
    order = models.IntegerField(default=0)

    class Meta:
        ordering = ['order']

class QueueEntry(models.Model):
    id = models.CharField(max_length=32, primary_key=True, default=uuid.uuid4)
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='queue_entries')
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE)
    token = models.CharField(max_length=32) # GM-024, LAB-031
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='queue_entries')
    service_counter = models.ForeignKey(ServiceCounter, on_delete=models.SET_NULL, null=True, blank=True)
    assigned_doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=32, default='WAITING') # REFERRED, WAITING, CALLED, IN_SERVICE, COMPLETED, CANCELLED, NO_SHOW, DEFERRED
    priority = models.CharField(max_length=16, default='NORMAL') # NORMAL, URGENT, EMERGENCY
    position = models.IntegerField(default=1)
    patients_ahead = models.IntegerField(default=0)
    estimated_wait_minutes = models.IntegerField(default=20)
    waiting_duration_minutes = models.IntegerField(default=5)
    arrived_at = models.DateTimeField(auto_now_add=True)
    consultation_round = models.IntegerField(default=1)
    requested_service = models.CharField(max_length=256, blank=True, null=True)
    called_at = models.DateTimeField(null=True, blank=True)
    call_event_id = models.CharField(max_length=64, blank=True, null=True)
    assigned_room_or_counter = models.CharField(max_length=64, blank=True, null=True)
    is_no_show = models.BooleanField(default=False)
    is_deferred = models.BooleanField(default=False)
    deferred_count = models.IntegerField(default=0)
    recall_count = models.IntegerField(default=0)

class PublicCallAnnouncement(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    queue_entry = models.ForeignKey(QueueEntry, on_delete=models.CASCADE, related_name='call_announcements')
    token = models.CharField(max_length=32)
    department_name = models.CharField(max_length=128)
    department_code = models.CharField(max_length=16)
    destination = models.CharField(max_length=128) # e.g. "Room 104" or "Counter 1"
    created_at = models.DateTimeField(auto_now_add=True)
    is_recall = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.token} -> {self.destination} ({self.id})"

class Recommendation(models.Model):
    id = models.CharField(max_length=32, primary_key=True) # REC-001
    department = models.ForeignKey(Department, on_delete=models.CASCADE)
    congestion_reason = models.TextField()
    current_active_counters = models.IntegerField(default=1)
    recommended_active_counters = models.IntegerField(default=3)
    additional_staff_required = models.IntegerField(default=2)
    available_qualified_staff = models.IntegerField(default=2)
    equipment_ready = models.BooleanField(default=True)
    estimated_queue_reduction_percent = models.FloatField(default=66.7)
    status = models.CharField(max_length=32, default='PENDING') # PENDING, APPROVED, REJECTED, EXPIRED
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.CharField(max_length=128, blank=True, null=True)
    review_notes = models.TextField(blank=True, null=True)

class Notification(models.Model):
    id = models.CharField(max_length=32, primary_key=True, default=uuid.uuid4)
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='notifications')
    title = models.CharField(max_length=128)
    message = models.TextField()
    notification_type = models.CharField(max_length=32, default='INFO') # INFO, WARNING, CRITICAL, SUCCESS
    timestamp = models.CharField(max_length=64)
    read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

class Appointment(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4) # APT-2026-0001
    booking_reference = models.CharField(max_length=64, unique=True)
    patient_name = models.CharField(max_length=128)
    patient_phone = models.CharField(max_length=32)
    patient_age = models.IntegerField(default=30)
    patient_gender = models.CharField(max_length=16, default='MALE')
    preferred_language = models.CharField(max_length=16, default='en')
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='appointments')
    doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True, related_name='appointments')
    appointment_date = models.CharField(max_length=32) # YYYY-MM-DD
    time_slot = models.CharField(max_length=32) # e.g. "10:30 AM"
    symptoms = models.TextField(blank=True, null=True)
    priority = models.CharField(max_length=16, default='ROUTINE') # ROUTINE, URGENT, EMERGENCY
    status = models.CharField(max_length=32, default='BOOKED') # BOOKED, CHECKED_IN, CANCELLED, NO_SHOW
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['doctor', 'appointment_date', 'time_slot'],
                condition=models.Q(status__in=['BOOKED', 'CHECKED_IN']),
                name='unique_active_appointment_slot',
            )
        ]

    def __str__(self):
        return f"{self.booking_reference} - {self.patient_name} ({self.appointment_date} {self.time_slot})"

class AuditLog(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    event_type = models.CharField(max_length=64) # REGISTRATION, DOCTOR_CALL, CONSULTATION_COMPLETE, LAB_REFERRAL, EMERGENCY_OVERRIDE, DUTY_STATUS_CHANGE, NO_SHOW, APPOINTMENT_BOOKED
    user_name = models.CharField(max_length=128, default='Hospital Staff')
    user_role = models.CharField(max_length=64, default='SYSTEM')
    department_code = models.CharField(max_length=32, default='GEN')
    patient_id = models.CharField(max_length=64, blank=True, null=True)
    token = models.CharField(max_length=32, blank=True, null=True)
    details = models.TextField(blank=True, null=True)
    ip_address = models.CharField(max_length=64, default='127.0.0.1')
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"[{self.event_type}] {self.user_name} ({self.timestamp})"

class PatientFeedback(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='feedbacks', null=True, blank=True)
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, null=True, blank=True)
    token = models.CharField(max_length=32, blank=True, null=True)
    overall_rating = models.IntegerField(default=5) # 1-5
    wait_time_rating = models.IntegerField(default=5)
    staff_courtesy_rating = models.IntegerField(default=5)
    cleanliness_rating = models.IntegerField(default=5)
    audio_nav_rating = models.IntegerField(default=5)
    would_recommend = models.BooleanField(default=True)
    comments = models.TextField(blank=True, null=True)
    language = models.CharField(max_length=16, default='en')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Feedback: {self.overall_rating} Stars ({self.token or 'General'})"

class CaregiverAccess(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='caregivers')
    caregiver_name = models.CharField(max_length=128)
    caregiver_phone = models.CharField(max_length=32)
    relationship = models.CharField(max_length=64, default='FAMILY') # FAMILY, GUARDIAN, ATTENDANT, FRIEND
    access_token = models.CharField(max_length=64, unique=True, default=uuid.uuid4)
    is_active = models.BooleanField(default=True)
    notifications_enabled = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.caregiver_name} ({self.relationship}) -> {self.visit.id}"

class DiagnosticReferral(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='diagnostic_referrals')
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE)
    referring_doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True, related_name='ordered_diagnostics')
    follow_up_doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True, related_name='follow_up_diagnostics')
    assigned_department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='diagnostic_referrals')
    requested_service = models.CharField(max_length=256)
    clinical_reason = models.TextField(blank=True, null=True)
    clinical_instructions = models.TextField(blank=True, null=True)
    priority = models.CharField(max_length=16, default='ROUTINE') # ROUTINE, URGENT, STAT
    assistance_required = models.CharField(max_length=32, default='NONE') # NONE, WHEELCHAIR, STRETCHER, STAFF_ESCORT
    status = models.CharField(max_length=32, default='REQUESTED') # REQUESTED, ACKNOWLEDGED, WAITING, IN_SERVICE, SAMPLE_COLLECTED, PROCESSING, RESULTS_READY, DOCTOR_REVIEW_PENDING, REVIEWED
    token = models.CharField(max_length=32)
    referred_at = models.DateTimeField(auto_now_add=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    acknowledged_by = models.CharField(max_length=128, blank=True, null=True)
    sample_collected_at = models.DateTimeField(null=True, blank=True)
    results_ready_at = models.DateTimeField(null=True, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.CharField(max_length=128, blank=True, null=True)
    results_summary = models.TextField(blank=True, null=True)

    class Meta:
        ordering = ['-referred_at']

    def __str__(self):
        return f"[{self.priority}] {self.token}: {self.requested_service} ({self.status})"

class EmergencyTransfer(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='emergency_transfers')
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE)
    referring_doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True)
    transfer_reason = models.TextField()
    clinical_vitals_summary = models.CharField(max_length=256, blank=True, null=True)
    transport_mode = models.CharField(max_length=64, default='STRETCHER_ESCORT') # WHEELCHAIR, STRETCHER_ESCORT, CRITICAL_CARE_PARAMEDIC
    status = models.CharField(max_length=32, default='TRANSFER_INITIATED') # TRANSFER_INITIATED, ACKNOWLEDGED, ADMITTED_ED
    initiated_at = models.DateTimeField(auto_now_add=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    acknowledged_by = models.CharField(max_length=128, blank=True, null=True)

    class Meta:
        ordering = ['-initiated_at']

    def __str__(self):
        return f"ED Transfer: {self.patient.full_name} ({self.status})"


class StaffSession(models.Model):
    """Server-side authenticated session tokens with expiration and revocation support."""
    token = models.CharField(max_length=128, primary_key=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='flowcare_sessions')
    role = models.CharField(max_length=64)
    doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True)
    staff = models.ForeignKey(Staff, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    is_revoked = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.user.username} ({self.role}) revoked={self.is_revoked}"


class DiagnosticTestOrder(models.Model):
    """Individual granular diagnostic test & structured report linked to a DiagnosticReferral."""
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    referral = models.ForeignKey(DiagnosticReferral, on_delete=models.CASCADE, related_name='test_orders')
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='diagnostic_test_orders')
    test_name = models.CharField(max_length=160)
    priority = models.CharField(max_length=16, default='ROUTINE') # ROUTINE, URGENT, STAT
    status = models.CharField(max_length=32, default='PENDING') # PENDING, CHECKED_IN, IN_PROGRESS, SAMPLE_COLLECTED, PROCESSING, RESULTS_READY, CANCELLED
    report_id = models.CharField(max_length=64, blank=True, null=True)
    result_value = models.CharField(max_length=256, blank=True, null=True)
    unit = models.CharField(max_length=64, blank=True, null=True)
    reference_range = models.CharField(max_length=128, blank=True, null=True)
    findings_notes = models.TextField(blank=True, null=True)
    report_file = models.FileField(upload_to='diagnostic_reports/', null=True, blank=True)
    report_filename = models.CharField(max_length=256, blank=True, null=True)
    report_mime_type = models.CharField(max_length=128, blank=True, null=True)
    prepared_by = models.CharField(max_length=128, blank=True, null=True)
    finalized_by = models.CharField(max_length=128, blank=True, null=True)
    finalized_at = models.DateTimeField(null=True, blank=True)
    amended_history = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"{self.test_name} [{self.status}] ({self.visit_id})"


class Prescription(models.Model):
    """Doctor-authorized clinical prescription linked to a single patient visit."""
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    visit = models.ForeignKey(Visit, on_delete=models.CASCADE, related_name='prescriptions')
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE)
    prescribing_doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True, related_name='issued_prescriptions')
    follow_up_doctor = models.ForeignKey(Doctor, on_delete=models.SET_NULL, null=True, blank=True, related_name='final_review_prescriptions')
    requires_final_review = models.BooleanField(default=True)
    allergy_notes = models.CharField(max_length=256, blank=True, null=True)
    clinical_instructions = models.TextField(blank=True, null=True)
    status = models.CharField(max_length=40, default='ISSUED') # ISSUED, ACKNOWLEDGED, IN_VERIFICATION, PARTIALLY_DISPENSED, DISPENSED, UNAVAILABLE_PENDING_DOCTOR, CANCELLED
    token = models.CharField(max_length=32, blank=True, null=True)
    acknowledged_by = models.CharField(max_length=128, blank=True, null=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.CharField(max_length=128, blank=True, null=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.CharField(max_length=128, blank=True, null=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    final_review_requested = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Rx {self.token or self.id} for {self.patient.full_name} ({self.status})"


class PrescriptionItem(models.Model):
    """Individual prescribed medication line item inside a Prescription."""
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    prescription = models.ForeignKey(Prescription, on_delete=models.CASCADE, related_name='items')
    medication_name = models.CharField(max_length=160)
    dosage = models.CharField(max_length=64)
    frequency = models.CharField(max_length=64, default='As directed')
    duration = models.CharField(max_length=64, default='5 days')
    instructions = models.TextField(blank=True, null=True)
    prescribed_quantity = models.IntegerField(default=10)
    dispensed_quantity = models.IntegerField(default=0)
    status = models.CharField(max_length=32, default='PENDING') # PENDING, VERIFIED, DISPENSED, PARTIALLY_DISPENSED, UNAVAILABLE, CANCELLED
    unavailable_reason = models.CharField(max_length=256, blank=True, null=True)

    def __str__(self):
        return f"{self.medication_name} ({self.dispensed_quantity}/{self.prescribed_quantity}) [{self.status}]"


class DispensingRecord(models.Model):
    """Audit trail of pharmacist verification, dispensing, partial fill, or unavailability events."""
    id = models.CharField(max_length=64, primary_key=True, default=uuid.uuid4)
    prescription = models.ForeignKey(Prescription, on_delete=models.CASCADE, related_name='dispensing_records')
    item = models.ForeignKey(PrescriptionItem, on_delete=models.CASCADE, related_name='dispensing_records', null=True, blank=True)
    pharmacist_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    pharmacist_name = models.CharField(max_length=128)
    action_type = models.CharField(max_length=32) # VERIFIED, DISPENSED, PARTIAL, UNAVAILABLE
    quantity_dispensed = models.IntegerField(default=0)
    notes = models.TextField(blank=True, null=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-timestamp']



