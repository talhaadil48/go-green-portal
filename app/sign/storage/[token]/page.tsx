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
  PoundSterling,
} from "lucide-react";

interface SigningStatus {
  status: "pending" | "signed" | "expired" | "revoked" | "not_sent";
  token?: string;
  client_email?: string;
  sent_at?: string;
  expires_at?: string;
  signed_at?: string;
  days_remaining?: number;
  hours_remaining?: number;
}

interface StorageDetails {
  claim_id: string;
  name?: string;
  postcode?: string;
  address1?: string;
  address2?: string;
  vehicle_make?: string;
  vehicle_model?: string;
  registration_number?: string;
  date_of_recovery?: string;
  storage_start_date?: string;
  storage_end_date?: string;
  number_of_days?: number;
  charges_per_day?: string;
  total_storage_charge?: string;
  recovery_charge?: string;
  subtotal?: string;
  vat_amount?: string;
  invoice_total?: string;
  client_date?: string;
  client_signature?: string | null;
}

export default function PublicSignStoragePage() {
  const params = useParams();
  const token = params?.token as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signingStatus, setSigningStatus] = useState<SigningStatus | null>(null);
  const [storage, setStorage] = useState<StorageDetails | null>(null);
  const [clientSignature, setClientSignature] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const fetchStorage = async () => {
      try {
        setLoading(true);
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
        const res = await fetch(`${apiUrl}/api/public/sign/storage/${encodeURIComponent(token)}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          setError(errData.detail || "This signing link is invalid or no longer available.");
          return;
        }
        const data = await res.json();
        setSigningStatus(data.signing_status);
        setStorage(data.storage);
      } catch (err) {
        console.error("Failed to load storage signing page:", err);
        setError("Unable to load storage form. Please try again later.");
      } finally {
        setLoading(false);
      }
    };
    fetchStorage();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!clientSignature) {
      setSubmitError("Please provide your signature before submitting.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/public-sign-storage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          claimId: storage?.claim_id,
          clientSignature,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSubmitError(data.message || "Failed to submit signature. Please try again.");
        return;
      }
      setSubmitSuccess(true);
      if (data.signing_status) {
        setSigningStatus(data.signing_status);
      }
    } catch (err) {
      console.error("Submit storage signature error:", err);
      setSubmitError("Network error while submitting signature.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-green-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-gray-600 font-medium">Loading Storage &amp; Recovery Form...</p>
        </div>
      </div>
    );
  }

  if (error || !storage || !signingStatus) {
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
          <h1 className="text-2xl font-bold text-gray-900">Storage Form Signed</h1>
          <p className="text-gray-600 text-sm">
            Thank you, <strong>{storage.name || "Customer"}</strong>. Your signature for Claim{" "}
            <strong>#{storage.claim_id}</strong> has been securely recorded.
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
              Storage &amp; Recovery Agreement — Claim #{storage.claim_id}
            </h1>
            <p className="text-sm text-gray-500">
              Please review the storage &amp; recovery details below and provide your signature.
            </p>
          </div>
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold self-start">
            <Clock className="w-4 h-4 shrink-0" />
            <span>{expiryLabel}</span>
          </div>
        </div>

        {/* Details Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-gray-800 text-sm">
              <User className="w-4 h-4 text-green-600" />
              <span>Client Details</span>
            </div>
            <div className="text-sm text-gray-700 space-y-1">
              <p><span className="text-gray-500">Name:</span> {storage.name || "—"}</p>
              <p>
                <span className="text-gray-500">Address:</span>{" "}
                {[storage.address1, storage.address2, storage.postcode].filter(Boolean).join(", ") || "—"}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-gray-800 text-sm">
              <Car className="w-4 h-4 text-green-600" />
              <span>Vehicle &amp; Storage Period</span>
            </div>
            <div className="text-sm text-gray-700 space-y-1">
              <p>
                <span className="text-gray-500">Vehicle:</span>{" "}
                {[storage.vehicle_make, storage.vehicle_model].filter(Boolean).join(" ") || "—"}
                {storage.registration_number ? ` (${storage.registration_number})` : ""}
              </p>
              <p><span className="text-gray-500">Recovery Date:</span> {storage.date_of_recovery || "—"}</p>
              <p>
                <span className="text-gray-500">Storage Period:</span>{" "}
                {storage.storage_start_date || "—"} to {storage.storage_end_date || "—"}{" "}
                {storage.number_of_days ? `(${storage.number_of_days} days)` : ""}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-gray-800 text-sm">
            <PoundSterling className="w-4 h-4 text-green-600" />
            <span>Charges Summary</span>
          </div>
          <div className="text-sm text-gray-700 flex flex-wrap gap-x-6 gap-y-1">
            <p><span className="text-gray-500">Daily Rate:</span> {storage.charges_per_day ? `£${storage.charges_per_day}` : "—"}</p>
            <p><span className="text-gray-500">Storage Total:</span> {storage.total_storage_charge ? `£${storage.total_storage_charge}` : "—"}</p>
            <p><span className="text-gray-500">Recovery Charge:</span> {storage.recovery_charge ? `£${storage.recovery_charge}` : "—"}</p>
            <p><span className="text-gray-500">Subtotal:</span> {storage.subtotal ? `£${storage.subtotal}` : "—"}</p>
            <p><span className="text-gray-500">VAT:</span> {storage.vat_amount ? `£${storage.vat_amount}` : "—"}</p>
            <p className="font-semibold text-gray-900">
              <span className="text-gray-500 font-normal">Invoice Total:</span>{" "}
              {storage.invoice_total ? `£${storage.invoice_total}` : "—"}
            </p>
          </div>
        </div>

        {/* Signature Form */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-6">
          <div className="border-b border-gray-100 pb-4">
            <h2 className="text-lg font-bold text-gray-900">Client Signature</h2>
            <p className="text-xs text-gray-500">
              Sign inside the box below using your finger or mouse to confirm the storage &amp; recovery agreement.
            </p>
          </div>

          <div
            className={`p-4 rounded-xl border ${
              clientSignature ? "border-green-300 bg-green-50/30" : "border-gray-200 bg-gray-50/40"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-gray-900 text-sm">Client&apos;s Signature</h3>
              {clientSignature && (
                <span className="text-xs font-semibold text-green-700 bg-green-100 px-2.5 py-1 rounded-full">
                  Signed ✓
                </span>
              )}
            </div>
            <div className="bg-white rounded-lg p-2 border border-gray-200">
              <Signature onSign={(dataUrl) => setClientSignature(dataUrl)} />
            </div>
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
            {submitting ? "Submitting Signature..." : "Submit Signed Storage Form"}
          </button>
        </form>
      </div>
    </div>
  );
}
