/**
 * @file server/services/email.ts
 * @description Email service for sending transactional emails via Resend.
 * 
 * This module provides functions for sending:
 * - Alert notifications when user alerts are triggered
 * - Beta welcome emails for new users
 * - Weekly performance digest emails
 * 
 * All emails are logged to the email_logs table for tracking.
 */

import { Resend } from "resend";
import { render } from "@react-email/components";
import { eq } from "drizzle-orm";
import { AlertNotificationEmail } from "../emails/alert-notification";
import { BetaWelcomeEmail } from "../emails/beta-welcome";
import { PerformanceDigestEmail } from "../emails/performance-digest";
import { db } from "../db";
import { emailLogs, type EmailType, type User } from "@shared/models/auth";
import type { Alert, Bet } from "@shared/schema";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = "First Mover <alerts@firstmover.co>";
const DASHBOARD_URL = process.env.NODE_ENV === "production" 
  ? "https://firstmover.co" 
  : "https://firstmover.co";

/**
 * Creates an email log entry in the database.
 */
async function createEmailLog(data: {
  userId: string;
  userEmail: string;
  emailType: EmailType;
  subject: string;
  alertId?: string;
  betId?: string;
}): Promise<string> {
  const [log] = await db.insert(emailLogs).values(data).returning();
  return log.id;
}

/**
 * Updates an email log with send result.
 */
async function updateEmailLog(
  id: string, 
  status: "sent" | "failed",
  resendId?: string,
  errorMessage?: string
): Promise<void> {
  await db.update(emailLogs)
    .set({ 
      status, 
      resendId, 
      errorMessage,
      sentAt: status === "sent" ? new Date() : undefined,
    })
    .where(eq(emailLogs.id, id));
}

/**
 * Sends an alert notification email when a user's alert is triggered.
 * 
 * @param user - The user to notify
 * @param alert - The alert that was triggered
 * @param bet - The bet that triggered the alert
 */
export async function sendAlertNotification(
  user: User,
  alert: Alert,
  bet: Bet
): Promise<{ success: boolean; error?: string }> {
  if (!user.email) {
    return { success: false, error: "User has no email address" };
  }

  const subject = `Alert: ${alert.name} triggered`;
  
  const logId = await createEmailLog({
    userId: user.id,
    userEmail: user.email,
    emailType: "alert_notification",
    subject,
    alertId: alert.id,
    betId: bet.id,
  });

  try {
    const html = await render(
      AlertNotificationEmail({
        userName: user.firstName || "User",
        alertName: alert.name,
        betAmount: bet.amount,
        platform: bet.platform,
        marketTitle: bet.marketTitle,
        side: bet.side,
        accountAgeHours: bet.accountAgeHours || 0,
        triggeredAt: new Date().toISOString(),
        dashboardUrl: DASHBOARD_URL,
      })
    );

    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: user.email,
      subject,
      html,
    });

    if (error) {
      await updateEmailLog(logId, "failed", undefined, error.message);
      console.error("[email] Failed to send alert notification:", error);
      return { success: false, error: error.message };
    }

    await updateEmailLog(logId, "sent", data?.id);
    console.log(`[email] Alert notification sent to ${user.email}`);
    return { success: true };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    await updateEmailLog(logId, "failed", undefined, errorMessage);
    console.error("[email] Error sending alert notification:", err);
    return { success: false, error: errorMessage };
  }
}

/**
 * Sends a welcome email when a user joins the beta.
 * 
 * @param user - The new user
 */
export async function sendBetaWelcome(
  user: User
): Promise<{ success: boolean; error?: string }> {
  if (!user.email) {
    return { success: false, error: "User has no email address" };
  }

  const subject = "Welcome to First Mover Beta";
  
  const logId = await createEmailLog({
    userId: user.id,
    userEmail: user.email,
    emailType: "beta_welcome",
    subject,
  });

  try {
    const html = await render(
      BetaWelcomeEmail({
        userName: user.firstName || "User",
        dashboardUrl: DASHBOARD_URL,
      })
    );

    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: user.email,
      subject,
      html,
    });

    if (error) {
      await updateEmailLog(logId, "failed", undefined, error.message);
      console.error("[email] Failed to send beta welcome:", error);
      return { success: false, error: error.message };
    }

    await updateEmailLog(logId, "sent", data?.id);
    console.log(`[email] Beta welcome sent to ${user.email}`);
    return { success: true };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    await updateEmailLog(logId, "failed", undefined, errorMessage);
    console.error("[email] Error sending beta welcome:", err);
    return { success: false, error: errorMessage };
  }
}

/**
 * Sends a weekly performance digest email.
 * 
 * @param user - The user to send the digest to
 * @param stats - Weekly statistics
 */
export async function sendPerformanceDigest(
  user: User,
  stats: {
    alertsTriggered: number;
    newBetsTracked: number;
    totalVolumeTracked: number;
    topMarket: string;
    freshAccountBets: number;
  }
): Promise<{ success: boolean; error?: string }> {
  if (!user.email) {
    return { success: false, error: "User has no email address" };
  }

  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(weekStart.getDate() - 7);
  
  const weekStartDate = weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const weekEndDate = now.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  
  const subject = `Your Weekly Digest - ${weekStartDate} to ${weekEndDate}`;
  
  const logId = await createEmailLog({
    userId: user.id,
    userEmail: user.email,
    emailType: "performance_digest",
    subject,
  });

  try {
    const html = await render(
      PerformanceDigestEmail({
        userName: user.firstName || "User",
        weekStartDate,
        weekEndDate,
        stats,
        dashboardUrl: DASHBOARD_URL,
      })
    );

    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: user.email,
      subject,
      html,
    });

    if (error) {
      await updateEmailLog(logId, "failed", undefined, error.message);
      console.error("[email] Failed to send performance digest:", error);
      return { success: false, error: error.message };
    }

    await updateEmailLog(logId, "sent", data?.id);
    console.log(`[email] Performance digest sent to ${user.email}`);
    return { success: true };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    await updateEmailLog(logId, "failed", undefined, errorMessage);
    console.error("[email] Error sending performance digest:", err);
    return { success: false, error: errorMessage };
  }
}

/**
 * Sends a test email to verify Resend integration is working.
 * Used by admins to verify email delivery.
 * 
 * @param toEmail - The email address to send the test to
 */
export async function sendTestEmail(
  toEmail: string
): Promise<{ success: boolean; error?: string; resendId?: string }> {
  const subject = "First Mover - Email Integration Test";
  
  try {
    const html = `
      <div style="background-color: #0a0a0a; color: #ffffff; padding: 40px; font-family: sans-serif;">
        <h1 style="color: #10b981;">Email Integration Test</h1>
        <p>This is a test email from First Mover to verify your Resend integration is working correctly.</p>
        <p style="color: #6b7280; margin-top: 20px;">
          Sent from: ${FROM_EMAIL}<br/>
          Sent at: ${new Date().toISOString()}<br/>
          Environment: ${process.env.NODE_ENV || 'development'}
        </p>
      </div>
    `;

    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: toEmail,
      subject,
      html,
    });

    if (error) {
      console.error("[email] Test email failed:", error);
      return { success: false, error: error.message };
    }

    console.log(`[email] Test email sent successfully to ${toEmail}, Resend ID: ${data?.id}`);
    return { success: true, resendId: data?.id };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    console.error("[email] Error sending test email:", err);
    return { success: false, error: errorMessage };
  }
}
