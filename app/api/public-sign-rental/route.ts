import { NextRequest, NextResponse } from "next/server";
import { uploadToS3 } from "@/lib/s3";

function base64ToBuffer(base64: string) {
  return Buffer.from(base64.replace(/^data:.*;base64,/, ""), "base64");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, claimId, rentalAgreementId, signatures } = body;

    if (!token || !signatures || typeof signatures !== "object") {
      return NextResponse.json(
        { success: false, message: "token and signatures are required" },
        { status: 400 }
      );
    }

    const uploadedSignatures: Record<string, string> = {};
    const folderPath = rentalAgreementId
      ? `${claimId || "general"}/agreement-${rentalAgreementId}`
      : claimId || "general";

    for (const [field, value] of Object.entries(signatures)) {
      if (typeof value !== "string" || !value) continue;

      if (value.startsWith("http")) {
        uploadedSignatures[field] = value;
      } else if (value.startsWith("data:")) {
        const buffer = base64ToBuffer(value);
        const file = new File([buffer], `${field}.png`, { type: "image/png" });
        const s3Url = await uploadToS3(file, folderPath);
        uploadedSignatures[field] = s3Url;
      }
    }

    if (Object.keys(uploadedSignatures).length === 0) {
      return NextResponse.json(
        { success: false, message: "Please provide at least one signature" },
        { status: 400 }
      );
    }

    const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const backendRes = await fetch(
      `${backendUrl}/post/public/sign/rental-agreement/${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signatures: uploadedSignatures }),
      }
    );

    const data = await backendRes.json();
    if (!backendRes.ok) {
      return NextResponse.json(
        { success: false, message: data.detail || "Failed to save signatures" },
        { status: backendRes.status }
      );
    }

    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error: any) {
    console.error("Public sign rental error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Server error" },
      { status: 500 }
    );
  }
}
