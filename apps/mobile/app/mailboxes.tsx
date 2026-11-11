import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { IMAP_PRESETS, OAUTH_UNCONFIGURED_COPY } from "@emailcapain/domain";
import { disconnectMailbox, loadWorkspace, unconfiguredWorkspace, type WorkspaceSnapshot } from "../src/api/client";
import { mobileTheme } from "../src/brand/theme";

export default function Mailboxes() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(unconfiguredWorkspace());
  useEffect(() => {
    loadWorkspace(globalThis.fetch.bind(globalThis))
      .then(setSnapshot)
      .catch(() => setSnapshot(unconfiguredWorkspace()));
  }, []);
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Mailboxes</Text>
      {snapshot.oauthMode !== "configured" ? <Text style={styles.copy}>{OAUTH_UNCONFIGURED_COPY}</Text> : null}
      {snapshot.mailboxes.map((mailbox) => (
        <View key={`${mailbox.provider}-${mailbox.id ?? mailbox.emailAddress}`} style={styles.card}>
          <Text style={styles.provider}>{mailbox.provider}</Text>
          <Text style={styles.copy}>{mailbox.emailAddress}</Text>
          {mailbox.provider === "hostinger" ? <Text style={styles.copy}>{IMAP_PRESETS.hostinger.instructions}</Text> : null}
          {mailbox.connectionState === "connected" && mailbox.id ? (
            <Pressable onPress={() => void disconnectMailbox(globalThis.fetch.bind(globalThis), mailbox.id!)}>
              <Text style={styles.action}>Disconnect</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: mobileTheme.background, padding: 20 },
  title: { color: mobileTheme.text, fontSize: 32, fontWeight: "600", marginBottom: 12 },
  card: { backgroundColor: mobileTheme.card, borderRadius: 16, borderWidth: 1, borderColor: mobileTheme.border, padding: 14, marginBottom: 10 },
  provider: { color: mobileTheme.text, fontSize: 16, fontWeight: "700", textTransform: "capitalize" },
  copy: { color: mobileTheme.muted, marginTop: 4 },
  action: { color: mobileTheme.primary, marginTop: 10, fontWeight: "700" },
});
