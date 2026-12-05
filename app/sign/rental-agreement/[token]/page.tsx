"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Signature from "@/app/components/Signature";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileSignature,
  Car,
  User,
  ShieldCheck,
} from "lucide-react";

interface SigningStatus {
  status: "pending" | "signed" | "expired" | "revoked" | "not_sent";
  token?: string;
  client_email?: string;
  required_signatures?: string[];
  sent_at?: string;
  expires_at?: string;
  signed_at?: string;
  days_remaining?: number;
  hours_remaining?: number;
}

interface ChangeVehicleEntry {
  vehicle_reg?: string;
  vehicle_make?: string;
  vehicle_model?: string;
  date_out?: string;
  date_in?: string;
  rate_per_day?: string;
  car_signature?: string | null;
}

interface AgreementDetails {
  rental_agreement_id: number;
  claim_id: string;
  valid_from?: string;
  valid_till?: string;
  hirer_name?: string;
  title?: string;
  permanent_address?: string;
  additional_driver_name?: string;
  licence_no?: string;
  daily_rate?: string;
  policy_excess?: string;
  deposit?: string;
  refuelling_charge?: string;
  insurance_company?: string;
  policy_no?: string;
  insurance_dates?: string;
  own_insurance_confirm?: string;
  hire_vehicle_reg?: string;
  hire_vehicle_make?: string;
  hire_vehicle_model?: string;
  hire_vehicle_group?: string;
  hire_vehicle_date_out?: string;
  hire_vehicle_date_in?: string;
  hire_vehicle_rate_per_day?: string;
  total_cost?: string;
  vat?: string;
  hirer_signature_terms?: string | null;
  hirer_signature_insurance?: string | null;
  declaration_signature?: string | null;
  liability_signature?: string | null;
  change_vehicle_history?: ChangeVehicleEntry[];
}

const SIGNATURE_LABELS: Record<string, { title: string; subtitle: string }> = {
  hirer_signature_terms: {
    title: "Hire Agreement Terms & Conditions",
    subtitle: "I agree to the hire agreement terms, rates, and charges listed above.",
  },
  hirer_signature_insurance: {
    title: "Hirer's Own Insurance Declaration",
    subtitle: "I confirm the insurance details and declarations provided are accurate.",
  },
  declaration_signature: {
    title: "Declaration",
    subtitle: "I declare that all statements made in this agreement are true and complete.",
  },
  liability_signature: {
    title: "Statement of Liability",
    subtitle: "I accept liability for any parking, traffic, or congestion charges incurred during hire.",
  },
};

export default function PublicSignRentalAgreementPage() {
  const params = useParams();
  const token = params?.token as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signingStatus, setSigningStatus] = useState<SigningStatus | null>(null);
  const [agreement, setAgreement] = useState<AgreementDetails | null>(null);
  const [signatures, setSignatures] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const fetchAgreement = async () => {
      try {
        setLoading(true);
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
        const res = await fetch(`${apiUrl}/api/public/sign/rental-agreement/${encodeURIComponent(token)}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          setError(errData.detail || "This signing link is invalid or no longer available.");
          return;
        }
        const data = await res.json();
        setSigningStatus(data.signing_status);
        setAgreement(data.agreement);
      } catch (err) {
        console.error("Failed to load signing page:", err);
        setError("Unable to load rental agreement. Please try again later.");
      } finally {
        setLoading(false);
      }
    };
    fetchAgreement();
  }, [token]);

  const requiredFields =
    signingStatus?.required_signatures && signingStatus.required_signatures.length > 0
      ? signingStatus.required_signatures
      : [
          "hirer_signature_insurance",
          "declaration_signature",
          "liability_signature",
        ];

  const completedCount = requiredFields.filter((f) => Boolean(signatures[f])).length;

  const handleApplyFirstToAll = () => {
    const firstAvailable = requiredFields.map((f) => signatures[f]).find(Boolean);
    if (!firstAvailable) {
      setSubmitError("Please draw at least one signature first before applying to all.");
      return;
    }
    const updated: Record<string, string | null> = {};
    requiredFields.forEach((f) => {
      updated[f] = firstAvailable;
    });
    setSignatures(updated);
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const missing = requiredFields.filter((f) => !signatures[f]);
    if (missing.length > 0) {
      setSubmitError(
        `Please complete all ${requiredFields.length} required signatures (${missing.length} remaining).`
      );
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/public-sign-rental", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          claimId: agreement?.claim_id,
          rentalAgreementId: agreement?.rental_agreement_id,
          signatures,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSubmitError(data.message || "Failed to submit signatures. Please try again.");
        return;
      }
      setSubmitSuccess(true);
      if (data.signing_status) {
        setSigningStatus(data.signing_status);
      }
    } catch (err) {
      console.error("Submit signature error:", err);
      setSubmitError("Network error while submitting signatures.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-green-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-gray-600 font-medium">Loading your Rental Agreement...</p>
        </div>
      </div>
    );
  }

  if (error || !agreement || !signingStatus) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center space-y-4 border border-gray-200">
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto" />
          <h1 className="text-xl font-bold text-gray-900">Link Unavailable</h1>
          <p className="text-gray-600 text-sm">{error || "This signing link is invalid."}</p>
        </div>
      </div>
    );
  }

  if (submitSuccess || signingStatus.status === "signed") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center space-y-4 border border-green-200">
          <CheckCircle2 className="w-14 h-14 text-green-600 mx-auto" />
          <h1 className="text-2xl font-bold text-gray-900">Agreement Signed</h1>
          <p className="text-gray-600 text-sm">
            Thank you, <strong>{agreement.hirer_name || "Customer"}</strong>. Your signatures for
            Claim <strong>#{agreement.claim_id}</strong> have been securely recorded.
          </p>
          {signingStatus.signed_at && (
            <p className="text-xs text-gray-500">
              Signed on {new Date(signingStatus.signed_at).toLocaleString("en-GB")}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (signingStatus.status === "expired" || signingStatus.status === "revoked") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center space-y-4 border border-red-200">
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto" />
          <h1 className="text-xl font-bold text-gray-900">
            {signingStatus.status === "expired" ? "Signing Link Expired" : "Signing Link Revoked"}
          </h1>
          <p className="text-gray-600 text-sm">
            {signingStatus.status === "expired"
              ? "This signing link has expired. Please contact Go Green Car Hire Ltd to request a new link."
              : "This signing link was cancelled by staff. Please contact Go Green Car Hire Ltd for a new link."}
          </p>
        </div>
      </div>
    );
  }

  const expiryLabel =
    (signingStatus.days_remaining || 0) > 0
      ? `Expires in ${signingStatus.days_remaining} day${signingStatus.days_remaining === 1 ? "" : "s"}`
      : `Expires in ${signingStatus.hours_remaining || 1} hour${signingStatus.hours_remaining === 1 ? "" : "s"}`;

  const getSignatureMeta = (field: string) => {
    if (field.startsWith("car_signature:")) {
      const idx = Number(field.split(":")[1]);
      const car = Array.isArray(agreement?.change_vehicle_history)
        ? agreement.change_vehicle_history[idx]
        : undefined;
      const carLabel = car
        ? `${car.vehicle_reg || "Vehicle"} (${[car.vehicle_make, car.vehicle_model].filter(Boolean).join(" ")})`
        : `Vehicle #${idx + 1}`;
      const dates =
        car?.date_out || car?.date_in
          ? ` • ${car.date_out || "—"} to ${car.date_in || "—"}`
          : "";
      const rate = car?.rate_per_day ? ` • £${car.rate_per_day}/day` : "";
      return {
        title: `Change of Vehicle Signature — ${carLabel}`,
        subtitle: `I accept the change of hire vehicle${dates}${rate}.`,
      };
    }
    return (
      SIGNATURE_LABELS[field] || {
        title: field,
        subtitle: "Please sign below.",
      }
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-green-700 font-bold text-lg">
              <FileSignature className="w-6 h-6" />
              <span>Go Green Car Hire Ltd</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mt-1">
              Rental Agreement — Claim #{agreement.claim_id}
            </h1>
            <p className="text-sm text-gray-500">
              Please review the hire details below and provide your signatures.
            </p>
          </div>
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold self-start">
            <Clock className="w-4 h-4 shrink-0" />
            <span>{expiryLabel}</span>
          </div>
        </div>

        {/* Summary Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-gray-800 text-sm">
              <User className="w-4 h-4 text-green-600" />
              <span>Hirer Details</span>
            </div>
            <div className="text-sm text-gray-700 space-y-1">
              <p><span className="text-gray-500">Name:</span> {agreement.title ? `${agreement.title} ` : ""}{agreement.hirer_name || "—"}</p>
              <p><span className="text-gray-500">Address:</span> {agreement.permanent_address || "—"}</p>
              <p><span className="text-gray-500">Licence No:</span> {agreement.licence_no || "—"}</p>
              {agreement.additional_driver_name && (
                <p><span className="text-gray-500">Additional Driver:</span> {agreement.additional_driver_name}</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-gray-800 text-sm">
              <Car className="w-4 h-4 text-green-600" />
              <span>Hire Vehicle &amp; Rates</span>
            </div>
            <div className="text-sm text-gray-700 space-y-1">
              <p>
                <span className="text-gray-500">Vehicle:</span>{" "}
                {[agreement.hire_vehicle_make, agreement.hire_vehicle_model].filter(Boolean).join(" ") || "—"}
                {agreement.hire_vehicle_reg ? ` (${agreement.hire_vehicle_reg})` : ""}
              </p>
              <p>
                <span className="text-gray-500">Hire Period:</span>{" "}
                {agreement.hire_vehicle_date_out || agreement.valid_from || "—"} to{" "}
                {agreement.hire_vehicle_date_in || agreement.valid_till || "—"}
              </p>
              <p>
                <span className="text-gray-500">Daily Rate:</span>{" "}
                {agreement.hire_vehicle_rate_per_day || agreement.daily_rate
                  ? `£${agreement.hire_vehicle_rate_per_day || agreement.daily_rate}`
                  : "—"}
              </p>
              <p>
                <span className="text-gray-500">Policy Excess / Deposit:</span>{" "}
                {agreement.policy_excess ? `£${agreement.policy_excess}` : "—"} /{" "}
                {agreement.deposit ? `£${agreement.deposit}` : "—"}
              </p>
            </div>
          </div>
        </div>

        {(agreement.insurance_company || agreement.policy_no) && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-gray-800 text-sm">
              <ShieldCheck className="w-4 h-4 text-green-600" />
              <span>Insurance Details</span>
            </div>
            <div className="text-sm text-gray-700 flex flex-wrap gap-x-6 gap-y-1">
              <p><span className="text-gray-500">Company:</span> {agreement.insurance_company || "—"}</p>
              <p><span className="text-gray-500">Policy No:</span> {agreement.policy_no || "—"}</p>
              <p><span className="text-gray-500">Dates:</span> {agreement.insurance_dates || "—"}</p>
            </div>
          </div>
        )}

        {/* Signature Form */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                Required Signatures ({completedCount}/{requiredFields.length})
              </h2>
              <p className="text-xs text-gray-500">
                Sign inside each box below using your finger or mouse.
              </p>
            </div>
            {requiredFields.length > 1 && (
              <button
                type="button"
                onClick={handleApplyFirstToAll}
                className="text-xs font-semibold px-3 py-2 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 transition self-start"
              >
                Apply first signature to all
              </button>
            )}
          </div>

          <div className="space-y-6">
            {requiredFields.map((field) => {
              const meta = getSignatureMeta(field);
              const isDone = Boolean(signatures[field]);
              return (
                <div
                  key={field}
                  className={`p-4 rounded-xl border ${
                    isDone ? "border-green-300 bg-green-50/30" : "border-gray-200 bg-gray-50/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h3 className="font-semibold text-gray-900 text-sm">{meta.title}</h3>
                      <p className="text-xs text-gray-500">{meta.subtitle}</p>
                    </div>
                    {isDone && (
                      <span className="text-xs font-semibold text-green-700 bg-green-100 px-2.5 py-1 rounded-full">
                        Signed ✓
                      </span>
                    )}
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-gray-200">
                    <Signature
                      onSign={(dataUrl) =>
                        setSignatures((prev) => ({ ...prev, [field]: dataUrl }))
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {submitError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-6 rounded-xl bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-semibold text-base transition shadow-sm"
          >
            {submitting ? "Submitting Signatures..." : "Submit Signed Agreement"}
          </button>
        </form>
      </div>
    </div>
  );
}
