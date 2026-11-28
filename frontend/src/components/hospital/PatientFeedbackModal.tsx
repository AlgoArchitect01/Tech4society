import React, { useState } from 'react';
import { Star, CheckCircle2, MessageSquare, Send } from 'lucide-react';
import { api } from '../../api';

interface PatientFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  language: string;
}

export const PatientFeedbackModal: React.FC<PatientFeedbackModalProps> = ({
  isOpen,
  onClose,
  token,
  language,
}) => {
  const [overallRating, setOverallRating] = useState(5);
  const [waitTimeRating, setWaitTimeRating] = useState(5);
  const [staffCourtesyRating, setStaffCourtesyRating] = useState(5);
  const [cleanlinessRating, setCleanlinessRating] = useState(5);
  const [audioNavRating, setAudioNavRating] = useState(5);
  const [comments, setComments] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.submitPatientFeedback({
        token,
        overallRating,
        waitTimeRating,
        staffCourtesyRating,
        cleanlinessRating,
        audioNavRating,
        comments,
        language,
      });
      setSubmitted(true);
      setTimeout(() => {
        onClose();
        setSubmitted(false);
      }, 2000);
    } catch (err) {
      console.error(err);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const renderStars = (rating: number, setRating: (r: number) => void) => (
    <div className="flex gap-1.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => setRating(star)}
          className={`p-1 transition-transform hover:scale-110 ${
            star <= rating ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
          }`}
        >
          <Star className="w-5 h-5 fill-current" />
        </button>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b">
          <div>
            <h3 className="text-base font-bold text-clinical-navy">
              Patient Care & Experience Rating
            </h3>
            <span className="text-xs text-slate-500">Token: {token} • Help us improve hospital services</span>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
          >
            ×
          </button>
        </div>

        {submitted ? (
          <div className="py-8 text-center space-y-2">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h4 className="text-base font-bold text-slate-800">Thank You For Your Feedback!</h4>
            <p className="text-xs text-slate-500">Your ratings have been submitted to hospital quality management.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-800">Overall Hospital Experience</span>
              {renderStars(overallRating, setOverallRating)}
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-800">Queue & Waiting Time</span>
              {renderStars(waitTimeRating, setWaitTimeRating)}
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-800">Doctor & Staff Courtesy</span>
              {renderStars(staffCourtesyRating, setStaffCourtesyRating)}
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-800">Cleanliness & Hygiene</span>
              {renderStars(cleanlinessRating, setCleanlinessRating)}
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-800">Voice Navigation & Signage</span>
              {renderStars(audioNavRating, setAudioNavRating)}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Additional Comments / Suggestions (Optional)
              </label>
              <textarea
                rows={2}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Share your thoughts about your visit..."
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-clinical-blue hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-subtle flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Submitting...' : 'Submit Feedback'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
