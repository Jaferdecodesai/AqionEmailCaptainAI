import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { loadWorkspace, trashMessage, unconfiguredWorkspace, type WorkspaceSnapshot } from "../src/api/client";
import { mobileTheme } from "../src/brand/theme";

export default function Triage() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(unconfiguredWorkspace());
  useEffect(() => {
    loadWorkspace(globalThis.fetch.bind(globalThis))
      .then(setSnapshot)
      .catch(() => setSnapshot(unconfiguredWorkspace()));
  }, []);
  const mailbox = snapshot.mailboxes.find((item) => item.connectionState === "connected");
  return (
    <View style={{ backgroundColor: mobileTheme.background, padding: 16 }}>
      <Text style={{ color: mobileTheme.text, fontFamily: mobileTheme.font, fontSize: 22 }}>Inbox</Text>
      {snapshot.messages.length === 0 ? <Text style={{ color: mobileTheme.muted }}>No messages in this workspace.</Text> : null}
      {snapshot.messages.map((message) => (
        <View key={message.id}>
          <Text>{message.subject}</Text>
          <Text>{message.labelState === "applied" ? "Applied" : message.labelState === "suggestion" ? "Suggestion" : "Header"}</Text>
          {mailbox?.id ? (
            <Text onPress={() => void trashMessage(globalThis.fetch.bind(globalThis), mailbox.id!, message.providerMessageId ?? message.id)}>
              Move to Trash
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
