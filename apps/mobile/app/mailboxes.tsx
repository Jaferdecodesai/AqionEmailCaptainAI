import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { HOSTINGER_DEFERRED_COPY, OAUTH_UNCONFIGURED_COPY } from "@emailcapain/domain";
import { disconnectMailbox, loadWorkspace, unconfiguredWorkspace, type WorkspaceSnapshot } from "../src/api/client";

export default function Mailboxes() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(unconfiguredWorkspace());
  useEffect(() => {
    loadWorkspace(globalThis.fetch.bind(globalThis))
      .then(setSnapshot)
      .catch(() => setSnapshot(unconfiguredWorkspace()));
  }, []);
  return (
    <View>
      {snapshot.oauthMode !== "configured" ? <Text>{OAUTH_UNCONFIGURED_COPY}</Text> : null}
      {snapshot.mailboxes.map((mailbox) => (
        <View key={`${mailbox.provider}-${mailbox.id ?? mailbox.emailAddress}`}>
          <Text>{mailbox.provider}</Text>
          <Text>{mailbox.emailAddress}</Text>
          {mailbox.provider === "hostinger" ? <Text>{HOSTINGER_DEFERRED_COPY}</Text> : null}
          {mailbox.connectionState === "connected" && mailbox.id ? (
            <Text onPress={() => void disconnectMailbox(globalThis.fetch.bind(globalThis), mailbox.id!)}>Disconnect</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
