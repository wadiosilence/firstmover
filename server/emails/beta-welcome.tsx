/**
 * @file server/emails/beta-welcome.tsx
 * @description Beta welcome email template.
 * Sent when a new user successfully joins the beta program.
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

interface BetaWelcomeEmailProps {
  userName: string;
  dashboardUrl: string;
}

export function BetaWelcomeEmail({
  userName = "User",
  dashboardUrl = "https://firstmover.co",
}: BetaWelcomeEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Welcome to First Mover Beta - Your prediction market edge awaits</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Welcome to First Mover</Heading>
          
          <Text style={text}>Hi {userName},</Text>
          
          <Text style={text}>
            Congratulations! You now have access to First Mover, the prediction market intelligence platform 
            that tracks fresh account betting activity on Polymarket and Kalshi.
          </Text>

          <Section style={featureBox}>
            <Text style={featureTitle}>What you can do:</Text>
            <Text style={featureItem}>Track new account bets in real-time</Text>
            <Text style={featureItem}>Create custom alerts for whale activity</Text>
            <Text style={featureItem}>Follow traders and monitor positions</Text>
            <Text style={featureItem}>Identify wallet clusters and patterns</Text>
          </Section>

          <Section style={buttonContainer}>
            <Link href={dashboardUrl} style={button}>
              Go to Dashboard
            </Link>
          </Section>

          <Hr style={hr} />

          <Text style={text}>
            <strong>Quick tips to get started:</strong>
          </Text>
          
          <Text style={tipText}>
            1. <strong>Set up alerts</strong> - Create your first alert to get notified when 
            fresh accounts make large bets.
          </Text>
          
          <Text style={tipText}>
            2. <strong>Follow users</strong> - Click the follow button on any trader to 
            track their activity.
          </Text>
          
          <Text style={tipText}>
            3. <strong>Enable notifications</strong> - Turn on email alerts in Settings to 
            never miss important activity.
          </Text>

          <Hr style={hr} />

          <Text style={footer}>
            Questions or feedback? Reply to this email - we read every message.
          </Text>

          <Text style={footer}>
            First Mover - Prediction Market Intelligence
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export default BetaWelcomeEmail;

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

const featureBox = {
  backgroundColor: "#1f1f1f",
  borderRadius: "8px",
  padding: "20px",
  margin: "24px 0",
  border: "1px solid #333",
};

const featureTitle = {
  color: "#10b981",
  fontSize: "14px",
  fontWeight: "bold" as const,
  margin: "0 0 12px",
  textTransform: "uppercase" as const,
};

const featureItem = {
  color: "#a3a3a3",
  fontSize: "14px",
  lineHeight: "24px",
  margin: "4px 0",
  paddingLeft: "12px",
  borderLeft: "2px solid #10b981",
};

const tipText = {
  color: "#a3a3a3",
  fontSize: "14px",
  lineHeight: "22px",
  margin: "0 0 12px",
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
