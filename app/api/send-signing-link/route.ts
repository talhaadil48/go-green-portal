import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

export const runtime = "nodejs";

const EMAIL_USER = process.env.EMAIL_USER;
const EMAIL_PASS = process.env.EMAIL_PASS;

export async function POST(request: NextRequest) {
  try {
    const {
      email,
      signingUrl,
      claimId,
      hirerName,
      vehicleReg,
      expiryDays,
      expiresAt,
      formTitle,
    } = await request.json();

    const docLabel = formTitle || "Rental Agreement";

    if (!email || !signingUrl) {
      return NextResponse.json(
        { success: false, message: "Email and signingUrl are required" },
        { status: 400 }
      );
    }

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: EMAIL_USER,
        pass: EMAIL_PASS,
      },
    });

    const expiryDateStr = expiresAt
      ? new Date(expiresAt).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : `${expiryDays || 7} days`;

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; color: #111827;">
        <h2 style="color: #15803d; margin-top: 0;">Go Green Car Hire Ltd — ${docLabel} Signature</h2>
        <p>Dear ${hirerName || "Customer"},</p>
        <p>Please review and sign your ${docLabel}${claimId ? ` for Claim <strong>#${claimId}</strong>` : ""}${vehicleReg ? ` (Vehicle: <strong>${vehicleReg}</strong>)` : ""}.</p>
        <div style="margin: 28px 0; text-align: center;">
          <a href="${signingUrl}" style="background-color: #16a34a; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
            Review &amp; Sign ${docLabel}
          </a>
        </div>
        <p style="font-size: 13px; color: #4b5563;">
          Or copy and paste this link into your browser:<br />
          <a href="${signingUrl}" style="color: #15803d; word-break: break-all;">${signingUrl}</a>
        </p>
        <p style="font-size: 13px; color: #b45309; background-color: #fffbeb; padding: 10px 12px; border-radius: 6px;">
          Note: This signing link will expire on <strong>${expiryDateStr}</strong>.
        </p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
        <p style="font-size: 12px; color: #6b7280; margin-bottom: 0;">
          Go Green Car Hire Ltd • If you have any questions, please reply to this email or contact info@gogreenhire.co.uk.
        </p>
      </div>
    `;

    const info = await transporter.sendMail({
      from: `"Go Green Car Hire" <${EMAIL_USER}>`,
      to: email,
      replyTo: "info@gogreenhire.co.uk",
      subject: `Action Required: Sign Your ${docLabel}${claimId ? ` (#${claimId})` : ""}`,
      html: htmlBody,
    });

    return NextResponse.json({
      success: true,
      message: "Signing link email sent successfully",
      messageId: info.messageId,
    });
  } catch (error: any) {
    console.error("Send signing link email error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Failed to send signing link email",
        error: error?.message || "Unknown error",
      },
      { status: 500 }
    );
  }
}
