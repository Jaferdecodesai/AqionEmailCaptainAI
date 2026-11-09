import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { ASSISTANCE_OFF_COPY, UNSAVED_DRAFT_WARNING } from "@emailcapain/domain";
import { loadWorkspace, saveProviderDraftRequest, unconfiguredWorkspace } from "../src/api/client";
import { mobileTheme } from "../src/brand/theme";

export default function Draft() {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [documentText, setDocumentText] = useState("");
  const [status, setStatus] = useState(UNSAVED_DRAFT_WARNING);
  const [providerDraftId, setProviderDraftId] = useState<string | null>(null);

  async function save() {
    const snapshot = await loadWorkspace(globalThis.fetch.bind(globalThis)).catch(() => unconfiguredWorkspace());
    const mailbox = snapshot.mailboxes.find((item) => item.connectionState === "connected" && item.id);
    if (!mailbox?.id || !mailbox.emailAddress) {
      setProviderDraftId(null);
      setStatus("Connect a mailbox before saving a draft.");
      return;
    }
    try {
      const filename = documentName.trim();
      const attachment = filename && documentText ? [{ filename, contentType: "text/plain", base64: btoa(documentText) }] : [];
      const saved = await saveProviderDraftRequest(globalThis.fetch.bind(globalThis), {
        mailboxId: mailbox.id,
        from: mailbox.emailAddress,
        to: to.split(/[,;]/).map((item) => item.trim()).filter(Boolean),
        subject,
        text,
        idempotencyKey: `${mailbox.id}:${subject}:${filename}:${text.length}`,
        attachments: attachment,
      });
      setProviderDraftId(saved.providerDraftId);
      setStatus(attachment.length > 0 ? `Saved in the provider Drafts folder with ${filename}` : "Saved in the provider Drafts folder");
    } catch {
      setProviderDraftId(null);
      setStatus("Provider request failed.");
    }
  }

  return (
    <View style={{ backgroundColor: mobileTheme.background, padding: 16, gap: 10 }}>
      <Text style={{ color: mobileTheme.text, fontSize: 22 }}>Draft</Text>
      <Text style={{ color: mobileTheme.muted }}>{status}</Text>
      {providerDraftId ? <Text style={{ color: mobileTheme.lime }}>{providerDraftId}</Text> : null}
      <Text style={{ color: mobileTheme.muted }}>{ASSISTANCE_OFF_COPY}</Text>
      <Text style={{ color: mobileTheme.muted }}>
        Fill Document to attach a text file with this draft. PDF and Word files are attached from the web workspace. Assistance stays off.
      </Text>
      <TextInput accessibilityLabel="To" value={to} onChangeText={setTo} placeholder="To" placeholderTextColor={mobileTheme.muted} style={{ color: mobileTheme.text, borderColor: mobileTheme.border, borderWidth: 1, borderRadius: 12, padding: 12 }} />
      <TextInput accessibilityLabel="Subject" value={subject} onChangeText={setSubject} placeholder="Subject" placeholderTextColor={mobileTheme.muted} style={{ color: mobileTheme.text, borderColor: mobileTheme.border, borderWidth: 1, borderRadius: 12, padding: 12 }} />
      <TextInput accessibilityLabel="Draft text" value={text} onChangeText={setText} multiline placeholder="Draft text" placeholderTextColor={mobileTheme.muted} style={{ color: mobileTheme.text, borderColor: mobileTheme.border, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 120 }} />
      <TextInput accessibilityLabel="Document name" value={documentName} onChangeText={setDocumentName} placeholder="Document name" placeholderTextColor={mobileTheme.muted} style={{ color: mobileTheme.text, borderColor: mobileTheme.border, borderWidth: 1, borderRadius: 12, padding: 12 }} />
      <TextInput accessibilityLabel="Document text" value={documentText} onChangeText={setDocumentText} multiline placeholder="Document text" placeholderTextColor={mobileTheme.muted} style={{ color: mobileTheme.text, borderColor: mobileTheme.border, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 80 }} />
      <Pressable onPress={() => void save()} style={{ backgroundColor: mobileTheme.primary, borderRadius: 12, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontWeight: "700" }}>Save draft</Text>
      </Pressable>
    </View>
  );
}
