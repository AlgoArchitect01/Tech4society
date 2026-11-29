from django.http import HttpResponse, JsonResponse
import json

OPENAPI_SPEC = {
    "openapi": "3.0.3",
    "info": {
        "title": "FlowCare Hospital Patient-Flow & Operational Decision API",
        "description": "Centralized REST API for hospital patient-flow tracking, waiting-time estimation, triage routing, SimPy capacity simulation, and public queue broadcasting (HD-04).",
        "version": "1.0.0",
        "contact": {
            "name": "FlowCare Engineering Team",
            "email": "engineering@flowcare.hospital"
        }
    },
    "servers": [
        {
            "url": "/api/v1",
            "description": "FlowCare API v1 Gateway"
        }
    ],
    "paths": {
        "/health/": {
            "get": {
                "summary": "System Health Check",
                "description": "Verifies API responsiveness, SQLite database connectivity, and SimPy simulation engine status.",
                "responses": {
                    "200": {
                        "description": "System is healthy",
                        "content": {
                            "application/json": {
                                "example": {
                                    "status": "healthy",
                                    "timestamp": "2026-11-28T18:00:00Z",
                                    "version": "1.0.0",
                                    "database": "healthy",
                                    "services": {
                                        "database": "healthy",
                                        "simulationEngine": "healthy"
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        "/auth/login/": {
            "post": {
                "summary": "Staff Workstation Authentication",
                "description": "Authenticates clinical staff (Doctor, Receptionist, Lab, Pharmacy, Administrator) and returns JWT/Bearer token.",
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "username": {"type": "string", "example": "dr.mehta@flowcare.hospital"},
                                    "password": {"type": "string", "example": "HospitalPass2026!"}
                                },
                                "required": ["username"]
                            }
                        }
                    }
                },
                "responses": {
                    "200": {"description": "Authentication successful with token and user profile."}
                }
            }
        },
        "/visits/register/": {
            "post": {
                "summary": "Patient Registration & Triage Routing",
                "description": "Registers outpatient or emergency visit. True emergencies (isEmergency=True) are routed directly to Emergency & Trauma Bay (DEP-EMERG).",
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "fullName": {"type": "string", "example": "Ramesh Chandra"},
                                    "age": {"type": "integer", "example": 52},
                                    "gender": {"type": "string", "enum": ["MALE", "FEMALE", "OTHER"], "example": "MALE"},
                                    "contactPhone": {"type": "string", "example": "+91 98765 11001"},
                                    "visitReason": {"type": "string", "example": "Routine checkup"},
                                    "departmentId": {"type": "string", "example": "DEP-GM"},
                                    "assignedDoctorId": {"type": "string", "example": "DOC-001"},
                                    "priority": {"type": "string", "enum": ["NORMAL", "URGENT", "EMERGENCY", "ELDERLY", "WHEELCHAIR"], "example": "NORMAL"},
                                    "isEmergency": {"type": "boolean", "example": False},
                                    "preferredLanguage": {"type": "string", "enum": ["en", "hi", "pa", "mr", "or", "te", "bn"], "example": "hi"}
                                },
                                "required": ["fullName", "departmentId"]
                            }
                        }
                    }
                },
                "responses": {
                    "201": {"description": "Visit registered, token issued, journey stages initialized."}
                }
            }
        },
        "/patient/portal/{access_token}/": {
            "get": {
                "summary": "Patient Mobile Journey Tracker",
                "description": "Secure passwordless access to patient's real-time queue position, estimated wait, and journey milestones.",
                "parameters": [
                    {"name": "access_token", "in": "path", "required": True, "schema": {"type": "string"}, "description": "Visit-specific access token"}
                ],
                "responses": {
                    "200": {"description": "Patient portal data and milestones."}
                }
            }
        },
        "/departments/": {
            "get": {
                "summary": "List Hospital Departments",
                "description": "Retrieves all 12 operational hospital departments with active counter counts and congestion levels.",
                "responses": {
                    "200": {"description": "Array of serialized departments."}
                }
            }
        },
        "/doctors/": {
            "get": {
                "summary": "List Doctors & Duty Roster",
                "description": "Retrieves specialist doctors, current duty status, and waiting patient counts.",
                "responses": {
                    "200": {"description": "Doctor roster list."}
                }
            }
        },
        "/doctors/{doctor_id}/queue/": {
            "get": {
                "summary": "Doctor Workstation Queue",
                "description": "Retrieves active patient, called patients, and waiting queue for a specific doctor.",
                "parameters": [
                    {"name": "doctor_id", "in": "path", "required": True, "schema": {"type": "string"}}
                ],
                "responses": {
                    "200": {"description": "Queue state for doctor workstation."}
                }
            }
        },
        "/doctors/{doctor_id}/status/": {
            "post": {
                "summary": "Update Doctor Duty Status",
                "description": "Toggles doctor availability (AVAILABLE, ON_BREAK, OFF_DUTY).",
                "parameters": [
                    {"name": "doctor_id", "in": "path", "required": True, "schema": {"type": "string"}}
                ],
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "dutyStatus": {"type": "string", "enum": ["AVAILABLE", "ON_BREAK", "OFF_DUTY", "ON_LEAVE"]}
                                }
                            }
                        }
                    }
                },
                "responses": {
                    "200": {"description": "Duty status updated successfully."}
                }
            }
        },
        "/doctor/refer-specialist/": {
            "post": {
                "summary": "Refer Patient to Specialist",
                "description": "Transfers clinical case to another doctor, creating sequenced journey stages and notifications.",
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "visitId": {"type": "string"},
                                    "targetDoctorId": {"type": "string"},
                                    "referralNotes": {"type": "string"},
                                    "priority": {"type": "string"}
                                },
                                "required": ["visitId", "targetDoctorId"]
                            }
                        }
                    }
                },
                "responses": {
                    "200": {"description": "Specialist referral completed."}
                }
            }
        },
        "/display/queue/": {
            "get": {
                "summary": "Anonymized Public TV Queue Display",
                "description": "Real-time calling board for waiting room screens. Strictly anonymized: emits tokens and rooms only, zero PII.",
                "parameters": [
                    {"name": "department", "in": "query", "required": False, "schema": {"type": "string", "default": "ALL"}}
                ],
                "responses": {
                    "200": {"description": "Now serving and up next tokens."}
                }
            }
        },
        "/appointments/book/": {
            "post": {
                "summary": "Book Appointment Slot",
                "description": "Reserves an appointment. Features optimistic concurrency lock returning 409 Conflict if slot is already reserved.",
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "patientName": {"type": "string"},
                                    "patientPhone": {"type": "string"},
                                    "departmentId": {"type": "string"},
                                    "doctorId": {"type": "string"},
                                    "appointmentDate": {"type": "string", "format": "date"},
                                    "timeSlot": {"type": "string"},
                                    "symptoms": {"type": "string"},
                                    "priority": {"type": "string"}
                                },
                                "required": ["patientName", "appointmentDate", "timeSlot"]
                            }
                        }
                    }
                },
                "responses": {
                    "201": {"description": "Appointment booked successfully."},
                    "409": {"description": "Conflict: Time slot already reserved for this doctor."}
                }
            }
        },
        "/appointments/check-in/{booking_ref}/": {
            "post": {
                "summary": "Check-in Booked Appointment",
                "description": "Converts pre-booked appointment into active hospital visit and issues OPD queue token.",
                "parameters": [
                    {"name": "booking_ref", "in": "path", "required": True, "schema": {"type": "string"}}
                ],
                "responses": {
                    "200": {"description": "Appointment checked in, active visit token issued."}
                }
            }
        },
        "/visits/{visit_id}/caregivers/": {
            "post": {
                "summary": "Generate Caregiver Remote Access Pass",
                "description": "Creates secure read-only token allowing family members to monitor elderly or pediatric patient progress.",
                "parameters": [
                    {"name": "visit_id", "in": "path", "required": True, "schema": {"type": "string"}}
                ],
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "caregiverName": {"type": "string"},
                                    "relationship": {"type": "string"},
                                    "caregiverPhone": {"type": "string"}
                                }
                            }
                        }
                    }
                },
                "responses": {
                    "201": {"description": "Caregiver pass created with access token."}
                }
            }
        },
        "/caregiver/portal/{access_token}/": {
            "get": {
                "summary": "Caregiver Remote Portal",
                "description": "Read-only patient progress view for relatives without clinical mutation capabilities.",
                "parameters": [
                    {"name": "access_token", "in": "path", "required": True, "schema": {"type": "string"}}
                ],
                "responses": {
                    "200": {"description": "Patient status, current room, and milestones."}
                }
            }
        },
        "/simulations/run/": {
            "post": {
                "summary": "Run SimPy Capacity Simulation",
                "description": "Executes discrete-event queue clearance simulation evaluating clearance rates, wait times, and counter utilization.",
                "requestBody": {
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "waitingPatients": {"type": "integer", "default": 30},
                                    "serviceDurationMean": {"type": "number", "default": 10.0},
                                    "activeCounters": {"type": "integer", "default": 1}
                                }
                            }
                        }
                    }
                },
                "responses": {
                    "200": {"description": "SimPy simulated clearance minutes, average wait, max wait, and queue curves."}
                }
            }
        },
        "/admin/recommendations/{rec_id}/approve/": {
            "post": {
                "summary": "Approve AI Capacity Recommendation",
                "description": "Idempotently activates additional service counters in the live database based on simulation results.",
                "parameters": [
                    {"name": "rec_id", "in": "path", "required": True, "schema": {"type": "string"}}
                ],
                "responses": {
                    "200": {"description": "Capacity adjustment approved and applied."}
                }
            }
        },
        "/admin/audit-logs/": {
            "get": {
                "summary": "List Operational Audit Logs",
                "description": "Tamper-evident operational and clinical audit trail capturing triage overrides, duty toggles, and referrals.",
                "responses": {
                    "200": {"description": "Audit log entries list."}
                }
            }
        },
        "/laboratory/workstation/": {
            "get": {
                "summary": "Diagnostic Laboratory Workstation Queue & Multi-Test Orders",
                "description": "Returns authenticated lab employee profile, STAT/Urgent/Routine referrals, granular DiagnosticTestOrder statuses, and counters.",
                "responses": {"200": {"description": "Laboratory workstation payload."}}
            }
        },
        "/laboratory/orders/{order_id}/transition/": {
            "post": {
                "summary": "Transition Individual Diagnostic Test Order & Finalize Report",
                "description": "Supports START_PROCESSING, SAMPLE_COLLECTED, ENTER_RESULTS, FINALIZE_REPORT, AMEND_REPORT, CANCEL, RESCHEDULE.",
                "responses": {"200": {"description": "Updated test order."}}
            }
        },
        "/laboratory/orders/{order_id}/upload-report/": {
            "post": {
                "summary": "Upload Diagnostic Report File",
                "description": "Multipart upload of synthetic diagnostic report (PDF, TXT, CSV, PNG, JPG <= 5MB) to protected storage.",
                "responses": {"200": {"description": "Uploaded report metadata."}}
            }
        },
        "/diagnostics/reports/{order_id}/download/": {
            "get": {
                "summary": "Download Protected Diagnostic Report",
                "description": "Requires authenticated clinical staff session OR matching patient visit accessToken.",
                "responses": {"200": {"description": "Binary file stream."}}
            }
        },
        "/laboratory/referrals/{referral_id}/finalize/": {
            "post": {
                "summary": "Finalize Lab Referral & Notify Referring Doctor",
                "description": "Validates all active test orders are RESULTS_READY, closes Lab stage, and creates Doctor Round 2 follow-up queue.",
                "responses": {"200": {"description": "Follow-up token created."}, "409": {"description": "Unresolved test orders remain."}}
            }
        },
        "/pharmacy/workstation/": {
            "get": {
                "summary": "Pharmacy Workstation & Structured Prescriptions",
                "description": "Returns authenticated pharmacist details, prescriptions, line items, dispensing records, and workload counts.",
                "responses": {"200": {"description": "Pharmacy workstation payload."}}
            }
        },
        "/pharmacy/prescriptions/{rx_id}/items/{item_id}/dispense/": {
            "post": {
                "summary": "Record Medication Dispense / Partial / Unavailable",
                "description": "Updates individual item dispensing quantity/status without modifying doctor-ordered dosage.",
                "responses": {"200": {"description": "Updated prescription."}}
            }
        },
        "/pharmacy/prescriptions/{rx_id}/complete/": {
            "post": {
                "summary": "Complete Pharmacy Stage",
                "description": "Validates all items verified/resolved and closes Pharmacy stage without prematurely discharging final-review visits.",
                "responses": {"200": {"description": "Pharmacy stage completed."}}
            }
        },
        "/pharmacy/prescriptions/{rx_id}/send-final-review/": {
            "post": {
                "summary": "Forward Patient for Final Doctor Review",
                "description": "Activates Round 3 Final Review queue for the authorized follow-up physician.",
                "responses": {"200": {"description": "Final review queue entry created."}}
            }
        },
        "/doctor/visits/{visit_id}/discharge/": {
            "post": {
                "summary": "Complete Final Review & Authorize Discharge",
                "description": "Doctor-only endpoint enforcing premature discharge validation (or clinical override reason) before completing hospital visit.",
                "responses": {"200": {"description": "Visit completed & discharged."}, "409": {"description": "Unresolved diagnostic/pharmacy blockers."}}
            }
        },
        "/doctors/roster/": {
            "get": {
                "summary": "Smart Doctor Roster, Filtering, Waiting-Time & Workload Recommendation",
                "description": "Returns batched doctor workload, dynamic waiting estimates, medical eligibility, and deterministic ranking.",
                "parameters": [
                    {"name": "departmentId", "in": "query", "schema": {"type": "string"}},
                    {"name": "specialization", "in": "query", "schema": {"type": "string"}},
                    {"name": "dutyStatus", "in": "query", "schema": {"type": "string"}},
                    {"name": "availableOnly", "in": "query", "schema": {"type": "boolean"}},
                    {"name": "hasAppointmentSlots", "in": "query", "schema": {"type": "boolean"}},
                    {"name": "maxWaitMinutes", "in": "query", "schema": {"type": "integer"}},
                    {"name": "maxWaitingPatients", "in": "query", "schema": {"type": "integer"}},
                    {"name": "search", "in": "query", "schema": {"type": "string"}},
                    {"name": "priority", "in": "query", "schema": {"type": "string"}},
                    {"name": "sortBy", "in": "query", "schema": {"type": "string", "enum": ["recommended", "lowest_wait", "highest_wait", "fewest_waiting", "most_waiting", "earliest_available", "shortest_duration", "name_asc", "name_desc"]}}
                ],
                "responses": {"200": {"description": "Sorted and filtered doctor roster with workload & recommendation metadata."}, "400": {"description": "Invalid sort or filter parameter."}}
            }
        }
    }
}


def openapi_schema_view(request):
    """Returns OpenAPI 3.0.3 specification JSON."""
    return JsonResponse(OPENAPI_SPEC, safe=False)


def swagger_ui_view(request):
    """Serves official Swagger UI interactive documentation."""
    html = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FlowCare API — Swagger UI</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; padding: 0; background: #fafafa; font-family: sans-serif; }
    .topbar { background-color: #123047 !important; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = () => {
      window.ui = SwaggerUIBundle({
        url: '/api/v1/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        plugins: [
          SwaggerUIBundle.plugins.DownloadUrl
        ],
        layout: "StandaloneLayout"
      });
    };
  </script>
</body>
</html>"""
    return HttpResponse(html, content_type="text/html")


def redoc_ui_view(request):
    """Serves official ReDoc modern documentation."""
    html = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FlowCare API — ReDoc</title>
  <link href="https://fonts.googleapis.com/css?family=Montserrat:300,400,700|Roboto:300,400,700" rel="stylesheet">
  <style>
    body { margin: 0; padding: 0; }
  </style>
</head>
<body>
  <redoc spec-url="/api/v1/openapi.json"></redoc>
  <script src="https://cdn.redoc.ly/redoc/latest/bundles/redoc.standalone.js"></script>
</body>
</html>"""
    return HttpResponse(html, content_type="text/html")
