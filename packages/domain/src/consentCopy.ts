export const GMAIL_SCOPE_EXPLANATION =
  "EmailCaptain AI asks Google for the gmail.modify permission. Google's permission includes the ability to read, change, and send mail. EmailCaptain AI uses it to read headers, move junk to Trash, apply a label you confirm, and save a draft in your Gmail Drafts folder. EmailCaptain AI has no send action. You review and send the draft yourself in Gmail. Google's screen can still say the app can send mail, because Google does not offer a drafts-only permission.";

export const OUTLOOK_SCOPE_EXPLANATION =
  "EmailCaptain AI asks Microsoft for Mail.ReadWrite, plus offline access and your account address. Mail.ReadWrite can change mail and create drafts. EmailCaptain AI does not request Mail.Send. EmailCaptain AI saves a draft in your Outlook Drafts folder. You review and send it yourself in Outlook. If this is a work or school mailbox, your organization may have to approve the app for your tenant. EmailCaptain AI does not claim that approval has already been granted.";

export const BODY_PROCESSING_CONSENT =
  "EmailCaptain AI can show headers without reading message content. If you allow content processing, EmailCaptain AI reads the message in memory, may send draft text to your email provider so it can be stored in Drafts, and then discards the content. EmailCaptain AI does not store the message body or attachments. You can refuse and keep using headers only.";

export const UNSAVED_DRAFT_WARNING =
  "This draft is only on this screen until EmailCaptain AI saves it in your email provider. Leaving now discards it here. EmailCaptain AI does not keep a copy.";

export const PREVIEW_CONNECT_ON = "1 December 2026";
export const PREVIEW_CONNECT_BANNER = `Preview: connecting a mailbox opens on ${PREVIEW_CONNECT_ON}.`;
export const CHARGING_BANNER =
  "AED 50, AED 100, or AED 150 a month. Charging is off. No card is needed during preview.";

export const HOSTINGER_DEFERRED_COPY = "Hostinger is not available in this release.";

export const OAUTH_UNCONFIGURED_COPY = "Provider connection is not configured.";

export const ASSISTANCE_OFF_COPY = "Assistance is off.";

export const ADMIN_CONSENT_COPY =
  "Your organization has not approved EmailCaptain AI for this mailbox. Approval is your organization's decision. EmailCaptain AI does not treat this as approval for every organization.";

export const SIGN_IN_UNCONFIGURED_COPY = "Sign-in is not configured.";
