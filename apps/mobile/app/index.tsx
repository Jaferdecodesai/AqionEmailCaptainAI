import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { PRODUCT_NAME, SIGN_IN_UNCONFIGURED_COPY } from "@emailcapain/domain";
import { loadWorkspace, unconfiguredWorkspace } from "../src/api/client";
import { mobileTheme } from "../src/brand/theme";

export default function Home() {
  const [snapshot, setSnapshot] = useState(unconfiguredWorkspace());
  useEffect(() => {
    loadWorkspace(globalThis.fetch.bind(globalThis))
      .then(setSnapshot)
      .catch(() => setSnapshot(unconfiguredWorkspace()));
  }, []);
  const connected = snapshot.mailboxes.some((mailbox) => mailbox.connectionState === "connected");
  return (
    <View style={styles.screen}>
      <Text style={styles.kicker}>{PRODUCT_NAME}</Text>
      <Text style={styles.title}>Inbox</Text>
      <Text style={styles.copy}>{snapshot.authConfigured ? "Workspace ready." : SIGN_IN_UNCONFIGURED_COPY}</Text>
      {snapshot.messages.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>No messages in this workspace.</Text>
          <Text style={styles.cardCopy}>Headers show up after a mailbox connects. Nothing here is sample mail.</Text>
          {connected ? null : (
            <Link href="/mailboxes" asChild>
              <Pressable style={styles.primary}><Text style={styles.primaryText}>Connect a mailbox</Text></Pressable>
            </Link>
          )}
        </View>
      ) : (
        snapshot.messages.map((message) => (
          <View key={message.id} style={styles.card}>
            <Text style={styles.cardTitle}>{message.subject}</Text>
            <Text style={styles.cardCopy}>{message.labelState === "applied" ? "Applied" : message.labelState === "suggestion" ? "Suggestion" : "Header"}</Text>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: mobileTheme.background, padding: 20, paddingTop: 28 },
  kicker: { color: mobileTheme.primary, fontSize: 14, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase" },
  title: { color: mobileTheme.text, fontSize: 34, fontWeight: "600", letterSpacing: -0.8, marginTop: 8 },
  copy: { color: mobileTheme.muted, fontSize: 15, marginTop: 8, marginBottom: 18 },
  card: { backgroundColor: mobileTheme.card, borderRadius: 18, borderWidth: 1, borderColor: mobileTheme.border, padding: 16 },
  cardTitle: { color: mobileTheme.text, fontSize: 18, fontWeight: "600" },
  cardCopy: { color: mobileTheme.muted, fontSize: 14, marginTop: 6, marginBottom: 16 },
  primary: { backgroundColor: mobileTheme.primary, borderRadius: 12, minHeight: 44, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#fff", fontWeight: "700" },
});
