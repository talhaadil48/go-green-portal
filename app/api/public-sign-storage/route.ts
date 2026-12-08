import { NextRequest, NextResponse } from "next/server";
import { uploadToS3 } from "@/lib/s3";

function base64ToBuffer(base64: string) {
  return Buffer.from(base64.replace(/^data:.*;base64,/, ""), "base64");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, claimId, clientSignature } = body;

    if (!token || !clientSignature || typeof clientSignature !== "string") {
      return NextResponse.json(
        { success: false, message: "token and clientSignature are required" },
        { status: 400 }
      );
    }

    let uploadedUrl = clientSignature;
    if (clientSignature.startsWith("data:")) {
      const buffer = base64ToBuffer(clientSignature);
      const file = new File([buffer], "client_signature.png", { type: "image/png" });
      const folderPath = `${claimId || "general"}/storage`;
      uploadedUrl = await uploadToS3(file, folderPath);
    }

    const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const backendRes = await fetch(
      `${backendUrl}/post/public/sign/storage/${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_signature: uploadedUrl }),
      }
    );

    const data = await backendRes.json();
    if (!backendRes.ok) {
      return NextResponse.json(
        { success: false, message: data.detail || "Failed to save signature" },
        { status: backendRes.status }
      );
    }

    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error: any) {
    console.error("Public sign storage error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Server error" },
      { status: 500 }
    );
  }
}
