import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { loadWorkspace, unconfiguredWorkspace, type WorkspaceSnapshot } from "../src/api/client";

export default function Reminders() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(unconfiguredWorkspace());
  useEffect(() => {
    loadWorkspace(globalThis.fetch.bind(globalThis))
      .then(setSnapshot)
      .catch(() => setSnapshot(unconfiguredWorkspace()));
  }, []);
  return (
    <View>
      {snapshot.notices.map((line) => (
        <Text key={line}>{line}</Text>
      ))}
      {snapshot.reminders.map((reminder) => (
        <View key={reminder.id}>
          <Text>{reminder.note}</Text>
          {snapshot.authConfigured && reminder.status !== "cancelled" ? (
            <Text
              onPress={() =>
                void fetch(`/api/reminders/${reminder.id}`, {
                  method: "PATCH",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ status: "cancelled", mode: "manual" }),
                })
              }
            >
              Cancel reminder
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
