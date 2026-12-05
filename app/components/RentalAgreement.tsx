"use client";

import React, { useContext } from "react"
import { useState, FormEvent, useRef, useEffect } from "react";
import axios from "axios";
import Signature, { SignatureHandle } from "./Signature";
import PDFShareButton from "./PDFShareButton";
import Cookies from "js-cookie";
import { UnsavedChangesContext } from "../claim/[id]/page";
import api from "@/lib/axios";
import {
  Pencil,
  Plus,
  Trash2,
  Calendar,
  Send,
  Copy,
  Check,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  X,
} from "lucide-react";

interface ClaimProps {
  claimId: string;
}

interface Vehicle {
  id: number;
  reg_no: string;
  name: string;
  model: string;
}

interface SigningStatus {
  status: "not_sent" | "pending" | "signed" | "expired" | "revoked";
  token?: string | null;
  client_email?: string | null;
  sent_by?: string | null;
  required_signatures?: string[];
  sent_at?: string | null;
  expires_at?: string | null;
  signed_at?: string | null;
  days_remaining?: number;
  hours_remaining?: number;
}

interface RentalAgreementSummary {
  rental_agreement_id: number;
  display_id: number;  // Sequential ID (1, 2, 3...)
  valid_from: string;
  valid_till: string;
  hire_vehicle_reg: string;
  hirer_name: string;
  total_cost: string;
  created_at: string;
  signing_status?: SigningStatus;
}

interface ChangeVehicleRecord {
  vehicle_reg: string;
  vehicle_make: string;
  vehicle_model: string;
  vehicle_group: string;
  date_out: string;
  date_in: string;
  fuel_out: string;
  fuel_in: string;
  miles_out: string;
  miles_in: string;
  rate_per_day: string;
  fromApi?: boolean;
  // Per-car signature: saved once, reused everywhere for this car
  car_signature?: string | null;
}

export function RentalAgreement({ claimId }: ClaimProps) {
  const [currentClaimId, setCurrentClaimId] = useState<string>("");
  const unsavedChangesContext = useContext(UnsavedChangesContext);
  const [refNo, setRefNo] = useState<string>("");
  const [username, setUsername] = useState<string | null>(null);

  // State for rental agreements list
  const [rentalAgreements, setRentalAgreements] = useState<RentalAgreementSummary[]>([]);
  const [selectedAgreementId, setSelectedAgreementId] = useState<number | null>(null);
  const [isLoadingAgreements, setIsLoadingAgreements] = useState(true);
  const [showAgreementSelector, setShowAgreementSelector] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Remote Signing Progress & Modal state
  const [signingStatus, setSigningStatus] = useState<SigningStatus>({ status: "not_sent" });
  const [showSignModal, setShowSignModal] = useState(false);
  const [signClientEmail, setSignClientEmail] = useState("");
  const [signExpiryDays, setSignExpiryDays] = useState<number>(7);
  const [signRequiredFields, setSignRequiredFields] = useState<string[]>([
    "hirer_signature_insurance",
    "declaration_signature",
    "liability_signature",
  ]);
  const [isSendingSignLink, setIsSendingSignLink] = useState(false);
  const [copiedSignLink, setCopiedSignLink] = useState(false);
  const [signModalFeedback, setSignModalFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const initialFormData = {
    // Hirer's Details
    hirer_name: "",
    title: "",
    permanent_address: "",
    // Additional Driver
    additional_driver_name: "",
    licence_no: "",
    date_issued: "",
    expiry_date: "",
    dob: "",
    date_test_passed: "",
    occupation: "",
    // Hire Agreement Terms
    daily_rate: "",
    policy_excess: "",
    deposit: "",
    refuelling_charge: "",
    new_licence_no: "",
    new_date_issued: "",
    new_expiry_date: "",
    new_dob: "",
    new_date_test_passed: "",
    new_occupation: "",
    // Hirer's Own Insurance
    insurance_company: "",
    policy_no: "",
    insurance_dates: "",
    own_insurance_confirm: "No",
    insurance_date: "",
    insurance_time: "",
    // Insurance Proposal
    motoring_offence_3yrs: "",
    disqualified_5yrs: "",
    accident_3yrs: "",
    insurance_declined_5yrs: "",
    dishonesty_conviction: "",
    // Medical Declaration
    medical_condition1: "",
    medical_condition2: "",
    medical_details: "",
    // Additional Driver Authorization
    additional_driver_auth: "",
    // Hire Vehicle
    hire_vehicle_reg: "",
    hire_vehicle_make: "",
    hire_vehicle_model: "",
    hire_vehicle_group: "",
    hire_vehicle_date_out: "",
    hire_vehicle_date_in: "",
    hire_vehicle_fuel_out: "",
    hire_vehicle_fuel_in: "",
    hire_vehicle_miles_out: "",
    hire_vehicle_miles_in: "",
    hire_vehicle_rate_per_day: "",
    // Change of Hire Vehicle - JSONB array
    change_vehicle_history: [] as ChangeVehicleRecord[],
    // Charges Summary
    admin_fee: "",
    delivery_charge: "",
    cdw_per_day: "",
    refuelling_total: "",
    subtotal: "",
    vat: "",
    total_cost: "",
    // Declaration & Liability
    declaration_date: "",
    liability_date: "",
    // Valid dates
    valid_from: "",
    valid_till: "",
  };

  const [formData, setFormData] = useState<Record<string, string | number>>(initialFormData);
  const [signatures, setSignatures] = useState<Record<string, string | null>>({});

  // Per-car in-progress signatures: stored separately to prevent canvas re-mount
  const [pendingCarSigs, setPendingCarSigs] = useState<Record<number, string | null>>({});

  const [isHirerTermsFromApi, setIsHirerTermsFromApi] = useState(false);
  const [isCompanyFromApi, setIsCompanyFromApi] = useState(false);
  const [isHirerInsuranceFromApi, setIsHirerInsuranceFromApi] = useState(false);
  const [isDeclarationFromApi, setIsDeclarationFromApi] = useState(false);
  const [isLiabilityFromApi, setIsLiabilityFromApi] = useState(false);

  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(true);

  const [showAdditionalDriver, setShowAdditionalDriver] = useState<boolean | null>(null);
  const [showOwnInsurance, setShowOwnInsurance] = useState<boolean | null>(null);
  const [showChangeVehicle, setShowChangeVehicle] = useState<boolean | null>(null);

  const [hasApiData, setHasApiData] = useState(false);
  const [hireVehicleFromApi, setHireVehicleFromApi] = useState(false);
  const [editingVehicleIndex, setEditingVehicleIndex] = useState<number | null>(null);

  // Vehicle search states
  const [allVehicles, setAllVehicles] = useState<Vehicle[]>([]);
  const [hireVehicleSearch, setHireVehicleSearch] = useState<string>("");
  const [hireVehicleSuggestions, setHireVehicleSuggestions] = useState<Vehicle[]>([]);
  const [hireVehicleShowDropdown, setHireVehicleShowDropdown] = useState<boolean>(false);
  const [changeVehicleSearch, setChangeVehicleSearch] = useState<string>("");
  const [changeVehicleSuggestions, setChangeVehicleSuggestions] = useState<Vehicle[]>([]);
  const [changeVehicleShowDropdown, setChangeVehicleShowDropdown] = useState<boolean>(false);

  const hirerTermsRef = useRef<any>(null);
  const companyRef = useRef<any>(null);
  const hirerInsuranceRef = useRef<any>(null);
  const declarationRef = useRef<any>(null);
  const liabilityRef = useRef<any>(null);

  // Per-car signature refs: map vehicle index → SignatureHandle
  const carSigRefs = useRef<Record<number, SignatureHandle | null>>({});

  // ─── Helper: calculate inclusive days between two date strings ───
  const calculateInclusiveDays = (dateOut: string, dateIn: string): number => {
    if (!dateOut || !dateIn) return 0;
    try {
      const out = new Date(dateOut);
      const inDate = new Date(dateIn);
      if (isNaN(out.getTime()) || isNaN(inDate.getTime()) || inDate < out) return 0;
      const diffMs = inDate.getTime() - out.getTime();
      return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
    } catch {
      return 0;
    }
  };

  // ─── Helper: compute subtotal for a single vehicle ───
  const computeVehicleSubtotal = (
    dateOut: string,
    dateIn: string,
    ratePerDay: string
  ): number => {
    const days = calculateInclusiveDays(dateOut, dateIn);
    const rate = Number(ratePerDay) || 0;
    return days * rate;
  };

  // ─── Derive all vehicle subtotals + grand totals reactively ───
  const deriveCharges = () => {
    const parseNum = (val: string | number) => Number(val) || 0;

    // Main hire vehicle subtotal
    const mainSubtotal = computeVehicleSubtotal(
      String(formData.hire_vehicle_date_out || ""),
      String(formData.hire_vehicle_date_in || ""),
      String(formData.hire_vehicle_rate_per_day || "")
    );

    // Calculate main vehicle days
    const mainDays = calculateInclusiveDays(
      String(formData.hire_vehicle_date_out || ""),
      String(formData.hire_vehicle_date_in || "")
    );

    // Change vehicle subtotals and total days
    const changeHistory = (formData.change_vehicle_history as ChangeVehicleRecord[]);
    let totalDays = mainDays;
    let totalVehicleCost = mainSubtotal;

    const changeSubtotals = changeHistory.map((v) => {
      const days = calculateInclusiveDays(v.date_out, v.date_in);
      const rate = parseNum(v.rate_per_day);
      const sub = days * rate;
      totalDays += days; // Add change vehicle days to total
      totalVehicleCost += sub; // Add change vehicle cost to total
      return sub;
    });

    const admin = parseNum(formData.admin_fee);
    const delivery = parseNum(formData.delivery_charge);
    const cdwPerDay = parseNum(formData.cdw_per_day);

    // CDW applied across TOTAL days from ALL vehicles
    const cdwCharge = totalDays * cdwPerDay;
    const refuelTotal = parseNum(formData.refuelling_total);

    // Subtotal = ALL vehicle costs + ALL charges
    const subtotal = totalVehicleCost + admin + delivery + cdwCharge + refuelTotal;
    const vatAmount = subtotal * 0.2;
    const totalCost = subtotal + vatAmount;

    return {
      mainSubtotal,
      changeSubtotals,
      totalVehicleCost,
      totalDays,
      cdwCharge,
      subtotal,
      vatAmount,
      totalCost
    };
  };

  // ─── Auto-calculate money fields when dependencies change ───
  useEffect(() => {
    const { subtotal, vatAmount, totalCost } = deriveCharges();

    setFormData(prev => {
      const next = { ...prev };
      const updateIfChanged = (key: keyof typeof next, newVal: number) => {
        const strVal = newVal ? newVal.toFixed(2) : "";
        if (next[key] !== strVal) next[key] = strVal;
      };
      updateIfChanged("subtotal", subtotal);
      updateIfChanged("vat", vatAmount);
      updateIfChanged("total_cost", totalCost);
      return next;
    });
  }, [
    formData.hire_vehicle_date_out,
    formData.hire_vehicle_date_in,
    formData.hire_vehicle_rate_per_day,
    formData.change_vehicle_history,
    formData.admin_fee,
    formData.delivery_charge,
    formData.cdw_per_day,
    formData.refuelling_total,
  ]);

  useEffect(() => {
    setCurrentClaimId(claimId);
  }, [claimId]);

  // ─── Fetch all rental agreements for this claim ───
  const fetchAllRentalAgreements = async () => {
    setIsLoadingAgreements(true);
    try {
      const response = await api.get(`/api/claims/${claimId}/rental-agreements`, {
        headers: { requiresAuth: true },
      });

      // Get agreements from response
      const agreements = response.data.rental_agreements || [];

      // ✅ SORT by rental_agreement_id (oldest first / ascending)
      const sortedAgreements = agreements.sort((a: any, b: any) =>
        a.rental_agreement_id - b.rental_agreement_id
      );

      // Convert to sequential IDs (1, 2, 3...) based on sorted order
      const formattedAgreements = sortedAgreements.map((agreement: any, index: number) => ({
        ...agreement,
        display_id: index + 1 // Sequential ID starting from 1 (oldest = 1)
      }));

      setRentalAgreements(formattedAgreements);

      // If there are agreements and none selected, select the LATEST one (last in array)
      if (formattedAgreements.length > 0 && !selectedAgreementId) {
        // Select the most recent (last item in sorted array)
        setSelectedAgreementId(formattedAgreements[formattedAgreements.length - 1].rental_agreement_id);
      }
    } catch (err) {
      console.error("Failed to fetch rental agreements:", err);
      // If error (404 means no agreements), just show empty list
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        setRentalAgreements([]);
      }
    } finally {
      setIsLoadingAgreements(false);
    }
  };

  const fetchFreeVehicles = async () => {
    try {
      const response = await api.get(`/api/cars/free`, {
        headers: { requiresAuth: true },
      });
      if (response.data.success && response.data.data) {
        setAllVehicles(response.data.data);
      }
    } catch (err) {
      console.error("Failed to fetch vehicles:", err);
    }
  };

  // ─── NEW: Fetch specific rental agreement details ───
  const fetchRentalAgreementDetails = async (agreementId: number) => {
    setIsFetching(true);
    setError(null);

    try {
      const response = await api.get(`/api/claims/${claimId}/rental-agreements/${agreementId}`, {
        headers: { requiresAuth: true },
      });
      const data = response.data;

      // Get ref_no from claim
      const claimResponse = await api.get(`/api/claims/${claimId}`, {
        headers: { requiresAuth: true },
      });
      setRefNo(claimResponse.data.ref_no);

      const updatedFormData = { ...initialFormData };

      Object.keys(data).forEach((key) => {
        const value = data[key];
        if (value !== null && value !== "" && key in updatedFormData) {
          updatedFormData[key] = value;
        }
      });

      setFormData(updatedFormData);

      if (data.hire_vehicle_reg) {
        setHireVehicleFromApi(true);
      }

      const hasAdditionalDriverData = data.additional_driver_name || data.licence_no || data.dob || data.occupation;
      const hasOwnInsuranceData = data.insurance_company || data.policy_no || data.insurance_dates;
      const hasChangeVehicleData = data.change_vehicle_history && data.change_vehicle_history.length > 0;

      if (hasAdditionalDriverData) {
        setHasApiData(true);
        setShowAdditionalDriver(true);
      } else {
        setShowAdditionalDriver(null);
      }

      if (hasOwnInsuranceData) {
        setHasApiData(true);
        setShowOwnInsurance(true);
      } else {
        setShowOwnInsurance(null);
      }

      if (hasChangeVehicleData) {
        setHasApiData(true);
        setShowChangeVehicle(true);

        const vehiclesFromApi = data.change_vehicle_history.map((v: ChangeVehicleRecord) => ({
          ...v,
          rate_per_day: v.rate_per_day || "",
          fromApi: !!v.vehicle_reg,
        }));

        setFormData((prev) => ({
          ...prev,
          change_vehicle_history: vehiclesFromApi,
        }));
      } else {
        setShowChangeVehicle(null);
      }

      if (data.hirer_signature_terms) {
        setSignatures((prev) => ({ ...prev, hirer_signature_terms: data.hirer_signature_terms }));
        setIsHirerTermsFromApi(true);
      } else {
        setSignatures((prev) => ({ ...prev, hirer_signature_terms: null }));
        setIsHirerTermsFromApi(false);
      }

      if (data.company_signature) {
        setSignatures((prev) => ({ ...prev, company_signature: data.company_signature }));
        setIsCompanyFromApi(true);
      } else {
        setSignatures((prev) => ({ ...prev, company_signature: null }));
        setIsCompanyFromApi(false);
      }

      if (data.hirer_signature_insurance) {
        setSignatures((prev) => ({ ...prev, hirer_signature_insurance: data.hirer_signature_insurance }));
        setIsHirerInsuranceFromApi(true);
      } else {
        setSignatures((prev) => ({ ...prev, hirer_signature_insurance: null }));
        setIsHirerInsuranceFromApi(false);
      }

      if (data.declaration_signature) {
        setSignatures((prev) => ({ ...prev, declaration_signature: data.declaration_signature }));
        setIsDeclarationFromApi(true);
      } else {
        setSignatures((prev) => ({ ...prev, declaration_signature: null }));
        setIsDeclarationFromApi(false);
      }

      if (data.liability_signature) {
        setSignatures((prev) => ({ ...prev, liability_signature: data.liability_signature }));
        setIsLiabilityFromApi(true);
      } else {
        setSignatures((prev) => ({ ...prev, liability_signature: null }));
        setIsLiabilityFromApi(false);
      }

      if (data.signing_status) {
        setSigningStatus(data.signing_status);
        if (data.signing_status.client_email) {
          setSignClientEmail(data.signing_status.client_email);
        }
      } else {
        setSigningStatus({ status: "not_sent" });
      }
    } catch (err: any) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        console.log("Rental agreement not found (404) → showing blank form");
      } else {
        console.error("Fetch error:", err);
        setError(err.message || "Failed to load rental agreement data");
      }
    } finally {
      setIsFetching(false);
    }
  };

  // ─── Initial load ───
  useEffect(() => {
    if (claimId) {
      fetchAllRentalAgreements();
      fetchFreeVehicles();
    }
  }, [claimId]);

  // ─── Load agreement details when selected changes ───
  useEffect(() => {
    if (selectedAgreementId && claimId) {
      fetchRentalAgreementDetails(selectedAgreementId);
    } else if (selectedAgreementId === null && rentalAgreements.length === 0) {
      // No agreements exist, show blank form
      setFormData(initialFormData);
      setIsFetching(false);
    }
  }, [selectedAgreementId, claimId]);

  useEffect(() => {
    const getCurrentUsername = (): string | null => {
      try {
        const userData = Cookies.get("user");
        if (!userData) return null;
        const parsed = JSON.parse(userData);
        return parsed?.username || null;
      } catch {
        return null;
      }
    };
    const currentUser = getCurrentUsername();
    setUsername(currentUser);
  }, []);

  // ─── Handle deleting a rental agreement ───
  const handleDeleteAgreement = async (agreementId: number) => {
    // Check if this is the last agreement
    if (rentalAgreements.length <= 1) {
      alert("Cannot delete the last rental agreement. You must have at least one agreement.");
      return;
    }

    // Confirm deletion
    const agreement = rentalAgreements.find(a => a.rental_agreement_id === agreementId);
    const displayId = agreement?.display_id || '';

    if (!confirm(`Are you sure you want to delete Agreement #${displayId}? This action cannot be undone.`)) {
      return;
    }

    setIsDeleting(true);
    setError(null);

    try {
      await api.delete(
        `/api/claims/${claimId}/rental-agreements/${agreementId}`,
        { headers: { requiresAuth: true } }
      );

      // Remove the agreement from the list
      const updatedAgreements = rentalAgreements.filter(
        a => a.rental_agreement_id !== agreementId
      );

      // Recalculate display IDs
      const renumberedAgreements = updatedAgreements.map((agreement, index) => ({
        ...agreement,
        display_id: index + 1
      }));

      setRentalAgreements(renumberedAgreements);

      // If we deleted the currently selected agreement, select the latest one or clear form
      if (selectedAgreementId === agreementId) {
        if (renumberedAgreements.length > 0) {
          // Select the most recent agreement (last in array)
          setSelectedAgreementId(renumberedAgreements[renumberedAgreements.length - 1].rental_agreement_id);
        } else {
          // No agreements left, show blank form
          setSelectedAgreementId(null);
          setFormData(initialFormData);
          setSignatures({});
          setPendingCarSigs({});
          setIsHirerTermsFromApi(false);
          setIsCompanyFromApi(false);
          setIsHirerInsuranceFromApi(false);
          setIsDeclarationFromApi(false);
          setIsLiabilityFromApi(false);
          setShowAdditionalDriver(null);
          setShowOwnInsurance(null);
          setShowChangeVehicle(null);
          setHireVehicleFromApi(false);
          setSubmitted(false);
        }
      }

      // Show success message
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);

    } catch (err: any) {
      console.error("Delete error:", err);
      const message = err?.response?.data?.detail || err?.message || "Failed to delete agreement";
      setError(message);
    } finally {
      setIsDeleting(false);
    }
  };

  // ─── Handle creating a new rental agreement ───
  const handleCreateNewAgreement = () => {
    // Reset form to initial state
    setFormData(initialFormData);
    setSignatures({});
    setPendingCarSigs({});
    setIsHirerTermsFromApi(false);
    setIsCompanyFromApi(false);
    setIsHirerInsuranceFromApi(false);
    setIsDeclarationFromApi(false);
    setIsLiabilityFromApi(false);
    setShowAdditionalDriver(null);
    setShowOwnInsurance(null);
    setShowChangeVehicle(null);
    setHireVehicleFromApi(false);
    setSelectedAgreementId(null);
    setError(null);
    setSubmitted(false);

    // Set default valid_from to today and valid_till to 90 days from now
    const today = new Date();
    const weekLater = new Date(today);
    weekLater.setDate(today.getDate() + 90);
    setFormData(prev => ({
      ...prev,
      valid_from: today.toISOString().split('T')[0],
      valid_till: weekLater.toISOString().split('T')[0],
    }));

    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const handleHireVehicleSearch = (value: string) => {
    setHireVehicleSearch(value);
    setHireVehicleShowDropdown(true);
    if (value.trim()) {
      const filtered = allVehicles.filter((vehicle) =>
        vehicle.reg_no.toUpperCase().includes(value.toUpperCase())
      );
      setHireVehicleSuggestions(filtered);
    } else {
      setHireVehicleSuggestions(allVehicles);
    }
  };

  const toggleHireVehicleDropdown = () => {
    setHireVehicleShowDropdown(!hireVehicleShowDropdown);
    if (!hireVehicleShowDropdown) {
      setHireVehicleSearch("");
      setHireVehicleSuggestions(allVehicles);
    }
  };

  const selectHireVehicle = (vehicle: Vehicle) => {
    setFormData((prev) => ({
      ...prev,
      hire_vehicle_reg: vehicle.reg_no,
      hire_vehicle_make: vehicle.name,
      hire_vehicle_model: vehicle.model,
    }));
    setHireVehicleSearch("");
    setHireVehicleSuggestions([]);
    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const clearHireVehicle = () => {
    setFormData((prev) => ({
      ...prev,
      hire_vehicle_reg: "",
      hire_vehicle_make: "",
      hire_vehicle_model: "",
    }));
    setHireVehicleSearch("");
    setHireVehicleSuggestions([]);
    setHireVehicleFromApi(false);
    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const handleChangeVehicleSearch = (value: string) => {
    setChangeVehicleSearch(value);
    setChangeVehicleShowDropdown(true);
    if (value.trim()) {
      const filtered = allVehicles.filter((vehicle) =>
        vehicle.reg_no.toUpperCase().includes(value.toUpperCase())
      );
      setChangeVehicleSuggestions(filtered);
    } else {
      setChangeVehicleSuggestions(allVehicles);
    }
  };

  const toggleChangeVehicleDropdown = () => {
    setChangeVehicleShowDropdown(!changeVehicleShowDropdown);
    if (!changeVehicleShowDropdown) {
      setChangeVehicleSearch("");
      setChangeVehicleSuggestions(allVehicles);
    }
  };

  const selectChangeVehicle = (vehicle: Vehicle) => {
    const idx = editingVehicleIndex !== null
      ? editingVehicleIndex
      : (formData.change_vehicle_history as ChangeVehicleRecord[]).length;
    const newHistory = [...(formData.change_vehicle_history as ChangeVehicleRecord[])];

    if (idx === newHistory.length) {
      newHistory.push({
        vehicle_reg: vehicle.reg_no,
        vehicle_make: vehicle.name,
        vehicle_model: vehicle.model,
        vehicle_group: "",
        date_out: "",
        date_in: "",
        fuel_out: "",
        fuel_in: "",
        miles_out: "",
        miles_in: "",
        rate_per_day: "",
        car_signature: null,
      });
    } else {
      newHistory[idx] = {
        ...newHistory[idx],
        vehicle_reg: vehicle.reg_no,
        vehicle_make: vehicle.name,
        vehicle_model: vehicle.model,
      };
    }

    setFormData((prev) => ({
      ...prev,
      change_vehicle_history: newHistory,
    }));
    setChangeVehicleSearch("");
    setChangeVehicleSuggestions([]);
    setEditingVehicleIndex(null);
    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const removeChangeVehicle = (index: number) => {
    const newHistory = (formData.change_vehicle_history as ChangeVehicleRecord[]).filter((_, i) => i !== index);
    setFormData((prev) => ({
      ...prev,
      change_vehicle_history: newHistory,
    }));
    setEditingVehicleIndex(null);
    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const updateChangeVehicleField = (index: number, field: keyof ChangeVehicleRecord, value: string) => {
    const newHistory = [...(formData.change_vehicle_history as ChangeVehicleRecord[])];
    if (newHistory[index]) {
      newHistory[index] = { ...newHistory[index], [field]: value };
      setFormData((prev) => ({
        ...prev,
        change_vehicle_history: newHistory,
      }));
      if (unsavedChangesContext) {
        unsavedChangesContext.setHasUnsavedChanges(true);
      }
    }
  };

  const handleRadio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const handleCheckbox = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = e.target;
    setFormData((prev) => ({ ...prev, [name]: checked ? "Yes" : "No" }));
    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const handleSignature = (field: string) => (dataUrl: string | null) => {
    setSignatures((prev) => ({ ...prev, [field]: dataUrl }));
  };

  // Save a car signature from the canvas ref into formData (called when user clicks Save)
  const saveCarSignature = (vehicleIndex: number) => {
    const handle = carSigRefs.current[vehicleIndex];
    if (handle) {
      const dataUrl = handle.getSignature();
      if (dataUrl) {
        const newHistory = [...(formData.change_vehicle_history as ChangeVehicleRecord[])];
        if (newHistory[vehicleIndex]) {
          newHistory[vehicleIndex] = {
            ...newHistory[vehicleIndex],
            car_signature: dataUrl,
          };
          setFormData((prev) => ({
            ...prev,
            change_vehicle_history: newHistory,
          }));
          setPendingCarSigs((prev) => {
            const next = { ...prev };
            delete next[vehicleIndex];
            return next;
          });
          if (unsavedChangesContext) {
            unsavedChangesContext.setHasUnsavedChanges(true);
          }
        }
      }
    }
  };

  // Clear a car signature canvas
  const clearCarSigCanvas = (vehicleIndex: number) => {
    const handle = carSigRefs.current[vehicleIndex];
    if (handle) {
      handle.clear();
    }
    setPendingCarSigs((prev) => {
      const next = { ...prev };
      delete next[vehicleIndex];
      return next;
    });
  };

  const formatGBP = (value: string | number) => {
    if (value === "" || value === null || value === undefined) return "";
    return `£${value}`;
  };

  const parseGBP = (value: string) => {
    return value.replace(/[^0-9.]/g, "");
  };

  const handleMoneyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const numericValue = parseGBP(value);
    setFormData((prev) => ({ ...prev, [name]: numericValue }));
    if (unsavedChangesContext) {
      unsavedChangesContext.setHasUnsavedChanges(true);
    }
  };

  const validateNumericFields = (): boolean => {
    const numericFields = [
      "daily_rate",
      "policy_excess",
      "deposit",
      "refuelling_charge",
      "admin_fee",
      "delivery_charge",
      "cdw_per_day",
      "refuelling_total",
      "subtotal",
      "vat",
      "total_cost",
      "hire_vehicle_rate_per_day",
    ];

    for (const field of numericFields) {
      const value = String(formData[field] || "").trim();
      if (value === "") continue;
      if (!/^[0-9.]*$/.test(value)) {
        setError(`${field.replace(/_/g, " ")} contains invalid characters. Only numeric values are allowed.`);
        return false;
      }
      if (!/^[0-9]*(\.[0-9]{1,2})?$/.test(value) && value !== "") {
        setError(`${field.replace(/_/g, " ")} must have valid format (up to 2 decimal places).`);
        return false;
      }
    }

    return true;
  };

  const datesOverlap = (
    startA: string,
    endA: string,
    startB: string,
    endB: string
  ): boolean => {
    if (!startA || !endA || !startB || !endB) return false;

    const aStart = new Date(startA).getTime();
    const aEnd = new Date(endA).getTime();
    const bStart = new Date(startB).getTime();
    const bEnd = new Date(endB).getTime();

    if ([aStart, aEnd, bStart, bEnd].some((t) => isNaN(t))) return false;

    return aStart < bEnd && bStart < aEnd;
  };

  const validateNoOverlappingHireDates = (): string | null => {
    type Candidate = { label: string; dateOut: string; dateIn: string };

    const candidates: Candidate[] = [];

    if (formData.hire_vehicle_date_out && formData.hire_vehicle_date_in) {
      candidates.push({
        label: "Hire Vehicle",
        dateOut: String(formData.hire_vehicle_date_out),
        dateIn: String(formData.hire_vehicle_date_in),
      });
    }

    (formData.change_vehicle_history as ChangeVehicleRecord[]).forEach((v, i) => {
      if (v.date_out && v.date_in) {
        candidates.push({
          label: `Change of Hire Vehicle #${i + 1}`,
          dateOut: v.date_out,
          dateIn: v.date_in,
        });
      }
    });

    if (candidates.length < 2) return null;

    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const a = candidates[i];
        const b = candidates[j];
        if (datesOverlap(a.dateOut, a.dateIn, b.dateOut, b.dateIn)) {
          return `Hire dates overlap between "${a.label}" (${a.dateOut} to ${a.dateIn}) and "${b.label}" (${b.dateOut} to ${b.dateIn}). Please adjust the dates so they do not overlap.`;
        }
      }
    }

    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!validateNumericFields()) {
      setLoading(false);
      return;
    }

    const overlapError = validateNoOverlappingHireDates();
    if (overlapError) {
      setError(overlapError);
      setLoading(false);
      return;
    }

    // Commit any pending car signatures to formData before submission
    const finalHistory = [...(formData.change_vehicle_history as ChangeVehicleRecord[])];
    Object.keys(pendingCarSigs).forEach((key) => {
      const idx = Number(key);
      if (pendingCarSigs[idx] !== undefined && finalHistory[idx]) {
        finalHistory[idx] = { ...finalHistory[idx], car_signature: pendingCarSigs[idx] };
      }
    });
    // Clear all pending after committing
    setPendingCarSigs({});

    // Prepare data for submission
    const fullData = {
      ...formData,
      change_vehicle_history: finalHistory,
      hirer_signature_terms: signatures.hirer_signature_terms || null,
      company_signature: signatures.company_signature || null,
      hirer_signature_insurance: signatures.hirer_signature_insurance || null,
      declaration_signature: signatures.declaration_signature || null,
      liability_signature: signatures.liability_signature || null,
      claim_id: currentClaimId,
      user_name: username,
      rental_agreement_id: selectedAgreementId || undefined,
    };

    try {
      const response = await axios.post(
        "/api/submit-rental-agreement",
        fullData,
        { headers: { "Content-Type": "application/json" } }
      );

      if (response.data?.success === false) {
        const message =
          response.data?.message ||
          "This rental agreement has already been submitted and cannot be modified.";
        if (response.data?.status === 409) alert(message);
        throw new Error(message);
      }

      setSubmitted(true);
      if (unsavedChangesContext) {
        unsavedChangesContext.setHasUnsavedChanges(false);
      }

      // ✅ Update signatures with the S3 URLs returned from the API
      if (response.data?.signatures) {
        const signatureData = response.data.signatures;

        // Update each signature if it has a value
        if (signatureData.hirer_signature_terms) {
          setSignatures(prev => ({
            ...prev,
            hirer_signature_terms: signatureData.hirer_signature_terms
          }));
          setIsHirerTermsFromApi(true);
        }

        if (signatureData.company_signature) {
          setSignatures(prev => ({
            ...prev,
            company_signature: signatureData.company_signature
          }));
          setIsCompanyFromApi(true);
        }

        if (signatureData.hirer_signature_insurance) {
          setSignatures(prev => ({
            ...prev,
            hirer_signature_insurance: signatureData.hirer_signature_insurance
          }));
          setIsHirerInsuranceFromApi(true);
        }

        if (signatureData.declaration_signature) {
          setSignatures(prev => ({
            ...prev,
            declaration_signature: signatureData.declaration_signature
          }));
          setIsDeclarationFromApi(true);
        }

        if (signatureData.liability_signature) {
          setSignatures(prev => ({
            ...prev,
            liability_signature: signatureData.liability_signature
          }));
          setIsLiabilityFromApi(true);
        }
      }

      // ✅ If we have complete data, update the form
      if (response.data?.data) {
        const completeData = response.data.data;

        // Update form data
        const updatedFormData = { ...initialFormData };
        Object.keys(completeData).forEach((key) => {
          const value = completeData[key];
          if (value !== null && value !== "" && key in updatedFormData) {
            updatedFormData[key] = value;
          }
        });

        // Handle change_vehicle_history
        if (completeData.change_vehicle_history) {
          const vehiclesFromApi = completeData.change_vehicle_history.map((v: ChangeVehicleRecord) => ({
            ...v,
            rate_per_day: v.rate_per_day || "",
            fromApi: !!v.vehicle_reg,
          }));
          updatedFormData.change_vehicle_history = vehiclesFromApi;
          setShowChangeVehicle(true);
        }

        setFormData(updatedFormData);

        // Update selected agreement ID
        if (response.data.rental_agreement_id) {
          setSelectedAgreementId(response.data.rental_agreement_id);
        }
      }

      // Refresh the agreements list
      await fetchAllRentalAgreements();

      // If we have a rental_agreement_id but no complete data, fetch it
      if (response.data.rental_agreement_id && !response.data?.data) {
        setSelectedAgreementId(response.data.rental_agreement_id);
        await fetchRentalAgreementDetails(response.data.rental_agreement_id);
      }

    } catch (err: any) {
      console.error("Submission error:", err);
      const status = err?.response?.status;
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.detail ||
        err?.message ||
        "Something went wrong. Please try again.";
      if (status === 409) {
        alert(message || "This rental agreement has already been submitted and cannot be modified.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  // ─── Render loading state ───
  if (isLoadingAgreements) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 via-white to-green-50">
        <div className="w-16 h-16 border-4 border-green-300 border-t-green-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  // ─── Derived values for rendering Charges Summary ───
  const { mainSubtotal, changeSubtotals } = deriveCharges();
  const mainDays = calculateInclusiveDays(
    String(formData.hire_vehicle_date_out || ""),
    String(formData.hire_vehicle_date_in || "")
  );

  // ─── Get current agreement display ID ───
  const currentAgreement = rentalAgreements.find(a => a.rental_agreement_id === selectedAgreementId);
  const currentDisplayId = currentAgreement?.display_id || (rentalAgreements.length + 1);

  const handleSendSigningLink = async (sendEmail: boolean) => {
    if (!selectedAgreementId) return;
    if (sendEmail && !signClientEmail.trim()) {
      setSignModalFeedback({ type: "error", text: "Please enter the client's email address." });
      return;
    }
    if (signRequiredFields.length === 0) {
      setSignModalFeedback({ type: "error", text: "Select at least one signature to request." });
      return;
    }

    setIsSendingSignLink(true);
    setSignModalFeedback(null);
    try {
      const res = await api.post(
        `/post/rental-agreements/${selectedAgreementId}/create-signing-link`,
        {
          claim_id: currentClaimId || claimId,
          client_email: signClientEmail.trim() || null,
          sent_by: username || "Staff",
          expiry_days: signExpiryDays,
          required_signatures: signRequiredFields,
        },
        { headers: { requiresAuth: true } }
      );

      const newStatus: SigningStatus = res.data.signing_status;
      setSigningStatus(newStatus);
      setRentalAgreements((prev) =>
        prev.map((a) =>
          a.rental_agreement_id === selectedAgreementId ? { ...a, signing_status: newStatus } : a
        )
      );

      const signingUrl = `${window.location.origin}/sign/rental-agreement/${newStatus.token}`;

      if (sendEmail) {
        await fetch("/api/send-signing-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: signClientEmail.trim(),
            signingUrl,
            claimId: currentClaimId || claimId,
            hirerName: formData.hirer_name,
            vehicleReg: formData.hire_vehicle_reg,
            expiryDays: signExpiryDays,
            expiresAt: newStatus.expires_at,
          }),
        });
        setSignModalFeedback({
          type: "success",
          text: `Signing link emailed to ${signClientEmail.trim()} (expires in ${signExpiryDays} days).`,
        });
      } else {
        await navigator.clipboard.writeText(signingUrl);
        setCopiedSignLink(true);
        setTimeout(() => setCopiedSignLink(false), 2500);
        setSignModalFeedback({
          type: "success",
          text: `Signing link created & copied to clipboard (expires in ${signExpiryDays} days).`,
        });
      }
    } catch (err: any) {
      console.error("Failed to create signing link:", err);
      setSignModalFeedback({
        type: "error",
        text: err?.response?.data?.detail || "Failed to generate signing link.",
      });
    } finally {
      setIsSendingSignLink(false);
    }
  };

  const handleRevokeSigningLink = async () => {
    if (!selectedAgreementId) return;
    if (!confirm("Cancel the active signing link? The client will no longer be able to use it.")) {
      return;
    }
    try {
      const res = await api.post(
        `/post/rental-agreements/${selectedAgreementId}/revoke-signing-link`,
        {},
        { headers: { requiresAuth: true } }
      );
      const updated: SigningStatus = res.data.signing_status || { status: "revoked" };
      setSigningStatus(updated);
      setRentalAgreements((prev) =>
        prev.map((a) =>
          a.rental_agreement_id === selectedAgreementId ? { ...a, signing_status: updated } : a
        )
      );
    } catch (err) {
      console.error("Failed to revoke signing link:", err);
    }
  };

  const handleCopySigningLink = async () => {
    if (!signingStatus?.token) return;
    const url = `${window.location.origin}/sign/rental-agreement/${signingStatus.token}`;
    await navigator.clipboard.writeText(url);
    setCopiedSignLink(true);
    setTimeout(() => setCopiedSignLink(false), 2500);
  };

  const changedVehiclesList: ChangeVehicleRecord[] = Array.isArray(formData.change_vehicle_history)
    ? formData.change_vehicle_history
    : [];

  const totalClientSigsRequired = 3 + changedVehiclesList.length;
  const clientSigCount =
    [
      signatures.hirer_signature_insurance,
      signatures.declaration_signature,
      signatures.liability_signature,
    ].filter(Boolean).length +
    changedVehiclesList.filter((v) => Boolean(v.car_signature)).length;

  const openSignModal = () => {
    const defaultFields = [
      "hirer_signature_insurance",
      "declaration_signature",
      "liability_signature",
      ...changedVehiclesList.map((_, idx) => `car_signature:${idx}`),
    ];
    setSignRequiredFields(defaultFields);
    setSignModalFeedback(null);
    setShowSignModal(true);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-green-50 flex flex-col">
      <main className="flex-1 max-w-6xl mx-auto px-6 py-12 w-full">
        <div className="bg-white/95 backdrop-blur-md shadow-2xl rounded-3xl p-10 border border-green-100">

          {/* ─── Header with Agreement Selector ─── */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-10">
            <div className="flex items-center gap-4">
              <h2 className="text-2xl font-bold text-green-800 tracking-tight">
                Hire Agreement
              </h2>
              {rentalAgreements.length > 0 && (
                <span className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-medium">
                  #{currentDisplayId}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {/* Agreement Selector Dropdown */}
              {rentalAgreements.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowAgreementSelector(!showAgreementSelector)}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-xl transition text-sm font-medium"
                  >
                    <Calendar className="h-4 w-4" />
                    <span>Agreement #{currentDisplayId}</span>
                    <span className="text-xs">▼</span>
                  </button>

                  {showAgreementSelector && (
                    <div className="absolute right-0 mt-2 w-80 bg-white border border-gray-200 rounded-xl shadow-xl z-20 max-h-80 overflow-y-auto">
                      <div className="p-2">
                        {rentalAgreements.map((agreement) => {
                          const isLast = rentalAgreements.length <= 1;
                          return (
                            <div
                              key={agreement.rental_agreement_id}
                              className={`flex items-center justify-between w-full px-4 py-3 rounded-lg hover:bg-green-50 transition ${
                                selectedAgreementId === agreement.rental_agreement_id
                                  ? 'bg-green-100 border-l-4 border-green-600'
                                  : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAgreementId(agreement.rental_agreement_id);
                                  setShowAgreementSelector(false);
                                }}
                                className="flex-1 text-left"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-gray-900">
                                    Agreement #{agreement.display_id}
                                  </span>
                                  {agreement.signing_status?.status === "signed" && (
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                                      Signed
                                    </span>
                                  )}
                                  {agreement.signing_status?.status === "pending" && (
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                      Sent ({agreement.signing_status.days_remaining ?? 0}d left)
                                    </span>
                                  )}
                                  {agreement.signing_status?.status === "expired" && (
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                                      Expired
                                    </span>
                                  )}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteAgreement(agreement.rental_agreement_id);
                                }}
                                disabled={isDeleting || isLast}
                                className={`ml-2 p-1.5 rounded-lg transition ${
                                  isLast
                                    ? 'text-gray-300 cursor-not-allowed'
                                    : 'text-red-500 hover:text-red-700 hover:bg-red-50'
                                }`}
                                title={isLast ? "Cannot delete the last agreement" : "Delete this agreement"}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Create New Button */}
              <button
                type="button"
                onClick={handleCreateNewAgreement}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl transition font-medium text-sm"
              >
                <Plus className="h-4 w-4" />
                New Agreement
              </button>

              {/* Send for Signature Button */}
              <button
                type="button"
                disabled={!selectedAgreementId}
                onClick={openSignModal}
                title={
                  selectedAgreementId
                    ? "Send rental agreement link to client for remote signature"
                    : "Save this agreement first before sending for signature"
                }
                className={`flex items-center gap-2 px-4 py-2 rounded-xl transition font-medium text-sm ${
                  selectedAgreementId
                    ? "bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                    : "bg-gray-200 text-gray-400 cursor-not-allowed"
                }`}
              >
                <Send className="h-4 w-4" />
                <span>Send for Signature</span>
              </button>

              {/* PDF Share Button */}
              <PDFShareButton
                formData={{
                  refNo: refNo,
                  title: `Hire Agreement #${currentDisplayId}`,
                  formType: "rental-agreement",
                  claimId: currentClaimId,
                  data: formData,
                  signatures: signatures,
                }}
              />
            </div>
          </div>

          {/* ─── Remote Signature Progress Banner ─── */}
          {selectedAgreementId && (
            <div
              className={`mb-8 rounded-2xl border p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${
                signingStatus.status === "signed"
                  ? "bg-green-50 border-green-200"
                  : signingStatus.status === "pending"
                  ? "bg-amber-50 border-amber-200"
                  : signingStatus.status === "expired"
                  ? "bg-red-50 border-red-200"
                  : "bg-gray-50 border-gray-200"
              }`}
            >
              <div className="flex items-start gap-3">
                {signingStatus.status === "signed" ? (
                  <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                ) : signingStatus.status === "pending" ? (
                  <Clock className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                ) : signingStatus.status === "expired" ? (
                  <XCircle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
                ) : (
                  <Send className="h-5 w-5 text-gray-500 mt-0.5 shrink-0" />
                )}

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-gray-900">
                      {signingStatus.status === "signed"
                        ? "Client Signature Completed"
                        : signingStatus.status === "pending"
                        ? "Sent to Client — Awaiting Signature"
                        : signingStatus.status === "expired"
                        ? "Signing Link Expired"
                        : signingStatus.status === "revoked"
                        ? "Signing Link Revoked"
                        : "Signature Not Sent Yet"}
                    </span>

                    {signingStatus.status === "pending" && (
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-200/70 text-amber-900">
                        {(signingStatus.days_remaining || 0) > 0
                          ? `Expires in ${signingStatus.days_remaining} day${
                              signingStatus.days_remaining === 1 ? "" : "s"
                            }`
                          : `Expires in ${signingStatus.hours_remaining || 1} hour${
                              signingStatus.hours_remaining === 1 ? "" : "s"
                            }`}
                      </span>
                    )}

                    <span className="text-xs text-gray-600 bg-white/80 px-2.5 py-0.5 rounded-full border border-gray-200">
                      Client Signatures: {clientSigCount}/{totalClientSigsRequired}
                    </span>
                  </div>

                  <p className="text-xs text-gray-600">
                    {signingStatus.status === "signed" && signingStatus.signed_at
                      ? `Signed on ${new Date(signingStatus.signed_at).toLocaleString("en-GB")}${
                          signingStatus.client_email ? ` (${signingStatus.client_email})` : ""
                        }`
                      : signingStatus.status === "pending"
                      ? `Sent ${
                          signingStatus.sent_at
                            ? new Date(signingStatus.sent_at).toLocaleDateString("en-GB")
                            : ""
                        }${signingStatus.client_email ? ` to ${signingStatus.client_email}` : ""} • Valid until ${
                          signingStatus.expires_at
                            ? new Date(signingStatus.expires_at).toLocaleDateString("en-GB")
                            : ""
                        }`
                      : signingStatus.status === "expired"
                      ? `The previous link expired${
                          signingStatus.expires_at
                            ? ` on ${new Date(signingStatus.expires_at).toLocaleDateString("en-GB")}`
                            : ""
                        }. Send a new link for the client to sign.`
                      : "Send a secure signing link so the client can review and sign remotely."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {signingStatus.status === "pending" && signingStatus.token && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopySigningLink}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-medium transition"
                    >
                      {copiedSignLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedSignLink ? "Copied!" : "Copy Link"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSignModalFeedback(null);
                        setShowSignModal(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Resend
                    </button>
                    <button
                      type="button"
                      onClick={handleRevokeSigningLink}
                      className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium transition"
                    >
                      Revoke
                    </button>
                  </>
                )}

                {(signingStatus.status === "not_sent" ||
                  signingStatus.status === "expired" ||
                  signingStatus.status === "revoked") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSignModalFeedback(null);
                      setShowSignModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {signingStatus.status === "expired" ? "Send New Link" : "Send Link"}
                  </button>
                )}
              </div>
            </div>
          )}

          {isFetching ? (
            <div className="min-h-[400px] flex items-center justify-center">
              <div className="w-12 h-12 border-4 border-green-300 border-t-green-600 rounded-full animate-spin"></div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-12">
            
              {/* Hirer's Details */}
              <div className="space-y-10">
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 lg:gap-10">
                  {/* Left: Hirer's Details */}
                  <section className="lg:col-span-2 space-y-6">
                    <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                      Hirer's Details
                    </h3>

                    <div className="grid grid-cols-4 gap-4">
                      <div className="col-span-1">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Title
                        </label>
                        <select
                          name="title"
                          value={formData.title}
                          onChange={handleChange}
                          className="w-full px-3 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition bg-white"
                        >
                          <option value="">Select</option>
                          <option value="Mr">Mr</option>
                          <option value="Mrs">Mrs</option>
                          <option value="Miss">Miss</option>
                          <option value="Ms">Ms</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div className="col-span-3">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Hirer's Name (in full)
                        </label>
                        <input
                          type="text"
                          name="hirer_name"
                          value={formData.hirer_name}
                          onChange={handleChange}
                          className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Permanent Address
                      </label>
                      <textarea
                        name="permanent_address"
                        value={formData.permanent_address}
                        onChange={handleChange}
                        rows={4}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition resize-y min-h-[100px]"
                      />
                    </div>
                  </section>

                  {/* Right: Hire Vehicle */}
                  <section className="lg:col-span-3 space-y-6">
                    <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                      Hire Vehicle
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {/* Registration */}
                      <div className="relative lg:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Reg</label>
                        {formData.hire_vehicle_reg ? (
                          <div className="flex items-center gap-2">
                            <div className="flex-1">
                              {hireVehicleFromApi ? (
                                <div className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-100 text-gray-600">
                                  <div className="font-medium text-gray-800">{formData.hire_vehicle_reg}</div>
                                </div>
                              ) : (
                                <div className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-700 flex items-center justify-between">
                                  <span>{formData.hire_vehicle_reg}</span>
                                </div>
                              )}
                            </div>
                            {!hireVehicleFromApi && (
                              <button
                                type="button"
                                onClick={clearHireVehicle}
                                className="px-2 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm rounded-lg transition"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={hireVehicleSearch}
                                onChange={(e) => handleHireVehicleSearch(e.target.value)}
                                onFocus={() => setHireVehicleShowDropdown(true)}
                                placeholder="Search by reg..."
                                className="flex-1 px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                              />
                              <button
                                type="button"
                                onClick={toggleHireVehicleDropdown}
                                className="px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl transition font-medium"
                              >
                                ▼
                              </button>
                            </div>
                            {hireVehicleShowDropdown && hireVehicleSuggestions.length > 0 && (
                              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-300 rounded-xl shadow-lg z-10 max-h-48 overflow-y-auto">
                                {hireVehicleSuggestions.map((vehicle) => (
                                  <button
                                    key={vehicle.id}
                                    type="button"
                                    onClick={() => {
                                      selectHireVehicle(vehicle);
                                      setHireVehicleShowDropdown(false);
                                    }}
                                    className="w-full text-left px-4 py-2 hover:bg-green-50 border-b border-gray-200 last:border-b-0"
                                  >
                                    <div className="font-medium text-gray-900">{vehicle.reg_no}</div>
                                    <div className="text-sm text-gray-600">{vehicle.name} {vehicle.model}</div>
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Make */}
                      <div className="lg:col-span-1">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Make</label>
                        <input
                          type="text"
                          name="hire_vehicle_make"
                          value={formData.hire_vehicle_make}
                          onChange={handleChange}
                          readOnly
                          className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-700 cursor-not-allowed"
                        />
                      </div>

                      {/* Model */}
                      <div className="lg:col-span-1">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Model</label>
                        <input
                          type="text"
                          name="hire_vehicle_model"
                          value={formData.hire_vehicle_model}
                          onChange={handleChange}
                          readOnly
                          className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-700 cursor-not-allowed"
                        />
                      </div>

                      {/* Rate Per Day */}
                      <div className="lg:col-span-1">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Rate Per Day</label>
                        <input
                          type="text"
                          name="hire_vehicle_rate_per_day"
                          placeholder="£0.00"
                          value={formatGBP(formData.hire_vehicle_rate_per_day)}
                          onChange={handleMoneyChange}
                          className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                        />
                      </div>

                      {/* Date Out & Date In */}
                      <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Date out</label>
                          <input
                            type="date"
                            name="hire_vehicle_date_out"
                            value={formData.hire_vehicle_date_out}
                            onChange={handleChange}
                            className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Date in</label>
                          <input
                            type="date"
                            name="hire_vehicle_date_in"
                            value={formData.hire_vehicle_date_in}
                            onChange={handleChange}
                            className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                          />
                        </div>
                      </div>

                      {/* Fuel Out & Fuel In */}
                      <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Fuel out</label>
                          <input
                            type="text"
                            name="hire_vehicle_fuel_out"
                            placeholder="e.g. Full / 3/4 / 1/2"
                            value={formData.hire_vehicle_fuel_out}
                            onChange={handleChange}
                            className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Fuel in</label>
                          <input
                            type="text"
                            name="hire_vehicle_fuel_in"
                            placeholder="e.g. Full / 3/4 / 1/2"
                            value={formData.hire_vehicle_fuel_in}
                            onChange={handleChange}
                            className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                          />
                        </div>
                      </div>

                      {/* Miles Out & Miles In */}
                      <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Miles out</label>
                          <input
                            type="number"
                            name="hire_vehicle_miles_out"
                            value={formData.hire_vehicle_miles_out}
                            onChange={handleChange}
                            className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Miles in</label>
                          <input
                            type="number"
                            name="hire_vehicle_miles_in"
                            value={formData.hire_vehicle_miles_in}
                            onChange={handleChange}
                            className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                          />
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              </div>

              {/* ─── The rest of your form remains exactly the same ─── */}
              {/* Change of Hire Vehicle */}
              <section className="space-y-6 bg-emerald-50 p-8 rounded-2xl border border-emerald-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-2xl font-semibold text-emerald-700 pb-0 border-b-0">
                    Change of Hire Vehicle
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const newHistory = [
                        ...(formData.change_vehicle_history as ChangeVehicleRecord[]),
                        {
                          vehicle_reg: "",
                          vehicle_make: "",
                          vehicle_model: "",
                          vehicle_group: "",
                          date_out: "",
                          date_in: "",
                          fuel_out: "",
                          fuel_in: "",
                          miles_out: "",
                          miles_in: "",
                          rate_per_day: "",
                        },
                      ];
                      setFormData((prev) => ({
                        ...prev,
                        change_vehicle_history: newHistory,
                      }));
                      setShowChangeVehicle(true);
                      if (unsavedChangesContext) {
                        unsavedChangesContext.setHasUnsavedChanges(true);
                      }
                    }}
                    className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm rounded-lg transition"
                  >
                    + Add Vehicle
                  </button>
                </div>

                {(formData.change_vehicle_history as ChangeVehicleRecord[]).length === 0 ? (
                  <p className="text-sm text-gray-500 italic">
                    No vehicle changes recorded. Click "Add Vehicle" to record a vehicle change.
                  </p>
                ) : (
                  <div className="space-y-6">
                    {(formData.change_vehicle_history as ChangeVehicleRecord[]).map((vehicle, index) => (
                      <div key={index} className="bg-white p-6 rounded-xl border border-blue-200 space-y-4">
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="text-lg font-semibold text-gray-800">Vehicle {index + 1}</h4>
                          <button
                            type="button"
                            onClick={() => removeChangeVehicle(index)}
                            className="px-3 py-1 bg-red-500 hover:bg-red-600 text-white text-sm rounded-lg transition"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                          {/* Reg */}
                          <div className="relative col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Reg</label>
                            {vehicle.vehicle_reg && editingVehicleIndex !== index ? (
                              <div className="flex items-center gap-2">
                                <div className="flex-1">
                                  <div className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-700">
                                    <span>{vehicle.vehicle_reg}</span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVehicleIndex(index);
                                    setChangeVehicleSearch("");
                                    setChangeVehicleSuggestions([]);
                                  }}
                                  disabled={vehicle.fromApi}
                                  className={`px-2 py-2 text-white text-xs rounded-lg transition ${vehicle.fromApi
                                    ? "bg-green-400 cursor-not-allowed"
                                    : "bg-green-500 hover:bg-green-600"
                                    }`}
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={editingVehicleIndex === index ? changeVehicleSearch : ""}
                                    onChange={(e) => {
                                      if (editingVehicleIndex === index && !vehicle.fromApi) {
                                        handleChangeVehicleSearch(e.target.value);
                                      }
                                    }}
                                    onFocus={() => {
                                      if (!vehicle.fromApi) {
                                        setEditingVehicleIndex(index);
                                        setChangeVehicleShowDropdown(true);
                                      }
                                    }}
                                    placeholder="Search by reg..."
                                    disabled={vehicle.fromApi}
                                    className={`flex-1 px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 transition ${vehicle.fromApi ? "bg-gray-50 cursor-not-allowed" : ""
                                      }`}
                                  />
                                  {!vehicle.fromApi && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingVehicleIndex(index);
                                        setChangeVehicleShowDropdown(!changeVehicleShowDropdown);
                                        if (!changeVehicleShowDropdown) {
                                          setChangeVehicleSearch("");
                                          setChangeVehicleSuggestions(allVehicles);
                                        }
                                      }}
                                      className="px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl transition font-medium"
                                    >
                                      ▼
                                    </button>
                                  )}
                                </div>
                                {editingVehicleIndex === index &&
                                  changeVehicleShowDropdown &&
                                  changeVehicleSuggestions.length > 0 &&
                                  !vehicle.fromApi && (
                                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-300 rounded-xl shadow-lg z-10 max-h-48 overflow-y-auto">
                                      {changeVehicleSuggestions.map((v) => (
                                        <button
                                          key={v.id}
                                          type="button"
                                          onClick={() => {
                                            selectChangeVehicle(v);
                                            setChangeVehicleShowDropdown(false);
                                          }}
                                          className="w-full text-left px-4 py-2 hover:bg-blue-50 border-b border-gray-200 last:border-b-0"
                                        >
                                          <div className="font-medium text-gray-900">{v.reg_no}</div>
                                          <div className="text-sm text-gray-600">{v.name} {v.model}</div>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                              </>
                            )}
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Make</label>
                            <input
                              type="text"
                              value={vehicle.vehicle_make}
                              readOnly
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-700 cursor-not-allowed"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Model</label>
                            <input
                              type="text"
                              value={vehicle.vehicle_model}
                              readOnly
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-700 cursor-not-allowed"
                            />
                          </div>

                          {/* Rate Per Day for this vehicle */}
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Rate Per Day</label>
                            <input
                              type="text"
                              placeholder="£0.00"
                              value={formatGBP(vehicle.rate_per_day)}
                              onChange={(e) =>
                                updateChangeVehicleField(index, "rate_per_day", parseGBP(e.target.value))
                              }
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 transition"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Date out</label>
                            <input
                              type="date"
                              value={vehicle.date_out}
                              onChange={(e) => updateChangeVehicleField(index, "date_out", e.target.value)}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 transition"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Date in</label>
                            <input
                              type="date"
                              value={vehicle.date_in}
                              onChange={(e) => updateChangeVehicleField(index, "date_in", e.target.value)}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 transition"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Fuel out</label>
                            <input
                              type="text"
                              placeholder="e.g. Full / 3/4 / 1/2"
                              value={vehicle.fuel_out}
                              onChange={(e) => updateChangeVehicleField(index, "fuel_out", e.target.value)}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 transition"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Fuel in</label>
                            <input
                              type="text"
                              placeholder="e.g. Full / 3/4 / 1/2"
                              value={vehicle.fuel_in}
                              onChange={(e) => updateChangeVehicleField(index, "fuel_in", e.target.value)}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 transition"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Miles out</label>
                            <input
                              type="number"
                              value={vehicle.miles_out}
                              onChange={(e) => updateChangeVehicleField(index, "miles_out", e.target.value)}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 transition"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Miles in</label>
                            <input
                              type="number"
                              value={vehicle.miles_in}
                              onChange={(e) => updateChangeVehicleField(index, "miles_in", e.target.value)}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 transition"
                            />
                          </div>
                        </div>

                        {/* Per-vehicle subtotal display */}
                        {changeSubtotals[index] > 0 && (
                          <div className="mt-2 flex justify-end">
                            <span className="text-sm font-medium text-emerald-700 bg-emerald-50 px-4 py-2 rounded-lg border border-emerald-200">
                              Vehicle subtotal:{" "}
                              <span className="font-bold">
                                £{changeSubtotals[index].toFixed(2)}
                              </span>
                              {vehicle.date_out && vehicle.date_in && (
                                <span className="text-gray-500 ml-2">
                                  ({calculateInclusiveDays(vehicle.date_out, vehicle.date_in)} days
                                  × £{Number(vehicle.rate_per_day || 0).toFixed(2)}/day)
                                </span>
                              )}
                            </span>
                          </div>
                        )}

                        {/* Per-car signature: saved once, reused for all this car's documents */}
                        <div className="mt-4 pt-4 border-t border-gray-200">
                          <label className="block text-sm font-semibold text-gray-700 mb-2">
                            Car Signature — {vehicle.vehicle_reg || `Vehicle ${index + 1}`}
                          </label>
                          <p className="text-xs text-gray-500 mb-3">
                            Sign once for this car. This signature will be reused in all documents for this vehicle.
                          </p>

                          {/* Case 1: Saved signature from formData (committed) */}
                          {vehicle.car_signature && !pendingCarSigs[index] && (
                            <div className="border border-green-300 rounded-xl p-4 bg-green-50 max-w-md text-center space-y-2">
                              <img
                                src={vehicle.car_signature}
                                alt={`Signature for ${vehicle.vehicle_reg}`}
                                className="max-h-28 mx-auto object-contain"
                              />
                              <p className="text-sm text-green-700 font-medium">Signature saved ✓</p>
                              <button
                                type="button"
                                onClick={() => {
                                  updateChangeVehicleField(index, "car_signature", null as any);
                                }}
                                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg text-sm transition"
                              >
                                Update
                              </button>
                            </div>
                          )}

                          {/* Case 2: In-progress signature (pending, not yet saved) */}
                          {pendingCarSigs[index] !== undefined && (
                            <div className="border border-blue-300 rounded-xl p-4 bg-blue-50 max-w-md text-center space-y-2">
                              <img
                                src={pendingCarSigs[index] || "/placeholder.svg"}
                                alt={`Pending signature for ${vehicle.vehicle_reg}`}
                                className="max-h-28 mx-auto object-contain"
                              />
                              <p className="text-sm text-blue-700 font-medium">Signature drawn — click Save to keep it</p>
                              <div className="flex gap-2 justify-center">
                                <button
                                  type="button"
                                  onClick={() => saveCarSignature(index)}
                                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg text-sm transition"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => clearCarSigCanvas(index)}
                                  className="px-4 py-2 bg-gray-400 hover:bg-gray-500 text-white font-medium rounded-lg text-sm transition"
                                >
                                  Discard
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Case 3: No signature yet — show canvas (autoSave=false, draw freely) */}
                          {!vehicle.car_signature && pendingCarSigs[index] === undefined && (
                            <div className="max-w-md">
                              <Signature
                                ref={(el) => { carSigRefs.current[index] = el; }}
                                onSign={() => {}}
                                autoSave={false}
                              />
                              <button
                                type="button"
                                onClick={() => saveCarSignature(index)}
                                className="mt-3 px-6 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg text-sm transition"
                              >
                                Save Signature
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Driver Details */}
              <section className="space-y-6 bg-green-50 p-8 rounded-2xl border border-green-200">
                <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                  Driver Details
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Driving Licence No:
                    </label>
                    <input
                      type="text"
                      name="new_licence_no"
                      value={formData.new_licence_no}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Date Issued:
                    </label>
                    <input
                      type="date"
                      name="new_date_issued"
                      value={formData.new_date_issued}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Expiry Date:
                    </label>
                    <input
                      type="date"
                      name="new_expiry_date"
                      value={formData.new_expiry_date}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Date of Birth:
                    </label>
                    <input
                      type="date"
                      name="new_dob"
                      value={formData.new_dob}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                    />
                  </div>
                </div>
              </section>

              {/* Additional Driver question */}
              <section className="space-y-6 mb-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-blue-50 p-6 rounded-xl border border-blue-200">
                  <label className="text-sm font-medium text-gray-700">
                    Will there be an additional driver?
                  </label>
                  <div className="flex gap-8">
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="radio"
                        name="show_additional_driver"
                        checked={showAdditionalDriver === true}
                        onChange={() => setShowAdditionalDriver(true)}
                        className="h-4 w-4 text-green-600 focus:ring-green-500"
                      />
                      <span className="ml-2 text-sm font-medium">Yes</span>
                    </label>
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="radio"
                        name="show_additional_driver"
                        checked={showAdditionalDriver === false}
                        onChange={() => setShowAdditionalDriver(false)}
                        className="h-4 w-4 text-green-600 focus:ring-green-500"
                      />
                      <span className="ml-2 text-sm font-medium">No</span>
                    </label>
                  </div>
                </div>
              </section>

              {/* Additional Driver's Details */}
              {showAdditionalDriver && (
                <section className="space-y-6 bg-green-50 p-8 rounded-2xl border border-green-200">
                  <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                    Additional Driver's Details
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="md:col-span-3">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Name (in full):
                      </label>
                      <input
                        type="text"
                        name="additional_driver_name"
                        value={formData.additional_driver_name}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Driving Licence No:
                      </label>
                      <input
                        type="text"
                        name="licence_no"
                        value={formData.licence_no}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Date Issued:
                      </label>
                      <input
                        type="date"
                        name="date_issued"
                        value={formData.date_issued}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Expiry Date:
                      </label>
                      <input
                        type="date"
                        name="expiry_date"
                        value={formData.expiry_date}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Date of Birth:
                      </label>
                      <input
                        type="date"
                        name="dob"
                        value={formData.dob}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Occupation:
                      </label>
                      <input
                        type="text"
                        name="occupation"
                        value={formData.occupation}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                  </div>
                </section>
              )}

              {/* Hire Agreement Terms */}
              <section className="space-y-6 bg-gradient-to-br from-green-50 to-white p-8 rounded-2xl border border-green-200 shadow-inner">
                <h3 className="text-2xl font-semibold text-green-800 pb-4 border-b border-green-300">
                  Hire Agreement Terms
                </h3>

                <p className="text-gray-700">
                  The Hirer agrees to hire the vehicle referred to above from Go Green Car Hire Ltd. in accordance with the terms set out in this Agreement.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Daily Rate of Charges:
                    </label>
                    <input
                      type="text"
                      name="daily_rate"
                      placeholder="£0.00"
                      value={formatGBP(formData.daily_rate)}
                      onChange={handleMoneyChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white/80 focus:ring-2 focus:ring-green-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Policy Excess:
                    </label>
                    <input
                      type="text"
                      name="policy_excess"
                      placeholder="£0.00"
                      value={formatGBP(formData.policy_excess)}
                      onChange={handleMoneyChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white/80 focus:ring-2 focus:ring-green-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Deposit Payment:
                    </label>
                    <input
                      type="text"
                      name="deposit"
                      placeholder="£0.00"
                      value={formatGBP(formData.deposit)}
                      onChange={handleMoneyChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white/80 focus:ring-2 focus:ring-green-500"
                    />
                    <p className="text-sm text-gray-600 mt-1 text-xs">
                      (Required against loss or misuse of any fire extinguisher, first aid kit, or other sundry items relating to the vehicle.)
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Refuelling Charge:
                    </label>
                    <input
                      type="text"
                      name="refuelling_charge"
                      placeholder="£0.00"
                      value={formatGBP(formData.refuelling_charge)}
                      onChange={handleMoneyChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white/80 focus:ring-2 focus:ring-green-500"
                    />
                    <p className="text-sm text-gray-600 mt-1 text-xs">
                      (Will apply if the vehicle is returned with less fuel than at the start of the hire.)
                    </p>
                  </div>
                </div>
              </section>

              {/* Own Insurance question */}
              {showOwnInsurance === null && (
                <section className="space-y-6 mb-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-blue-50 p-6 rounded-xl border border-blue-200">
                    <label className="text-sm font-medium text-gray-700">
                      Do you have your own insurance?
                    </label>
                    <div className="flex gap-8">
                      <label className="flex items-center cursor-pointer">
                        <input
                          type="radio"
                          name="show_own_insurance"
                          checked={showOwnInsurance === true}
                          onChange={() => setShowOwnInsurance(true)}
                          className="h-4 w-4 text-green-600 focus:ring-green-500"
                        />
                        <span className="ml-2 text-sm font-medium">Yes</span>
                      </label>
                      <label className="flex items-center cursor-pointer">
                        <input
                          type="radio"
                          name="show_own_insurance"
                          checked={showOwnInsurance === false}
                          onChange={() => setShowOwnInsurance(false)}
                          className="h-4 w-4 text-green-600 focus:ring-green-500"
                        />
                        <span className="ml-2 text-sm font-medium">No</span>
                      </label>
                    </div>
                  </div>
                </section>
              )}

              {/* Hirer's Own Insurance */}
              {showOwnInsurance && (
                <section className="space-y-6 bg-green-50 p-8 rounded-2xl border border-green-200">
                  <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                    Hirer's Own Insurance (if applicable)
                  </h3>
                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Insurance Company:
                      </label>
                      <input
                        type="text"
                        name="insurance_company"
                        value={formData.insurance_company}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Policy / Certificate No:
                      </label>
                      <input
                        type="text"
                        name="policy_no"
                        value={formData.policy_no}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Start and Expiry Date:
                      </label>
                      <input
                        type="text"
                        name="insurance_dates"
                        value={formData.insurance_dates}
                        onChange={handleChange}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                      />
                    </div>
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        name="own_insurance_confirm"
                        checked={formData.own_insurance_confirm === "Yes"}
                        onChange={handleCheckbox}
                        className="h-5 w-5 text-green-600 focus:ring-green-500 border-gray-300 rounded"
                      />
                      <label className="ml-3 text-sm text-gray-700">
                        I confirm that the hire will be covered by my own insurance for comprehensive risks.
                      </label>
                    </div>

                    <div className="mt-6">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Hirer's Signature:
                      </label>
                      {isHirerInsuranceFromApi && signatures.hirer_signature_insurance ? (
                        <div className="border border-green-300 rounded-xl p-6 bg-green-50 max-w-md mx-auto text-center space-y-3">
                          <img
                            src={signatures.hirer_signature_insurance || "/placeholder.svg"}
                            alt="Hirer insurance signature"
                            className="max-h-40 mx-auto object-contain"
                          />
                          <p className="text-sm text-green-700 font-medium">Signature saved ✓ (from record)</p>
                          <button
                            type="button"
                            onClick={() => setIsHirerInsuranceFromApi(false)}
                            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg text-sm transition"
                          >
                            Update
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-4">
                          <Signature ref={hirerInsuranceRef} onSign={handleSignature("hirer_signature_insurance")} />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Date:</label>
                        <input
                          type="date"
                          name="insurance_date"
                          value={formData.insurance_date}
                          onChange={handleChange}
                          className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                        />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              <div className="space-y-10 lg:space-y-0">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
                  {/* Insurance Proposal */}
                  <section className="space-y-6">
                    <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                      Insurance Proposal
                    </h3>
                    <p className="text-gray-700 text-sm italic">
                      (if not using own insurance / intended use other than social, domestic, and pleasure)
                    </p>
                    <p className="text-gray-700">Please answer the following:</p>

                    <div className="space-y-5 pt-1">
                      {[
                        {
                          question: "Have you been convicted or received notice of intended prosecution for any motoring offence (including endorsable fixed penalty offences) in the last 3 years?",
                          name: "motoring_offence_3yrs",
                        },
                        {
                          question: "Have you been disqualified from driving in the last 5 years?",
                          name: "disqualified_5yrs",
                        },
                        {
                          question: "Have you been involved in any motoring accident or loss in the last 3 years?",
                          name: "accident_3yrs",
                        },
                        {
                          question: "Has any motoring insurance proposal been declined, non-renewed, cancelled, or had special conditions applied in the last 5 years?",
                          name: "insurance_declined_5yrs",
                        },
                        {
                          question: "Have you ever been convicted or received notice of intended prosecution involving dishonesty of any kind?",
                          name: "dishonesty_conviction",
                        },
                      ].map((item) => (
                        <div key={item.name} className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <label className="text-sm text-gray-700 flex-1 leading-relaxed">{item.question}</label>
                          <div className="flex gap-10 shrink-0 pt-1 sm:pt-0">
                            <label className="flex items-center">
                              <input
                                type="radio"
                                name={item.name}
                                value="Yes"
                                checked={formData[item.name] === "Yes"}
                                onChange={handleRadio}
                                className="h-4 w-4 text-green-600 focus:ring-green-500"
                              />
                              <span className="ml-2 text-sm">Yes</span>
                            </label>
                            <label className="flex items-center">
                              <input
                                type="radio"
                                name={item.name}
                                value="No"
                                checked={formData[item.name] === "No"}
                                onChange={handleRadio}
                                className="h-4 w-4 text-green-600 focus:ring-green-500"
                              />
                              <span className="ml-2 text-sm">No</span>
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Medical Declaration */}
                  <section className="space-y-6">
                    <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                      Medical Declaration
                    </h3>
                    <p className="text-gray-700">Do you suffer from:</p>

                    <div className="space-y-5 pt-1">
                      {[
                        {
                          q: "Diabetes, fits, heart condition, or take regular prescribed medication?",
                          name: "medical_condition1",
                        },
                        {
                          q: "Any other disease or physical infirmity which could impair your ability to drive?",
                          name: "medical_condition2",
                        },
                      ].map((item) => (
                        <div key={item.name} className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <label className="text-sm text-gray-700 flex-1 leading-relaxed">{item.q}</label>
                          <div className="flex gap-10 shrink-0 pt-1 sm:pt-0">
                            <label className="flex items-center">
                              <input
                                type="radio"
                                name={item.name}
                                value="Yes"
                                checked={formData[item.name] === "Yes"}
                                onChange={handleRadio}
                                className="h-4 w-4 text-green-600 focus:ring-green-500"
                              />
                              <span className="ml-2 text-sm">Yes</span>
                            </label>
                            <label className="flex items-center">
                              <input
                                type="radio"
                                name={item.name}
                                value="No"
                                checked={formData[item.name] === "No"}
                                onChange={handleRadio}
                                className="h-4 w-4 text-green-600 focus:ring-green-500"
                              />
                              <span className="ml-2 text-sm">No</span>
                            </label>
                          </div>
                        </div>
                      ))}

                      <div className="pt-3">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          If "Yes" to any above, please give details:
                        </label>
                        <textarea
                          name="medical_details"
                          value={formData.medical_details || ""}
                          onChange={handleChange}
                          rows={4}
                          className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition resize-y min-h-[100px]"
                        />
                      </div>
                    </div>
                  </section>
                </div>
              </div>

              {/* Additional Driver Authorization */}
              <section className="space-y-6">
                <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                  Additional Driver Authorization
                </h3>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <label className="text-sm text-gray-700">
                    Will any other person drive the vehicle during the hire period?
                  </label>
                  <div className="flex gap-8">
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="additional_driver_auth"
                        value="Yes"
                        checked={formData.additional_driver_auth === "Yes"}
                        onChange={handleRadio}
                        className="h-4 w-4 text-green-600 focus:ring-green-500"
                      />
                      <span className="ml-2">Yes</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="additional_driver_auth"
                        value="No"
                        checked={formData.additional_driver_auth === "No"}
                        onChange={handleRadio}
                        className="h-4 w-4 text-green-600 focus:ring-green-500"
                      />
                      <span className="ml-2">No</span>
                    </label>
                  </div>
                </div>
                <p className="text-sm text-gray-600 italic mt-2">
                  (If yes, a separate additional driver form must be completed by each additional driver.)
                </p>
              </section>

              {/* VERY IMPORTANT */}
              <div className="bg-green-50 p-6 rounded-2xl border border-green-200">
                <h3 className="text-xl font-bold text-green-800 mb-3">VERY IMPORTANT:</h3>
                <p className="text-gray-700 text-sm leading-relaxed">
                  You are reminded of the need to disclose any fact which the insurers would
                  take into account in the assessment and acceptance of the proposal.
                  If you have any doubt as to whether certain facts are relevant, please contact
                  the self drive hire operator. It is an offence under the Road Traffic Acts to
                  make a false statement or withhold any material information for the purpose
                  of obtaining motor insurance.
                </p>
              </div>

              {/* 1984 Data Protection Act */}
              <div className="bg-green-50 p-6 rounded-2xl border border-green-200">
                <h3 className="text-xl font-bold text-green-800 mb-3">1984 Data Protection Act</h3>
                <p className="text-gray-700 text-sm leading-relaxed">
                  Insurers maintain a motor insurance anti-fraud and theft register. In line with
                  the 1984 Data Protection Act's first data protection principle, which is concerned
                  with the obtaining of information. We wish to advise you that insurance companies
                  exchange information with each other to detect fraudulent claims.
                </p>
              </div>

              {/* Declaration */}
              <section className="space-y-6">
                <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                  Declaration
                </h3>
                <p className="text-gray-700 italic text-sm leading-relaxed">
                  I declare that all statements and particulars given by me in this proposal,
                  which I have read over, are correct, and no material fact has been omitted,
                  mis-represented or mis-stated. I am not aware of any other circumstances likely
                  to affect the risk. I understand that I shall not allow the vehicle to be driven
                  by any person not authorised by the underwriter to drive the vehicle during the
                  period of hire.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Hirer's Signature:
                    </label>
                    {isDeclarationFromApi && signatures.declaration_signature ? (
                      <div className="border border-green-300 rounded-xl p-6 bg-green-50 max-w-md mx-auto text-center space-y-3">
                        <img
                          src={signatures.declaration_signature || "/placeholder.svg"}
                          alt="Declaration signature"
                          className="max-h-40 mx-auto object-contain"
                        />
                        <p className="text-sm text-green-700 font-medium">Signature saved ✓ (from record)</p>
                        <button
                          type="button"
                          onClick={() => setIsDeclarationFromApi(false)}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg text-sm transition"
                        >
                          Update
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-4">
                        <Signature ref={declarationRef} onSign={handleSignature("declaration_signature")} />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Date:</label>
                    <input
                      type="date"
                      name="declaration_date"
                      value={formData.declaration_date}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                    />
                  </div>
                </div>
              </section>

              {/* ─── Charges Summary ─────────────────────────────────────────── */}
              <section className="space-y-6 bg-gradient-to-br from-green-50 to-white p-8 rounded-2xl border border-green-200 shadow-inner">
                <h3 className="text-2xl font-semibold text-green-800 pb-4 border-b border-green-300">
                  Charges Summary
                </h3>

                {/* Per-vehicle breakdown */}
                <div className="space-y-4">
                  <h4 className="text-base font-semibold text-green-700">Vehicle Charges</h4>

                  {/* Main hire vehicle row */}
                  {formData.hire_vehicle_reg ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white px-5 py-4 rounded-xl border border-green-200">
                      <div className="text-sm text-gray-700">
                        <span className="font-semibold text-gray-900">
                          {formData.hire_vehicle_reg}
                        </span>
                        {formData.hire_vehicle_make && (
                          <span className="ml-2 text-gray-500">
                            {formData.hire_vehicle_make} {formData.hire_vehicle_model}
                          </span>
                        )}
                        {formData.hire_vehicle_date_out && formData.hire_vehicle_date_in && (
                          <span className="ml-2 text-gray-400 text-xs">
                            ({mainDays} day{mainDays !== 1 ? "s" : ""} ×{" "}
                            £{Number(formData.hire_vehicle_rate_per_day || 0).toFixed(2)}/day)
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-bold text-green-700 whitespace-nowrap">
                        £{mainSubtotal.toFixed(2)}
                      </span>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic px-1">No main hire vehicle selected yet.</p>
                  )}

                  {/* Change vehicle rows */}
                  {(formData.change_vehicle_history as ChangeVehicleRecord[]).map((v, i) => {
                    const sub = changeSubtotals[i] ?? 0;
                    const days = calculateInclusiveDays(v.date_out, v.date_in);
                    return (
                      <div
                        key={i}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white px-5 py-4 rounded-xl border border-emerald-200"
                      >
                        <div className="text-sm text-gray-700">
                          <span className="font-semibold text-gray-900">{v.vehicle_reg || `Vehicle ${i + 1}`}</span>
                          {v.vehicle_make && (
                            <span className="ml-2 text-gray-500">{v.vehicle_make} {v.vehicle_model}</span>
                          )}
                          {v.date_out && v.date_in && (
                            <span className="ml-2 text-gray-400 text-xs">
                              ({days} day{days !== 1 ? "s" : ""} ×{" "}
                              £{Number(v.rate_per_day || 0).toFixed(2)}/day)
                            </span>
                          )}
                        </div>
                        <span className="text-sm font-bold text-emerald-700 whitespace-nowrap">
                          £{sub.toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Global charges */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-4 border-t border-green-100">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Admin Fee</label>
                    <input
                      type="text"
                      name="admin_fee"
                      placeholder="£0.00"
                      value={formatGBP(formData.admin_fee)}
                      onChange={handleMoneyChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white/80 focus:ring-2 focus:ring-green-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Delivery Charge</label>
                    <input
                      type="text"
                      name="delivery_charge"
                      placeholder="£0.00"
                      value={formatGBP(formData.delivery_charge)}
                      onChange={handleMoneyChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white/80 focus:ring-2 focus:ring-green-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">CDW Per Day</label>
                    <input
                      type="text"
                      name="cdw_per_day"
                      placeholder="£0.00"
                      value={formatGBP(formData.cdw_per_day)}
                      onChange={handleMoneyChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white/80 focus:ring-2 focus:ring-green-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Refuelling @</label>
                    <input
                      type="text"
                      name="refuelling_total"
                      placeholder="£0.00"
                      value={formatGBP(formData.refuelling_total)}
                      onChange={handleMoneyChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white/80 focus:ring-2 focus:ring-green-500"
                    />
                  </div>
                </div>

                {/* Subtotal / VAT / Total */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-green-100">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Subtotal</label>
                    <input
                      type="text"
                      name="subtotal"
                      placeholder="£0.00"
                      value={formatGBP(formData.subtotal)}
                      readOnly
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-700 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">VAT (20%)</label>
                    <input
                      type="text"
                      name="vat"
                      placeholder="£0.00"
                      value={formatGBP(formData.vat)}
                      readOnly
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-700 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xl font-bold text-green-800 mb-2">Total Cost</label>
                    <input
                      type="text"
                      name="total_cost"
                      placeholder="£0.00"
                      value={formatGBP(formData.total_cost)}
                      readOnly
                      className="w-full px-6 py-5 text-2xl font-bold border-2 border-green-400 rounded-2xl bg-green-50 cursor-not-allowed shadow-md"
                    />
                    <p className="text-sm text-gray-600 mt-2 italic">
                      (Charges will be completed at termination of hire.)
                    </p>
                  </div>
                </div>
              </section>

              {/* VAT Notice */}
              <div className="bg-green-50 p-6 rounded-2xl border border-green-200">
                <h3 className="text-xl font-bold text-green-800 mb-3">VAT Notice:</h3>
                <p className="text-gray-700 text-sm leading-relaxed">
                  For Hirers who are VAT registered, the vehicle hired under this contract is a
                  qualifying car as delivered under Article 7 (2) of the value added Tax (Input Tax)
                  order 1882, as amended.
                </p>
              </div>

              {/* Parking Fines & Congestion Charges */}
              <div className="bg-green-50 p-6 rounded-2xl border border-green-200">
                <h3 className="text-xl font-bold text-green-800 mb-3">
                  Parking Fines & Congestion Charges
                </h3>
                <p className="text-gray-700 text-sm leading-relaxed">
                  To cover administration costs a surcharge of £30 will be made for parking tickets
                  left unpaid in addition to the amount of fine.
                </p>
                <p className="text-gray-700 text-sm leading-relaxed mt-3">
                  The hirer accepts full responsibility to pay any congestion charge upon demand
                  together with an administration fee of £30 and any other associated costs/charges
                  or penalties which may arise therefrom.
                </p>
              </div>

              {/* Statement of Liability */}
              <section className="space-y-6">
                <h3 className="text-2xl font-semibold text-green-700 pb-3 border-b border-green-200">
                  Statement of Liability
                </h3>
                <p className="text-gray-700 text-sm leading-relaxed">
                  I acknowledge that during the currency of this rental agreement for the purpose
                  of s86 of the Road Traffic Offenders Act 1986 and schedule 6 Road Traffic Act 1991
                  (as amended or replaced by any new legislation) I will be liable as the owner of
                  the vehicle hired in respect of any fixed penalty offence or parking charge
                  incurred in respect of the vehicle.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Date:</label>
                    <input
                      type="date"
                      name="liability_date"
                      value={formData.liability_date}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 transition"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Signed by Hirer:
                    </label>
                    {isLiabilityFromApi && signatures.liability_signature ? (
                      <div className="border border-green-300 rounded-xl p-6 bg-green-50 max-w-md mx-auto text-center space-y-3">
                        <img
                          src={signatures.liability_signature || "/placeholder.svg"}
                          alt="Liability signature"
                          className="max-h-40 mx-auto object-contain"
                        />
                        <p className="text-sm text-green-700 font-medium">Signature saved ✓ (from record)</p>
                        <button
                          type="button"
                          onClick={() => setIsLiabilityFromApi(false)}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg text-sm transition"
                        >
                          Update
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-4">
                        <Signature ref={liabilityRef} onSign={handleSignature("liability_signature")} />
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Submit */}
              <div className="text-center pt-10">
                <button
                  type="submit"
                  disabled={loading}
                  className={`
                    bg-gradient-to-r from-green-600 to-green-500
                    hover:from-green-700 hover:to-green-600
                    text-white font-bold py-5 px-16
                    rounded-full text-xl shadow-2xl
                    transform hover:scale-105 transition-all duration-300
                    disabled:opacity-50 disabled:cursor-not-allowed
                    ${loading ? "cursor-wait" : ""}
                  `}
                >
                  {loading ? "Submitting..." : selectedAgreementId ? "Update Agreement" : "Create Agreement"}
                </button>

                {error && <p className="mt-4 text-red-600 font-medium">{error}</p>}

                {submitted && !loading && (
                  <p className="mt-6 text-green-700 font-medium">
                    Rental agreement {selectedAgreementId ? 'updated' : 'created'} successfully 🌿
                  </p>
                )}
              </div>
            </form>
          )}
        </div>
      </main>

      {/* ─── Send for Client Signature Modal ─── */}
      {showSignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5 border border-gray-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Send className="h-5 w-5 text-blue-600" />
                Send Agreement for Signature
              </h3>
              <button
                type="button"
                onClick={() => setShowSignModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Client Email Address
                </label>
                <input
                  type="email"
                  value={signClientEmail}
                  onChange={(e) => setSignClientEmail(e.target.value)}
                  placeholder="client@example.com"
                  style={{ textTransform: "none" }}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm normal-case focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Link Expiry
                </label>
                <select
                  value={signExpiryDays}
                  onChange={(e) => setSignExpiryDays(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value={3}>3 Days</option>
                  <option value={7}>7 Days (Recommended)</option>
                  <option value={14}>14 Days</option>
                  <option value={30}>30 Days</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Signatures to Request
                </label>
                <div className="space-y-2 text-sm max-h-52 overflow-y-auto pr-1">
                  {[
                    {
                      key: "hirer_signature_insurance",
                      label: "Hirer's Own Insurance",
                      signed: Boolean(signatures.hirer_signature_insurance),
                    },
                    {
                      key: "declaration_signature",
                      label: "Declaration",
                      signed: Boolean(signatures.declaration_signature),
                    },
                    {
                      key: "liability_signature",
                      label: "Statement of Liability",
                      signed: Boolean(signatures.liability_signature),
                    },
                    ...changedVehiclesList.map((v, idx) => ({
                      key: `car_signature:${idx}`,
                      label: `Change Vehicle #${idx + 1}: ${v.vehicle_reg || "Vehicle"} (${[v.vehicle_make, v.vehicle_model].filter(Boolean).join(" ")})`,
                      signed: Boolean(v.car_signature),
                    })),
                  ].map((item) => {
                    const checked = signRequiredFields.includes(item.key);
                    return (
                      <label key={item.key} className="flex items-center justify-between gap-2.5 cursor-pointer">
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSignRequiredFields((prev) =>
                                checked ? prev.filter((f) => f !== item.key) : [...prev, item.key]
                              )
                            }
                            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-gray-700">{item.label}</span>
                        </span>
                        {item.signed && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                            Signed ✓
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              {signModalFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium ${
                    signModalFeedback.type === "success"
                      ? "bg-green-50 text-green-800 border border-green-200"
                      : "bg-red-50 text-red-700 border border-red-200"
                  }`}
                >
                  {signModalFeedback.text}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSendingSignLink}
                onClick={() => handleSendSigningLink(true)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white text-sm font-semibold transition"
              >
                <Send className="h-4 w-4" />
                {isSendingSignLink ? "Sending..." : "Send Email Link"}
              </button>
              <button
                type="button"
                disabled={isSendingSignLink}
                onClick={() => handleSendSigningLink(false)}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 disabled:bg-gray-100 text-gray-800 text-sm font-semibold transition"
              >
                <Copy className="h-4 w-4" />
                Copy Link Only
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}