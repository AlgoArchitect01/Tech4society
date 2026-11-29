from django.urls import path
from . import views
from . import openapi

urlpatterns = [
    # Auth
    path('auth/login/', views.auth_login),
    path('auth/logout/', views.auth_logout),
    path('auth/me/', views.auth_me),

    # Visits & Patient Portal
    path('visits/register/', views.register_visit),
    path('patient/portal/<str:access_token>/', views.patient_portal),

    # Departments & Queues
    path('departments/', views.list_departments),
    path('departments/<str:department_id>/queue/', views.department_queue),
    path('doctors/', views.list_doctors),
    path('queues/<str:queue_id>/call/', views.call_patient),
    path('queues/<str:queue_id>/recall/', views.recall_patient),
    path('queues/<str:queue_id>/start/', views.start_service),

    # Public Waiting Area Queue Display & Announcements
    path('display/queue/', views.public_queue_display),
    path('display/announcements/', views.public_queue_announcements),

    # Patient Preferences & Accessibility
    path('patient/preferences/<str:access_token>/', views.update_patient_preferences),

    # Staff-Assisted Navigation Roster
    path('reception/assistance/', views.list_assisted_patients),
    path('reception/assistance/<str:patient_id>/update/', views.update_assisted_patient),

    # Doctor Workflow
    path('doctor/consultations/<str:visit_id>/complete/', views.complete_consultation),
    path('doctor/visits/<str:visit_id>/discharge/', views.doctor_discharge_visit),

    # Laboratory & Diagnostics
    path('laboratory/workstation/', views.laboratory_workstation_data),
    path('laboratory/referrals/<str:referral_id>/acknowledge/', views.laboratory_acknowledge_referral),
    path('laboratory/referrals/<str:referral_id>/start-service/', views.laboratory_start_procedure),
    path('laboratory/referrals/<str:referral_id>/finalize/', views.laboratory_finalize_and_notify),
    path('laboratory/orders/<str:order_id>/transition/', views.laboratory_order_transition),
    path('laboratory/orders/<str:order_id>/upload-report/', views.laboratory_upload_report),
    path('diagnostics/reports/<str:order_id>/download/', views.download_diagnostic_report),
    path('doctor/referrals/<str:referral_id>/review/', views.doctor_review_diagnostic_results),
    path('laboratory/check-in/', views.laboratory_check_in),
    path('diagnostics/<str:visit_id>/sample-collected/', views.sample_collected),
    path('diagnostics/<str:visit_id>/results-ready/', views.results_ready),

    # Dedicated Emergency Department Transfer
    path('emergency/transfers/', views.emergency_transfers_list),
    path('emergency/transfers/<str:transfer_id>/acknowledge/', views.emergency_transfer_acknowledge),

    # Pharmacy
    path('pharmacy/workstation/', views.pharmacy_workstation_data),
    path('pharmacy/prescriptions/<str:rx_id>/acknowledge/', views.pharmacy_acknowledge),
    path('pharmacy/prescriptions/<str:rx_id>/start-verification/', views.pharmacy_start_verification),
    path('pharmacy/prescriptions/<str:rx_id>/items/<str:item_id>/dispense/', views.pharmacy_dispense_item),
    path('pharmacy/prescriptions/<str:rx_id>/complete/', views.pharmacy_complete_prescription),
    path('pharmacy/prescriptions/<str:rx_id>/send-final-review/', views.pharmacy_send_final_review),
    path('pharmacy/dispense/<str:visit_id>/', views.pharmacy_dispense),

    # Administration, Digital Twin & Simulation
    path('admin/dashboard/', views.admin_dashboard),
    path('admin/department-metrics/', views.admin_department_metrics),
    path('admin/alerts/', views.admin_alerts),
    path('admin/counters/', views.admin_counters),
    path('admin/staff/', views.admin_staff),
    path('admin/staff-accounts/', views.admin_staff_accounts),
    path('admin/doctors/', views.admin_doctors),
    path('simulations/run/', views.run_simulation_api),
    path('admin/recommendations/', views.list_recommendations),
    path('admin/recommendations/<str:rec_id>/approve/', views.approve_recommendation),
    path('admin/recommendations/<str:rec_id>/reject/', views.reject_recommendation),

    # Doctor Roster, Status, Queue & Specialist Referrals
    path('doctors/roster/', views.doctor_roster),
    path('doctors/<str:doctor_id>/status/', views.update_doctor_status),
    path('doctors/<str:doctor_id>/queue/', views.doctor_queue),
    path('doctor/refer-specialist/', views.refer_specialist),

    # Queue Actions: No-Show & Defer
    path('queues/<str:queue_id>/no-show/', views.no_show_patient),
    path('queues/<str:queue_id>/defer/', views.defer_patient),

    # Returning Patient Search & History
    path('patients/search/', views.search_patients),
    path('patients/<str:patient_id>/history/', views.patient_history),

    # Proactive Congestion Forecasting
    path('admin/congestion-forecast/', views.congestion_forecast),

    # Appointments
    path('appointments/available-slots/', views.available_appointment_slots),
    path('appointments/book/', views.book_appointment),
    path('appointments/check-in/<str:booking_ref>/', views.check_in_appointment),
    path('appointments/', views.list_appointments),

    # Audit Logs
    path('admin/audit-logs/', views.list_audit_logs),

    # Feedback & Analytics
    path('patient/feedback/', views.submit_feedback),
    path('admin/feedback-analytics/', views.feedback_analytics),

    # Caregiver & Family Access
    path('visits/<str:visit_id>/caregivers/', views.add_caregiver),
    path('caregiver/portal/<str:access_token>/', views.caregiver_portal),

    # Health Check
    path('health/', views.health_check),

    # OpenAPI 3.0, Swagger UI & ReDoc Documentation
    path('openapi.json', openapi.openapi_schema_view),
    path('docs/swagger/', openapi.swagger_ui_view),
    path('docs/redoc/', openapi.redoc_ui_view),
]
