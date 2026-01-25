/**
 * @file server/emails/alert-notification.tsx
 * @description Alert notification email template.
 * Sent when a user's custom alert is triggered by matching bet activity.
 */

import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

interface AlertNotificationEmailProps {
  userName: string;
  alertName: string;
  betAmount: number;
  platform: string;
  marketTitle: string;
  side: string;
  accountAgeHours: number;
  triggeredAt: string;
  dashboardUrl: string;
}

export function AlertNotificationEmail({
  userName = "User",
  alertName = "Fresh Whale Alert",
  betAmount = 10000,
  platform = "polymarket",
  marketTitle = "Will BTC reach $100k?",
  side = "YES",
  accountAgeHours = 24,
  triggeredAt = new Date().toISOString(),
  dashboardUrl = "https://firstmover.co",
}: AlertNotificationEmailProps) {
  const formattedAmount = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(betAmount);

  const formattedDate = new Date(triggeredAt).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <Html>
      <Head />
      <Preview>Alert triggered: {alertName} - {formattedAmount} bet detected</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Alert Triggered</Heading>
          
          <Text style={text}>Hi {userName},</Text>
          
          <Text style={text}>
            Your alert <strong>"{alertName}"</strong> was triggered by the following activity:
          </Text>

          <Section style={alertBox}>
            <Text style={alertDetail}>
              <strong>Amount:</strong> {formattedAmount}
            </Text>
            <Text style={alertDetail}>
              <strong>Platform:</strong> {platform.charAt(0).toUpperCase() + platform.slice(1)}
            </Text>
            <Text style={alertDetail}>
              <strong>Market:</strong> {marketTitle}
            </Text>
            <Text style={alertDetail}>
              <strong>Side:</strong> <span style={side === "YES" ? sideYes : sideNo}>{side}</span>
            </Text>
            <Text style={alertDetail}>
              <strong>Account Age:</strong> {accountAgeHours}h old
            </Text>
            <Text style={alertDetail}>
              <strong>Triggered:</strong> {formattedDate}
            </Text>
          </Section>

          <Section style={buttonContainer}>
            <Link href={dashboardUrl} style={button}>
              View Dashboard
            </Link>
          </Section>

          <Hr style={hr} />

          <Text style={footer}>
            You're receiving this because you have email alerts enabled. 
            <Link href={`${dashboardUrl}/settings`} style={footerLink}> Manage preferences</Link>
          </Text>

          <Text style={footer}>
            First Mover - Prediction Market Intelligence
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export default AlertNotificationEmail;

const main = {
  backgroundColor: "#0a0a0a",
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif',
};

const container = {
  backgroundColor: "#141414",
  margin: "0 auto",
  padding: "40px 20px",
  borderRadius: "8px",
  maxWidth: "560px",
};

const h1 = {
  color: "#10b981",
  fontSize: "24px",
  fontWeight: "bold" as const,
  margin: "0 0 24px",
  padding: "0",
};

const text = {
  color: "#e5e5e5",
  fontSize: "16px",
  lineHeight: "26px",
  margin: "0 0 16px",
};

const alertBox = {
  backgroundColor: "#1f1f1f",
  borderRadius: "8px",
  padding: "20px",
  margin: "24px 0",
  border: "1px solid #333",
};

const alertDetail = {
  color: "#a3a3a3",
  fontSize: "14px",
  lineHeight: "24px",
  margin: "4px 0",
};

const sideYes = {
  color: "#10b981",
  fontWeight: "bold" as const,
};

const sideNo = {
  color: "#ef4444",
  fontWeight: "bold" as const,
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "32px 0",
};

const button = {
  backgroundColor: "#10b981",
  borderRadius: "6px",
  color: "#000",
  display: "inline-block",
  fontSize: "14px",
  fontWeight: "600" as const,
  padding: "12px 24px",
  textDecoration: "none",
};

const hr = {
  borderColor: "#333",
  margin: "32px 0",
};

const footer = {
  color: "#666",
  fontSize: "12px",
  lineHeight: "20px",
  margin: "0 0 8px",
};

const footerLink = {
  color: "#10b981",
  textDecoration: "underline",
};
