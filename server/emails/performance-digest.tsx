/**
 * @file server/emails/performance-digest.tsx
 * @description Weekly performance digest email template.
 * Sent weekly to users who have enabled digest notifications.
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

interface PerformanceDigestEmailProps {
  userName: string;
  weekStartDate: string;
  weekEndDate: string;
  stats: {
    alertsTriggered: number;
    newBetsTracked: number;
    totalVolumeTracked: number;
    topMarket: string;
    freshAccountBets: number;
  };
  dashboardUrl: string;
}

export function PerformanceDigestEmail({
  userName = "User",
  weekStartDate = "Jan 1",
  weekEndDate = "Jan 7",
  stats = {
    alertsTriggered: 12,
    newBetsTracked: 156,
    totalVolumeTracked: 1250000,
    topMarket: "Will BTC reach $100k?",
    freshAccountBets: 34,
  },
  dashboardUrl = "https://firstmover.co",
}: PerformanceDigestEmailProps) {
  const formattedVolume = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(stats.totalVolumeTracked);

  return (
    <Html>
      <Head />
      <Preview>Your weekly First Mover digest - {weekStartDate} to {weekEndDate}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={dateBadge}>{weekStartDate} - {weekEndDate}</Text>
          <Heading style={h1}>Weekly Digest</Heading>
          
          <Text style={text}>Hi {userName},</Text>
          
          <Text style={text}>
            Here's your weekly summary of prediction market activity tracked by First Mover:
          </Text>

          <Section style={statsGrid}>
            <Section style={statBox}>
              <Text style={statValue}>{stats.alertsTriggered}</Text>
              <Text style={statLabel}>Alerts Triggered</Text>
            </Section>
            <Section style={statBox}>
              <Text style={statValue}>{stats.newBetsTracked}</Text>
              <Text style={statLabel}>Bets Tracked</Text>
            </Section>
            <Section style={statBox}>
              <Text style={statValue}>{formattedVolume}</Text>
              <Text style={statLabel}>Volume Tracked</Text>
            </Section>
            <Section style={statBox}>
              <Text style={statValue}>{stats.freshAccountBets}</Text>
              <Text style={statLabel}>Fresh Account Bets</Text>
            </Section>
          </Section>

          <Section style={highlightBox}>
            <Text style={highlightLabel}>Top Market This Week</Text>
            <Text style={highlightValue}>{stats.topMarket}</Text>
          </Section>

          <Section style={buttonContainer}>
            <Link href={dashboardUrl} style={button}>
              View Full Dashboard
            </Link>
          </Section>

          <Hr style={hr} />

          <Text style={footer}>
            You're receiving this weekly digest because you have it enabled. 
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

export default PerformanceDigestEmail;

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

const dateBadge = {
  color: "#666",
  fontSize: "12px",
  textTransform: "uppercase" as const,
  letterSpacing: "1px",
  margin: "0 0 8px",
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

const statsGrid = {
  margin: "24px 0",
};

const statBox = {
  backgroundColor: "#1f1f1f",
  borderRadius: "8px",
  padding: "16px",
  marginBottom: "12px",
  border: "1px solid #333",
  textAlign: "center" as const,
};

const statValue = {
  color: "#10b981",
  fontSize: "28px",
  fontWeight: "bold" as const,
  margin: "0",
};

const statLabel = {
  color: "#666",
  fontSize: "12px",
  textTransform: "uppercase" as const,
  letterSpacing: "0.5px",
  margin: "4px 0 0",
};

const highlightBox = {
  backgroundColor: "#10b98110",
  borderRadius: "8px",
  padding: "20px",
  margin: "24px 0",
  border: "1px solid #10b98130",
};

const highlightLabel = {
  color: "#10b981",
  fontSize: "12px",
  textTransform: "uppercase" as const,
  letterSpacing: "0.5px",
  margin: "0 0 8px",
};

const highlightValue = {
  color: "#e5e5e5",
  fontSize: "16px",
  fontWeight: "500" as const,
  margin: "0",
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
