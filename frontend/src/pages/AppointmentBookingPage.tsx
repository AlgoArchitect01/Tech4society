import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../api';
import { FlowCareLogo } from '../components/common/FlowCareLogo';
import { 
  Calendar, 
  Clock, 
  User, 
  Phone, 
  CheckCircle2, 
  ArrowLeft, 
  Stethoscope, 
  Building2, 
  Sparkles,
  QrCode
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export const AppointmentBookingPage: React.FC = () => {
  const navigate = useNavigate();

  const [patientName, setPatientName] = useState('Rahul Sharma');
  const [patientPhone, setPatientPhone] = useState('+91 98765 43210');
  const [patientAge, setPatientAge] = useState(34);
  const [patientGender, setPatientGender] = useState('MALE');
  const [departmentId, setDepartmentId] = useState('DEP-GM');
  const [doctorId, setDoctorId] = useState('DOC-001');
  const [appointmentDate, setAppointmentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedSlot, setSelectedSlot] = useState('10:00 AM');
  const [symptoms, setSymptoms] = useState('Persistent fatigue, dry cough, and routine blood pressure review');
  const [bookingSuccess, setBookingSuccess] = useState<any | null>(null);

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api.getDepartments(),
  });

  const { data: doctorRoster = [] } = useQuery({
    queryKey: ['doctorRoster'],
    queryFn: () => api.getDoctorRoster(),
  });

  const { data: slotData } = useQuery({
    queryKey: ['appointmentSlots', doctorId, appointmentDate],
    queryFn: () => api.getAvailableAppointmentSlots(doctorId, appointmentDate),
  });

  const bookMutation = useMutation({
    mutationFn: () => api.bookAppointment({
      patientName,
      patientPhone,
      patientAge,
      patientGender,
      departmentId,
      doctorId,
      appointmentDate,
      timeSlot: selectedSlot,
      symptoms,
      priority: 'ROUTINE',
    }),
    onSuccess: (res) => {
      setBookingSuccess(res);
    },
  });

  const filteredDoctors = doctorRoster.filter(
    (d: any) => !departmentId || d.departmentId === departmentId || departmentId === 'DEP-GM'
  );

  return (
    <div className="min-h-screen bg-clinical-ice flex flex-col font-sans">
      <header className="bg-clinical-white border-b border-clinical-border px-6 py-4 shadow-subtle">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <FlowCareLogo size="sm" showTagline />
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Hospital Home</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8">
        <div className="bg-clinical-white border border-clinical-border rounded-3xl p-6 sm:p-8 shadow-card space-y-6">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold rounded-full mb-2">
              <Calendar className="w-3.5 h-3.5" />
              <span>Outpatient OPD Online Booking</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-clinical-navy">
              Book Doctor Consultation Appointment
            </h1>
            <p className="text-xs text-clinical-secondary mt-1">
              Reserve your OPD appointment in advance. On arrival at the hospital, scan your confirmation code at reception to immediately join the live consultation queue.
            </p>
          </div>

          {bookingSuccess ? (
            <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">Booking Confirmed</span>
                <h2 className="text-xl font-black text-clinical-navy mt-1">
                  Reference: {bookingSuccess.bookingReference}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Scheduled for <span className="font-bold text-slate-800">{bookingSuccess.appointmentDate} at {bookingSuccess.timeSlot}</span> with <span className="font-bold text-clinical-blue">{bookingSuccess.doctorName}</span>.
                </p>
              </div>

              {/* QR Code Barcode */}
              <div className="bg-white p-4 rounded-xl border border-emerald-300 w-fit mx-auto shadow-subtle flex flex-col items-center">
                <QRCodeSVG value={bookingSuccess.bookingReference} size={110} level="M" />
                <span className="text-[10px] font-mono font-bold text-slate-500 mt-2">
                  {bookingSuccess.bookingReference}
                </span>
              </div>

              <p className="text-xs text-emerald-900 max-w-md mx-auto">
                {bookingSuccess.instructions}
              </p>

              <div className="pt-2 flex justify-center gap-3">
                <button
                  onClick={() => navigate('/')}
                  className="px-5 py-2.5 bg-clinical-blue text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-colors"
                >
                  Return to Home
                </button>
                <button
                  onClick={() => {
                    setBookingSuccess(null);
                  }}
                  className="px-5 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition-colors"
                >
                  Book Another Appointment
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); bookMutation.mutate(); }} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1">
                    Patient Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1">
                    Mobile Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1">Age *</label>
                  <input
                    type="number"
                    value={patientAge}
                    onChange={(e) => setPatientAge(Number(e.target.value))}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1">Gender *</label>
                  <select
                    value={patientGender}
                    onChange={(e) => setPatientGender(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1">Appointment Date *</label>
                  <input
                    type="date"
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>

              {/* Department & Doctor Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1">
                    Department / Specialty *
                  </label>
                  <select
                    value={departmentId}
                    onChange={(e) => {
                      setDepartmentId(e.target.value);
                      const matchingDoc = doctorRoster.find((d: any) => d.departmentId === e.target.value);
                      if (matchingDoc) setDoctorId(matchingDoc.id);
                    }}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name} ({d.floor})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1">
                    Consulting Doctor *
                  </label>
                  <select
                    value={doctorId}
                    onChange={(e) => setDoctorId(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 bg-white"
                  >
                    {filteredDoctors.map((doc: any) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.name} — {doc.specialization} ({doc.roomNumber})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Available Time Slots Grid */}
              <div>
                <label className="block text-xs font-bold text-clinical-navy mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-clinical-blue" />
                    <span>Select Preferred Consultation Time Slot</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">30-minute intervals</span>
                </label>

                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {(slotData?.slots || [
                    { slot: '09:00 AM', isAvailable: true },
                    { slot: '09:30 AM', isAvailable: false },
                    { slot: '10:00 AM', isAvailable: true },
                    { slot: '10:30 AM', isAvailable: true },
                    { slot: '11:00 AM', isAvailable: true },
                    { slot: '11:30 AM', isAvailable: false },
                    { slot: '02:00 PM', isAvailable: true },
                    { slot: '02:30 PM', isAvailable: true },
                    { slot: '03:00 PM', isAvailable: true },
                    { slot: '03:30 PM', isAvailable: true },
                    { slot: '04:00 PM', isAvailable: true },
                  ]).map((slotObj: any) => (
                    <button
                      key={slotObj.slot}
                      type="button"
                      disabled={!slotObj.isAvailable}
                      onClick={() => setSelectedSlot(slotObj.slot)}
                      className={`py-2 px-1 rounded-xl text-xs font-bold border transition-all text-center ${
                        !slotObj.isAvailable
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through'
                          : selectedSlot === slotObj.slot
                          ? 'bg-clinical-blue text-white border-clinical-blue shadow-sm'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {slotObj.slot}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-clinical-navy mb-1">
                  Reason for Visit / Symptoms
                </label>
                <textarea
                  rows={2}
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="Describe your health symptoms or reason for visit..."
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 bg-slate-50"
                />
              </div>

              {bookMutation.isError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 font-medium">
                  {(bookMutation.error as any)?.message || 'Unable to book this appointment slot. Please choose another slot.'}
                </div>
              )}

              <button
                type="submit"
                disabled={bookMutation.isPending}
                className="w-full py-3.5 bg-clinical-blue hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-subtle flex items-center justify-center gap-2"
              >
                <Calendar className="w-4 h-4" />
                <span>{bookMutation.isPending ? 'Confirming Appointment...' : 'Confirm & Reserve OPD Appointment'}</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
